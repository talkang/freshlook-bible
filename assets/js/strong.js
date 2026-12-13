/* =========================================================
   strong.js — 관주 · 원전분해 · 원어사전 (팩 자료)
   · 자료는 저작권이 있어 앱에 넣지 않습니다. 사용자가 고른 팩(.rhema)을
     브라우저에서 직접 풀어 이 기기의 IndexedDB 에만 저장합니다.
   · 저장 위치: fl-bible DB 의 xref_book / inter_book / lex_ko / lex_en /
     lex_index / strong_meta 저장소
   · 팩 구성: manifest.json · xref/{책}.json · inter/{책}.json ·
     lex/index.json · lex/ko-*.json · lex/en-*.json
   · PC 단일 HTML(file://)은 IndexedDB 가 막히므로 이번 실행 동안만 메모리에 둡니다.
   ========================================================= */
(function (global) {
  'use strict';

  var DB = 'fl-bible', VER = 5;   /* v5: hymn_audio(찬송가 음원) — appendix.js 와 같은 판 */
  var ST_XR = 'xref_book', ST_IN = 'inter_book', ST_KO = 'lex_ko', ST_EN = 'lex_en',
      ST_IX = 'lex_index', ST_MT = 'strong_meta';
  var ALL_ST = ['docs', 'translations', 'transbooks', 'hymns', 'hymn_scores', 'hymn_meta', 'hymn_audio',
                ST_XR, ST_IN, ST_KO, ST_EN, ST_IX, ST_MT];
  var FILE = (typeof location !== 'undefined' && location.protocol === 'file:');
  var LS_RECENT = 'fl.lex.recent.v1';
  /* PC 단일 HTML — 관주 좌표가 파일 안에 들어 있습니다 (#fl-xr · window.__XR__)
     책 하나(작아도 27KB)만 그때그때 읽으려고 파일 전체를 한 번에 풀지 않습니다. */
  var INLINE;   // undefined: 아직 확인 안 함 · null: 없음
  function inlineData() {
    if (INLINE !== undefined) return INLINE;
    if (global.__XR__) { INLINE = global.__XR__; return INLINE; }
    var el = document.getElementById('fl-xr');
    if (el && (el.textContent || '').trim().length > 20) {
      try {
        var counts = {};
        try { counts = JSON.parse(el.getAttribute('data-counts') || '{}'); } catch (e) {}
        INLINE = { books: JSON.parse(el.textContent), counts: counts };
        el.textContent = '';            // 한 번 풀면 원문을 놓아 둡니다
      } catch (e) { INLINE = null; }
    } else {
      INLINE = null;
    }
    return INLINE;
  }

  var $ = function (s, r) { return (r || document).querySelector(s); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* 상태 */
  var S = {
    ok: false,          // 팩을 쓸 수 있는가
    meta: null,         // {counts:{…}, built, packName}
    index: null,        // 코드 → [표제어, 음역, 뜻, 영문 음역]
    indexP: null,
    readyP: null,
    loading: false
  };
  var C = { xr: {}, inter: {}, ko: {}, en: {} };        // 책·항목 캐시
  var MEM = { xr: {}, inter: {}, ko: {}, en: {}, index: null, meta: null };  // IDB 없이 쓰는 길

  /* ---------------- IndexedDB ---------------- */
  function db() {
    return new Promise(function (res, rej) {
      if (FILE || !global.indexedDB) { rej(new Error('no-idb')); return; }
      var r = indexedDB.open(DB, VER);
      r.onupgradeneeded = function () {
        var d = r.result;
        ALL_ST.forEach(function (n) {
          if (!d.objectStoreNames.contains(n)) d.createObjectStore(n);
        });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('저장소를 열지 못했습니다')); };
      r.onblocked = function () { rej(new Error('다른 탭에서 저장소를 쓰고 있습니다')); };
    });
  }
  function dbGet(store, key) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction(store, 'readonly');
        var rq = tx.objectStore(store).get(key);
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { rej(rq.error); };
      });
    });
  }
  function dbBulk(store, pairs) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var tx = d.transaction(store, 'readwrite');
        var os = tx.objectStore(store);
        pairs.forEach(function (p) { os.put(p[1], p[0]); });
        tx.oncomplete = function () { res(); };
        tx.onerror = function () { rej(tx.error || new Error('저장하지 못했습니다')); };
        tx.onabort = function () { rej(new Error('저장이 취소되었습니다 (저장 공간이 부족할 수 있습니다)')); };
      });
    });
  }
  function dbClearAll() {
    return db().then(function (d) {
      return new Promise(function (res) {
        var tx = d.transaction([ST_XR, ST_IN, ST_KO, ST_EN, ST_IX, ST_MT], 'readwrite');
        [ST_XR, ST_IN, ST_KO, ST_EN, ST_IX, ST_MT].forEach(function (n) { tx.objectStore(n).clear(); });
        tx.oncomplete = function () { res(); };
        tx.onerror = function () { res(); };
      });
    });
  }

  /* ---------------- ZIP ---------------- */
  function zipEntries(buf) {
    var u8 = new Uint8Array(buf), dv = new DataView(buf);
    function u16(p) { return dv.getUint16(p, true); }
    function u32(p) { return dv.getUint32(p, true); }
    var eocd = -1, stop = Math.max(0, u8.length - 22 - 65535);
    for (var i = u8.length - 22; i >= stop; i--) {
      if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP 파일이 아니거나 손상되었습니다');
    var total = u16(eocd + 10), cdOff = u32(eocd + 16);
    var out = [], p = cdOff, dec = new TextDecoder('utf-8');
    for (var k = 0; k < total; k++) {
      if (u32(p) !== 0x02014b50) break;
      var method = u16(p + 10), csize = u32(p + 20);
      var nlen = u16(p + 28), elen = u16(p + 30), clen = u16(p + 32);
      var lho = u32(p + 42);
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      var lnlen = u16(lho + 26), lelen = u16(lho + 28);
      out.push({ name: name, method: method, csize: csize, start: lho + 30 + lnlen + lelen });
      p += 46 + nlen + elen + clen;
    }
    return out;
  }
  function zipRead(buf, e) {
    var u8 = new Uint8Array(buf), raw = u8.subarray(e.start, e.start + e.csize);
    if (e.method === 0) return Promise.resolve(raw);
    if (e.method === 8) {
      if (typeof DecompressionStream === 'undefined') {
        return Promise.reject(new Error('이 브라우저는 압축된 팩을 풀지 못합니다'));
      }
      var stream = new Response(raw).body.pipeThrough(new DecompressionStream('deflate-raw'));
      return new Response(stream).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
    }
    return Promise.reject(new Error('지원하지 않는 압축 방식입니다'));
  }
  function zipText(buf, e) {
    return zipRead(buf, e).then(function (u8) { return JSON.parse(new TextDecoder('utf-8').decode(u8)); });
  }

  /* ---------------- 준비 상태 ---------------- */
  function ready() {
    if (S.readyP) return S.readyP;
    if (!FILE && !global.indexedDB) {
      var il = inlineData();
      S.meta = il ? { counts: (il.counts || {}), inline: true } : MEM.meta;
      S.ok = !!S.meta;
      S.readyP = Promise.resolve({ ok: S.ok, meta: S.meta });
      return S.readyP;
    }
    S.readyP = (FILE ? Promise.resolve(null) : dbGet(ST_MT, 'info').catch(function () { return null; }))
      .then(function (meta) {
        if (!meta && MEM.meta) meta = MEM.meta;
        var ix = inlineData();
        if (!meta && ix) meta = { counts: (ix.counts || {}), inline: true };
        S.meta = meta || null;
        S.ok = !!(meta && (meta.counts || meta.inline));
        return { ok: S.ok, meta: S.meta };
      })
      .catch(function () {
        var ix = inlineData();
        S.meta = ix ? { counts: (ix.counts || {}), inline: true } : MEM.meta;
        S.ok = !!S.meta;
        return { ok: S.ok, meta: S.meta };
      });
    return S.readyP;
  }
  function state() { return { ok: S.ok, meta: S.meta }; }

  /* 검색·카드에 쓰는 색인 (약 2MB) — 처음 쓸 때 한 번 읽습니다 */
  function index() {
    if (S.index) return Promise.resolve(S.index);
    if (S.indexP) return S.indexP;
    S.indexP = (MEM.index ? Promise.resolve(MEM.index) : dbGet(ST_IX, 'index'))
      .then(function (ix) { S.index = ix || {}; return S.index; })
      .catch(function () { S.index = MEM.index || {}; return S.index; });
    return S.indexP;
  }

  /* ---------------- 책 자료 ---------------- */
  function bookData(store, cache, bid) {
    if (cache[bid]) return Promise.resolve(cache[bid]);
    var memKey = store === ST_XR ? 'xr' : 'inter';
    if (MEM[memKey][bid]) { cache[bid] = MEM[memKey][bid]; return Promise.resolve(cache[bid]); }
    var il = inlineData();
    if (store === ST_XR && il && il.books && il.books[bid]) {
      cache[bid] = il.books[bid];
      return Promise.resolve(cache[bid]);
    }
    return dbGet(store, bid).then(function (d) {
      if (d) cache[bid] = d;
      return d || null;
    }).catch(function () { return null; });
  }
  function xref(bid) { return S.ok ? bookData(ST_XR, C.xr, bid) : Promise.resolve(null); }
  function inter(bid) { return S.ok ? bookData(ST_IN, C.inter, bid) : Promise.resolve(null); }

  /* ---------------- 사전 항목 ---------------- */
  function lexEntry(code) {
    if (!code) return Promise.resolve(null);
    if (C.ko[code] || C.en[code]) return Promise.resolve({ ko: C.ko[code] || '', en: C.en[code] || '' });
    var k = MEM.ko[code], e = MEM.en[code];
    if (k || e) { C.ko[code] = k || ''; C.en[code] = e || ''; return Promise.resolve({ ko: k || '', en: e || '' }); }
    return Promise.all([
      dbGet(ST_KO, code).catch(function () { return ''; }),
      dbGet(ST_EN, code).catch(function () { return ''; })
    ]).then(function (a) {
      C.ko[code] = a[0] || ''; C.en[code] = a[1] || '';
      return { ko: a[0] || '', en: a[1] || '' };
    });
  }

  /* ---------------- 본문 태그 ---------------- */
  /* ⟦H7225⟧(원어) · ⟦0⟧(각주) 같은 표시를 모두 지웁니다 (검색·관주·인쇄용) */
  function strip(text) {
    return String(text == null ? '' : text).replace(/⟦[^⟧]*⟧/g, '');
  }
  function labelOf(bid, ch, vs) {
    var b = global.FLParse && FLParse.BOOKS[bid];
    return (b ? b.abbr : bid) + ' ' + ch + ':' + vs;
  }

  /* ---------------- 사전 본문 정리 ----------------
     원자료는 <font color=…> 색과 <num>코드</num> 로 되어 있습니다.
     앱의 색 토큰을 쓰도록 색 글꼴을 걷어내고, 코드·성구는 누를 수 있게 바꿉니다. */
  var MARK_RE = /\u0003([^\u0003]+)\u0003/g;
  function cleanBody(html) {
    var s = String(html || '');
    s = s.replace(/^[^\^]*\^/, '');                     // '표제어^' 앞부분
    s = s.replace(/<num>([^<]+)<\/num>/gi, '\u0003$1\u0003');
    s = s.replace(/<a[^>]*href=['"]#b(\d+)\.(\d+)\.(\d+)['"][^>]*>([^<]*)<\/a>/gi,
      function (_, b, c, v, tx) { return '\u0003' + b + '.' + c + '.' + v + '|' + tx + '\u0003'; });
    s = s.replace(/<br\s*\/?>/gi, '\n');
    s = s.replace(/<\/(p|div|tr|li)>/gi, '\n');
    s = s.replace(/<\/?(b|i|u|em|strong|sup|sub|gu|gr|sn)>/gi, '');
    s = s.replace(/<[^>]*>/g, '');                       // 남은 태그는 모두 걷어냄
    s = s.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
         .replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
    s = s.replace(/\n{3,}/g, '\n\n').replace(/[ \t]{2,}/g, ' ').trim();
    // HTML 로 다시 그리기 (먼저 이스케이프)
    var out = esc(s).replace(/\n/g, '<br>').replace(/\n\n<br>/g, '<br><br>');
    out = out.replace(/\u0003([^\u0003]+)\u0003/g, function (_, tok) {
      if (tok.indexOf('|') > 0) {
        var p = tok.split('|'), q = p[0].split('.');
        return '<button type="button" class="lex-jump" data-jump="' +
          q[0] + '|' + q[1] + '|' + q[2] + '">' + esc(p[1] || ('성구 ' + p[0])) + '</button>';
      }
      return '<button type="button" class="lex-code" data-lex="' + esc(tok.trim()) + '">' + esc(tok.trim()) + '</button>';
    });
    return out;
  }

  function summaryOf(code) {
    var ix = S.index || MEM.index || {};
    return ix[code] || null;
  }

  /* 사전 본문 앞머리에 반복되는 음역·뜻 줄을 걷어 냅니다 (카드 위에 이미 보임) */
  function dropHead(body, trans, mean) {
    var parts = body.split('<br>');
    var txt = function (h) { return h.replace(/<[^>]+>/g, '').trim(); };
    var head = function () { return parts.length ? txt(parts[0]) : ''; };
    var guard = 0;
    while (parts.length && guard++ < 6) {
      var t = head();
      if (!t) { parts.shift(); continue; }
      if (trans && (t === trans || t.indexOf(trans) === 0 || trans.indexOf(t) === 0)) { parts.shift(); continue; }
      if (mean && (t === mean || mean.indexOf(t.slice(0, 10)) === 0)) { parts.shift(); continue; }
      break;
    }
    while (parts.length && !head()) parts.shift();
    return parts.join('<br>');
  }

  function recent() {
    try { var a = JSON.parse(localStorage.getItem(LS_RECENT) || '[]'); return Array.isArray(a) ? a : []; }
    catch (e) { return []; }
  }
  function pushRecent(code) {
    if (!code) return;
    var a = recent().filter(function (x) { return x !== code; });
    a.unshift(code);
    try { localStorage.setItem(LS_RECENT, JSON.stringify(a.slice(0, 10))); } catch (e) {}
  }

  /* ---------------- 원어 카드 ---------------- */
  /* ctx = {word, pron, grammar, verse, lang} — 절에서 열 때 그 낱말 정보를 함께 보여 줍니다 */
  function cardHtml(code, ctx) {
    ctx = ctx || {};
    return index().then(function () {
      return lexEntry(code);
    }).then(function (e) {
      var ix = summaryOf(code) || [];
      var lemma = ix[0] || '';
      var trans = ix[1] || '';
      var mean = ix[2] || '';
      var ko = cleanBody(e.ko), en = cleanBody(e.en);
      var lang = ctx.lang === 'en' && en ? 'en' : 'ko';
      var body = lang === 'en' ? en : ko;
      if (lang === 'ko') body = dropHead(body, trans, mean);
      var hasEn = !!en;
      var short = body;
      var cut = -1;
      if (body.length > 780) {
        cut = body.lastIndexOf('<br>', 780);
        if (cut < 400) cut = body.indexOf('<br>', 780);
        if (cut < 0) cut = 780;
        short = body.slice(0, cut);
      }
      var html = '';
      html += '<div class="st-head">';
      html += '<span class="st-code">' + esc(code) + '</span>';
      if (lemma) html += '<span class="st-lemma">' + esc(lemma) + '</span>';
      html += '</div>';
      if (trans) html += '<div class="st-tr">' + esc(trans) + '</div>';
      if (mean) html += '<div class="st-mean">' + esc(mean) + '</div>';
      if (ctx.word || ctx.grammar || ctx.verse) {
        html += '<div class="st-in">' + (ctx.verse ? '<span class="st-vs">' + esc(ctx.verse) + '</span>' : '') +
          (ctx.word ? '<b>' + esc(ctx.word) + '</b>' : '') +
          (ctx.grammar ? '<span class="st-gr">' + esc(ctx.grammar) + '</span>' : '') + '</div>';
      }
      if (!body) {
        html += '<div class="empty">이 코드의 사전 항목이 없습니다' +
          (hasEn ? ' (영문 사전에만 있습니다 — 영문을 눌러 보세요)' : '') +
          '<br><button type="button" class="chipbtn" data-strongpick="1" style="margin-top:10px">관주·원어팩 불러오기</button></div>';
      } else {
        if (hasEn) {
          html += '<div class="seg st-seg" role="group" aria-label="사전 언어">' +
            '<button type="button" data-stlang="ko"' + (lang === 'ko' ? ' class="on"' : '') + '>한글</button>' +
            '<button type="button" data-stlang="en"' + (lang === 'en' ? ' class="on"' : '') + '>영문 (BDB·Thayer)</button>' +
            '</div>';
        }
        html += '<div class="st-body" data-stbody="' + lang + '">' + (cut > 0 ? short : body) + '</div>';
        if (cut > 0) {
          html += '<button type="button" class="st-more" data-stmore="1">더 보기</button>';
        }
      }
      html += '<div class="st-foot">' +
        '<button type="button" class="chipbtn" data-lexopen="' + esc(code) + '">원어사전에서 열기</button>' +
        '</div>';
      return html;
    });
  }

  function openCard(code, ctx) {
    if (!code) return;
    LAST = { code: code, ctx: ctx };
    var sheet = document.getElementById('sheet-strong');
    if (!sheet) return;
    var title = document.getElementById('strongCode');
    var sub = document.getElementById('strongSub');
    var body = document.getElementById('strongBody');
    if (title) title.textContent = '원어 카드';
    if (sub) sub.textContent = ctx && ctx.verse ? ctx.verse : '';
    if (body) body.innerHTML = '<div class="empty">불러오는 중…</div>';
    cardHtml(code, ctx).then(function (html) {
      if (body) body.innerHTML = html;
      bindCard(body, code, ctx);
    }).catch(function () {
      if (body) body.innerHTML = '<div class="empty">사전 항목을 읽지 못했습니다</div>';
    });
    pushRecent(code);
    if (global.FLApp && FLApp.openSheet) FLApp.openSheet('sheet-strong');
  }

  function bindCard(body, code, ctx) {
    if (!body) return;
    var full = false;
    var lang = ctx && ctx.lang === 'en' ? 'en' : 'ko';
    body.querySelectorAll('[data-stlang]').forEach(function (b) {
      b.onclick = function () {
        lang = b.dataset.stlang;
        if (global.FLApp && FLApp.closeSheets) {
          // 카드만 다시 그립니다
        }
        openCard(code, Object.assign({}, ctx, { lang: lang }));
      };
    });
    var more = body.querySelector('[data-stmore]');
    if (more) more.onclick = function () {
      if (full) return;
      full = true;
      lexEntry(code).then(function (e) {
        var el = body.querySelector('[data-stbody]');
        if (!el) return;
        var raw = lang === 'en' ? e.en : e.ko;
        el.innerHTML = cleanBody(raw);
        more.remove();
      });
    };
    body.querySelectorAll('[data-lex]').forEach(function (b) {
      b.onclick = function (ev) {
        ev.preventDefault();
        openCard(b.dataset.lex, null);
      };
    });
    body.querySelectorAll('[data-lexopen]').forEach(function (b) {
      b.onclick = function () {
        if (global.FLAppendix && FLAppendix.open) FLAppendix.open('lex', b.dataset.lexopen);
      };
    });
  }

  /** 앱 밖(부록 화면)에서 사전 한 항목을 그립니다 */
  function articleHtml(code, ctx) {
    return cardHtml(code, ctx);
  }

  /* ---------------- 사전 검색 ---------------- */
  function normQ(q) {
    return String(q || '').trim().toUpperCase().replace(/\s+/g, ' ');
  }
  function search(q) {
    return index().then(function (ix) {
      var raw = String(q || '').trim();
      if (!raw) return [];
      var up = normQ(raw), low = raw.toLowerCase();
      var scored = [];
      Object.keys(ix).forEach(function (code) {
        var row = ix[code] || [];
        var lemma = row[0] || '';
        var trans = ((row[1] || '') + ' ' + (row[3] || '')).toLowerCase();
        var mean = (row[2] || '').toLowerCase();
        var score = -1;
        if (code === up) score = 0;
        else if (code.indexOf(up) === 0) score = 1;
        else if (lemma === raw) score = 1;
        else if (lemma.indexOf(raw) === 0) score = 2;
        else if (trans.split(/[\s,;/]+/).some(function (w) { return w && w.indexOf(low) === 0; })) score = 2;
        else if (lemma.indexOf(raw) >= 0) score = 3;
        else if (trans.indexOf(low) >= 0) score = 3;
        else if (mean.indexOf(low) >= 0) score = 4;
        if (score >= 0) scored.push({ code: code, score: score, row: row });
      });
      scored.sort(function (a, b) {
        if (a.score !== b.score) return a.score - b.score;
        var na = parseInt(String(a.code).replace(/\D/g, ''), 10) || 0;
        var nb = parseInt(String(b.code).replace(/\D/g, ''), 10) || 0;
        return na - nb;
      });
      return scored.slice(0, 120).map(function (x) {
        var r = x.row || [];
        return { code: x.code, lemma: r[0] || '', trans: r[1] || '', mean: r[2] || '' };
      });
    });
  }

  /* ---------------- 팩 불러오기 ---------------- */
  function progressBox() {
    var el = document.getElementById('stLoad');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'stLoad';
    el.className = 'st-load';
    el.hidden = true;
    el.innerHTML = '<div class="st-load-in"><div class="t" id="stLoadT">팩을 여는 중…</div>' +
      '<div class="bar"><i id="stLoadBar"></i></div>' +
      '<div class="n" id="stLoadN"></div></div>';
    document.body.appendChild(el);
    return el;
  }
  function progress(on, label, done, total) {
    var el = progressBox();
    el.hidden = !on;
    var t = document.getElementById('stLoadT');
    var bar = document.getElementById('stLoadBar');
    var n = document.getElementById('stLoadN');
    if (t && label) t.textContent = label;
    if (bar) bar.style.width = (total ? Math.min(100, Math.round(done / total * 100)) : 0) + '%';
    if (n) n.textContent = total ? (done + ' / ' + total) : '';
  }

  function loadPack(file, onStep) {
    if (S.loading) return Promise.reject(new Error('이미 불러오는 중입니다'));
    S.loading = true;
    var step = onStep || function () {};
    return file.arrayBuffer().then(function (buf) {
      var head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
      if (!(head[0] === 0x50 && head[1] === 0x4b)) {
        throw new Error('「' + (file.name || '고른 파일') + '」은(는) ZIP 형식이 아닙니다. 관주·원어팩(.rhema)을 골라 주세요');
      }
      var entries = zipEntries(buf);
      var byName = {};
      entries.forEach(function (e) { byName[e.name.replace(/^\.\//, '')] = e; });
      var manE = byName['manifest.json'];
      if (!manE) throw new Error('팩 안에 manifest.json 이 없습니다');
      return zipText(buf, manE).then(function (man) {
        if (!man || man.kind !== 'xref-strong-lex') throw new Error('관주·원어팩이 아닙니다');
        var xrNames = Object.keys(byName).filter(function (n) { return /^xref\/\d+\.json$/.test(n); });
        var inNames = Object.keys(byName).filter(function (n) { return /^inter\/\d+\.json$/.test(n); });
        var koNames = Object.keys(byName).filter(function (n) { return /^lex\/ko-.+\.json$/.test(n); });
        var enNames = Object.keys(byName).filter(function (n) { return /^lex\/en-.+\.json$/.test(n); });
        var ixE = byName['lex/index.json'];
        var total = xrNames.length + inNames.length + koNames.length + enNames.length + (ixE ? 1 : 0);
        var done = 0;
        var tick = function (label) {
          done++;
          step(label || '저장 중…', done, total);
        };
        var useMem = FILE;

        if (useMem) {
          // PC(file://) — 이번 실행 동안만 메모리에 둡니다
          MEM.xr = {}; MEM.inter = {}; MEM.ko = {}; MEM.en = {};
          var chain = Promise.resolve();
          if (ixE) chain = chain.then(function () { return zipText(buf, ixE); }).then(function (ix) { MEM.index = ix; tick('사전 색인'); });
          xrNames.forEach(function (n) {
            chain = chain.then(function () {
              return zipText(buf, byName[n]).then(function (d) { MEM.xr[n.slice(5, 7)] = d; tick('관주'); });
            });
          });
          inNames.forEach(function (n) {
            chain = chain.then(function () {
              return zipText(buf, byName[n]).then(function (d) { MEM.inter[n.slice(6, 8)] = d; tick('원전분해'); });
            });
          });
          koNames.forEach(function (n) {
            chain = chain.then(function () {
              return zipText(buf, byName[n]).then(function (d) { Object.assign(MEM.ko, d); tick('원어사전(한글)'); });
            });
          });
          enNames.forEach(function (n) {
            chain = chain.then(function () {
              return zipText(buf, byName[n]).then(function (d) { Object.assign(MEM.en, d); tick('원어사전(영문)'); });
            });
          });
          return chain.then(function () {
            MEM.meta = { counts: man.counts || {}, built: man.built, packName: file.name, memory: true };
            S.meta = MEM.meta; S.ok = true; S.index = MEM.index; S.indexP = Promise.resolve(S.index);
            return S.meta;
          });
        }

        return dbClearAll().then(function () {
          var chain = Promise.resolve();
          if (ixE) {
            chain = chain.then(function () { return zipText(buf, ixE); })
              .then(function (ix) { return dbBulk(ST_IX, [['index', ix]]); })
              .then(function () { S.index = null; S.indexP = null; tick('사전 색인'); });
          }
          xrNames.forEach(function (n) {
            chain = chain.then(function () {
              return zipText(buf, byName[n]).then(function (d) {
                return dbBulk(ST_XR, [[n.slice(5, 7), d]]);
              }).then(function () { C.xr = {}; tick('관주'); });
            });
          });
          inNames.forEach(function (n) {
            chain = chain.then(function () {
              return zipText(buf, byName[n]).then(function (d) {
                return dbBulk(ST_IN, [[n.slice(6, 8), d]]);
              }).then(function () { C.inter = {}; tick('원전분해'); });
            });
          });
          var packBulk = function (names, store, label, cache) {
            names.forEach(function (n) {
              chain = chain.then(function () {
                return zipText(buf, byName[n]).then(function (d) {
                  var pairs = Object.keys(d).map(function (c) { return [c, d[c]]; });
                  // 큰 묶음은 나눠 넣습니다
                  var i = 0;
                  var run = function () {
                    if (i >= pairs.length) return Promise.resolve();
                    var part = pairs.slice(i, i + 500);
                    i += 500;
                    return dbBulk(store, part).then(run);
                  };
                  return run();
                }).then(function () { cache = {}; tick(label); });
              });
            });
            return cache;
          };
          packBulk(koNames, ST_KO, '원어사전(한글)', C.ko);
          packBulk(enNames, ST_EN, '원어사전(영문)', C.en);
          return chain.then(function () {
            var meta = { counts: man.counts || {}, built: man.built, packName: file.name,
                         loadedAt: Date.now() };
            return dbBulk(ST_MT, [['info', meta]]).then(function () {
              S.meta = meta; S.ok = true;
              C.ko = {}; C.en = {};
              return meta;
            });
          });
        });
      });
    }).then(function (meta) {
      S.loading = false;
      S.readyP = null;
      return ready().then(function () { return meta; });
    }).catch(function (err) {
      S.loading = false;
      throw err;
    });
  }

  function pickPack(done) {
    var inp = document.getElementById('stFile');
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file'; inp.id = 'stFile'; inp.style.display = 'none';
      document.body.appendChild(inp);
    }
    inp.value = '';
    /* 안드로이드 파일 선택기는 accept 에 MIME 을 걸면 .rhema 를 숨깁니다 — 걸지 않습니다 */
    inp.removeAttribute('accept');
    inp.onchange = function () {
      var f = inp.files && inp.files[0];
      if (!f) return;
      progress(true, '팩을 여는 중…', 0, 0);
      loadPack(f, function (label, d, t) { progress(true, label, d, t); })
        .then(function (meta) {
          progress(false);
          if (done) done(true, meta);
        })
        .catch(function (err) {
          progress(false);
          var msg = (err && err.message) || '팩을 불러오지 못했습니다';
          if (/quota|QuotaExceeded/i.test(msg)) msg = '저장 공간이 부족합니다. 다른 자료를 정리한 뒤 다시 시도해 주세요';
          if (done) done(false, { error: msg });
          else if (global.FLApp && FLApp.toast) FLApp.toast(msg);
        });
    };
    inp.click();
  }

  function clearPack() {
    return dbClearAll().then(function () {
      MEM.xr = {}; MEM.inter = {}; MEM.ko = {}; MEM.en = {};
      MEM.index = null; MEM.meta = null;
      C.xr = {}; C.inter = {}; C.ko = {}; C.en = {};
      S.ok = false; S.meta = null; S.index = null; S.indexP = null; S.readyP = null;
    });
  }

  /* ---------------- 부록의 원어사전 화면 ---------------- */
  var LEX = { q: '', rows: [], code: null, lang: 'ko', limit: 25 };
  var LAST = { code: null, ctx: null };

  function lexScreen(body, code) {
    if (!body) return;
    LEX.code = code || null;
    LEX.limit = 25;
    body.innerHTML =
      '<div class="lex-wrap">' +
        '<div class="lex-bar">' +
          '<input id="lexQ" type="search" placeholder="H7225 · 로고스 · 사랑 · 처음" autocomplete="off" spellcheck="false" aria-label="원어사전 검색">' +
          '<button id="lexGo" type="button">찾기</button>' +
        '</div>' +
        '<p class="lex-hint">번호(H7225) · 원어(<span dir="rtl">רֵאשִׁית</span>) · 음역(레쉬트, logos) · 한국어 뜻(처음)을 한 칸에서 찾습니다.</p>' +
        '<div id="lexList" class="lex-list"></div>' +
        '<div id="lexOne" class="lex-one" hidden></div>' +
      '</div>';
    var q = document.getElementById('lexQ');
    var go = document.getElementById('lexGo');
    if (go) go.onclick = function () { runLex(q ? q.value : ''); };
    if (q) {
      q.addEventListener('keydown', function (e) {
        if (e.key === 'Enter') { e.preventDefault(); q.blur(); runLex(q.value); }
      });
      setTimeout(function () { q.focus(); }, 220);
    }
    runLex(code || '');
  }

  function runLex(q) {
    var list = document.getElementById('lexList');
    var one = document.getElementById('lexOne');
    if (!list) return;
    LEX.q = q || '';
    if (one) { one.hidden = true; one.innerHTML = ''; }
    list.hidden = false;
    if (!LEX.q) {
      var rec = recent();
      if (!rec.length) {
        list.innerHTML = '<div class="empty">번호나 낱말을 넣어 찾아보세요.<br>예: H7225 · G3056 · 사랑 · 로고스</div>';
        return;
      }
      list.innerHTML = '<div class="lex-sec">최근 본 항목</div>' + rec.map(function (c) {
        var r = summaryOf(c) || [];
        return lexRow({ code: c, lemma: r[0] || '', trans: r[1] || '', mean: r[2] || '' });
      }).join('');
      bindLexRows(list);
      return;
    }
    list.innerHTML = '<div class="empty">찾는 중…</div>';
    search(LEX.q).then(function (rows) {
      LEX.rows = rows;
      if (!rows.length) {
        list.innerHTML = '<div class="empty">“' + esc(LEX.q) + '” — 찾지 못했습니다</div>';
        return;
      }
      list.innerHTML = '<div class="lex-sec">' + rows.length + '개' +
        (rows.length >= 120 ? ' (일부만)' : '') + '</div>' + rows.slice(0, LEX.limit).map(lexRow).join('') +
        (rows.length > LEX.limit ? '<button type="button" class="chipbtn lex-more" id="lexMore">더 보기</button>' : '');
      bindLexRows(list);
      var more = document.getElementById('lexMore');
      if (more) more.onclick = function () {
        LEX.limit += 40;
        runLex(LEX.q);
      };
    });
  }

  function lexRow(r) {
    return '<button type="button" class="lex-row" data-lexone="' + esc(r.code) + '">' +
      '<span class="lex-c">' + esc(r.code) + '</span>' +
      '<span class="lex-l">' + esc(r.lemma) + '</span>' +
      '<span class="lex-m"><b>' + esc(r.trans) + '</b>' + (r.mean ? ' · ' + esc(r.mean.slice(0, 60)) : '') + '</span>' +
      '</button>';
  }
  function bindLexRows(host) {
    host.querySelectorAll('[data-lexone]').forEach(function (b) {
      b.onclick = function () { lexOne(b.dataset.lexone); };
    });
  }

  function lexOne(code) {
    var list = document.getElementById('lexList');
    var one = document.getElementById('lexOne');
    if (!one) return;
    list.hidden = true;
    one.hidden = false;
    one.innerHTML = '<button type="button" class="chipbtn lex-back" id="lexBack">‹ 목록</button>' +
      '<div class="empty">불러오는 중…</div>';
    var back = document.getElementById('lexBack');
    if (back) back.onclick = function () {
      one.hidden = true; list.hidden = false;
      if (LEX.rows && LEX.rows.length) runLex(LEX.q);
      else runLex('');
    };
    pushRecent(code);
    cardHtml(code, null).then(function (html) {
      one.innerHTML = '<button type="button" class="chipbtn lex-back" id="lexBack">‹ 목록</button>' +
        '<div class="lex-card">' + html + '</div>';
      var b2 = document.getElementById('lexBack');
      if (b2) b2.onclick = function () {
        one.hidden = true; list.hidden = false;
        if (LEX.rows && LEX.rows.length) runLex(LEX.q); else runLex('');
      };
      bindCard(one, code, null);
    });
  }

  /* ---------------- 상태 줄 (설정) ---------------- */
  function statusText(meta) {
    var c = (meta && meta.counts) || {};
    if (!c.xref_refs) return '아직 불러오지 않았습니다';
    return '관주 ' + fmt(c.xref_refs) + '곳 · 원전분해 ' + fmt(c.inter_words) + '단어 · 원어사전 ' +
      fmt((c.lex_ko || 0)) + '항목' + (meta.memory ? ' (이번 실행만)' : '');
  }
  function fmt(n) { return (n || 0).toLocaleString(); }

  /* 카드에서 바로 팩을 불러올 수 있게 (PC 처럼 사전이 아직 없는 때) */
  document.addEventListener('click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-strongpick]') : null;
    if (!b) return;
    e.preventDefault();
    pickPack(function (ok, meta) {
      var msg = ok ? '관주·원어팩을 불러왔습니다' : ((meta && meta.error) || '팩을 불러오지 못했습니다');
      if (global.FLApp && FLApp.toast) FLApp.toast(msg);
      if (ok && LAST.code) openCard(LAST.code, LAST.ctx);
    });
  });

  global.FLStrong = {
    ready: ready, state: state, index: index,
    xref: xref, inter: inter, lexEntry: lexEntry,
    strip: strip, labelOf: labelOf,
    openCard: openCard, cardHtml: cardHtml, articleHtml: articleHtml, bindCard: bindCard,
    open: function (code, ctx) { openCard(code, ctx); },
    search: search,
    pickPack: pickPack, loadPack: loadPack, clearPack: clearPack,
    lexScreen: lexScreen, lexOne: lexOne,
    statusText: statusText,
    cleanBody: cleanBody, summaryOf: summaryOf
  };
})(window);
