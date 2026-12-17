/* =========================================================
   appendix.js — 레마 바이블 부록 (탭에 보이는 차례)
     · 🎵 새찬송가 (가사 · 악보 · 팩 불러오기)
     · 📖 교독문 1~137편 (검색 · 번호 점프 · 인도자/회중 구분)
     · 📜 주기도문 · 사도신경 · 십계명 (신판/옛판)
     · 🙏 대표기도 길잡이 (15개 모범 · 단계별/한 번에 쓰기 · 완성본 · 강단 모드 · 기기 보관함)
   · 데이터: data/appendix/*.json  (PC 단일 HTML 에서는 window.__APPENDIX_DATA__ 로 들어옵니다)
   · 화면은 앱 위에 덮는 전체 화면(.apx)으로 열리고, 색은 앱의 테마 토큰을 그대로 씁니다.
   ========================================================= */
(function () {
  'use strict';

  var LS_P = 'fl.prayer.v1';     // 대표기도 보관함 (기기)
  var LS_RD = 'fl.rd.v1';        // 교독문 글자 크기 등
  var LS_CR = 'fl.creed.v1';     // 주기도문·사도신경 마지막 선택
  var CHARS_PER_MIN = 300;       // 대표기도 낭독 속도(공백 포함) 대략값

  var DATA = null;               // {prayer, creeds, readings}
  var loadPromise = null;

  var S = {
    kind: '',                    // 'prayer' | 'creed' | 'reading'
    stack: [],                   // [{render, title, sub, acts}]
    prayer: { model: 'sunday' },
    rd: { q: '', cat: 'all', fs: 17 },
    cr: { item: 'lord', ver: {} }
  };

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }

  /* ---------------- 데이터 ---------------- */
  function load() {
    if (DATA) return Promise.resolve(DATA);
    if (loadPromise) return loadPromise;
    if (window.__APPENDIX_DATA__) { DATA = window.__APPENDIX_DATA__; return Promise.resolve(DATA); }
    var base = 'data/appendix/';
    loadPromise = Promise.all([
      fetch(base + 'prayer-guide.json').then(function (r) { return r.json(); }),
      fetch(base + 'creeds.json').then(function (r) { return r.json(); }),
      fetch(base + 'responsive-readings.json').then(function (r) { return r.json(); })
    ]).then(function (a) {
      DATA = { prayer: a[0], creeds: a[1], readings: a[2] };
      return DATA;
    });
    return loadPromise;
  }

  /* ---------------- 덮는 화면 ---------------- */
  function build() {
    if ($('#apx')) return;
    var wrap = document.createElement('div');
    wrap.className = 'apx';
    wrap.id = 'apx';
    wrap.hidden = true;
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.innerHTML =
      '<header class="apx-head">' +
        '<button class="apx-back" id="apxBack" type="button" aria-label="뒤로">‹</button>' +
        '<div class="apx-titles"><div class="apx-eyebrow" id="apxEyebrow">APPENDIX</div>' +
        '<div class="apx-title" id="apxTitle">부록</div></div>' +
        '<div class="apx-acts" id="apxActs"></div>' +
      '</header>' +
      '<div class="apx-body" id="apxBody"></div>';
    document.body.appendChild(wrap);

    var pod = document.createElement('div');
    pod.className = 'apx-podium';
    pod.id = 'apxPodium';
    pod.innerHTML =
      '<header class="apx-head">' +
        '<button class="apx-back" id="pdBack" type="button" aria-label="뒤로">‹</button>' +
        '<div class="apx-titles"><div class="apx-eyebrow">PODIUM</div>' +
        '<div class="apx-title" id="pdTitle">강단 모드</div></div>' +
        '<div class="apx-acts">' +
          '<button class="apx-ibtn" id="pdDown" type="button" aria-label="글자 작게">A−</button>' +
          '<button class="apx-ibtn" id="pdUp" type="button" aria-label="글자 크게">A+</button>' +
        '</div>' +
      '</header>' +
      '<div class="pbody" id="pdBody"></div>';
    document.body.appendChild(pod);

    $('#apxBack', wrap).onclick = back;
    $('#pdBack', pod).onclick = closePodium;
    $('#pdUp', pod).onclick = function () { setPodiumFs(podiumFs() + 2); };
    $('#pdDown', pod).onclick = function () { setPodiumFs(podiumFs() - 2); };
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if ($('#apxPodium').classList.contains('on')) closePodium();
        else if ($('#apx').classList.contains('on')) back();
      }
    });
  }

  /* 브라우저 뒤로가기와 엮는 것은 http(s)에서만.
     PC 단일 HTML(file://)에서는 기록을 건드리지 않습니다 — 닫을 때 화면이 튀지 않게. */
  var APX_HIST = (typeof location !== 'undefined' && /^https?:$/.test(location.protocol));

  function show() {
    build();
    var el = $('#apx');
    el.hidden = false;
    requestAnimationFrame(function () { el.classList.add('on'); });
    if (APX_HIST) {
      try { history.pushState({ apx: 1 }, ''); } catch (e) {}
      window.addEventListener('popstate', onPop);
    }
  }

  /* 기기 뒤로가기: 한 단계씩 물러나고, 첫 화면에서는 닫습니다 */
  function onPop() {
    var el = $('#apx');
    if (!el || !el.classList.contains('on')) return;
    if ($('#apxPodium') && $('#apxPodium').classList.contains('on')) {
      closePodium();
      try { history.pushState({ apx: 1 }, ''); } catch (e) {}
      return;
    }
    if (S.stack.length > 1) {
      S.stack.pop(); paint();
      try { history.pushState({ apx: 1 }, ''); } catch (e) {}
      return;
    }
    /* v1.11.40 — 첫 화면에서도 «닫기(✕)»가 아니라 «한 단계 뒤로»입니다.
       부록·찬송가를 열어 준 메뉴(목차·부록 목록)가 뒤에 남아 있으면 그 화면으로 돌아가고,
       그 기록도 한 칸 다시 세워 다음 뒤로가기가 메뉴를 닫게 합니다. */
    close(true);
    if (document.querySelector('.sheet.on')) {
      try { history.pushState({ fl: 'sheet' }, ''); } catch (e) {}
    }
  }

  function close(fromPop) {
    var el = $('#apx');
    if (!el) return;
    hyRevoke();
    hyAudioStop();
    el.classList.remove('on');
    setTimeout(function () { if (!el.classList.contains('on')) el.hidden = true; }, 220);
    var had = S.stack.length;
    S.stack = [];
    window.removeEventListener('popstate', onPop);
    if (APX_HIST && !fromPop && had) { try { history.back(); } catch (e) {} }
  }

  function paint() {
    hyRevoke();                       /* 곡을 옮기거나 화면을 닫을 때 이전 악보 Blob URL 을 놓아 줍니다 */
    hyAudioStop();                    /* 이전 장의 음원도 멈추고 주소를 놓아 줍니다 */
    var v = S.stack[S.stack.length - 1];
    if (!v) return;
    $('#apxEyebrow').textContent = v.sub || 'APPENDIX';
    $('#apxTitle').textContent = v.title || '부록';
    var bk = $('#apxBack');
    /* v1.11.40 — 찬송가·교독문 어느 화면에서든 «종료(✕)» 대신 «‹ 뒤로» — 누르면
       바로 성경 본문으로 튕기지 않고 한 단계(개별 곡 → 목록 → 부록 메뉴) 물러납니다. */
    bk.textContent = '‹';
    bk.setAttribute('aria-label', '뒤로');
    bk.style.visibility = 'visible';
    var acts = $('#apxActs');
    acts.innerHTML = v.acts || '';
    $('#apxBody').className = 'apx-body narrow';
    $('#apxBody').innerHTML = '';
    $('#apxBody').scrollTop = 0;
    v.render($('#apxBody'));
    if (v.bind) v.bind($('#apxBody'));
  }

  function push(v) { S.stack.push(v); paint(); }
  function replace(v) { S.stack.pop(); S.stack.push(v); paint(); }
  function back() {
    if (S.stack.length > 1) { S.stack.pop(); paint(); }
    else close();
  }

  /* ---------------- 공통 도우미 ---------------- */
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(t).then(function () { toast('복사했습니다'); },
        function () { fallbackCopy(t); });
    }
    fallbackCopy(t);
  }
  function fallbackCopy(t) {
    var ta = document.createElement('textarea');
    ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); toast('복사했습니다'); }
    catch (e) { toast('복사하지 못했습니다'); }
    document.body.removeChild(ta);
  }
  var toastTimer;
  function toast(msg) {
    var t = $('#toast');
    if (!t) return;
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('on'); }, 2200);
  }
  function fmtTime(chars) {
    var sec = Math.round((chars / CHARS_PER_MIN) * 60);
    if (sec < 60) return sec + '초';
    var m = Math.floor(sec / 60), s = sec % 60;
    return s ? m + '분 ' + s + '초' : m + '분';
  }
  function today() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  /* ---------------- 강단 모드 ---------------- */
  function podiumFs() { var v = lsGet('fl.podium.v1'); return (v && v.fs) || 26; }
  function setPodiumFs(n) {
    n = Math.max(16, Math.min(48, n));
    lsSet('fl.podium.v1', { fs: n });
    var b = $('#pdBody');
    if (b) b.style.setProperty('--pd-fs', n + 'px');
  }
  function openPodium(title, paras) {
    build();
    $('#pdTitle').textContent = title || '강단 모드';
    $('#pdBody').innerHTML = paras.map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
    setPodiumFs(podiumFs());
    $('#apxPodium').classList.add('on');
  }
  function closePodium() { var p = $('#apxPodium'); if (p) p.classList.remove('on'); }

  /* =========================================================
     1) 목차 시트의 '부록' 탭
     ========================================================= */
  function panelHtml() {
    return '' +
      '<div class="apx-lead">예배와 기도에 쓰는 자료를 모았습니다. 인터넷 없이도 열리고, 기도 보관함은 이 기기에만 저장됩니다.</div>' +
      '<button class="apx-entry" data-apx="hymn" type="button">' +
        '<span class="ico">🎵</span><span class="tx"><span class="t">새찬송가</span>' +
        '<span class="d" id="apxHySub">가사·악보 파일 불러오기</span></span>' +
        '<span class="go">›</span></button>' +
      '<button class="apx-entry" data-apx="reading" type="button">' +
        '<span class="ico">📖</span><span class="tx"><span class="t">교독문</span>' +
        '<span class="d">21세기 찬송가 교독문 1~137편 · 검색 · 인도자/회중 구분</span></span>' +
        '<span class="go">›</span></button>' +
      '<button class="apx-entry" data-apx="creed" type="button">' +
        '<span class="ico">📜</span><span class="tx"><span class="t">주기도문 · 사도신경 · 십계명</span>' +
        '<span class="d">신판(개정 예배문)과 옛판(전통)을 눌러 바꿔 봅니다</span></span>' +
        '<span class="go">›</span></button>' +
      '<button class="apx-entry" data-apx="prayer" type="button">' +
        '<span class="ico">🙏</span><span class="tx"><span class="t">대표기도 길잡기</span>' +
        '<span class="d">' + ((DATA && DATA.prayer && DATA.prayer.models) ? DATA.prayer.models.length : 15) + '개 모범 · 단계별로 쓰기 · 완성본 · 예상 낭독 시간 · 강단 모드</span></span>' +
        '<span class="go">›</span></button>' +
      '<button class="apx-entry" data-apx="lex" type="button">' +
        '<span class="ico">🔤</span><span class="tx"><span class="t">원어사전 (히브리어·헬라어)</span>' +
        '<span class="d" id="apxLexSub">번호·원어·음역·한국어 뜻 검색 · 한글/영문</span></span>' +
        '<span class="go">›</span></button>';
  }
  function mount(el) {
    if (!el) { var p = $('#appendixPanel'); if (!p) return; el = p; }
    el.innerHTML = panelHtml();
    el.style.display = 'block';
    $$('[data-apx]', el).forEach(function (b) {
      b.onclick = function () { open(b.dataset.apx); };
    });
    updPanelSub();
  }

  function open(kind, arg) {
    build();
    show();
    S.stack = [];
    $('#apxBody').innerHTML = '<div class="apx-empty">불러오는 중…</div>';
    if (kind === 'hymn') { openHymn(); return; }
    if (kind === 'lex') { openLex(arg); return; }
    load().then(function () {
      if (kind === 'prayer') openPrayer();
      else if (kind === 'creed') openCreed();
      else openReading();
    }).catch(function () {
      $('#apxBody').innerHTML = '<div class="apx-empty">부록 자료를 불러오지 못했습니다.<br>인터넷 연결을 확인한 뒤 다시 열어 주세요.</div>';
    });
  }

  /* =========================================================
     1-2) 🔤 원어사전 (관주·원어팩의 사전)
     ========================================================= */
  function openLex(code) {
    push({
      title: '원어사전', sub: 'HEBREW · GREEK',
      render: function (body) {
        if (!window.FLStrong) {
          body.innerHTML = '<div class="apx-empty">원어사전 모듈을 불러오지 못했습니다.</div>';
          return;
        }
        FLStrong.ready().then(function (st) {
          if (!st.ok || !(st.meta && st.meta.counts && st.meta.counts.lex_ko)) {
            body.innerHTML = '<div class="apx-lead">원어사전·관주 자료는 저작권이 있어 앱에 들어 있지 않습니다. 팩 파일 하나를 한 번 불러오면 이 기기에만 저장되고, 번호·원어·음역·한국어 뜻으로 찾아볼 수 있습니다.</div>' +
              '<button class="hy-load" id="lexLoad" type="button">🔗 관주·원어팩(.rhema) 불러오기</button>' +
              '<p class="apx-note">설정 화면의 <b>🔗 관주·원어팩</b>에서도 같은 팩을 불러올 수 있습니다.</p>';
            $('#lexLoad', body).onclick = function () {
              FLStrong.pickPack(function (ok, meta) {
                if (ok) { toast('관주·원어팩을 불러왔습니다'); openLex(code); }
                else toast((meta && meta.error) || '팩을 불러오지 못했습니다');
              });
            };
            return;
          }
          FLStrong.lexScreen(body, code);
        });
      }
    });
  }

  /* =========================================================
     2) 대표기도 길잡이
     ========================================================= */
  function pState() {
    var st = lsGet(LS_P);
    if (!st || typeof st !== 'object') st = {};
    if (!st.drafts) st.drafts = {};
    return st;
  }
  function pDraft(mid) {
    var st = pState();
    if (!st.drafts[mid]) st.drafts[mid] = { texts: {}, full: '', mode: '', date: today() };
    var d = st.drafts[mid];
    if (!d.texts) d.texts = {};
    return { st: st, d: d };
  }
  function pSave(st) { lsSet(LS_P, st); }
  function pModel(id) {
    return (DATA.prayer.models || []).filter(function (m) { return m.id === id; })[0] || DATA.prayer.models[0];
  }
  function pFilled(m, d) {
    return m.sections.filter(function (s) { return (d.texts[s.id] || '').trim(); });
  }
  function pParas(m, d) {
    if (d.mode === 'full') return (d.full || '').split(/\n\s*\n/).map(function (t) { return t.trim(); }).filter(Boolean);
    return pFilled(m, d).map(function (s) { return { lb: s.title, t: (d.texts[s.id] || '').trim() }; });
  }
  function pPlain(m, d, withLabels) {
    var ps = pParas(m, d);
    return ps.map(function (p) { return typeof p === 'string' ? p : (withLabels ? '[' + p.lb + ']\n' + p.t : p.t); }).join('\n\n');
  }
  function pChars(m, d) {
    var ps = pParas(m, d);
    return ps.reduce(function (a, p) { return a + (typeof p === 'string' ? p.length : p.t.length) + 1; }, 0);
  }

  function openPrayer() {
    push({
      title: '대표기도 길잡이', sub: 'PRAYER GUIDE',
      acts: '<button class="apx-ibtn" id="prVault" type="button">보관함</button>',
      render: prayerHome
    });
    var b = $('#prVault');
    if (b) b.onclick = openVault;
  }

  /* ---- 기기 보관함 (모범별로 저장된 기도) ---- */
  function openVault() {
    push({
      title: '보관함', sub: 'SAVED ON THIS DEVICE',
      render: function (body) {
        var st = pState();
        var rows = DATA.prayer.models.filter(function (m) {
          var d = st.drafts[m.id];
          return d && (pFilled(m, d).length || (d.full || '').trim());
        });
        if (!rows.length) {
          body.innerHTML = '<div class="apx-lead">아직 저장된 기도가 없습니다. 기도 모범을 골라 쓰면 이 기기에 저절로 저장됩니다.</div>';
          return;
        }
        body.innerHTML = '<div class="apx-lead">이 기기에만 저장된 기도입니다. 누르면 이어서 씁니다.</div>' +
          rows.map(function (m) {
            var d = st.drafts[m.id];
            var n = pFilled(m, d).length;
            var info = (d.mode === 'full' ? '한 번에 쓰기' : n + ' / ' + m.sections.length + '단계') +
              (d.date ? ' · ' + d.date : '') + ' · ' + pChars(m, d).toLocaleString() + '자';
            return '<div class="pr-model" style="cursor:default">' +
              '<span class="bd"><button type="button" data-open="' + esc(m.id) + '" style="text-align:left;background:none;border:0;padding:0;width:100%">' +
              '<span class="t" style="display:block;font-family:var(--fam);font-size:14px;color:var(--text-strong)">' + esc(m.name) + '</span>' +
              '<span class="d" style="display:block;font-family:var(--ui);font-size:10.5px;color:var(--ink-faint);margin-top:4px">' + esc(info) + '</span></button></span>' +
              '<button type="button" class="apx-btn" data-del="' + esc(m.id) + '" style="flex:0 0 auto">지우기</button></div>';
          }).join('');
        $$('[data-open]', body).forEach(function (b) {
          b.onclick = function () { openModel(b.dataset.open); };
        });
        $$('[data-del]', body).forEach(function (b) {
          b.onclick = function () {
            var st2 = pState();
            delete st2.drafts[b.dataset.del];
            pSave(st2); toast('지웠습니다');
            openVaultReplace();
          };
        });
      }
    });
  }
  function openVaultReplace() { S.stack.pop(); openVault(); }

  function prayerHome(body) {
    var P = DATA.prayer;
    var st = pState();
    var html = '<div class="apx-lead">' + esc(P.models.length) + '개의 기도 모범을 따라 한 걸음씩 써 봅니다. 쓰던 글은 모범마다 따로 이 기기에 저장됩니다.</div>';
    html += '<div class="apx-seg" id="prSeg">' +
      '<button data-tab="model" class="on">기도 모범</button>' +
      '<button data-tab="sample">완성본</button>' +
      '<button data-tab="phr">표현·원칙</button></div>';
    html += '<div id="prPane" style="margin-top:14px"></div>';
    body.innerHTML = html;

    function pane(tab) {
      var host = $('#prPane', body);
      if (tab === 'sample') { host.innerHTML = sampleListHtml(); bindSamples(host); return; }
      if (tab === 'phr') { host.innerHTML = phraseHtml(); bindPhrases(host); return; }
      host.innerHTML = modelListHtml(st);
      $$('.pr-model', host).forEach(function (b) {
        b.onclick = function () { openModel(b.dataset.model); };
      });
    }
    $$('#prSeg button', body).forEach(function (b) {
      b.onclick = function () {
        $$('#prSeg button', body).forEach(function (x) { x.classList.toggle('on', x === b); });
        pane(b.dataset.tab);
      };
    });
    pane('model');
  }

  function modelListHtml(st) {
    var P = DATA.prayer;
    var groups = P.groups || [{ id: 'basic', name: '기본' }];
    var out = '';
    groups.forEach(function (g) {
      var ms = P.models.filter(function (m) { return (m.group || 'basic') === g.id; });
      if (!ms.length) return;
      out += '<div class="apx-h">' + esc(g.name) + ' <span class="n">' + ms.length + '</span></div>';
      ms.forEach(function (m) {
        var d = st.drafts[m.id];
        var badge = (m.badge || '') + (m.minutes ? ' · 약 ' + m.minutes + '분' : '');
        var draftNote = '';
        if (d) {
          var n = pFilled(m, d).length;
          if (n) draftNote = '<div class="draft">작성 중 · ' + n + ' / ' + m.sections.length + '단계</div>';
          else if ((d.full || '').trim()) draftNote = '<div class="draft">작성 중 · 한 번에 쓰기</div>';
        }
        out += '<button class="pr-model" data-model="' + esc(m.id) + '" type="button">' +
          '<span class="bd"><span class="t">' + esc(m.name) + '</span>' +
          '<span class="d">' + esc(m.minutes ? '약 ' + m.minutes + '분 · ' + m.sections.length + '단계' : '') + '</span>' +
          draftNote + '</span>' +
          '<span class="bg">' + esc(m.badge || '') + '</span></button>';
      });
    });
    return out;
  }

  function openModel(id) {
    S.prayer.model = id;
    var m = pModel(id);
    push({
      title: m.name, sub: (m.badge || '기도 모범'),
      render: function (body) { modelBody(body, m); }
    });
  }

  function modelBody(body, m) {
    var ref = pDraft(m.id), d = ref.d;
    var mode = d.mode || 'steps';
    var html = '<div class="pr-top"><span class="bg" style="font-family:var(--ui);font-size:9.5px;color:var(--accent);background:var(--accent-bg);border:1px solid var(--accent-line);border-radius:999px;padding:3px 8px">' +
      esc((m.badge || '') + ' · 약 ' + (m.minutes || 3) + '분 · ' + m.sections.length + '단계') + '</span></div>';
    html += '<p class="pr-desc">' + esc(m.desc || '') + '</p>';
    html += '<div class="pr-switch"><div class="apx-seg" id="prMode">' +
      '<button data-mode="steps" class="' + (mode === 'steps' ? 'on' : '') + '">단계별로 쓰기</button>' +
      '<button data-mode="full" class="' + (mode === 'full' ? 'on' : '') + '">한 번에 쓰기</button></div></div>';

    if (mode === 'full') {
      html += '<div class="pr-full"><textarea id="prFull" placeholder="기도문을 문단으로 나누어 적어 보세요. 빈 줄로 문단을 구분합니다.">' + esc(d.full || '') + '</textarea></div>';
    } else {
      m.sections.forEach(function (s, i) {
        html += '<section class="pr-step" data-sec="' + esc(s.id) + '">' +
          '<div class="hd"><span class="n">' + String(i + 1).padStart(2, '0') + '</span>' +
          '<span class="ti">' + esc(s.title) + '</span></div>' +
          (s.sub ? '<p class="sb">' + esc(s.sub) + '</p>' : '') +
          (s.guide ? '<p class="gd">' + esc(s.guide) + '</p>' : '') +
          (s.verse ? '<p class="vs">' + esc(s.verse) + '</p>' : '') +
          (s.tips && s.tips.length ? '<div class="tipsh">작성 팁</div><ul class="tips">' +
            s.tips.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ul>' : '') +
          (s.examples && s.examples.length ? '<div class="pr-ex">' + s.examples.map(function (ex, k) {
            return '<button type="button" data-ex="' + esc(s.id) + '" data-k="' + k + '"><span class="pl">예시 ' + (k + 1) + '</span>' + esc(ex) + '</button>';
          }).join('') + '</div>' : '') +
          '<textarea data-ta="' + esc(s.id) + '" placeholder="여기에 기도를 적어 보세요">' + esc(d.texts[s.id] || '') + '</textarea>' +
          '</section>';
      });
    }
    html += '<div class="pr-bar">' +
      '<div class="pr-stat" id="prStat"></div>' +
      '<div class="acts">' +
        '<button class="apx-btn" id="prCopy" type="button">복사</button>' +
        '<button class="apx-btn" id="prSampleBtn" type="button">완성본</button>' +
        '<button class="apx-btn primary" id="prPodium2" type="button">강단 모드</button>' +
      '</div></div>';
    html += '<p class="apx-note">쓰는 대로 이 기기에 저장됩니다. 다른 기기로 옮기려면 복사해서 붙여 넣으세요.</p>';
    body.innerHTML = html;

    function stat() {
      var chars = pChars(m, d);
      var ps = pParas(m, d);
      var over = chars > (m.minutes || 3) * CHARS_PER_MIN * 1.25;
      var el = $('#prStat', body);
      if (!el) return;
      var steps = mode === 'full'
        ? '문단 <b>' + ps.length + '</b>'
        : '<b>' + pFilled(m, d).length + '</b> / ' + m.sections.length + ' 단계';
      el.innerHTML = steps + ' · <b>' + chars.toLocaleString() + '</b>자<br>예상 낭독 <b class="' + (over ? 'over' : '') + '">' +
        fmtTime(chars) + '</b> <span>(권장 ' + (m.minutes || 3) + '분 내외' + (over ? ' · 조금 깁니다' : '') + ')</span>';
    }

    $$('#prMode button', body).forEach(function (b) {
      b.onclick = function () {
        d.mode = b.dataset.mode; pSave(ref.st);
        $$('#prMode button', body).forEach(function (x) { x.classList.toggle('on', x === b); });
        modelBody(body, m);
      };
    });

    if (mode === 'full') {
      var ta = $('#prFull', body);
      ta.oninput = function () { d.full = ta.value; pSave(ref.st); stat(); };
    } else {
      $$('textarea[data-ta]', body).forEach(function (ta) {
        ta.oninput = function () { d.texts[ta.dataset.ta] = ta.value; pSave(ref.st); stat(); };
      });
      $$('.pr-ex button', body).forEach(function (b) {
        b.onclick = function () {
          var sid = b.dataset.ex;
          var sec = m.sections.filter(function (s) { return s.id === sid; })[0];
          var ex = sec.examples[+b.dataset.k];
          var area = $('textarea[data-ta="' + sid + '"]', body);
          if (!area) return;
          area.value = (area.value.trim() ? area.value.replace(/\s+$/, '') + ' ' : '') + ex;
          d.texts[sid] = area.value; pSave(ref.st); stat();
          area.focus();
          area.selectionStart = area.selectionEnd = area.value.length;
        };
      });
    }
    stat();

    $('#prCopy', body).onclick = function () {
      var t = pPlain(m, d);
      if (!t.trim()) return toast('아직 적은 내용이 없습니다');
      copyText(t);
    };
    var openSamples = function () {
      push({
        title: '완성본', sub: 'SAMPLE PRAYERS',
        render: function (b) {
          b.innerHTML = '<div class="apx-lead">완성된 기도문입니다. 눌러서 읽고, 이 모범의 작성칸으로 그대로 가져올 수 있습니다.</div>' + sampleListHtml(m.id);
          bindSamples(b, m.id);
        }
      });
    };
    if ($('#prSampleBtn', body)) $('#prSampleBtn', body).onclick = openSamples;
    var pod = function () {
      var ps = pParas(m, d).map(function (p) { return typeof p === 'string' ? p : p.t; });
      if (!ps.length) return toast('먼저 기도를 적어 주세요');
      openPodium(m.name, ps);
    };
    if ($('#prPodium2', body)) $('#prPodium2', body).onclick = pod;
  }

  /* ---- 완성본 ---- */
  function sampleListHtml(onlyModel) {
    var P = DATA.prayer;
    var list = P.samples.filter(function (s) { return !onlyModel || s.model === onlyModel; });
    if (!list.length) return '<div class="apx-empty">완성본이 없습니다</div>';
    var cats = P.sampleCats || [{ id: 'all', name: '전체' }];
    var groups = {};
    list.forEach(function (s) { (groups[s.cat] = groups[s.cat] || []).push(s); });
    var out = '';
    cats.forEach(function (c) {
      if (c.id === 'all' || !groups[c.id]) return;
      out += '<div class="apx-h">' + esc(c.name) + ' <span class="n">' + groups[c.id].length + '</span></div>';
      groups[c.id].forEach(function (s) {
        out += '<button class="pr-sample" data-sample="' + esc(s.id) + '" type="button">' +
          '<div class="t">' + esc(s.title) + '</div><div class="n">' + esc(s.note || '') + '</div></button>';
      });
    });
    return out;
  }
  function bindSamples(host) {
    $$('[data-sample]', host).forEach(function (b) {
      b.onclick = function () { openSample(b.dataset.sample); };
    });
  }
  function pSample(id) {
    return DATA.prayer.samples.filter(function (s) { return s.id === id; })[0];
  }
  function openSample(id) {
    var s = pSample(id);
    if (!s) return;
    var m = pModel(s.model);
    var paras = [];
    m.sections.forEach(function (sec) {
      var t = (s.texts && s.texts[sec.id] || '').trim();
      if (!t) return;
      /* 빈 줄/줄바꿈으로 나뉜 문단을 그대로 살려(임종기도처럼 한 절에 여러 문단이 있는 완성본) */
      t.split(/\n+/).map(function (x) { return x.trim(); }).filter(Boolean).forEach(function (x, i) {
        paras.push({ lb: i === 0 ? sec.title : '', t: x });
      });
    });
    push({
      title: s.title, sub: '완성본',
      render: function (body) {
        body.innerHTML =
          '<div class="apx-lead">' + esc((s.note || '') + ' · ' + m.name) + '</div>' +
          paras.map(function (p) {
            return '<p class="pr-para">' + (p.lb ? '<span class="lb">' + esc(p.lb) + '</span>' : '') + esc(p.t) + '</p>';
          }).join('') +
          '<div class="apx-row" style="margin-top:18px">' +
            '<button class="apx-btn" id="spCopy" type="button">복사</button>' +
            '<button class="apx-btn" id="spPod" type="button">강단 모드</button>' +
            '<button class="apx-btn primary" id="spUse" type="button">이 기도문으로 채우기</button>' +
          '</div>' +
          '<p class="apx-note">‘이 기도문으로 채우기’를 누르면 ' + esc(m.name) + ' 작성칸에 그대로 들어갑니다. 지금 쓰던 내용은 덮어씁니다.</p>';
        $('#spCopy', body).onclick = function () {
          copyText(paras.map(function (p) { return p.t; }).join('\n\n'));
        };
        $('#spPod', body).onclick = function () {
          openPodium(s.title, paras.map(function (p) { return p.t; }));
        };
        $('#spUse', body).onclick = function () {
          var ref = pDraft(m.id);
          ref.d.mode = 'steps'; ref.d.date = today();
          m.sections.forEach(function (sec) { ref.d.texts[sec.id] = (s.texts && s.texts[sec.id] || '').trim(); });
          pSave(ref.st);
          toast('작성칸에 채웠습니다');
          var mv = { title: m.name, sub: (m.badge || '기도 모범'),
            render: function (b) { modelBody(b, m); } };
          if (S.stack.length > 1 && S.stack[S.stack.length - 2] &&
              S.stack[S.stack.length - 2].title === m.name) replace(mv);
          else push(mv);
        };
      }
    });
  }

  /* ---- 표현·원칙 ---- */
  function phraseHtml() {
    var P = DATA.prayer;
    var out = '<div class="apx-h">대표기도의 원칙</div><ul class="pr-list">';
    (P.principles || []).forEach(function (p) {
      out += '<li><b>' + esc(p.t) + '</b> — ' + esc(p.d) + '</li>';
    });
    out += '</ul>';
    out += '<div class="apx-h">이어 쓰는 말</div>';
    (P.phrases || []).forEach(function (g) {
      out += '<div class="apx-h" style="margin-top:14px;color:var(--ink-faint)">' + esc(g.cat) + '</div><div class="pr-ph">' +
        g.items.map(function (t) { return '<button type="button" data-ph="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>';
    });
    out += '<div class="apx-h">문장 다듬기</div><ul class="pr-list">';
    (P.styles || []).forEach(function (t) { out += '<li>' + esc(t) + '</li>'; });
    out += '</ul><p class="apx-note">표현을 누르면 복사됩니다. 작성칸에 붙여 넣어 쓰세요.</p>';
    return out;
  }
  function bindPhrases(host) {
    $$('[data-ph]', host).forEach(function (b) {
      b.onclick = function () { copyText(b.dataset.ph); };
    });
  }

  /* =========================================================
     3) 주기도문 · 사도신경 · 십계명
     ========================================================= */
  function openCreed() {
    var last = lsGet(LS_CR) || {};
    S.cr.item = last.item || 'lord';
    S.cr.ver = last.ver || {};
    push({ title: '주기도문 · 사도신경 · 십계명', sub: 'CREEDS', render: creedBody });
  }

  function creedBody(body) {
    var C = DATA.creeds;
    var items = C.items;
    var item = items.filter(function (x) { return x.id === S.cr.item; })[0] || items[0];
    var verId = S.cr.ver[item.id] || (item.versions[0] && item.versions[0].id);
    var ver = item.versions.filter(function (v) { return v.id === verId; })[0] || item.versions[0];

    var html = '<div class="apx-seg" id="crTabs">' + items.map(function (x) {
      return '<button data-item="' + esc(x.id) + '" class="' + (x.id === item.id ? 'on' : '') + '">' + esc(x.name) + '</button>';
    }).join('') + '</div>';

    html += '<div class="cr-ver" id="crVers" style="margin-top:12px">' + item.versions.map(function (v) {
      return '<button class="apx-chip ' + (v.id === ver.id ? 'on' : '') + '" data-ver="' + esc(v.id) + '">' +
        esc(v.label) + '<span style="color:var(--ink-faint);font-size:10px"> · ' + esc(v.kind || '') + '</span></button>';
    }).join('') + '</div>';

    html += '<div class="cr-head"><span>' + esc(item.ref || item.sub || '') + '</span>' +
      '<button class="apx-ibtn" id="crCopy" type="button">복사</button></div>';
    html += '<div class="cr-text" id="crText">' + creedVersionHtml(ver) + '</div>';
    if (item.note) html += '<p class="apx-note">' + esc(item.note) + '</p>';
    body.innerHTML = html;

    $$('#crTabs button', body).forEach(function (b) {
      b.onclick = function () { S.cr.item = b.dataset.item; saveCreed(); creedBody(body); };
    });
    $$('#crVers button', body).forEach(function (b) {
      b.onclick = function () { S.cr.ver[item.id] = b.dataset.ver; saveCreed(); creedBody(body); };
    });
    $('#crCopy', body).onclick = function () {
      copyText(($('#crText', body).innerText || '').trim());
    };
  }
  function saveCreed() { lsSet(LS_CR, { item: S.cr.item, ver: S.cr.ver }); }

  function creedVersionHtml(v) {
    if (v.entries) {
      var out = '';
      if (v.preface) out += '<div class="cr-preface">' + esc(v.preface) + '</div>';
      out += v.entries.map(function (e) {
        return '<div class="cr-item"><div class="no">' + esc(e.no) + '</div><div class="bd">' +
          '<div class="sh">' + esc(e.short) + '</div><div class="tx">' + esc(e.text) + '</div></div></div>';
      }).join('');
      if (v.summary) {
        out += '<div class="cr-sum"><div class="h">예수님이 주신 큰 계명 · ' + esc(v.summary.ref) + '</div>' +
          v.summary.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>';
      }
      return out;
    }
    return (v.paras || []).map(function (p) { return '<p>' + esc(p) + '</p>'; }).join('');
  }

  /* =========================================================
     4) 교독문
     ========================================================= */
  function rdState() {
    var st = lsGet(LS_RD);
    if (!st) st = {};
    return st;
  }
  function openReading() {
    var st = rdState();
    S.rd.fs = st.fs || 17;
    S.rd.q = ''; S.rd.cat = 'all';
    push({ title: '교독문', sub: 'RESPONSIVE READINGS', render: readingList });
  }

  function readingList(body) {
    var R = DATA.readings;
    var cats = ['all', '시편', '성경', '예식', '주일·기념일', '절기'];
    var counts = { all: R.readings.length };
    cats.forEach(function (c) { if (c !== 'all') counts[c] = 0; });
    R.readings.forEach(function (r) { if (counts[r.cat] != null) counts[r.cat]++; });
    if (counts[S.rd.cat] == null) S.rd.cat = 'all';

    var html = '<div class="apx-lead">' + esc(R.source || '') + ' 전체 ' + R.readings.length + '편입니다.</div>';
    html += '<div class="rd-search"><input id="rdQ" type="search" value="' + esc(S.rd.q || '') +
      '" placeholder="번호·제목·본문으로 찾기  예: 23, 시편 23, 목자" autocomplete="off"></div>';
    html += '<div class="rd-jump"><select id="rdJump" aria-label="교독문 번호로 바로 가기">' +
      '<option value="">번호로 바로 가기…</option>' +
      R.readings.map(function (r) { return '<option value="' + r.no + '">' + r.no + '. ' + esc(r.title) + '</option>'; }).join('') +
      '</select></div>';
    html += '<div class="rd-cols" id="rdCols">' +
      '<div class="rd-col rd-cats" id="rdCats">' + cats.map(function (c) {
        return '<button class="rd-cat' + (c === S.rd.cat ? ' on' : '') + '" data-cat="' + esc(c) + '" type="button">' +
          '<span class="nm">' + (c === 'all' ? '전체' : esc(c)) + '</span>' +
          '<span class="c">' + (counts[c] || 0) + '</span></button>';
      }).join('') + '</div>' +
      '<div class="rd-col rd-main"><div class="rd-rhead" id="rdHead" hidden></div>' +
        '<div class="rd-list" id="rdList"></div></div>' +
      '</div>';
    body.innerHTML = html;

    function match(r, q) {
      if (/^\d+$/.test(q)) return String(r.no).indexOf(q) === 0;
      if (r.title.indexOf(q) >= 0) return true;
      return r.lines.some(function (l) { return l.t.indexOf(q) >= 0; });
    }
    function snippet(r, q) {
      for (var i = 0; i < r.lines.length; i++) {
        var t = r.lines[i].t, k = t.indexOf(q);
        if (k >= 0) {
          var a = Math.max(0, k - 12), b = Math.min(t.length, k + q.length + 16);
          return esc((a > 0 ? '…' : '') + t.slice(a, b) + (b < t.length ? '…' : ''));
        }
      }
      return '';
    }
    function render() {
      var q = (S.rd.q || '').trim();
      var cols = $('#rdCols', body);
      if (cols) cols.classList.toggle('searching', !!q);       /* 검색 중에는 1단을 접고 결과만 폭을 넓힙니다 */
      var list = q
        ? R.readings.filter(function (r) { return match(r, q); })
        : R.readings.filter(function (r) { return S.rd.cat === 'all' || r.cat === S.rd.cat; });
      var head = $('#rdHead', body);
      if (head) {
        head.hidden = !q;
        if (q) head.innerHTML = '‘<b>' + esc(q) + '</b>’ 검색 결과 <b>' + list.length + '</b>편';
      }
      var host = $('#rdList', body);
      if (!host) return;
      if (!list.length) { host.innerHTML = '<div class="apx-empty">찾는 교독문이 없습니다</div>'; return; }
      host.innerHTML = list.map(function (r) {
        var body_t = q && !/^\d+$/.test(q) && r.title.indexOf(q) < 0 ? snippet(r, q) : '';
        return '<button class="rd-item" data-no="' + r.no + '" type="button">' +
          '<span class="no">' + r.no + '</span>' +
          '<span class="tt">' + esc(r.title) + (body_t ? '<span class="snip">' + body_t + '</span>' : '') + '</span>' +
          '<span class="rf">' + esc((r.refs || []).join(', ')) + '</span></button>';
      }).join('');
      $$('.rd-item', host).forEach(function (b) {
        b.onclick = function () { openReading1(+b.dataset.no); };
      });
      host.scrollTop = 0;
    }

    $('#rdQ', body).oninput = function () { S.rd.q = this.value; render(); };
    $('#rdJump', body).onchange = function () {
      if (this.value) { openReading1(+this.value); this.value = ''; }
    };
    $$('#rdCats button', body).forEach(function (b) {
      b.onclick = function () {
        S.rd.cat = b.dataset.cat;
        $$('#rdCats button', body).forEach(function (x) { x.classList.toggle('on', x === b); });
        render();
      };
    });
    render();
  }

  function openReading1(no, replaceTop) {
    var r = DATA.readings.readings.filter(function (x) { return x.no === no; })[0];
    if (!r) return;
    var view = {
      title: r.no + '. ' + r.title, sub: '교독문',
      acts: '<button class="apx-ibtn" id="rdCopy" type="button">복사</button>',
      render: function (body) {
        body.innerHTML = readingHtml(r);
        $('#rdCopy').onclick = function () { copyText(readingText(r)); };
        bindReadingNav(body, r);
      }
    };
    if (replaceTop) replace(view); else push(view);
  }

  function readingHtml(r) {
    var fs = S.rd.fs;
    var refs = (r.refs || []).join(', ');
    return '<div class="rd-meta">교독문 ' + r.no + ' · ' + esc(r.title) + (refs ? ' <span class="rf">근거 ' + esc(refs) + '</span>' : '') +
      '<br><span style="color:var(--ink-faint)">인도자 · <b style="color:var(--text-strong)">회중</b> · 다같이</span></div>' +
      '<div class="rd-view" style="--rd-fs:' + fs + 'px">' +
      r.lines.map(function (l) {
        var cls = l.r === 'C' ? 'cong' : (l.r === 'A' ? 'all' : 'leader');
        var lb = l.r === 'A' ? '<span class="rl">다같이</span>' : '';
        return '<div class="rd-line ' + cls + '">' + lb + '<span class="tx">' + esc(l.t) + '</span></div>';
      }).join('') + '</div>' +
      '<div class="rd-nav">' +
        '<button class="apx-btn" id="rdPrev" type="button"' + (r.no <= 1 ? ' disabled' : '') + '>‹ ' + (r.no > 1 ? r.no - 1 + '번' : '처음') + '</button>' +
        '<button class="apx-btn" id="rdFsDown" type="button">가−</button>' +
        '<button class="apx-btn" id="rdFsUp" type="button">가+</button>' +
        '<button class="apx-btn" id="rdNext" type="button"' + (r.no >= 137 ? ' disabled' : '') + '> ' + (r.no < 137 ? r.no + 1 + '번' : '끝') + ' ›</button>' +
      '</div>';
  }
  function bindReadingNav(body, r) {
    var down = $('#rdFsDown', body), up = $('#rdFsUp', body);
    function apply() {
      var v = $('.rd-view', body);
      if (v) v.style.setProperty('--rd-fs', S.rd.fs + 'px');
      var st = rdState(); st.fs = S.rd.fs; lsSet(LS_RD, st);
    }
    down.onclick = function () { S.rd.fs = Math.max(14, S.rd.fs - 1); apply(); };
    up.onclick = function () { S.rd.fs = Math.min(26, S.rd.fs + 1); apply(); };
    var pv = $('#rdPrev', body), nx = $('#rdNext', body);
    if (pv) pv.onclick = function () { if (r.no > 1) openReading1(r.no - 1, true); };
    if (nx) nx.onclick = function () { if (r.no < 137) openReading1(r.no + 1, true); };
  }
  function readingText(r) {
    return '교독문 ' + r.no + '. ' + r.title + '\n\n' + r.lines.map(function (l) {
      var lb = l.r === 'C' ? '회중' : (l.r === 'A' ? '다같이' : '인도자');
      return '[' + lb + '] ' + l.t;
    }).join('\n');
  }

  /* =========================================================
     5) 🎵 새찬송가 (가사 · 악보 전환)
     · 가사·악보는 저작권 자료라 앱에 넣지 않습니다. 사용자가 고른 팩(.zip)을
       브라우저에서 직접 풀어 이 기기의 IndexedDB 에만 저장합니다.
     · 저장 위치: fl-bible DB 의 hymns / hymn_scores / hymn_meta 저장소
     · 팩 구성: hymns.json + hymns/1.jpg ~ hymns/645.jpg (ZIP_STORED 권장)
     ========================================================= */
  var LS_HY = 'fl.hymn.v1';
  /* 화면에 보이는 판 번호 — index.html 의 <meta name="app-version"> 을 읽고, 없으면 아래 값 */
  var HY_APP_VER = (function () {
    var m = document.querySelector('meta[name="app-version"]');
    var v = m && m.getAttribute('content');
    return v ? String(v).replace(/^v/i, '') : '1.9.9';
  })();
  var HY_DB = 'fl-bible', HY_VER = 5;   /* v5: hymn_audio(음원) 저장소 추가 — 기존 저장소·자료는 그대로 */
  var ST_HY = 'hymns', ST_HS = 'hymn_scores', ST_HM = 'hymn_meta', ST_HA = 'hymn_audio';
  /* 관주·원어팩 저장소 (strong.js 와 같은 DB·버전) */
  var ST_XR = 'xref_book', ST_IN = 'inter_book', ST_KO = 'lex_ko', ST_EN = 'lex_en',
      ST_IX = 'lex_index', ST_MT = 'strong_meta';
  var HY = { info: null, list: null, loading: false, url: null };
  /* 음원 — <audio> 하나를 화면(#apxBody) 밖에 두어 가사/악보 탭을 바꾸거나
     본문을 스크롤해도 재생이 끊기지 않습니다. */
  var HYA = { el: null, url: null, num: 0, seek: false };
  /* PC 단일 HTML(file://)은 브라우저가 IndexedDB 를 막아 이번 세션 메모리에만 담습니다 */
  var HY_MEM = { audio: {} };
  var HY_TOC = null, HY_TOCP = null;   /* 21세기 찬송가 제목 분류 (data/appendix/hymn-toc.json) */
  /* PC 단일 HTML(file://)은 브라우저가 IndexedDB 를 막아 가사·악보를 저장할 수 없습니다 → 목차만 */
  var HY_FILE = (typeof location !== 'undefined' && location.protocol === 'file:');

  /* 목차 메타(대분류·소분류·장 범위와 645장 제목)를 읽습니다.
     · PC 단일 HTML: window.__APPENDIX_DATA__.hymnToc
     · PWA·라이브: data/appendix/hymn-toc.json (한 번 읽으면 기억) */
  function loadHymnToc() {
    if (HY_TOC) return Promise.resolve(HY_TOC);
    if (HY_TOCP) return HY_TOCP;
    if (window.__APPENDIX_DATA__ && window.__APPENDIX_DATA__.hymnToc) {
      HY_TOC = window.__APPENDIX_DATA__.hymnToc;
      return Promise.resolve(HY_TOC);
    }
    HY_TOCP = fetch('data/appendix/hymn-toc.json').then(function (r) {
      if (!r.ok) throw new Error('hymn-toc ' + r.status);
      return r.json();
    }).then(function (j) {
      if (!j || !j.sections || !j.sections.length) throw new Error('hymn-toc 비어 있음');
      HY_TOC = j; return j;
    }).catch(function () { HY_TOCP = null; HY_TOC = null; return null; });
    return HY_TOCP;
  }

  /* 저장소(IndexedDB)가 응답하지 않는 환경(예: file:// 로 연 PC 판)에서 화면이 멈추지 않도록 */
  function hyDeadline(p, ms, fallback) {
    return new Promise(function (res) {
      var done = false;
      var t = setTimeout(function () { if (!done) { done = true; res(fallback); } }, ms || 2500);
      p.then(function (v) {
        if (done) return; done = true; clearTimeout(t); res(v);
      }, function () {
        if (done) return; done = true; clearTimeout(t); res(fallback);
      });
    });
  }

  function hyState() {
    var st = lsGet(LS_HY) || {};
    if (!st.per || typeof st.per !== 'object') st.per = {};
    if (!st.mode) st.mode = 'lyrics';
    if (!st.fs) st.fs = 18;
    if (!st.zoom) st.zoom = 1;
    if (typeof st.rep !== 'boolean') st.rep = false;   /* 🔁 반복 재생 */
    return st;
  }
  function hySave(st) { lsSet(LS_HY, st); }
  function hyPad(n) { return String(n).padStart(3, '0'); }

  /* ---- IndexedDB (앱의 성경 저장소와 같은 DB, 버전만 올려 저장소를 더합니다) ---- */
  function hyDB() {
    return new Promise(function (res, rej) {
      var r;
      try {
        if (!window.indexedDB) { rej(new Error('이 브라우저에서는 저장소를 쓸 수 없습니다')); return; }
        r = indexedDB.open(HY_DB, HY_VER);
      } catch (e) { rej(e); return; }
      r.onupgradeneeded = function () {
        var db = r.result;
        ['docs', 'translations', 'transbooks', ST_HY, ST_HS, ST_HM, ST_HA,
         ST_XR, ST_IN, ST_KO, ST_EN, ST_IX, ST_MT].forEach(function (n) {
          if (!db.objectStoreNames.contains(n)) db.createObjectStore(n);
        });
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('저장소를 열지 못했습니다')); };
      r.onblocked = function () { rej(new Error('다른 탭에서 저장소를 쓰고 있습니다. 이 탭만 남기고 다시 시도해 주세요')); };
    });
  }
  function hyGet(store, key) {
    return hyDB().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(store, 'readonly');
        var rq = tx.objectStore(store).get(key);
        rq.onsuccess = function () { res(rq.result); };
        rq.onerror = function () { rej(rq.error); };
      });
    });
  }
  function hyAll(store) {
    return hyDB().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(store, 'readonly');
        var rq = tx.objectStore(store).getAll();
        rq.onsuccess = function () { res(rq.result || []); };
        rq.onerror = function () { res([]); };
      });
    });
  }
  function hyCount(store) {
    return hyDB().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(store, 'readonly');
        var rq = tx.objectStore(store).count();
        rq.onsuccess = function () { res(rq.result || 0); };
        rq.onerror = function () { res(0); };
      });
    });
  }
  function hyKeys(store) {
    return hyDB().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction(store, 'readonly');
        var rq = tx.objectStore(store).getAllKeys();
        rq.onsuccess = function () { res(rq.result || []); };
        rq.onerror = function () { res([]); };
      });
    });
  }
  function hyPutMany(store, pairs) {
    return hyDB().then(function (db) {
      return new Promise(function (res, rej) {
        var tx = db.transaction(store, 'readwrite');
        var os = tx.objectStore(store);
        pairs.forEach(function (p) { os.put(p[1], p[0]); });
        tx.oncomplete = function () { res(); };
        tx.onerror = function () { rej(tx.error || new Error('저장하지 못했습니다')); };
        tx.onabort = function () { rej(tx.error || new Error('저장이 취소되었습니다 (저장 공간 부족일 수 있습니다)')); };
      });
    });
  }
  function hyClear() {
    HY_MEM.audio = {};
    return hyDB().then(function (db) {
      return new Promise(function (res) {
        var tx = db.transaction([ST_HY, ST_HS, ST_HM, ST_HA], 'readwrite');
        [ST_HY, ST_HS, ST_HM, ST_HA].forEach(function (n) { tx.objectStore(n).clear(); });
        tx.oncomplete = function () { res(); };
        tx.onerror = function () { res(); };
      });
    }).catch(function () { return null; });   /* PC(file://) 처럼 저장소가 막혀도 화면은 비웁니다 */
  }

  function hyStatus() {
    if (HY_FILE) { HY.info = hyMemInfo(); return Promise.resolve(HY.info); }
    return hyGet(ST_HM, 'info').then(function (m) {
      HY.info = m || { count: 0, lyrics: 0, scores: 0 };
      return HY.info;
    }).catch(function () {
      HY.info = { count: 0, lyrics: 0, scores: 0, error: 1 };
      return HY.info;
    });
  }
  /* PC 단일 HTML — 저장소 대신 이번 세션 메모리(음원)만 있습니다 */
  function hyMemInfo() {
    return { count: 645, lyrics: 0, scores: 0, audio: Object.keys(HY_MEM.audio).length, file: 1 };
  }
  function hySubText(info) {
    info = info || HY.info || {};
    var parts = [];
    if (info.lyrics) parts.push('가사 ' + info.lyrics + '장');
    if (info.scores) parts.push('악보 ' + info.scores + '장');
    if (info.audio) parts.push('음원 ' + info.audio + '장');
    return parts.length ? parts.join(' · ') : '가사·악보·음원 파일 불러오기';
  }

  /* ---- 음원 파일 이름 → 장 번호 ----
     파일명(폴더 경로 제외)에서 처음 나오는 1~645 사이 1~3자리 숫자를 씁니다.
     1.mp3 · 001.mp3 · 001_만복의근원하나님.mp3 · 001-만복의근원.mp3 ·
     찬송가 001장.mp3 · hymns/123.mp3 → 모두 같은 규칙. 폴더명의 '21세기'는 보지 않습니다. */
  function hyNumFromName(name) {
    var base = String(name || '').split(/[\\/]/).pop();
    base = base.replace(/\.[A-Za-z0-9]{1,5}$/, '');      /* 확장자 뗀 이름에서만 */
    var m, re = /\d+/g;
    while ((m = re.exec(base))) {
      if (m[0].length > 3) continue;                   /* 2021 같은 네 자리는 건너뜁니다 */
      var n = +m[0];
      if (n >= 1 && n <= 645) return n;
    }
    return 0;
  }
  function hyIsAudio(name) {
    return /\.(mp3|m4a|aac|ogg|wav|flac|opus)$/i.test(String(name || ''));
  }
  function hyAudioMime(name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(String(name || ''));
    var ext = m ? m[1].toLowerCase() : '';
    return ({
      mp3: 'audio/mpeg', m4a: 'audio/mp4', mp4: 'audio/mp4', aac: 'audio/aac',
      ogg: 'audio/ogg', opus: 'audio/ogg', wav: 'audio/wav', flac: 'audio/flac'
    })[ext] || 'audio/mpeg';
  }
  /* ---- 음원 저장 · 읽기 (저장소 · 세션 메모리 두 길) ---- */
  function hyStoreAudio(items) {           /* items: [{num, blob}] — 6개씩 나눠 저장 */
    var i = 0, done = 0;
    function step() {
      if (i >= items.length) return Promise.resolve(done);
      var chunk = items.slice(i, i + 6);
      i += chunk.length;
      return hyPutMany(ST_HA, chunk.map(function (it) { return [it.num, it.blob]; })).then(function () {
        done += chunk.length;
        hyProgress(done, items.length, '음원 ' + done + ' / ' + items.length + ' 저장 중…');
        return step();
      });
    }
    return step();
  }
  function hyMemPut(items) {
    items.forEach(function (it) { HY_MEM.audio[it.num] = it.blob; });
    HY.info = hyMemInfo();
    return Object.keys(HY_MEM.audio).length;
  }
  function hyAudioGet(num) {
    if (HY_FILE) return Promise.resolve(HY_MEM.audio[num] || null);
    return hyGet(ST_HA, num).catch(function () { return HY_MEM.audio[num] || null; });
  }
  function hyAudioKeys() {
    if (HY_FILE) return Promise.resolve(Object.keys(HY_MEM.audio).map(Number));
    return hyKeys(ST_HA).catch(function () { return []; });
  }
  function hyAudioCount() {
    if (HY_FILE) return Promise.resolve(Object.keys(HY_MEM.audio).length);
    return hyCount(ST_HA);
  }

  /* ---- 경량 ZIP 리더 (외부 라이브러리 없음) ---- */
  function zipEntries(buf) {
    var u8 = new Uint8Array(buf);
    var dv = new DataView(buf);
    function u16(p) { return dv.getUint16(p, true); }
    function u32(p) { return dv.getUint32(p, true); }
    var eocd = -1, stop = Math.max(0, u8.length - 22 - 65535);
    for (var i = u8.length - 22; i >= stop; i--) {
      if (u8[i] === 0x50 && u8[i + 1] === 0x4b && u8[i + 2] === 0x05 && u8[i + 3] === 0x06) { eocd = i; break; }
    }
    if (eocd < 0) throw new Error('ZIP 파일이 아니거나 손상되었습니다');
    var total = u16(eocd + 10), cdOff = u32(eocd + 16);
    if (cdOff === 0xffffffff) throw new Error('이 ZIP은 4GB를 넘어 이 앱에서 읽을 수 없습니다');
    var out = [], p = cdOff, dec = new TextDecoder('utf-8');
    for (var k = 0; k < total; k++) {
      if (u32(p) !== 0x02014b50) break;
      var method = u16(p + 10);
      var csize = u32(p + 20), usize = u32(p + 24);
      var nlen = u16(p + 28), elen = u16(p + 30), clen = u16(p + 32);
      var lho = u32(p + 42);
      var name = dec.decode(u8.subarray(p + 46, p + 46 + nlen));
      var lnlen = u16(lho + 26), lelen = u16(lho + 28);
      out.push({ name: name, method: method, csize: csize, usize: usize, start: lho + 30 + lnlen + lelen });
      p += 46 + nlen + elen + clen;
    }
    return out;
  }
  function zipRead(buf, e) {
    var u8 = new Uint8Array(buf);
    var raw = u8.subarray(e.start, e.start + e.csize);
    if (e.method === 0) return Promise.resolve(raw);
    if (e.method === 8) {
      if (typeof DecompressionStream === 'undefined') {
        return Promise.reject(new Error('이 브라우저는 압축된 ZIP을 풀지 못합니다. 팩을 그대로 써 주세요'));
      }
      try {
        var stream = new Response(raw).body.pipeThrough(new DecompressionStream('deflate-raw'));
        return new Response(stream).arrayBuffer().then(function (ab) { return new Uint8Array(ab); });
      } catch (err) { return Promise.reject(err); }
    }
    return Promise.reject(new Error('지원하지 않는 압축 방식입니다'));
  }

  /* ---- 텍스트 파일(가사) 알아보기 ---- */
  function hyDecode(buf) {
    var txt = '';
    try { txt = new TextDecoder('utf-8').decode(buf); } catch (e) { txt = ''; }
    var bad = (txt.match(/\uFFFD/g) || []).length;
    if (!txt || bad > 3) {
      try { txt = new TextDecoder('euc-kr').decode(buf); } catch (e2) {}
    }
    return txt.replace(/^\uFEFF/, '');
  }
  function hyParseTxt(txt) {
    var lines = String(txt).replace(/\r\n?/g, '\n').split('\n');
    var marks = [], m;
    for (var i = 0; i < lines.length; i++) {
      var l = lines[i];
      if ((m = /^\s*(\d{1,3})\.\s*(.*)$/.exec(l))) {
        marks.push({ i: i, num: +m[1], title: m[2].trim(), skip: 0 });
      } else if ((m = /^\s*(\d{1,3})\s*장\s*$/.exec(l))) {
        var nt = (lines[i + 1] || '').trim();
        var isTitle = nt && !/^\d+\s*장$/.test(nt) && nt.length <= 40;
        marks.push({ i: i, num: +m[1], title: isTitle ? nt : '', skip: isTitle ? 1 : 0 });
      }
    }
    /* 점이 빠진 제목 줄(`643 아멘`)은 아직 번호가 없는 것만 받습니다 */
    var have = {};
    marks.forEach(function (mk) { have[mk.num] = 1; });
    for (var j = 0; j < lines.length; j++) {
      var mm = /^\s*(\d{1,3})\s+(\S.{0,38})$/.exec(lines[j]);
      if (!mm) continue;
      var no = +mm[1];
      if (have[no]) continue;
      have[no] = 1;
      marks.push({ i: j, num: no, title: mm[2].trim(), skip: 0 });
    }
    marks.sort(function (a, b) { return a.i - b.i; });

    var byNum = {}, order = [];
    marks.forEach(function (mk, k) {
      if (mk.num < 1 || mk.num > 700) return;
      var end = marks[k + 1] ? marks[k + 1].i : lines.length;
      var body = lines.slice(mk.i + 1 + mk.skip, end).map(function (x) {
        return x.replace(/[ \t]+/g, ' ').trim();
      });
      while (body.length && !body[0]) body.shift();
      while (body.length && !body[body.length - 1]) body.pop();
      var out = [];
      body.forEach(function (x) { if (!x && out.length && !out[out.length - 1]) return; out.push(x); });
      if (!mk.title) mk.title = (out[0] || '').trim();
      if (!byNum[mk.num]) order.push(mk.num);
      byNum[mk.num] = { num: mk.num, title: mk.title, lyrics: out.join('\n') };
    });
    order.sort(function (a, b) { return a - b; });
    return order.map(function (n) { return byNum[n]; });
  }

  /* ---- 불러오기 ---- */
  function hyProgress(done, total, label) {
    var bar = $('#hyBar'), t = $('#hyProgT');
    if (bar) bar.style.width = (total ? Math.min(100, Math.round(done / total * 100)) : 0) + '%';
    if (t) t.textContent = label || (done + ' / ' + total + ' 불러오는 중…');
  }
  function hyProgressShow(on) {
    var p = $('#hyProg');
    if (p) p.hidden = !on;
  }
  function hyErr(msg) {
    var t = $('#hyProgT');
    if (t) { t.textContent = '⚠ ' + msg; t.classList.add('err'); }
    toast(msg);
  }

  function hyPick(kind) {
    var inp = document.getElementById('hyFile');
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file'; inp.id = 'hyFile'; inp.style.display = 'none';
      document.body.appendChild(inp);
    }
    inp.value = '';
    /* 안드로이드 파일 선택기(DocumentProvider·Samsung My Files 등)는 accept에 MIME 형식
       ('.zip,application/zip')이 들어 있으면 다운로드 폴더의 .zip 파일을 회색으로 만들거나
       아예 숨깁니다. 팩은 확장자로 거르지 않고 모든 파일을 보여 준 뒤 코드에서 ZIP인지 확인합니다.
       풀린 파일 여러 개·폴더째 고르기도 같은 이유로 accept 를 걸지 않습니다. */
    var multi = (kind === 'files' || kind === 'dir' || kind === 'audio');
    inp.multiple = multi;
    if (kind === 'dir') {
      /* 폴더 통째 고르기 — 안드로이드·PC 크롬과 엣지가 받습니다 */
      inp.setAttribute('webkitdirectory', '');
      inp.setAttribute('directory', '');
    } else {
      inp.removeAttribute('webkitdirectory');
      inp.removeAttribute('directory');
    }
    if (kind === 'txt') inp.setAttribute('accept', '.txt,text/plain');
    else inp.removeAttribute('accept');
    inp.onchange = function () {
      var list = [];
      if (inp.files) for (var i = 0; i < inp.files.length; i++) list.push(inp.files[i]);
      if (!list.length) return;
      if (multi) hyLoadFiles(list);
      else hyLoad(list[0], kind);
    };
    inp.click();
  }

  function hyLoad(file, kind) {
    if (HY.loading) return;
    HY.loading = true;
    hyProgressShow(true);
    hyProgress(0, 645, '여는 중…');
    var isTxt = kind === 'txt' || /\.txt$/i.test(file.name || '');
    var job = isTxt ? hyLoadTxt(file) : hyLoadZip(file);
    job.then(function () {
      HY.loading = false;
      hyProgressShow(false);
      HY.list = null;
      toast(HY_FILE ? '음원을 이번 세션에 담았습니다 · 창을 닫으면 사라집니다' : '새찬송가를 불러왔습니다');
      var b = $('#apxBody');
      if (b) hymnHome(b);
      updPanelSub();
    }).catch(function (err) {
      HY.loading = false;
      try { console.error('[hymn] load failed', err && (err.stack || err.message) || err); } catch (e) {}
      var msg = (err && err.message) ? err.message : '불러오지 못했습니다';
      if (/quota|QuotaExceeded/i.test(msg)) msg = '저장 공간이 부족합니다. 다른 파일을 정리한 뒤 다시 시도해 주세요';
      hyErr(msg);
    });
  }

  /* ---- 풀린 파일 여러 개 / 폴더째 불러오기 ----
     압축을 이미 푼 폴더에서 hymns.json 과 1.jpg~645.jpg 를 '전체 선택'해 올리면
     ZIP 팩과 똑같이 가사·악보를 저장합니다. 가사만·악보만 골라도 되고,
     이미 들어 있는 쪽은 그대로 두고 고른 것만 덧씌웁니다(hyLoadZip·hyLoadTxt 와 같은 병합). */
  function hyLoadFiles(files) {
    if (HY.loading) return;
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;

    var jsonF = null, txtF = [], imgs = [], auds = [], zips = [];
    list.forEach(function (f) {
      var name = String(f.name || '');
      if (/\.(zip|rhema)$/i.test(name)) { zips.push(f); return; }
      if (/\.json$/i.test(name)) {
        if (!jsonF && /^hymns?\.json$/i.test(name)) jsonF = f;
        return;
      }
      if (/\.txt$/i.test(name)) { txtF.push(f); return; }
      if (hyIsAudio(name)) {
        var an = hyNumFromName(name);
        if (an) auds.push({ f: f, num: an });
        return;
      }
      var m = /^(\d{1,3})\.(jpe?g|png|webp)$/i.exec(name);
      if (m) {
        var n = +m[1];
        if (n >= 1 && n <= 700) imgs.push({ f: f, num: n, type: m[2].toLowerCase() });
      }
    });

    if (!jsonF && !txtF.length && !imgs.length && !auds.length) {
      if (zips.length) { hyLoad(zips[0], 'zip'); return; }
      hyErr('고른 파일에서 hymns.json · 1.jpg 악보 · 1.mp3 음원을 찾지 못했습니다. 압축을 푼 폴더에서 함께 골라 주세요');
      return;
    }

    /* PC 단일 HTML(file://) — 저장소가 없어 이번 세션 메모리에 음원만 담습니다 */
    if (HY_FILE) {
      if (!auds.length) {
        hyErr('PC 단일 HTML 판(file://)은 가사·악보를 담을 저장소를 쓸 수 없습니다. 음원(.mp3)은 이번 세션에 담아 바로 들을 수 있습니다');
        return;
      }
      hyMemLoad(auds);
      return;
    }

    HY.loading = true;
    hyProgressShow(true);
    hyProgress(0, 1, '고른 파일 ' + list.length + '개 확인 중…');

    var job = Promise.resolve(null), did = { lyrics: 0, scores: 0, audio: 0 };
    if (jsonF) {
      job = hyFileBuf(jsonF).then(function (buf) {
        var arr = hyNormJson(hyDecode(buf));
        did.lyrics = arr.length;
        hyProgress(0, arr.length, '가사 저장 중…');
        return hyStoreHymns(arr, function (d, t) { hyProgress(d, t); });
      });
    } else if (txtF.length) {
      job = hyReadTexts(txtF).then(function (arr) {
        /* 폴더에 딸려 온 다른 TXT 처럼 가사가 아닌 파일은 조용히 건너뜁니다 */
        if (!arr.length) return null;
        did.lyrics = arr.length;
        hyProgress(0, arr.length, '가사 저장 중…');
        return hyStoreHymns(arr, function (d, t) { hyProgress(d, t); });
      });
    }

    job.then(function () {
      if (!imgs.length) return null;
      imgs.sort(function (a, b) { return a.num - b.num; });
      did.scores = imgs.length;
      hyProgress(0, imgs.length, '악보 저장 중…');
      return hyStoreFileScores(imgs);
    }).then(function () {
      if (!auds.length) return null;
      auds.sort(function (a, b) { return a.num - b.num; });
      did.audio = auds.length;
      hyProgress(0, auds.length, '음원 저장 중…');
      return hyStoreAudio(auds.map(function (it) {
        return { num: it.num, blob: new Blob([it.f], { type: hyAudioMime(it.f.name) }) };
      }));
    }).then(function () {
      if (!did.lyrics && !did.scores && !did.audio) {
        throw new Error('고른 파일에서 가사도 악보도 음원도 찾지 못했습니다');
      }
      return hyRefreshMeta({ packName: '풀린 파일 ' + list.length + '개' });
    }).then(function () {
      HY.loading = false;
      hyProgressShow(false);
      HY.list = null;
      var n = HY.info || {};
      toast('불러왔습니다' + (n.lyrics ? ' · 가사 ' + n.lyrics + '장' : '') +
        (n.scores ? ' · 악보 ' + n.scores + '장' : '') + (n.audio ? ' · 음원 ' + n.audio + '장' : ''));
      var b = $('#apxBody');
      if (b) hymnHome(b);
      updPanelSub();
    }).catch(function (err) {
      HY.loading = false;
      try { console.error('[hymn] multi load failed', err && (err.stack || err.message) || err); } catch (e) {}
      var msg = (err && err.message) ? err.message : '불러오지 못했습니다';
      if (/quota|QuotaExceeded/i.test(msg)) msg = '저장 공간이 부족합니다. 다른 파일을 정리한 뒤 다시 시도해 주세요';
      hyErr(msg);
    });
  }

  function hyFileBuf(f) {
    if (f.arrayBuffer) return f.arrayBuffer();
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('파일을 읽지 못했습니다')); };
      r.readAsArrayBuffer(f);
    });
  }
  function hyNormJson(txt) {
    var arr;
    try { arr = JSON.parse(String(txt).replace(/^\uFEFF/, '')); } catch (e) { throw new Error('hymns.json 형식을 읽지 못했습니다'); }
    if (!Array.isArray(arr)) throw new Error('hymns.json 형식이 올바르지 않습니다');
    var norm = [];
    arr.forEach(function (h) {
      var num = +(h.num || h.n || h.no);
      if (!num || num < 1 || num > 700) return;
      norm.push({ num: num, title: String(h.title || h.t || '').trim(), lyrics: String(h.lyrics || h.l || '').replace(/\r\n?/g, '\n').trim() });
    });
    norm.sort(function (a, b) { return a.num - b.num; });
    if (!norm.length) throw new Error('가사가 비어 있습니다');
    return norm;
  }
  function hyReadTexts(files) {
    var byNum = {}, order = [];
    function step(i) {
      if (i >= files.length) {
        order.sort(function (a, b) { return a - b; });
        return Promise.resolve(order.map(function (n) { return byNum[n]; }));
      }
      return hyFileBuf(files[i]).then(function (buf) {
        hyParseTxt(hyDecode(buf)).forEach(function (h) {
          if (!byNum[h.num]) order.push(h.num);
          byNum[h.num] = h;
        });
        hyProgress(i + 1, files.length, '가사 ' + (i + 1) + ' / ' + files.length + ' 읽는 중…');
        return step(i + 1);
      });
    }
    return step(0);
  }
  function hyStoreFileScores(imgs) {
    var i = 0, done = 0;
    function step() {
      if (i >= imgs.length) return Promise.resolve();
      var chunk = imgs.slice(i, i + 10);
      i += chunk.length;
      var pairs = chunk.map(function (it) {
        var type = it.type === 'png' ? 'image/png' : (it.type === 'webp' ? 'image/webp' : 'image/jpeg');
        return [it.num, new Blob([it.f], { type: type })];
      });
      return hyPutMany(ST_HS, pairs).then(function () {
        done += chunk.length;
        hyProgress(done, imgs.length, '악보 ' + done + ' / ' + imgs.length + ' 저장 중…');
        return step();
      });
    }
    return step();
  }

  function hyStoreHymns(arr, onStep) {
    var i = 0;
    function step() {
      if (i >= arr.length) return Promise.resolve();
      var chunk = arr.slice(i, i + 50).map(function (h) { return [h.num, h]; });
      i += chunk.length;
      return hyPutMany(ST_HY, chunk).then(function () {
        if (onStep) onStep(i, arr.length);
        return step();
      });
    }
    return step();
  }
  function hyStoreScores(imgs, buf) {
    var i = 0, done = 0;
    function step() {
      if (i >= imgs.length) return Promise.resolve();
      var chunk = imgs.slice(i, i + 12);
      i += chunk.length;
      return Promise.all(chunk.map(function (it) {
        return zipRead(buf, it.e).then(function (u8) {
          var type = it.type === 'png' ? 'image/png' : (it.type === 'webp' ? 'image/webp' : 'image/jpeg');
          return [it.num, new Blob([u8], { type: type })];
        });
      })).then(function (pairs) {
        return hyPutMany(ST_HS, pairs);
      }).then(function () {
        done += chunk.length;
        hyProgress(done, imgs.length);
        return step();
      });
    }
    return step();
  }
  function hyRefreshMeta(extra) {
    return Promise.all([hyCount(ST_HY), hyCount(ST_HS), hyAudioCount()]).then(function (c) {
      var m = {
        count: 645, lyrics: c[0], scores: c[1], audio: c[2],
        packName: (extra && extra.packName) || '', loadedAt: Date.now()
      };
      return hyPutMany(ST_HM, [['info', m]]).then(function () { HY.info = m; return m; });
    });
  }

  function hyLoadZip(file) {
    return file.arrayBuffer().then(function (buf) {
      var head = new Uint8Array(buf, 0, Math.min(4, buf.byteLength));
      if (!(head[0] === 0x50 && head[1] === 0x4b)) {
        throw new Error('「' + (file.name || '고른 파일') + '」은(는) ZIP 파일이 아닙니다. 새찬송가 팩(.zip)을 골라 주세요');
      }
      var entries = zipEntries(buf);
      var json = null, imgs = [], auds = [];
      entries.forEach(function (e) {
        if (/\.json$/i.test(e.name)) {
          if (/(^|\/)hymns?\.json$/i.test(e.name) && !json) json = e;
          return;
        }
        var m = /(?:^|\/)(?:hymns\/)?(\d{1,3})\.(jpe?g|png|webp)$/i.exec(e.name);
        if (m) { imgs.push({ e: e, num: +m[1], type: m[2].toLowerCase() }); return; }
        if (hyIsAudio(e.name)) {
          var n = hyNumFromName(e.name);
          if (n) auds.push({ e: e, num: n });
        }
      });
      if (!json && !imgs.length && !auds.length) {
        throw new Error('팩 안에 hymns.json · hymns/1.jpg 악보 · 1.mp3 음원이 없습니다');
      }
      if (HY_FILE) {
        if (!auds.length) {
          throw new Error('PC 단일 HTML 판은 팩의 가사·악보를 담을 저장소가 없습니다. 음원(.mp3)이 든 팩은 이번 세션에 담아 들을 수 있습니다');
        }
        return hyZipMemAudio(buf, auds);
      }

      var lyricsJob = Promise.resolve(null);
      if (json) {
        lyricsJob = zipRead(buf, json).then(function (u8) {
          var arr = hyNormJson(hyDecode(u8));
          hyProgress(0, arr.length, '가사 저장 중…');
          return hyStoreHymns(arr, function (d, t) { hyProgress(d, t); });
        });
      }
      return lyricsJob.then(function () {
        if (!imgs.length) return null;
        imgs.sort(function (a, b) { return a.num - b.num; });
        hyProgress(0, imgs.length, '악보 저장 중…');
        return hyStoreScores(imgs, buf);
      }).then(function () {
        if (!auds.length) return null;
        auds.sort(function (a, b) { return a.num - b.num; });
        hyProgress(0, auds.length, '음원 저장 중…');
        return hyStoreZipAudio(buf, auds);
      }).then(function () {
        return hyRefreshMeta({ packName: file.name });
      });
    });
  }

  /* ZIP 안의 음원 — 4개씩 풀어 Blob 으로 담습니다 */
  function hyStoreZipAudio(buf, auds) {
    var i = 0, done = 0;
    function step() {
      if (i >= auds.length) return Promise.resolve(done);
      var chunk = auds.slice(i, i + 4);
      i += chunk.length;
      return Promise.all(chunk.map(function (it) {
        return zipRead(buf, it.e).then(function (u8) {
          return [it.num, new Blob([u8], { type: hyAudioMime(it.e.name) })];
        });
      })).then(function (pairs) {
        return hyPutMany(ST_HA, pairs);
      }).then(function () {
        done += chunk.length;
        hyProgress(done, auds.length, '음원 ' + done + ' / ' + auds.length + ' 저장 중…');
        return step();
      });
    }
    return step();
  }
  /* PC 단일 HTML — ZIP 안의 음원을 이번 세션 메모리에 */
  function hyZipMemAudio(buf, auds) {
    var i = 0;
    function step() {
      if (i >= auds.length) return Promise.resolve();
      var chunk = auds.slice(i, i + 4);
      i += chunk.length;
      return Promise.all(chunk.map(function (it) {
        return zipRead(buf, it.e).then(function (u8) {
          return { num: it.num, blob: new Blob([u8], { type: hyAudioMime(it.e.name) }) };
        });
      })).then(function (items) {
        hyMemPut(items);
        hyProgress(i, auds.length, '음원 ' + i + ' / ' + auds.length + ' 담는 중…');
        return step();
      });
    }
    return step();
  }
  /* PC 단일 HTML — 고른 음원 파일들을 이번 세션 메모리에 (URL.createObjectURL 로 바로 재생) */
  function hyMemLoad(auds, picked) {
    hyProgressShow(true);
    hyProgress(0, auds.length, '음원 ' + auds.length + '개 담는 중…');
    var n = hyMemPut(auds.sort(function (a, b) { return a.num - b.num; }).map(function (it) {
      return { num: it.num, blob: new Blob([it.f], { type: hyAudioMime(it.f.name) }) };
    }));
    hyProgressShow(false);
    HY.list = null;
    toast('음원 ' + n + '장을 이번 세션에 담았습니다 · 창을 닫으면 사라집니다');
    var b = $('#apxBody');
    if (b) hymnHome(b);
    updPanelSub();
  }

  function hyLoadTxt(file) {
    return file.arrayBuffer().then(function (buf) {
      var arr = hyParseTxt(hyDecode(buf));
      if (!arr.length) throw new Error('가사 파일에서 장 번호를 찾지 못했습니다');
      hyProgress(0, arr.length, '가사 저장 중…');
      return hyStoreHymns(arr, function (d, t) { hyProgress(d, t); })
        .then(function () { return hyRefreshMeta({ packName: file.name }); });
    });
  }

  /* ---- 목차 시트의 부록 탭에서 부른 진입 ---- */
  function openHymn() {
    push({ title: '새찬송가', sub: 'HYMNAL · 645', render: hymnHome });
  }
  function updPanelSub() {
    var el = $('#apxHySub');
    if (!el) return;
    hyStatus().then(function (i) { el.textContent = hySubText(i); }).catch(function () {});
  }

  function hymnHome(body) {
    body.innerHTML = '<div class="apx-empty">불러오는 중…</div>';
    var stP = HY_FILE ? Promise.resolve(hyMemInfo())
                      : hyDeadline(hyStatus(), 2500, { count: 0, lyrics: 0, scores: 0, error: 1 });
    stP.then(function (info) {
      loadHymnToc().then(function (T) {
        /* 목차(제목)만 있어도 3단으로 찾아볼 수 있습니다. 목차마저 없을 때만 안내 화면. */
        if (!T && !(info.lyrics || info.scores || info.audio)) hymnIntro(body, info);
        else hymnList(body, info);
      });
    }).catch(function () { hymnIntro(body, {}); });
  }

  /* ---- 아직 불러오지 않았을 때 ---- */
  function hymnIntro(body, info) {
    var html = '<div class="apx-lead">성경 본문과 마찬가지로 찬송가 파일은 이 기기의 브라우저 저장소에만 저장되고 외부로 전송되지 않습니다.</div>' +
      (info && (info.lyrics || info.scores || info.audio)
        ? '<div class="apx-lead">지금 이 기기 — 가사 <b>' + (info.lyrics || 0) + '장</b> · 악보 <b>' +
          (info.scores || 0) + '장</b> · 음원 <b>' + (info.audio || 0) + '장</b></div>'
        : '') +
      '<div class="hy-intro"><div class="ico">🎵</div><div class="tt">새찬송가 645장</div>' +
      '<div class="dd">가사·악보·음원을 한 번에 불러오면 장 번호·제목·가사로 찾아, 곡마다 <b>가사</b>와 <b>악보</b>를 바꿔 보고 <b>음원</b>을 바로 들을 수 있습니다.</div></div>' +
      '<button class="hy-load" id="hyLoadFiles" type="button">📂 풀린 파일 여러 개 불러오기</button>' +
      '<p class="hy-hint">압축이 이미 풀려 있다면 그 폴더에서 <b>전체 선택</b>한 뒤 이 버튼을 누르세요 — <b>hymns.json</b> · <b>1.jpg~645.jpg</b> · <b>1.mp3~645.mp3</b></p>' +
      '<div class="hy-prog" id="hyProg" hidden><div class="bar"><i id="hyBar"></i></div><div class="t" id="hyProgT">0 / 645 불러오는 중…</div></div>' +
      '<button class="hy-load ghost" id="hyLoadAudio" type="button">🎵 음원 추가 불러오기</button>' +
      '<p class="hy-hint">음원은 <b>1.mp3</b> · <b>001_만복의근원하나님.mp3</b> · <b>찬송가 001장.mp3</b> 처럼 파일 이름에 장 번호가 있으면 됩니다(mp3·m4a·aac·ogg·wav).</p>' +
      '<button class="hy-load ghost" id="hyLoadZip" type="button">📦 팩 파일(.zip / .rhema) 불러오기</button>' +
      '<div class="hy-alt"><button class="apx-btn" id="hyLoadDir" type="button">📁 폴더째 불러오기</button>' +
      '<button class="apx-btn" id="hyLoadTxt" type="button">📄 가사 TXT만</button>' +
      '<button class="apx-btn" id="hyLoadZip2" type="button">🖼 악보 ZIP만</button></div>' +
      '<p class="apx-note">압축을 못 풀었다면 팩 파일 <b>레마-바이블-새찬송가팩.zip</b>(약 98MB) 하나로도 645장 가사와 악보가 한 번에 들어옵니다. 한 번 불러오면 인터넷 없이 열립니다.' +
      (info && info.error ? '<br>이 브라우저에서는 저장소를 쓸 수 없어 불러오기가 되지 않을 수 있습니다.' : '') + '</p>' +
      '<p class="hy-ver">레마 바이블 <b>v' + HY_APP_VER + '</b> · 가사·악보·음원 불러오기 지원</p>';
    body.innerHTML = html;
    $('#hyLoadFiles', body).onclick = function () { hyPick('files'); };
    $('#hyLoadDir', body).onclick = function () { hyPick('dir'); };
    $('#hyLoadAudio', body).onclick = function () { hyPick('audio'); };
    $('#hyLoadZip', body).onclick = function () { hyPick('zip'); };
    $('#hyLoadZip2', body).onclick = function () { hyPick('zip'); };
    $('#hyLoadTxt', body).onclick = function () { hyPick('txt'); };
  }

  /* ---- 목록 & 검색 (분류 | 소분류 | 장·제목 3단) ---- */
  function hyTocList() {
    var T = HY_TOC;
    if (!T || !T.titles) return [];
    return T.titles.map(function (t, i) { return { num: i + 1, title: t, lyrics: '' }; });
  }

  function hymnList(body, info) {
    if (!HY.list) {
      body.innerHTML = '<div class="apx-empty">목록을 불러오는 중…</div>';
      Promise.all([HY_FILE ? Promise.resolve([]) : hyDeadline(hyAll(ST_HY), 2500, []),
                   HY_FILE ? Promise.resolve([]) : hyDeadline(hyKeys(ST_HS), 2500, []),
                   hyDeadline(hyAudioKeys(), 2500, []),
                   loadHymnToc()])
        .then(function (a) {
        var rows = (a[0] || []).slice().sort(function (x, y) { return x.num - y.num; });
        /* 음원이나 악보만 있는 장도 목록에 세웁니다 — 가사·악보·음원 번호를 합칩니다.
           PC 단일 HTML 은 음원이 이번 세션에만 있어 목차 645장을 그대로 둡니다. */
        var extra = HY_FILE ? [] : (a[1] || []).concat(a[2] || []).map(Number).filter(function (n) { return n > 0; });
        if (extra.length) {
          var have = {};
          rows.forEach(function (r) { have[r.num] = 1; });
          extra.forEach(function (n) { if (!have[n]) { have[n] = 1; rows.push({ num: n, title: '', lyrics: '' }); } });
          rows.sort(function (x, y) { return x.num - y.num; });
        }
        if (!rows.length) {
          /* 가사·악보·음원을 하나도 안 불러왔으면 목차의 645장 제목으로 */
          rows = hyTocList();
        }
        HY.list = rows;
        hymnList(body, HY.info || info);
      }).catch(function () {
        HY.list = hyTocList();
        hymnList(body, HY.info || info);
      });
      return;
    }

    var total = HY.list.length || 645;
    var st = hyState();
    if (!st.sel || typeof st.sel !== 'object') st.sel = { s: 0, b: 0, all: true };
    var T = HY_TOC;
    info = info || {};
    var loaded = !!(info.lyrics || info.scores || info.audio);

    var html = '<div class="apx-lead">' + esc(total) + '장 — <b>가사 ' + (info.lyrics || 0) + '장</b> · <b>악보 ' +
      (info.scores || 0) + '장</b> · <b>음원 ' + (info.audio || 0) + '장</b>. 곡을 열면 <b>가사</b>와 <b>악보</b>를 바꿔 보고 음원을 바로 들을 수 있습니다.</div>';
    if (!loaded) {
      html += HY_FILE
        ? '<div class="hy-needbar"><span>PC 단일 HTML 판은 브라우저 저장소를 쓸 수 없어 목차만 보여 줍니다. 음원은 「🎵 음원 추가 불러오기」로 이번 세션에만 담아 들을 수 있습니다.</span></div>'
        : '<div class="hy-needbar"><span>가사·악보·음원을 아직 불러오지 않았습니다. 목차는 이대로 찾아볼 수 있습니다.</span>' +
          '<button id="hyNeed" type="button">📥 불러오기</button></div>';
    }
    html += '<div class="hy-search"><input id="hyQ" type="search" placeholder="번호·제목·가사로 찾기  예: 305, 은혜, 나 같은 죄인" autocomplete="off">' +
      '<button class="apx-btn primary" id="hyGo" type="button">열기</button></div>';
    html += '<div class="hy-tools"><button class="apx-btn audio" id="hyAddAudio" type="button">🎵 음원 추가 불러오기</button>' +
      '<button class="apx-btn" id="hyReload" type="button">📥 다른 파일로 불러오기</button>' +
      (loaded || (info && info.count) ? '<button class="apx-btn" id="hyReset" type="button">초기화</button>' : '') + '</div>';
    html += '<div class="hy-rhead" id="hyHead" hidden></div>';
    html += '<div class="hy-cols" id="hyCols">' +
      '<div class="hy-col hy-cats" data-c="1"><div class="hy-ch">대분류</div></div>' +
      '<div class="hy-col hy-subs" data-c="2"><div class="hy-ch">소분류</div></div>' +
      '<div class="hy-col hy-nums" data-c="3"><div class="hy-ch">장 · 제목</div></div>' +
      '</div>';
    html += '<div class="hy-prog" id="hyProg" hidden><div class="bar"><i id="hyBar"></i></div><div class="t" id="hyProgT"></div></div>';
    body.innerHTML = html;

    /* 장 번호 → 제목 (불러온 가사 제목이 먼저, 없으면 목차 제목) */
    var tmap = {};
    HY.list.forEach(function (h) { if (h && h.title) tmap[h.num] = h.title; });
    function titleOf(n) {
      return tmap[n] || (T && T.titles && T.titles[n - 1]) || (n + '장');
    }
    function rowHtml(h) {
      return '<button class="hy-row" data-num="' + h.num + '" type="button">' +
        '<span class="no">' + h.num + '</span>' +
        '<span class="tt">' + esc(h.title || titleOf(h.num)) + '</span></button>';
    }
    function bindRows(host) {
      $$('.hy-row', host).forEach(function (b) {
        b.onclick = function () { openHymn1(+b.dataset.num); };
      });
    }
    function scrollTo(col, el) {
      if (!col || !el) return;
      var cr = col.getBoundingClientRect(), er = el.getBoundingClientRect();
      var head = col.querySelector('.hy-ch');
      var pad = head ? head.offsetHeight : 0;
      var delta = (er.top - cr.top) - pad - 4;
      if (Math.abs(delta) > 3) col.scrollTop = Math.max(0, col.scrollTop + delta);
    }

    function renderCols() {
      var c1 = $('.hy-col[data-c="1"]', body);
      var c2 = $('.hy-col[data-c="2"]', body);
      var c3 = $('.hy-col[data-c="3"]', body);
      if (!c1 || !c2 || !c3) return;
      var secs = (T && T.sections) ? T.sections : [];
      if (!secs.length) {                     /* 목차를 못 읽으면 645장을 그대로 */
        c1.innerHTML = '<div class="hy-ch">대분류</div><div class="apx-empty">목차 없음</div>';
        c2.innerHTML = '<div class="hy-ch">소분류</div>';
        c3.innerHTML = '<div class="hy-ch">장 · 제목</div>' + HY.list.map(rowHtml).join('');
        bindRows(c3);
        return;
      }
      st.sel.s = Math.max(0, Math.min(st.sel.s || 0, secs.length - 1));
      if (typeof st.sel.all !== 'boolean') st.sel.all = true;    /* 처음 열면 '전체' */
      var sec = secs[st.sel.s];
      var grid = $('#hyCols', body);
      var last = secs[secs.length - 1] || sec;
      var top = (T && T.titles && T.titles.length) || last.to || 645;
      c1.innerHTML = '<div class="hy-ch">대분류</div>' +
        '<button class="hy-sec hy-sec-all' + (st.sel.all ? ' on' : '') + '" data-s="all" type="button">' +
          '<span class="nm">전체</span><span class="c">1-' + top + '</span></button>' +
        secs.map(function (x, k) {
          return '<button class="hy-sec' + (!st.sel.all && k === st.sel.s ? ' on' : '') + '" data-s="' + k + '" type="button">' +
            '<span class="nm">' + esc(x.name) + '</span><span class="c">' + x.from + '-' + x.to + '</span></button>';
        }).join('');
      var subs = sec.subs || [{ name: sec.name, from: sec.from, to: sec.to }];
      st.sel.b = Math.max(0, Math.min(st.sel.b || 0, subs.length - 1));
      var sub = subs[st.sel.b];
      /* 전체(1~645장), 또는 소분류가 없는 대분류는 가운데 열을 접고 2단으로 넓게 */
      var plain = !st.sel.all && subs.length === 1 && subs[0].from === sec.from && subs[0].to === sec.to;
      var two = st.sel.all || plain;
      if (grid) grid.classList.toggle('two', two);
      c2.innerHTML = two ? '' : '<div class="hy-ch">소분류</div>' + subs.map(function (x, k) {
        return '<button class="hy-sub' + (k === st.sel.b ? ' on' : '') + '" data-b="' + k + '" type="button">' +
          '<span class="nm">' + esc(x.name) + '</span><span class="c">' + x.from + '-' + x.to + '</span></button>';
      }).join('');
      var from = st.sel.all ? 1 : sub.from;
      var to = st.sel.all ? top : sub.to;
      var out = '';
      for (var n = from; n <= to; n++) out += rowHtml({ num: n, title: titleOf(n) });
      c3.innerHTML = '<div class="hy-ch">장 · 제목<span class="hy-range">' + from + '-' + to + '</span></div>' + out;
      bindRows(c3);
      /* 고른 분류·소분류가 열 밖에 있으면 그 줄이 보이게 (열 때·분류를 바꿀 때) */
      requestAnimationFrame(function () {
        if (!st.sel.all && st.sel.s === 0) c1.scrollTop = 0;   /* 맨 위 '전체'가 가려지지 않게 */
        else scrollTo(c1, c1.querySelector('.hy-sec.on'));
        scrollTo(c2, c2.querySelector('.hy-sub.on'));
      });
    }

    function listHtml(q) {
      var list = HY.list;
      if (/^\d+$/.test(q)) {
        list = list.filter(function (h) { return String(h.num).indexOf(q) === 0; });
      } else {
        list = list.filter(function (h) {
          return titleOf(h.num).indexOf(q) >= 0 || (h.lyrics || '').indexOf(q) >= 0;
        });
      }
      if (!list.length) return '<div class="apx-empty">찾는 찬송가가 없습니다</div>';
      return list.map(rowHtml).join('');
    }

    function paintList() {
      var q = (S.q || '').trim();
      var wrap = $('#hyCols', body);
      if (!wrap) return;
      wrap.classList.toggle('searching', !!q);
      var head = $('#hyHead', body);
      if (q) {
        var c3 = $('.hy-col[data-c="3"]', body);
        c3.innerHTML = listHtml(q);
        bindRows(c3);
        var n = c3.querySelectorAll('.hy-row').length;
        head.hidden = false;
        head.innerHTML = '‘<b>' + esc(q) + '</b>’ 검색 결과 <b>' + n + '</b>장';
        c3.scrollTop = 0;
      } else {
        head.hidden = true;
        renderCols();
      }
    }

    S.q = '';
    renderCols();

    var wrap = $('#hyCols', body);
    if (wrap) {
      wrap.addEventListener('click', function (e) {
        var sbtn = e.target.closest ? e.target.closest('.hy-sec') : null;
        if (sbtn) {
          if (sbtn.dataset.s === 'all') {
            st.sel.all = true;                      /* 전체 1~645장 — 2단으로 */
          } else {
            st.sel.all = false;
            st.sel.s = +sbtn.dataset.s;
            st.sel.b = 0;
          }
          hySave(st);
          renderCols();
          var c1 = $('.hy-col[data-c="1"]', body);
          if (c1) {
            if (!st.sel.all && st.sel.s > 0) scrollTo(c1, c1.querySelector('.hy-sec.on'));
            else c1.scrollTop = 0;               /* 맨 위 '전체'와 첫 대분류가 함께 보이게 */
          }
          var c2 = $('.hy-col[data-c="2"]', body);
          if (c2) c2.scrollTop = 0;
          var c3 = $('.hy-col[data-c="3"]', body);
          if (c3) c3.scrollTop = 0;
          return;
        }
        var bbtn = e.target.closest ? e.target.closest('.hy-sub') : null;
        if (bbtn) {
          st.sel.all = false;
          st.sel.b = +bbtn.dataset.b;
          hySave(st);
          renderCols();
          scrollTo($('.hy-col[data-c="2"]', body), $('.hy-col[data-c="2"] .hy-sub.on', body));
          var c3b = $('.hy-col[data-c="3"]', body);
          if (c3b) c3b.scrollTop = 0;
        }
      });
    }

    var qi = $('#hyQ', body);
    qi.oninput = function () { S.q = this.value; paintList(); };
    qi.onkeydown = function (ev) {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        if (/^\s*\d+\s*$/.test(this.value)) openHymn1(+this.value.trim());
        else paintList();
      }
    };
    $('#hyGo', body).onclick = function () {
      var v = (qi.value || '').trim();
      if (/^\d+$/.test(v)) { openHymn1(+v); return; }
      if (!v) return toast('번호를 입력하거나 검색어를 적어 주세요');
      paintList();
    };
    if ($('#hyNeed', body)) $('#hyNeed', body).onclick = function () { hyChooseScreen(body); };
    if ($('#hyAddAudio', body)) $('#hyAddAudio', body).onclick = function () { hyPick('audio'); };
    $('#hyReload', body).onclick = function () { hyChooseScreen(body); };
    if ($('#hyReset', body)) $('#hyReset', body).onclick = function () {
      if (!window.confirm('이 기기에 저장된 새찬송가 가사·악보·음원을 모두 지울까요? (성경 본문은 그대로입니다)')) return;
      hyClear().then(function () {
        HY.list = null; HY.info = { count: 645, lyrics: 0, scores: 0, audio: 0 };
        toast('지웠습니다');
        updPanelSub();
        hymnHome(body);
      });
    };
  }

  function hyChooseScreen(body) {
    var info = HY.info || {};
    var html = '<div class="apx-lead">지금 이 기기에 저장된 것 — ' + esc(hySubText(info)) + '<br>같은 장은 새 내용으로 바뀌고, 고르지 않은 쪽(가사/악보/음원)은 그대로 남습니다.</div>' +
      '<button class="hy-load" id="hyPickFiles" type="button">📂 풀린 파일 여러 개 불러오기</button>' +
      '<p class="hy-hint">압축을 푼 폴더에서 <b>전체 선택</b>해 올리면 가사·악보·음원이 함께 들어옵니다</p>' +
      '<div class="hy-prog" id="hyProg" hidden><div class="bar"><i id="hyBar"></i></div><div class="t" id="hyProgT"></div></div>' +
      '<button class="hy-load ghost" id="hyPickAudio" type="button">🎵 음원 추가 불러오기</button>' +
      '<p class="hy-hint">이미 넣은 가사·악보는 그대로 두고 음원만 더합니다 — 1~150장, 151~300장처럼 나눠 넣어도 됩니다.</p>' +
      '<button class="hy-load ghost" id="hyPickZip" type="button">📦 팩 파일(.zip / .rhema) 불러오기</button>' +
      '<div class="hy-alt"><button class="apx-btn" id="hyPickDir" type="button">📁 폴더째 불러오기</button>' +
      '<button class="apx-btn" id="hyPickTxt" type="button">📄 가사 TXT만</button>' +
      '<button class="apx-btn" id="hyPickZip2" type="button">🖼 악보 ZIP만</button>' +
      '<button class="apx-btn" id="hyBackList" type="button">‹ 목록으로</button></div>' +
      '<p class="hy-ver">레마 바이블 <b>v' + HY_APP_VER + '</b></p>';
    body.innerHTML = html;
    $('#hyPickFiles', body).onclick = function () { hyPick('files'); };
    $('#hyPickDir', body).onclick = function () { hyPick('dir'); };
    $('#hyPickAudio', body).onclick = function () { hyPick('audio'); };
    $('#hyPickZip', body).onclick = function () { hyPick('zip'); };
    $('#hyPickZip2', body).onclick = function () { hyPick('zip'); };
    $('#hyPickTxt', body).onclick = function () { hyPick('txt'); };
    $('#hyBackList', body).onclick = function () { hymnHome(body); };
  }

  /* ---- 찬송가 한 장 (가사 / 악보 전환) ---- */
  function hyTitle(num) {
    var h = HY.list && HY.list.filter(function (x) { return x.num === num; })[0];
    if (h && h.title) return h.title;
    if (HY_TOC && HY_TOC.titles && HY_TOC.titles[num - 1]) return HY_TOC.titles[num - 1];
    return num + '장';
  }
  function hyRevoke() {
    if (HY.url) { try { URL.revokeObjectURL(HY.url); } catch (e) {} HY.url = null; }
  }

  /* ---- 음원 플레이어 ----
     · <audio> 는 #apxBody 밖(body)에 하나만 두므로 가사/악보 탭 전환·스크롤에도 재생이 이어집니다.
     · 이전/다음 장 이동·시트 닫기에서 hyAudioStop() 이 정지하고 Blob URL 을 놓아 줍니다. */
  function hyAudioEl() {
    if (HYA.el && HYA.el.parentNode) return HYA.el;
    var el = document.createElement('audio');
    el.id = 'hyAudioEl';
    el.setAttribute('preload', 'metadata');
    /* 화면 밖에 두되 감추지 않고 1px 로 — 일부 브라우저가 display:none 미디어를 피합니다 */
    el.style.cssText = 'position:fixed;left:-9999px;bottom:0;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.appendChild(el);
    HYA.el = el;
    return el;
  }
  function hyFmtTime(sec) {
    if (!isFinite(sec) || sec < 0) sec = 0;
    sec = Math.floor(sec);
    return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
  }
  function hyAudioStop() {
    var el = HYA.el;
    if (el) {
      try { el.pause(); } catch (e) {}
      try { el.removeAttribute('src'); el.load(); } catch (e) {}
    }
    if (HYA.url) { try { URL.revokeObjectURL(HYA.url); } catch (e) {} HYA.url = null; }
    HYA.num = 0; HYA.seek = false;
  }
  function hyAudioBind(body, num, blob, st) {
    hyAudioStop();
    var el = hyAudioEl();
    var myNum = num;
    HYA.url = URL.createObjectURL(blob);
    HYA.num = num;
    var playBtn = $('#hyAPlay', body), seek = $('#hyASeek', body),
        curEl = $('#hyACur', body), durEl = $('#hyADur', body), repEl = $('#hyARep', body);
    function setPlay(on) {
      if (!playBtn) return;
      playBtn.classList.toggle('on', !!on);
      playBtn.innerHTML = '<span class="ic ' + (on ? 'pause' : 'play') + '"></span>';
      playBtn.setAttribute('aria-label', on ? '일시정지' : '재생');
    }
    function setRep(on) {
      if (repEl) {
        repEl.classList.toggle('on', !!on);
        repEl.setAttribute('aria-pressed', on ? 'true' : 'false');
      }
      el.loop = !!on;
    }
    el.src = HYA.url;
    setPlay(false);
    setRep(!!st.rep);
    el.onloadedmetadata = function () {
      if (durEl) durEl.textContent = hyFmtTime(el.duration);
    };
    el.ondurationchange = el.onloadedmetadata;
    el.ontimeupdate = function () {
      if (curEl) curEl.textContent = hyFmtTime(el.currentTime);
      if (durEl && isFinite(el.duration) && el.duration > 0) durEl.textContent = hyFmtTime(el.duration);
      if (seek && !HYA.seek) {
        var p = (el.duration && isFinite(el.duration)) ? el.currentTime / el.duration : 0;
        seek.value = String(Math.round(p * 1000));
        seek.style.setProperty('--p', (p * 100).toFixed(2) + '%');
      }
    };
    el.onplay = function () { setPlay(true); };
    el.onpause = function () { setPlay(false); };
    el.onended = function () { setPlay(false); };
    el.onerror = function () {
      if (HYA.num !== myNum) return;          /* 멈추며 src 를 놓은 것은 오류가 아닙니다 */
      setPlay(false);
      toast('이 음원 형식을 브라우저에서 재생하지 못합니다 (mp3 권장)');
    };
    if (playBtn) playBtn.onclick = function () {
      if (el.paused) {
        var p = el.play();
        if (p && p.catch) p.catch(function () { setPlay(false); toast('재생을 시작하지 못했습니다'); });
      } else {
        el.pause();
      }
    };
    if (seek) {
      seek.onpointerdown = function () { HYA.seek = true; };
      seek.oninput = function () {
        var p = (+seek.value) / 1000;
        seek.style.setProperty('--p', (p * 100).toFixed(2) + '%');
        if (curEl && el.duration && isFinite(el.duration)) curEl.textContent = hyFmtTime(p * el.duration);
      };
      seek.onchange = function () {
        if (el.duration && isFinite(el.duration)) el.currentTime = (seek.value / 1000) * el.duration;
        HYA.seek = false;
      };
      seek.onpointerup = function () {
        if (el.duration && isFinite(el.duration)) el.currentTime = (seek.value / 1000) * el.duration;
        HYA.seek = false;
      };
      seek.onpointercancel = function () { HYA.seek = false; };
      seek.onblur = function () { HYA.seek = false; };
    }
    if (repEl) repEl.onclick = function () {
      var st2 = hyState();
      st2.rep = !st2.rep;
      hySave(st2);
      setRep(st2.rep);
      toast(st2.rep ? '반복 재생 켬' : '반복 재생 끔');
    };
  }
  function openHymn1(num, replaceTop) {
    if (!(num >= 1)) return;
    var max = (HY.list && HY.list.length) ? HY.list[HY.list.length - 1].num : 645;
    if (num > max) return;
    var view = {
      title: hyTitle(num), sub: 'HYMNAL · ' + num + '장',
      render: function (body) { hyView(body, num); }
    };
    if (replaceTop) replace(view); else push(view);
  }

  function hyView(body, num) {
    hyRevoke();
    hyAudioStop();
    var st = hyState();
    var jobs = [
      HY_FILE ? Promise.resolve(null) : hyGet(ST_HY, num).catch(function () { return null; }),
      HY_FILE ? Promise.resolve(null) : hyGet(ST_HS, num).catch(function () { return null; }),
      hyMetaCached().catch(function () { return {}; }),
      hyAudioGet(num).catch(function () { return null; })
    ];
    hyDeadline(Promise.all(jobs), 3000, [null, null, {}, null]).then(function (a) {
      a = a || [null, null, {}, null];
      var h = a[0] || null, blob = a[1] || null, info = a[2] || {}, aud = a[3] || null;
      if (!h && !blob && !aud) {
        body.innerHTML = '<div class="hy-head"><div class="hy-no">' + num + '장</div>' +
          '<h3 class="hy-title">' + esc(hyTitle(num)) + '</h3></div>' +
          (HY_FILE
            ? '<div class="apx-empty">PC 단일 HTML 판은 이 장의 가사·악보를 담을 저장소가 없습니다.<br>음원은 「🎵 음원 추가 불러오기」로 이번 세션에만 담아 들을 수 있습니다.</div>'
            : '<div class="apx-empty">이 장의 가사·악보·음원이 아직 없습니다.<br>파일을 불러오면 여기에서 바로 볼 수 있습니다.</div>' +
              '<button class="hy-load" id="hyNeedLoad" type="button">📥 가사·악보·음원 불러오기</button>');
        if ($('#hyNeedLoad', body)) $('#hyNeedLoad', body).onclick = function () { hyChooseScreen(body); };
        return;
      }
      var mode = st.per[num] || st.mode;
      var hasLy = !!(h && h.lyrics), hasSc = !!blob;
      if (mode === 'score' && !hasSc) mode = hasLy ? 'lyrics' : 'score';
      if (mode === 'lyrics' && !hasLy) mode = hasSc ? 'score' : 'lyrics';
      if (!hasLy && !hasSc) mode = 'lyrics';      /* 음원만 있는 장 */
      var html = '<div class="hy-top">' +
        '<div class="hy-seg" id="hySeg">' +
        '<button data-mode="lyrics" type="button"' + (hasLy ? '' : ' disabled') + '>가사</button>' +
        '<button data-mode="score" type="button"' + (hasSc ? '' : ' disabled') + '>악보</button></div>' +
        '<div class="hy-tools" id="hyTools"></div></div>';
      /* 음원이 있을 때만 플레이어 — 없으면 자리도 차지하지 않습니다 */
      html += '<div class="hy-audio" id="hyAudio"' + (aud ? '' : ' hidden') + '>' +
        '<button class="hy-aplay" id="hyAPlay" type="button" aria-label="재생"><span class="ic play"></span></button>' +
        '<div class="hy-amid">' +
          '<input class="hy-aseek" id="hyASeek" type="range" min="0" max="1000" step="1" value="0" aria-label="재생 위치">' +
          '<div class="hy-atime"><span id="hyACur">0:00</span><span class="sep">/</span><span id="hyADur">0:00</span></div>' +
        '</div>' +
        '<button class="hy-arep" id="hyARep" type="button" aria-pressed="false" aria-label="반복 재생">🔁<span>반복</span></button>' +
        '</div>';
      html += '<div class="hy-head"><div class="hy-no">' + num + '장</div>' +
        '<h3 class="hy-title">' + esc((h && h.title) || (HY_TOC && HY_TOC.titles && HY_TOC.titles[num - 1]) || ('찬송가 ' + num + '장')) + '</h3></div>';
      html += '<div class="hy-pane" id="hyPane"></div>';
      html += '<div class="hy-nav">' +
        '<button class="apx-btn" id="hyPrev" type="button"' + (num <= 1 ? ' disabled' : '') + '>‹ 이전 장</button>' +
        '<span class="pos">' + num + ' / ' + ((HY.list && HY.list.length) ? HY.list[HY.list.length - 1].num : 645) + '</span>' +
        '<button class="apx-btn" id="hyNext" type="button"' + (num >= ((HY.list && HY.list.length) ? HY.list[HY.list.length - 1].num : 645) ? ' disabled' : '') + '>다음 장 ›</button>' +
        '</div>';
      body.innerHTML = html;

      if (aud) hyAudioBind(body, num, aud, hyState());

      $$('#hySeg button', body).forEach(function (b) {
        b.classList.toggle('on', b.dataset.mode === mode);
        b.onclick = function () { if (!b.disabled) draw(b.dataset.mode); };
      });

      function draw(m) {
        var st2 = hyState();
        st2.mode = m;
        st2.per[num] = m;
        hySave(st2);
        $$('#hySeg button', body).forEach(function (x) { x.classList.toggle('on', x.dataset.mode === m); });
        var pane = $('#hyPane', body);
        var tools = $('#hyTools', body);
        /* 가사 화면일 때만 머리 오른쪽(교독문 복사와 같은 자리)에 복사 버튼 */
        setCopyAct(m);
        if (m === 'lyrics') {
          if (!hasLy && !hasSc) {
            tools.innerHTML = '';
            pane.innerHTML = '<div class="apx-empty">이 장의 가사·악보는 아직 없습니다.<br>음원만 들을 수 있습니다.</div>';
            return;
          }
          tools.innerHTML = '<button class="apx-ibtn" id="hyFsDown" type="button" aria-label="글자 작게">가−</button>' +
            '<button class="apx-ibtn" id="hyFsUp" type="button" aria-label="글자 크게">가+</button>';
          pane.innerHTML = hyLyricsHtml(h, st2);
          $('#hyFsDown', body).onclick = function () { st2.fs = Math.max(14, (st2.fs || 18) - 1); hySave(st2); pane.innerHTML = hyLyricsHtml(h, st2); };
          $('#hyFsUp', body).onclick = function () { st2.fs = Math.min(30, (st2.fs || 18) + 1); hySave(st2); pane.innerHTML = hyLyricsHtml(h, st2); };
        } else {
          tools.innerHTML = '<span class="hy-zoom" id="hyZoom">' +
            [1, 1.5, 2].map(function (z) {
              return '<button class="apx-ibtn' + ((st2.zoom || 1) === z ? ' on' : '') + '" data-z="' + z + '" type="button">' + Math.round(z * 100) + '%</button>';
            }).join('') + '</span>';
          pane.innerHTML = '<div class="hy-paper"><div class="hy-score" id="hyScore"><div class="apx-empty">악보를 여는 중…</div></div></div>';
          hyRevoke();
          HY.url = URL.createObjectURL(blob);
          var sc = $('#hyScore', body);
          sc.innerHTML = '<img id="hyImg" alt="' + esc(num + '장 악보') + '" src="' + HY.url + '">';
          applyZoom(st2.zoom || 1);
          $$('#hyZoom button', body).forEach(function (b) {
            b.onclick = function () {
              var z = +b.dataset.z;
              st2.zoom = z; hySave(st2);
              $$('#hyZoom button', body).forEach(function (x) { x.classList.toggle('on', +x.dataset.z === z); });
              applyZoom(z);
            };
          });
          $('#hyImg', body).onclick = function () {
            var z = (hyState().zoom || 1) >= 2 ? 1 : ((hyState().zoom || 1) === 1 ? 1.5 : 2);
            st2.zoom = z; hySave(st2);
            $$('#hyZoom button', body).forEach(function (x) { x.classList.toggle('on', +x.dataset.z === z); });
            applyZoom(z);
          };
        }
      }
      function setCopyAct(m) {
        var acts = $('#apxActs');
        if (!acts) return;
        var on = (m === 'lyrics') && !!(h && h.lyrics);
        acts.innerHTML = on ? '<button class="apx-ibtn" id="hyCopy" type="button">복사</button>' : '';
        if (on) $('#hyCopy').onclick = function () { copyText(hyPlainText(h)); };
      }
      function applyZoom(z) {
        var sc = $('#hyScore', body);
        if (sc) sc.style.width = (z * 100) + '%';
      }
      draw(mode);

      $('#hyPrev', body).onclick = function () { if (num > 1) openHymn1(num - 1, true); };
      $('#hyNext', body).onclick = function () { openHymn1(num + 1, true); };
    }).catch(function (e) {
      body.innerHTML = '<div class="apx-empty">찬송가를 열지 못했습니다.<br>' + esc((e && e.message) || '') + '</div>';
    });
  }

  function hyMetaCached() {
    if (HY.info) return Promise.resolve(HY.info);
    return hyStatus();
  }
  function hyVerses(lyrics) {
    var parts = String(lyrics || '').split(/\n\s*\n/);
    return parts.map(function (p) {
      var lines = p.split('\n');
      var label = '';
      var m = /^\((\d{1,2})\)\s*/.exec(lines[0] || '');
      if (m) { label = m[1] + '절'; lines[0] = lines[0].replace(/^\(\d{1,2}\)\s*/, ''); }
      else if (/^후렴\s*[:：]?/.test(lines[0] || '')) {
        /* 「후렴:」 은 위에 붙는 「후렴」 표시가 대신하므로 줄에서 뺍니다 */
        label = '후렴';
        lines[0] = lines[0].replace(/^후렴\s*[:：]?\s*/, '');
      }
      return { label: label, lines: lines.filter(function (x) { return x.trim() !== ''; }) };
    }).filter(function (v) { return v.lines.length; });
  }
  function hyLyricsHtml(h, st) {
    if (!h || !h.lyrics) return '<div class="apx-empty">이 장의 가사가 없습니다.</div>';
    var vs = hyVerses(h.lyrics);
    return '<div class="hy-lyr" style="--hy-fs:' + (st.fs || 18) + 'px">' +
      vs.map(function (v) {
        return '<div class="hy-verse">' + (v.label ? '<span class="lb">' + esc(v.label) + '</span>' : '') +
          v.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>';
      }).join('') + '</div>';
  }
  /* 복사용 글 — 「찬송가 N장. 제목」 + 절 번호(1. 2. …) · 후렴([후렴]) · 가사 줄바꿈 그대로 */
  function hyPlainText(h) {
    if (!h || !h.lyrics) return '';
    var vs = hyVerses(h.lyrics);
    var numbered = vs.some(function (v) { return /^\d+$/.test(v.label); });
    var verses = vs.filter(function (v) { return v.label !== '후렴'; }).length;
    var autoNum = !numbered && verses > 1;   /* 번호 없는 여러 절은 1. 2. … 로 매깁니다 */
    var k = 0;
    var body = vs.map(function (v) {
      var lines = v.lines.map(function (l) {
        /* 절 안에 섞인 「후렴: …」 줄은 [후렴] 머리말로 */
        var mc = /^\s*후렴\s*[:：]?\s*([\s\S]*)$/.exec(l);
        if (!mc) return l;
        return mc[1] ? '[후렴] ' + mc[1] : '[후렴]';
      });
      var head = lines.shift() || '';
      var label = '';
      if (v.label === '후렴') label = '[후렴]';
      else if (/^\d+$/.test(v.label)) label = v.label + '.';
      else if (autoNum) { k += 1; label = k + '.'; }
      if (label) head = head ? label + ' ' + head : label;
      return [head].concat(lines).join('\n').replace(/^\n+/, '');
    }).filter(function (t) { return t.trim() !== ''; }).join('\n\n');
    return '찬송가 ' + h.num + '장. ' + (h.title || '') + '\n\n' + body;
  }

  /* ---------------- 내보내기 ---------------- */
  window.FLAppendix = {
    mount: mount,
    open: open,
    close: close,
    hymnLabel: function () {
      return hyStatus().then(function (i) { return hySubText(i); })
        .catch(function () { return '가사·악보 파일 불러오기'; });
    },
    isOpen: function () { var el = $('#apx'); return !!(el && el.classList.contains('on')); }
  };
})();
