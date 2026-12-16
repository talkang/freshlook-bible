/* =========================================================
   toc3.js — 성경 목차 3단 (책 | 장 | 절)
   · 왼쪽: 분류 소제목 + 책(약자 · 한글 제목 · 작은 영어 제목)
   · 가운데: 고른 책의 장 / 오른쪽: 고른 책·장의 절
   · 세 열이 각각 따로 스크롤되고, 절을 누르면 본문 그 절로 갑니다.
   · PWA(목차 시트)와 PC(왼쪽 사이드바)가 같은 부품을 씁니다.
   ========================================================= */
(function (global) {
  'use strict';

  var META = global.FLTocMeta || null;

  function esc(s) {
    s = String(s == null ? '' : s);
    if (global.FLColor && FLColor.esc) return FLColor.esc(s);
    return s.replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function allBooks() { return (META && META.books) || []; }

  function metaOf(id) {
    var bs = allBooks();
    for (var i = 0; i < bs.length; i++) if (bs[i].id === id) return bs[i];
    return null;
  }

  var vsCache = {};
  /** 표에 담긴 장별 절 수 (본문을 아직 못 읽었을 때의 기본값) */
  function tableVerseCount(bookId, chap) {
    var b = metaOf(bookId);
    if (!b || !b.vs) return 0;
    var arr = vsCache[b.id];
    if (!arr) { arr = vsCache[b.id] = String(b.vs).split(','); }
    return parseInt(arr[chap - 1], 10) || 0;
  }

  /** 이 책의 영어 제목 — 책 이름이 이미 영문이면 빈 값(중복 표시 방지) */
  function enName(bookId, name) {
    var b = metaOf(bookId);
    if (!b || !b.en) return '';
    var shown = String(name == null ? '' : name);
    if (shown && !/[가-힣]/.test(shown)) return '';      // 한글이 없으면 이미 영어 제목
    return b.en;
  }

  /* ---------- 스크롤 보조 ---------- */
  function scrollRow(col, row, center) {
    if (!col || !row) return;
    var cr = col.getBoundingClientRect();
    var rr = row.getBoundingClientRect();
    var head = col.querySelector('.t3h');          // 붙어 있는 분류 소제목 높이만큼은 비켜야 가리지 않습니다
    var pad = head ? head.offsetHeight : 0;
    var want = center ? (cr.height - rr.height) / 2 : pad + 4;
    var delta = (rr.top - cr.top) - want;
    if (Math.abs(delta) > 3) {
      var top = col.scrollTop + delta;
      var max = col.scrollHeight - col.clientHeight;
      col.scrollTop = Math.max(0, Math.min(top, max));
    }
  }

  /* =========================================================
     create({host, testament, pick, chap, cur, verseCount, onVerse, onChapter})
     ========================================================= */
  function create(o) {
    o = o || {};
    var host = o.host;
    if (!host) throw new Error('FLToc3: host 가 없습니다');
    if (!allBooks().length) {
      host.innerHTML = '<div class="t3empty">목차 자료를 읽지 못했습니다</div>';
      return { reset: function () {}, select: function () {}, refresh: function () {} };
    }

    host.classList.add('toc3');
    /* v1.11.37 — cols:'cv' 면 책 열을 뺀 «장 | 절» 二단만 그립니다(상단 장 번호 창).
       책은 이미 정해져 있으므로 오른쪽 두 열만으로도 바로 고를 수 있습니다. */
    var twoCol = o.cols === 'cv';
    /* v1.11.39 — all:true 면 구약·신약을 가리지 않고 66권을 한 목록으로 잇습니다
       (상단 책 제목 창 · PC 사이드바). 탈님 2026-12-16: 「현재는 구약만 신약만 나오는 것을
       구약 아래로 신약도 이어서 나오게 수정」 */
    var allBooksMode = !!o.all;
    if (twoCol) host.classList.add('t3cv');
    host.innerHTML = twoCol
      ? '<div class="t3col t3c-chaps" data-col="c"></div>' +
        '<div class="t3col t3c-vs" data-col="v"></div>'
      : '<div class="t3col t3c-books" data-col="b"></div>' +
        '<div class="t3col t3c-chaps" data-col="c"></div>' +
        '<div class="t3col t3c-vs" data-col="v"></div>';

    var colBooks = host.querySelector('[data-col="b"]');
    var colChaps = host.querySelector('[data-col="c"]');
    var colVs = host.querySelector('[data-col="v"]');

    var st = {
      all: allBooksMode,
      testament: o.testament === 'nt' ? 'nt' : 'ot',
      pick: o.pick || '01',
      chap: parseInt(o.chap, 10) || 1,
      cur: { bookId: (o.cur && o.cur.bookId) || '', chap: parseInt(o.cur && o.cur.chap, 10) || 0 }
    };

    /* v1.11.32 — 빠른 찾기(초성·약어)로 책 목록을 좁혀 둘 때. null 이면 전체입니다. */
    var filterIds = null;

    function booksOf() {
      if (filterIds) {
        var rank = {};
        filterIds.forEach(function (id, i) { if (!(id in rank)) rank[id] = i; });
        return allBooks().filter(function (b) { return b.id in rank; })
          .sort(function (a, b) { return rank[a.id] - rank[b.id]; });
      }
      if (st.all) return allBooks();
      return allBooks().filter(function (b) {
        return st.testament === 'nt' ? +b.id >= 40 : +b.id <= 39;
      });
    }
    /* 두 열(장|절)만 그릴 때는 책 목록이 없으므로 탭 필터링을 쓰지 않습니다 */
    function booksForReset() {
      return twoCol ? allBooks() : booksOf();
    }

    function chapTotal() {
      var m = metaOf(st.pick);
      return m ? m.nc || 0 : 0;
    }

    /* ---------- 1열: 책 ---------- */
    function renderBooks() {
      if (!colBooks) return;
      if (filterIds && !filterIds.length) {
        colBooks.innerHTML = '<div class="t3empty">맞는 책이 없습니다<br>초성·약어를 지우고 다시 적어 보세요</div>';
        return;
      }
      var out = '', lastG = '', lastT = '';
      booksOf().forEach(function (b) {
        /* 66권을 이어 보일 때는 구약/신약 큰 소제목을 먼저 둡니다 */
        if (st.all) {
          var t = (+b.id >= 40) ? '신약' : '구약';
          if (t !== lastT) {
            out += '<div class="t3t" data-t="' + (+b.id >= 40 ? 'nt' : 'ot') + '">' + esc(t) + '</div>';
            lastT = t;
            lastG = '';                 // 새 권에서 분류 소제목을 다시 적습니다
          }
        }
        if (b.g && b.g !== lastG) {
          out += '<div class="t3h">' + esc(b.g) + '</div>';
          lastG = b.g;
        }
        var cls = 't3b' + (b.id === st.pick ? ' on' : '') + (b.id === st.cur.bookId ? ' cur' : '');
        out += '<button type="button" class="' + cls + '" data-b="' + b.id + '">' +
          '<span class="ab">' + esc(b.abbr || '') + '</span>' +
          '<span class="nm">' + esc(b.name) +
            (b.en ? '<em>' + esc(b.en) + '</em>' : '') + '</span>' +
          '<span class="dot" aria-hidden="true"></span>' +
          '</button>';
      });
      colBooks.innerHTML = out;
    }

    /* ---------- 2열: 장 ---------- */
    function renderChaps() {
      var n = chapTotal(), out = '';
      if (twoCol) {
        var bm = metaOf(st.pick);
        out += '<div class="t3h">' + esc((bm && bm.name) || '') + '</div>';
      }
      for (var c = 1; c <= n; c++) {
        out += '<button type="button" class="t3n' + (c === st.chap ? ' on' : '') + '" data-c="' + c + '">' +
          '<b>' + c + '</b><span class="u">장</span></button>';
      }
      colChaps.innerHTML = out;
    }

    /* ---------- 3열: 절 ---------- */
    function verseTotal() {
      var n = 0;
      if (o.verseCount) { try { n = o.verseCount(st.pick, st.chap) || 0; } catch (e) { n = 0; } }
      if (!n) n = tableVerseCount(st.pick, st.chap);
      return n;
    }

    function renderVs() {
      var n = verseTotal(), out = '';
      /* v1.11.38 — 二단(장|절)은 왼쪽 「장」 열에만 책 이름 머리글이 있어 한 줄씩 어긋났습니다.
         오른쪽 「절」 열에도 머리글을 두어 두 열의 숫자가 같은 줄에 나란히 서게 합니다. */
      if (twoCol) out += '<div class="t3h">절</div>';
      var onCur = (st.pick === st.cur.bookId && st.chap === st.cur.chap);
      for (var v = 1; v <= n; v++) {
        var cls = 't3n' + (onCur && v === st.cur.verse ? ' on' : '');
        out += '<button type="button" class="' + cls + '" data-v="' + v + '">' +
          '<b>' + v + '</b><span class="u">절</span></button>';
      }
      if (!n) out = '<div class="t3empty">절 목록이 없습니다</div>';
      colVs.innerHTML = out;
    }

    function markCur() {
      if (!colBooks) return;
      Array.prototype.forEach.call(colBooks.querySelectorAll('.t3b'), function (el) {
        el.classList.toggle('cur', el.dataset.b === st.cur.bookId);
      });
    }

    /* ---------- 동작 ---------- */
    function select(id, keepScroll) {
      if (!metaOf(id)) return;
      if (id !== st.pick) {
        st.pick = id;
        st.chap = (id === st.cur.bookId && st.cur.chap ? st.cur.chap : 1);
        renderBooks();
        renderChaps();
        renderVs();
        if (!keepScroll) colVs.scrollTop = 0;
        scrollRow(colChaps, colChaps.querySelector('.t3n.on'), true);
        if (colBooks) scrollRow(colBooks, colBooks.querySelector('.t3b.on'), false);
        if (o.onSelect) o.onSelect(st.pick, st.chap);
      }
    }

    function setChap(c) {
      if (c === st.chap) return;
      st.chap = c;
      renderChaps();
      renderVs();
      colVs.scrollTop = 0;
      scrollRow(colChaps, colChaps.querySelector('.t3n.on'), false);
      if (o.onChapter) o.onChapter(st.pick, st.chap);
    }

    host.addEventListener('click', function (e) {
      var t = e.target;
      var b = t.closest ? t.closest('[data-b]') : null;
      if (b) { select(b.dataset.b); return; }
      var c = t.closest ? t.closest('[data-c]') : null;
      if (c) { setChap(parseInt(c.dataset.c, 10)); return; }
      var v = t.closest ? t.closest('[data-v]') : null;
      if (v && o.onVerse) {
        var vn = parseInt(v.dataset.v, 10);
        Array.prototype.forEach.call(colVs.querySelectorAll('.t3n'), function (el) {
          el.classList.toggle('on', el === v);
        });
        o.onVerse(st.pick, st.chap, vn);
      }
    });

    /* 책을 두 번 누르면 그 책 1장으로 (PC 사이드바) */
    host.addEventListener('dblclick', function (e) {
      var b = e.target.closest ? e.target.closest('[data-b]') : null;
      if (b && o.onBookOpen) o.onBookOpen(b.dataset.b);
    });

    var api = {
      /** 시트·사이드바를 열 때 — 지금 읽는 자리로 맞춥니다 */
      reset: function (opt) {
        opt = opt || {};
        if (opt.all !== undefined) st.all = !!opt.all;
        if (opt.testament) st.testament = opt.testament === 'nt' ? 'nt' : 'ot';
        if (opt.cur) {
          st.cur = {
            bookId: opt.cur.bookId || st.cur.bookId,
            chap: parseInt(opt.cur.chap, 10) || st.cur.chap,
            verse: opt.cur.verse
          };
        }
        var list = booksForReset();
        var pick = opt.pick || st.pick;
        var ok = list.some(function (b) { return b.id === pick; });
        if (!ok) pick = list[0] ? list[0].id : (filterIds ? st.pick : (allBooks()[0] || {}).id);
        st.pick = pick;

        var chap = parseInt(opt.chap, 10) || 0;
        if (!chap) chap = (pick === st.cur.bookId && st.cur.chap) ? st.cur.chap : 1;
        var nc = chapTotal() || 1;
        st.chap = Math.max(1, Math.min(chap, nc));

        renderBooks();
        renderChaps();
        renderVs();
        if (colBooks) scrollRow(colBooks, colBooks.querySelector('.t3b.on'), true);
        scrollRow(colChaps, colChaps.querySelector('.t3n.on'), true);
        var curV = colVs.querySelector('.t3n.on');
        if (curV) scrollRow(colVs, curV, true); else colVs.scrollTop = 0;
        return api;
      },
      /** 절 수를 다시 읽습니다 (본문을 새로 불러왔을 때) */
      refresh: function () {
        renderVs();
        return api;
      },
      /** 읽는 자리만 갱신 (열린 시트에서 장이 바뀌었을 때) */
      setCur: function (bookId, chap) {
        st.cur = { bookId: bookId, chap: chap };
        markCur();
        renderChaps();
        renderVs();
        return api;
      },
      select: select,
      /* v1.11.39 — 66권을 이어 보일 때 PC 사이드바의 구약/신약 탭이 그 자리로 데려갑니다 */
      scrollTestament: function (t) {
        if (!colBooks) return;
        var el = colBooks.querySelector('.t3t[data-t="' + (t === 'nt' ? 'nt' : 'ot') + '"]');
        if (el) scrollRow(colBooks, el, false);
      },
      state: st,
      /** 책 1열을 주어진 책들만 보여 줍니다 — null 이면 전체(구약·신약 탭대로) (v1.11.32) */
      filter: function (ids) {
        filterIds = (ids && ids.length) ? ids.slice() : (ids === null || ids === undefined ? null : []);
        renderBooks();
        return api;
      },
      update: function (opt) {
        opt = opt || {};
        if (opt.verse !== undefined) st.cur.verse = opt.verse;
        renderVs();
        return api;
      },
      element: host
    };

    api.reset({ all: st.all, testament: st.testament, pick: st.pick, chap: st.chap, cur: st.cur });
    return api;
  }

  /* =========================================================
     v1.12.4 — 검색 범위(전체 · 대분류 · 중분류 · 소분류)
     · tocmeta 의 책 분류(g) — 율법서·역사서·시가서·예언서·복음서·서신서·묵시록 — 을
       교회에서 쓰는 성경 구조(모세오경 … 요한계시록)로 나눈 중분류입니다.
     · 책 번호(01~66) 순서를 그대로 따릅니다.
         구약 — 모세오경(율법서) 역사서 시가서 대선지서 소선지서(예언서)
         신약 — 복음서 사도행전(역사서) 바울서신 공동서신(서신서) 요한계시록(묵시록)
     ========================================================= */
  var SCOPE_GROUPS = [
    { key: 'law',   name: '모세오경',     test: 'ot', from: 1,  to: 5  },
    { key: 'hist',  name: '역사서',       test: 'ot', from: 6,  to: 17 },
    { key: 'poet',  name: '시가서',       test: 'ot', from: 18, to: 22 },
    { key: 'major', name: '대선지서',     test: 'ot', from: 23, to: 27 },
    { key: 'minor', name: '소선지서',     test: 'ot', from: 28, to: 39 },
    { key: 'gosp',  name: '복음서',       test: 'nt', from: 40, to: 43 },
    { key: 'acts',  name: '사도행전',     test: 'nt', from: 44, to: 44 },
    { key: 'paul',  name: '바울서신',     test: 'nt', from: 45, to: 57 },
    { key: 'cath',  name: '공동서신',     test: 'nt', from: 58, to: 65 },
    { key: 'rev',   name: '요한계시록',   test: 'nt', from: 66, to: 66 }
  ];
  function scopeGroups() {
    return SCOPE_GROUPS.map(function (g) {
      return { key: g.key, name: g.name, test: g.test, from: g.from, to: g.to };
    });
  }
  function scopeGroup(key) {
    for (var i = 0; i < SCOPE_GROUPS.length; i++) if (SCOPE_GROUPS[i].key === key) return SCOPE_GROUPS[i];
    return null;
  }
  /* 범위에 드는 책 id 목록. scope = { lv:'all'|'test'|'group'|'book', test:'ot'|'nt', grp:'law'…, book:'01'… } */
  function scopeIds(books, scope) {
    books = books || [];
    scope = scope || { lv: 'all' };
    var out = [];
    if (!books.length) return out;
    if (scope.lv === 'test') {
      var nt = scope.test === 'nt';
      books.forEach(function (b) { if ((+b.id >= 40) === nt) out.push(b.id); });
      return out;
    }
    if (scope.lv === 'group') {
      var g = scopeGroup(scope.grp);
      if (!g) { books.forEach(function (b) { out.push(b.id); }); return out; }
      books.forEach(function (b) { var n = +b.id; if (n >= g.from && n <= g.to) out.push(b.id); });
      return out;
    }
    if (scope.lv === 'book') {
      var has = false;
      books.forEach(function (b) { if (b.id === scope.book) has = true; });
      if (has) out.push(scope.book);
      return out;
    }
    books.forEach(function (b) { out.push(b.id); });
    return out;
  }
  /* v1.12.5 — 중분류 칩에 넣는 «책 약어 범위» (창~신 · 수~에 …).
     탈님이 검색 중분류에서 그 분류에 어떤 책들이 드는지 한눈에 보이게 해 달라고 했습니다. */
  var SCOPE_RANGE = {
    law: '창~신', hist: '수~에', poet: '욥~아', major: '사~단', minor: '호~말',
    gosp: '마~요', acts: '행', paul: '롬~몬', cath: '히~유', rev: '계'
  };
  function scopeRange(key) { return SCOPE_RANGE[key] || ''; }
  function abbrOf(b) {
    if (b && b.abbr) return b.abbr;
    return ((b && b.name) || '').slice(0, 2);
  }
  /* 범위에 드는 책들의 약어 (창 · 출 · 레 …) — index.json 의 abbr 을 씁니다 */
  function scopeAbbrs(books, scope) {
    books = books || [];
    var ids = scopeIds(books, scope), out = [];
    for (var i = 0; i < books.length; i++) {
      if (ids.indexOf(books[i].id) >= 0) out.push(abbrOf(books[i]));
    }
    return out;
  }

  function scopeLabel(books, scope) {
    books = books || [];
    scope = scope || { lv: 'all' };
    if (scope.lv === 'test') return scope.test === 'nt' ? '신약' : '구약';
    if (scope.lv === 'group') { var g = scopeGroup(scope.grp); return g ? g.name : '전체'; }
    if (scope.lv === 'book') {
      for (var i = 0; i < books.length; i++) if (books[i].id === scope.book) return books[i].name;
      return '전체';
    }
    return '전체';
  }

  global.FLToc3 = {
    create: create,
    enName: enName,
    verseCount: tableVerseCount,
    meta: metaOf,
    books: allBooks,
    scopeGroups: scopeGroups,
    scopeRange: scopeRange,
    scopeAbbrs: scopeAbbrs,
    abbrOf: abbrOf,
    scopeGroup: scopeGroup,
    scopeIds: scopeIds,
    scopeLabel: scopeLabel
  };
})(typeof window !== 'undefined' ? window : this);
