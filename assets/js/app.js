/* =========================================================
   app.js — 레마 바이블 PWA
   ========================================================= */
(function () {
  'use strict';

  const LS_SET = 'fl.settings.v1';
  const LS_THEME = 'fl.theme.v1';
  const LS_POS = 'fl.pos.v1';
  const LS_CUSTOM = 'fl.custom.v1';        // 옛 단일 본문 기록 (번역본으로 옮겨 옵니다)
  const LS_TR = 'fl.tr.v1';                // { active: 번역본 id, order: [id, ...] }
  const LS_CMP = 'fl.cmp.v1';              // { aux: [번역본 id, ...] } — 화면 분할 비교의 2·3번 칸
  const DB_NAME = 'fl-bible';
  const DB_VER = 5;   // v5: hymn_audio(찬송가 음원) 저장소 추가 — 기존 저장소·자료는 그대로
  const ST_DOCS = 'docs';                  // 옛 저장소 (마이그레이션용으로만 읽습니다)
  const ST_TR = 'translations';            // 번역본 목록 (id → {id,name,index,…})
  const ST_TRB = 'transbooks';             // 번역본별 책 ("id:책번호" → book)
  const BUILTIN = 'builtin';               // 내장 새번역

  const S = {
    index: null,
    books: {},          // "번역본id:책번호" → book (지금 불러온 책 캐시)
    bookId: '01',
    chap: 1,
    opts: { mode: 'all', fs: 17, font: 'mixed', nameemph: 1, headfont: 1, fw: 'normal',
            lh: 1.95, fn: 1, xref: 1, tp: 1, strong: 'tap',
            kings: 1,       // 왕 정보 각주 — 이름 뒤 ‘왕’ 배지 (v1.11.10)
            cont: 1 },      // 한 권 이어 읽기(1) / 한 장씩 보기(0) — v1.11.8
    contActive: false,   // 지금 화면이 한 권 이어 읽기로 그려졌는가
    pinchFs: null,       // 본문 핀치로 키운 글자 크기 (null = 설정의 기본 크기)
    trId: BUILTIN,      // 지금 읽는 번역본
    trList: [],         // [{id,name,books,verses,builtin}]
    cmpAux: [],         // 화면 분할 비교의 2·3번 칸 (주 번역본은 뺀 보조 번역본)
    cmpIds: [],         // [주 번역본, ...보조] — 최대 3개
    cmpBooks: null,     // 비교 중인 번역본별 지금 책
    cmpVerse: 0,        // 마지막으로 맞춘 절
    curVerse: 0,        // 지금 보고 있는 절 (목차 창이 이 자리를 골라 보여 줍니다 — v1.11.37)
    builtinIndex: null, // 내장 index.json
    builtinName: '표준새번역',
    builtinMeta: null,  // 내장 책 소개 (장르·개요) — 불러온 번역본에도 붙입니다
    hasBuiltin: true,   // 내장 본문이 서버에 있는가
    memTr: {},          // 저장소가 막힌 환경에서 이번 실행동안만 쓰는 번역본
    pending: null,      // 이름 입력 대기 {parsed, file, renameId}
    installEvent: null,
    xref: null,         // {book:'66', chapters:{'1':[...]}, ...} 구약 연결 주석
    xrefCh: null,       // 지금 장의 주석 항목
    strongOk: false     // 관주·원어팩을 쓸 수 있는가 (FLStrong 이 알려 줁니다)
  };

  function trName(id) {
    const t = S.trList.find(x => x.id === id);
    if (t) return t.name;
    if (id === BUILTIN) return S.builtinName || '표준새번역';
    return '';
  }
  function currentTr() {
    return S.trList.find(x => x.id === S.trId) || null;
  }

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* ---------------- 저장소 ---------------- */
  function saveSettings() {
    try { localStorage.setItem(LS_SET, JSON.stringify(S.opts)); } catch (e) {}
  }
  function loadSettings() {
    let saved = null;
    try {
      const raw = localStorage.getItem(LS_SET);
      if (raw) saved = JSON.parse(raw);
      if (saved) Object.assign(S.opts, saved);
    } catch (e) {}
    // 옛 '글꼴: 명조/고딕' 설정을 새 '한글 글꼴'로 옮깁니다 (고딕을 골랐던 분만 고딕 유지)
    if (saved && saved.font === undefined && saved.fam !== undefined) {
      S.opts.font = saved.fam === 'sans' ? 'sans' : 'mixed';
    }
    delete S.opts.fam;
  }
  function savePos() {
    try {
      // 한 권 이어 읽기에서는 '지금 보이는 장 안에서의 자리'로 적습니다 —
      // 다시 열 때 그 장을 맨 위에 두고 같은 자리로 갈 수 있도록 (v1.11.8)
      let y = window.scrollY;
      if (S.contActive) {
        const cur = contVisible();
        if (cur) y = Math.max(0, Math.round(foldTopY() - cur.getBoundingClientRect().top));
      }
      localStorage.setItem(LS_POS, JSON.stringify({ b: S.bookId, c: S.chap, y: y }));
    } catch (e) {}
  }

  /* ---------------- 테마 (다크 / 화이트) ---------------- */
  function readTheme() {
    try {
      const t = localStorage.getItem(LS_THEME);
      if (t === 'light' || t === 'dark') return t;
    } catch (e) {}
    return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  }

  function applyTheme(t, save) {
    const light = t === 'light';
    document.documentElement.setAttribute('data-theme', light ? 'light' : 'dark');

    const btn = $('#btn-theme');
    if (btn) {
      const glyph = btn.querySelector('.tglyph');
      const tx = $('#btn-theme-tx');
      if (glyph) glyph.textContent = light ? '☾' : '☀';
      if (tx) tx.textContent = light ? '다크' : '화이트';
      const label = light ? '다크 모드로 전환' : '화이트 모드로 전환';
      btn.setAttribute('aria-label', label);
      btn.setAttribute('title', label);
      btn.setAttribute('aria-pressed', String(light));
    }

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', light ? '#FFFFFF' : '#000000');
    const sub = $('#themeSub');
    if (sub) sub.textContent = light ? 'White Mode' : 'Dark Mode';
    $$('#seg-theme button').forEach(b =>
      b.classList.toggle('on', b.dataset.v === (light ? 'light' : 'dark')));

    if (save) {
      try { localStorage.setItem(LS_THEME, light ? 'light' : 'dark'); } catch (e) {}
    }
  }

  function toggleTheme() {
    const next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    applyTheme(next, true);
    toast(next === 'light' ? '화이트 모드' : '다크 모드');
  }

  /* IndexedDB — 번역본 목록·번역본별 책 보관
     v1 의 'docs' 저장소(옛 단일 본문)는 그대로 두고, v2 에서 두 저장소를 더 만듭니다. */
  function idb() {
    return new Promise((res, rej) => {
      const r = indexedDB.open(DB_NAME, DB_VER);
      r.onupgradeneeded = () => {
        const db = r.result;
        if (!db.objectStoreNames.contains(ST_DOCS)) db.createObjectStore(ST_DOCS);
        if (!db.objectStoreNames.contains(ST_TR)) db.createObjectStore(ST_TR);
        if (!db.objectStoreNames.contains(ST_TRB)) db.createObjectStore(ST_TRB);
        if (!db.objectStoreNames.contains('hymns')) db.createObjectStore('hymns');
        if (!db.objectStoreNames.contains('hymn_scores')) db.createObjectStore('hymn_scores');
        if (!db.objectStoreNames.contains('hymn_meta')) db.createObjectStore('hymn_meta');
        if (!db.objectStoreNames.contains('hymn_audio')) db.createObjectStore('hymn_audio');
        ['xref_book', 'inter_book', 'lex_ko', 'lex_en', 'lex_index', 'strong_meta']
          .forEach(n => { if (!db.objectStoreNames.contains(n)) db.createObjectStore(n); });
      };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function idbSet(store, key, val) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(val, key);
      tx.oncomplete = () => res();
      tx.onerror = () => rej(tx.error);
    });
  }
  async function idbGet(store, key) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).get(key);
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }
  async function idbDel(store, key) {
    const db = await idb();
    return new Promise((res) => {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  }
  async function idbAll(store) {
    const db = await idb();
    return new Promise((res) => {
      const tx = db.transaction(store, 'readonly');
      const req = tx.objectStore(store).getAll();
      req.onsuccess = () => res(req.result || []);
      req.onerror = () => res([]);
    });
  }
  async function idbDelPrefix(store, prefix) {
    const db = await idb();
    return new Promise((res) => {
      const tx = db.transaction(store, 'readwrite');
      const st = tx.objectStore(store);
      const req = st.openKeyCursor(IDBKeyRange.bound(prefix, prefix + '\uffff'));
      req.onsuccess = () => {
        const cur = req.result;
        if (!cur) return;
        st.delete(cur.key);
        cur.continue();
      };
      tx.oncomplete = () => res();
      tx.onerror = () => res();
    });
  }

  /* ---------------- 데이터 ----------------
     내장 새번역은 data/ 에서, 불러온 번역본은 IndexedDB 에서 책 하나씩 읽습니다. */
  async function loadBuiltinMeta() {
    if (S.builtinMeta) return S.builtinMeta;
    try {
      const r = await fetch('data/index.json');
      if (r.ok) {
        const d = await r.json();
        if (d && Array.isArray(d.books) && d.books.length) {
          S.builtinIndex = d;
          S.builtinName = d.translation || '표준새번역';
          const map = {};
          for (const b of d.books) map[b.id] = b;
          S.builtinMeta = map;
        }
      }
    } catch (e) {}
    return S.builtinMeta;
  }

  async function loadIndex() {
    if (S.trId === BUILTIN) {
      if (!S.hasBuiltin) { S.index = null; return; }
      await loadBuiltinMeta();
      S.index = S.builtinIndex || null;
      return;
    }
    const t = currentTr() || await idbGet(ST_TR, S.trId);
    S.index = (t && t.index) || null;
  }

  /* 한 번역본의 책 하나 — 여러 번역본의 같은 책·장을 동시에 불러올 수 있게
     번역본 id 를 받습니다. 내장 본문은 data/ 에서, 불러온 번역본은 IndexedDB 에서 읽습니다. */
  async function getBookFor(trId, id) {
    const key = trId + ':' + id;
    if (S.books[key]) return S.books[key];
    let b = null;
    const mem = S.memTr[trId];
    if (mem && mem.books && mem.books[id]) b = mem.books[id];
    else if (trId === BUILTIN) {
      try {
        const r = await fetch('data/books/' + id + '.json');
        if (r.ok) b = await r.json();
      } catch (e) { b = null; }
    } else {
      b = await idbGet(ST_TRB, key);
    }
    if (b) S.books[key] = b;
    return b;
  }
  function getBook(id) { return getBookFor(S.trId, id); }

  function bookMeta(id) {
    return (S.index.books || []).find(b => b.id === id);
  }

  /* ---------------- 구약 연결 주석 (저작권 없는 자체 정리 자료) ----------------
     앱 본문(data/books)과 따로 두고, 요한계시록을 열 때 한 번만 받아 둡니다. */
  async function loadXref(bookId) {
    if (bookId !== '66') return null;     // 지금은 요한계시록 주석만 있습니다
    if (S.xref && S.xref.book === bookId) return S.xref;
    if (S.xrefTried && S.xrefTried[bookId]) return S.xref && S.xref.book === bookId ? S.xref : null;
    S.xrefTried = S.xrefTried || {};
    S.xrefTried[bookId] = true;
    try {
      const r = await fetch('data/xref/rev.json');
      if (!r.ok) return null;
      const d = await r.json();
      if (!d || d.book !== bookId) return null;
      S.xref = d;
      return d;
    } catch (e) { return null; }
  }
  function xrefOf(bookId, chap) {
    if (!S.xref || S.xref.book !== bookId) return null;
    return (S.xref.chapters && S.xref.chapters[String(chap)]) || null;
  }

  /* ---------------- 소제목 연대 (저작권 없는 자체 정리 자료) ----------------
     책·장·절 범위로 적힌 연대표를 한 번만 받아 두고, 장을 그릴 때 넘깁니다. */
  async function loadChronology() {
    if (S.chron) return S.chron;
    if (S.chronTried) return null;
    S.chronTried = true;
    try {
      const r = await fetch('data/chronology.json');
      if (!r.ok) return null;
      const d = await r.json();
      S.chron = (d && d.books) ? d : null;
      return S.chron;
    } catch (e) { return null; }
  }

  /* ---------------- 프레시룩 구조 (소제목·단락·시가 연·박스) ----------------
     목차(66권 1,831항목)와 PDF 추출 자료로 만든 공용 구조를 한 번만 받아 둡니다.
     어떤 번역본을 그리든 이 구조로 소제목·단락·박스를 다시 세웁니다 (v1.11.0). */
  async function loadStructure() {
    if (window.FLStruct && FLStruct.ready()) return FLStruct.data();
    if (S.structTried) return null;
    S.structTried = true;
    try {
      const r = await fetch('data/freshlook-structure.json');
      if (!r.ok) return null;
      const d = await r.json();
      if (!d || !d.books) return null;
      FLStruct.set(d);
      return d;
    } catch (e) { return null; }
  }

  /* ---------------- 글꼴 · 글자 굵기 (v1.10.0) ---------------- */
  const FONTS = {
    mixed: { label: '표준(혼합)', desc: '명조 본문 + 고딕 인명·지명' },
    serif: { label: 'NotoSerif', desc: '전체 명조' },
    sans: { label: 'NotoSans', desc: '전체 고딕' },
    default: { label: '기본 글꼴', desc: '시스템 기본' },
    pretendard: { label: '프리텐다드', desc: 'Pretendard' }
  };
  const FWS = { thin: '얇게', normal: '보통', bold: '굵게' };
  function fontKind() { return FONTS[S.opts.font] ? S.opts.font : 'mixed'; }
  function fwKind() { return FWS[S.opts.fw] ? S.opts.fw : 'normal'; }
  /* 삼위 호칭 글꼴 (v1.11.21) — 하나님·예수님·성령님만 고딕/명조를 고릅니다.
     기본은 고딕이고(인명·지명처럼), 고른 값은 따로 fl.divineFont.v1 에 남깁니다. */
  const LS_DIVINE = 'fl.divineFont.v1';
  function divineKind() {
    try { return localStorage.getItem(LS_DIVINE) === 'serif' ? 'serif' : 'gothic'; } catch (e) { return 'gothic'; }
  }
  function setDivineKind(v) {
    const k = v === 'serif' ? 'serif' : 'gothic';
    try { localStorage.setItem(LS_DIVINE, k); } catch (e) {}
    applyOptions();
  }
  /* 원어 보기 3단 (v1.10.10) — 점선 밑줄 · 작은 코드 · 표시 숨김
     예전 설정 값(tap·line·off)도 새 3단으로 옮겨 읽습니다. */
  const STRONG_MODES = ['dot', 'code', 'hide'];
  function strongMode() {
    const v = S.opts.strong;
    if (STRONG_MODES.indexOf(v) >= 0) return v;
    if (v === 'off') return 'hide';
    return 'dot';
  }

  /* 프리텐다드는 고를 때만 내려받습니다 (처음부터 모두 받지 않도록) */
  function ensurePretendard() {
    if (document.getElementById('fl-pretendard')) return;
    const l = document.createElement('link');
    l.id = 'fl-pretendard';
    l.rel = 'stylesheet';
    l.href = 'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css';
    document.head.appendChild(l);
  }

  /* ---------------- 화면 폭에 따른 글자 크기 보정 (v1.10.20) ----------------
     갤럭시 폴드처럼 접은 화면과 펼친 화면의 화면 배율(DPI)이 다른 기기에서는 같은 CSS px 이
     펼친 화면에서 더 크게 보입니다. 그래서 폭 600px 이상(펼친 화면·태블릿)에서는 기본 크기의
     85% 로 그려 두 화면의 체감 크기를 비슷하게 맞춥니다. 17px → 14.5px, 20px → 17px.
     · S.opts.fs 는 '기본 크기'(접은 화면 기준), S.pinchFs 는 핀치로 키운 크기(같은 기준)
     · 화면에 실제로 그려지는 값은 늘 effectiveFs() 를 거쳐 --fs · --fs-base 에 들어갑니다 */
  const WIDE_FS_MIN = 600;        // 이 폭부터 '펼친 화면(넓은 화면)'으로 봅니다
  const WIDE_FS_SCALE = 0.85;     // 펼친 화면에서 줄여 그리는 비율
  const FS_MAX = 36;              // 핀치로 키울 수 있는 최대 크기(화면에 보이는 값)
  function isWideFs() { return window.innerWidth >= WIDE_FS_MIN; }
  function effectiveFs(rawFs) {
    const f = Number(rawFs) > 0 ? Number(rawFs) : 17;
    if (!isWideFs()) return f;
    return Math.max(12, Math.round(f * WIDE_FS_SCALE * 2) / 2);   // 0.5px 단위
  }
  function rawFsNow() { return S.pinchFs !== null ? S.pinchFs : S.opts.fs; }
  /* 핀치로 기억하는 값의 위·아래 — 화면에 보이는 크기(effectiveFs) 기준입니다
     · 아래: 지금 화면의 기본 크기(설정값) — 그 밑으로는 내려가지 않습니다
     · 위: 36px (펼친 화면은 0.85 로 줄어 보이므로 기억값을 그만큼 크게 잡습니다) */
  function pinchMaxRaw() {
    return isWideFs() ? Math.round(FS_MAX / WIDE_FS_SCALE * 2) / 2 : FS_MAX;
  }
  function applyEffectiveFs() {
    const px = effectiveFs(rawFsNow());
    const root = document.documentElement;
    root.style.setProperty('--fs', px + 'px');
    root.style.setProperty('--fs-base', px + 'px');   // 비교 칸은 이 값에서 조금 줄여 씁니다
    root.setAttribute('data-fs-wide', isWideFs() ? '1' : '0');
    return px;
  }

  /* ---------------- 화면 ---------------- */
  function applyOptions() {
    const o = S.opts;
    const root = document.documentElement;
    S.pinchFs = null;   // 설정에서 크기를 바꾸면 핀치로 키운 글자도 기본 크기로 돌아갑니다
    applyEffectiveFs();  // 폭에 맞는 크기로 (펼친 화면이면 85%)
    root.style.setProperty('--lh', String(o.lh));
    // 글꼴·굵기는 CSS 변수 대신 html 속성으로 넘깁니다 (app.css 의 data-* 규칙)
    const kind = fontKind();
    root.setAttribute('data-font', kind);
    root.setAttribute('data-fw', fwKind());
    root.setAttribute('data-nameemph', o.nameemph === 0 ? '0' : '1');
    root.setAttribute('data-headfont', o.headfont === 0 ? '0' : '1');
    root.setAttribute('data-divine-font', divineKind());
    // 색상 모드도 html 속성으로 넘깁니다 — app.css 가 색만 돌리고 고딕·굵기는 남깁니다
    root.setAttribute('data-mode', o.mode || 'all');
    root.setAttribute('data-strong', strongMode());
    if (kind === 'pretendard') ensurePretendard();
    document.body.classList.toggle('hide-fn', !o.fn);
    document.body.classList.toggle('hide-xr', !o.xref);
    document.body.classList.toggle('hide-tp', !o.tp);
    document.body.classList.toggle('hide-kb', o.kings === 0);
    const modeName = { all: '전체 색상', essential: '핵심 색상', plain: '기본 흑백' }[o.mode];
    $('#btn-mode').textContent = modeName;
    $('#btn-mode').dataset.mode = o.mode;
    $$('#seg-mode button').forEach(b => b.classList.toggle('on', b.dataset.v === o.mode));
    $$('#seg-lh button').forEach(b => b.classList.toggle('on', String(b.dataset.v) === String(o.lh)));
    $$('#seg-fn button').forEach(b => b.classList.toggle('on', String(b.dataset.v) === String(o.fn)));
    $$('#seg-xref button').forEach(b => b.classList.toggle('on', String(b.dataset.v) === String(o.xref)));
    $$('#seg-tp button').forEach(b => b.classList.toggle('on', String(b.dataset.v) === String(o.tp)));
    $$('#seg-kb button').forEach(b => b.classList.toggle('on', String(b.dataset.v) === String(o.kings === 0 ? 0 : 1)));
    $$('#seg-cont button').forEach(b => b.classList.toggle('on', b.dataset.v === (+o.cont !== 0 ? '1' : '0')));
    $$('#seg-strong button').forEach(b => b.classList.toggle('on', b.dataset.v === strongMode()));
    $$('#fontcards .fcard').forEach(b => b.classList.toggle('on', b.dataset.v === kind));
    $$('#seg-fw button').forEach(b => b.classList.toggle('on', b.dataset.v === fwKind()));
    const swName = $('#sw-nameemph');
    if (swName) swName.setAttribute('aria-checked', o.nameemph === 0 ? 'false' : 'true');
    const swHead = $('#sw-headfont');
    if (swHead) swHead.setAttribute('aria-checked', o.headfont === 0 ? 'false' : 'true');
    $$('#seg-divine button').forEach(b => b.classList.toggle('on', b.dataset.v === divineKind()));
    $('#fs-val').textContent = o.fs;
    const sum = $('#fontSummary');
    if (sum) sum.textContent = FONTS[kind].label + ' · ' + FONTS[kind].desc + ' · 굵기 ' + FWS[fwKind()];
  }

  /* ---------------- 화면 분할 비교 (v1.10.16) ----------------
     지금 읽는 번역본을 1번 칸으로 두고, 2번·3번 칸에 다른 번역본을 더해
     같은 책·장을 나란히 놓습니다(최대 3개). 고른 칸은 localStorage 에 남겨
     다음에 열 때도 이어지고, 지운 번역본은 부를 때 자동으로 정리합니다.
     · 어떤 화면 폭에서도 좌우 2단·3단 (칸마다 따로 세로 스크롤) — v1.10.22
     · 어느 칸에서든 절 번호를 누르면 다른 칸도 그 절로 맞춰집니다.
       (같은 칸의 같은 절 번호를 0.7초 안에 두 번 누르면 그 절의 관주·원어가 열립니다) */
  function noteKeyOf(trId, bookId, chap) { return trId + '|' + bookId + '|' + chap; }

  /* 저장된 비교 칸을 지금 번역본 목록에 맞춤 — 지운 번역본·중복·주 번역본은 뻰다 */
  function syncCmp() {
    const have = {};
    S.trList.forEach(t => { have[t.id] = 1; });
    const before = JSON.stringify(S.cmpAux || []);
    const aux = [];
    (S.cmpAux || []).forEach(id => {
      if (!id || id === S.trId || aux.indexOf(id) >= 0 || !have[id]) return;
      if (aux.length < 2) aux.push(id);
    });
    S.cmpAux = aux;
    S.cmpIds = [S.trId].concat(aux);
    // 지운 번역본·주 번역본이 섮여 있었으면 저장된 목록도 함께 정리합니다
    if (JSON.stringify(aux) !== before) saveCmp();
    return S.cmpIds;
  }
  function cmpIds() { return syncCmp(); }
  function cmpActive() { return cmpIds().length > 1; }

  function saveCmp() {
    try { localStorage.setItem(LS_CMP, JSON.stringify({ aux: S.cmpAux || [] })); } catch (e) {}
  }
  function loadCmp() {
    let st = null;
    try { st = JSON.parse(localStorage.getItem(LS_CMP) || 'null'); } catch (e) {}
    S.cmpAux = (st && Array.isArray(st.aux)) ? st.aux.slice(0, 2) : [];
    return syncCmp();
  }

  /* 그 칸 번역본의 지금 책 — 칸 안의 난외주·그 절 본문을 그 칸 번역본으로 보여 줄 때 */
  function colBook(trId) {
    if (!trId || trId === S.trId) return S.book;
    return (S.cmpBooks && S.cmpBooks[trId]) || null;
  }

  function secCountOf(book, chap) {
    if (window.FLStruct && FLStruct.ready() && book) return FLStruct.headCount(book.id, chap);
    const chObj = book && book.ch && book.ch[chap - 1];
    return ((chObj && chObj.b) || []).filter(b => b.k === 'h' && b.l !== 2).length;
  }

  /* 책 개요·장 제목(큰 숫자)은 분할 그리드 위에 한 번만 — 세로 공간을 아낌없이 셉니다 */
  function chapterHeadHtml(book, chap, secCount, xrItems, cmpN) {
    if (!book) return '';
    const bnEn = enNameOf(book.id, book.name);
    const label = cmpN > 1 ? '번역본 ' + cmpN + '개 비교' : (trName(S.trId) || '표준새번역');
    return '<div class="chap-head">' +
      '<div class="eyebrow">' + esc(book.name) +
        (bnEn ? '<span class="en">' + esc(bnEn) + '</span>' : '') + '</div>' +
      '<h1>' + chap + '</h1>' +
      '<div class="meta">' + esc(label) + ' · ' + book.nc + '장' +
        (secCount ? ' · 소제목 ' + secCount + '개' : '') +
        (xrItems ? '<button type="button" class="xr-open" id="xrOpen">✦ 구약 연결 ' +
          xrItems.length + '항목</button>' : '') +
        (cmpN > 1 ? '<button type="button" class="cmp-one" data-cmp-one="1">1단 보기</button>' : '') +
      '</div>' +
      (cmpN > 1 ? '<p class="cmp-hint">절 번호를 누르면 칸이 함께 맞춰지고, 같은 절 번호를 두 번 누르면 그 절의 관주·원어가 열립니다</p>' : '') +
    '</div>';
  }

  /* 한 칸의 본문 — 그 번역본의 책으로 그리고, 난외주는 번역본별로 따로 보관합니다 */
  function colBodyHtml(trId, book, chap, xrItems, chron, tpBanners) {
    if (!book) return '<div class="empty">이 번역본에는 이 책이 없습니다</div>';
    const chObj = book.ch && book.ch[chap - 1];
    if (!chObj) return '<div class="empty">이 번역본에는 ' + chap + '장이 없습니다</div>';
    return FLRender.renderChapter(book, chObj, {
      mode: S.opts.mode,
      xref: S.opts.xref ? xrItems : null,
      showXref: !!S.opts.xref,
      torahBanners: S.opts.tp ? tpBanners : null,
      strongMode: strongMode(),
      chronology: chron,
      noteKey: noteKeyOf(trId, book.id, chap)
    });
  }

  function cmpHeadHtml(trId, i, n) {
    const list = S.trList.length ? S.trList : [{ id: trId, name: trName(trId) || '본문' }];
    const opts = list.map(t => '<option value="' + esc(t.id) + '"' +
      (t.id === trId ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('');
    return '<span class="cmp-no" aria-hidden="true">' + (i + 1) + '</span>' +
      '<span class="cmp-pick"><select class="cmp-sel" data-cmp-sel="' + i + '" aria-label="' + (i + 1) +
        '번 칸 번역본 고르기">' + opts + '</select><i aria-hidden="true">▾</i></span>' +
      (i === 0
        ? '<button type="button" class="cmp-btn one" data-cmp-one="1" title="1단 보기로 돌아갑니다">1단</button>'
        : '<button type="button" class="cmp-btn" data-cmp-x="' + i + '" title="이 칸을 닫습니다" aria-label="' +
          esc(trName(trId) || '') + ' 칸 닫기">✕</button>');
  }

  function renderCompare(mainBook, books, xrItems, chron, tpBanners) {
    const ids = cmpIds();
    S.cmpBooks = books;
    const cols = ids.map((trId, i) => {
      let body = colBodyHtml(trId, books[trId], S.chap, xrItems, chron, tpBanners);
      // 1번 칸만 #v1·#xrChap 같은 앵커 id 를 갖고, 2·3번 칸은 id 를 거둠니다
      if (i > 0) body = body.replace(/(\s)id="/g, '$1data-oldid="');
      return '<section class="cmp-col" data-cmp-tr="' + esc(trId) + '" data-ci="' + i + '">' +
        '<div class="cmp-head">' + cmpHeadHtml(trId, i, ids.length) + '</div>' +
        '<div class="cmp-body" data-ci="' + i + '">' + body + '</div>' +
      '</section>';
    }).join('');
    $('#chapter').innerHTML =
      chapterHeadHtml(mainBook || S.book, S.chap, secCountOf(mainBook || S.book, S.chap), xrItems, ids.length) +
      '<div class="cmp-grid cols-' + ids.length + '">' + cols + '</div>';
    document.body.classList.add('cmp-on');
    stampIdsIn($('#chapter'));
    if (window.FLKings) $$('#chapter .cmp-col').forEach(col =>
      FLKings.decorate(col.querySelector('.cmp-body') || col, S.bookId, S.chap));
    fitCmpBody();
    if (S.cmpVerse) setTimeout(() => alignCmp(S.cmpVerse, null, true), 80);
  }

  /* 칸 높이 — 화면에 꽉 차게. 좁은 화면에서도 좌우 분할이라 같은 기준을 씁니다 (v1.10.22)
     · 예전에는 600px 미만에서 42dvh 로 줄였는데, 이제 칸이 세로로 쌓이지 않으므로
       접힌 폰에서도 칸 아래 빈 곳 없이 화면 높이를 꽉 채웁니다 */
  function fitCmpBody() {
    const grid = $('#chapter .cmp-grid');
    if (!grid) return;
    const gt = grid.getBoundingClientRect();
    const top = Math.max(0, gt.top);
    /* 칸 머리(번역본 고르기 줄)가 그리드 위쪽에서 차지하는 높이까지 빼야
       칸 아래가 하단 바에 가리지 않고 화면 끝에서 정확히 멈춥니다 */
    const body = grid.querySelector('.cmp-body');
    const headH = body ? Math.max(0, Math.round(body.getBoundingClientRect().top - gt.top)) : 0;
    const bar = $('.bottom');
    const bh = bar ? bar.getBoundingClientRect().height : 56;
    const avail = Math.round(window.innerHeight - top - headH - bh - 14);
    grid.style.setProperty('--cmp-h', Math.max(220, avail) + 'px');
  }

  /* ---------------- 갤럭시 폴드 접힘·펼침 — 폭이 바뀌어도 읽던 절을 그 자리에 (v1.10.19) ----------------
     · 스크롤할 때마다 화면 위(.bar 아래)에 가장 먼저 보이는 절(또는 소제목)을 가볍게 기억합니다
     · 접히거나 펴져 줄바꿈이 다시 잡히면(resize) 그 절이 같은 높이에 오도록 scrollTo 로 보정합니다
     · 비교 모드에서는 칸마다(.cmp-body) 읽던 절을 따로 기억해 칸 안의 자리도 지킵니다
     · 글자 크기(--fs·--fs-base)는 건드리지 않아 핀치로 키운 크기도 접었다 펴도 그대로입니다 */
  const FOLD = { win: null, cols: [], timer: 0, lastW: window.innerWidth, lastH: window.innerHeight,
                 lastWide: window.innerWidth >= 600, adjusting: false, raf: 0 };

  function foldTopY() {
    const bar = $('.bar');
    return bar ? Math.max(0, Math.round(bar.getBoundingClientRect().bottom)) : 0;
  }

  /* topY~bottomY 사이에 처음 걸리는 절·소제목과 topY 로부터의 높이(px) */
  function foldPickIn(root, topY, bottomY) {
    if (!root) return null;
    const els = root.querySelectorAll('[data-v], .h1, .h2');
    for (let i = 0; i < els.length; i++) {
      const el = els[i];
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) continue;      // 숨어 있는 곳
      if (r.bottom <= topY) continue;           // 이미 위로 지나간 것
      if (r.top >= bottomY) break;              // 아직 아래 — 문서 순서라 더 볼 필요가 없습니다
      return { el: el, off: Math.round(r.top - topY) };
    }
    return null;
  }

  function foldRemember() {
    const topY = foldTopY();
    FOLD.win = foldPickIn($('#chapter'), topY, window.innerHeight);
    FOLD.cols = $$('#chapter .cmp-body').map(body => {
      const br = body.getBoundingClientRect();
      const hit = foldPickIn(body, br.top, br.bottom);
      return hit ? { body: body, el: hit.el, off: hit.off } : null;
    }).filter(Boolean);
  }

  function foldOnScroll() {
    if (FOLD.adjusting || FOLD.raf) return;
    FOLD.raf = requestAnimationFrame(() => { FOLD.raf = 0; foldRemember(); });
  }

  function foldRestore() {
    FOLD.adjusting = true;
    // 0) 폭에 맞는 글자 크기부터 적용합니다 (펼치면 85% 로 줄어듭니다) —
    //    줄바꿈·칸 높이가 이 크기로 다시 잡힌 뒤에 앵커를 맞춰야 같은 절이 정확히 같은 자리에 옵니다
    applyEffectiveFs();
    // 1) 새 폭에 맞춰 비교 칸 높이를 다시 잡습니다 — 칸 높이가 바뀌면 안쪽 위치도 밀립니다
    fitCmpBody();
    // 2) 비교 칸 — 칸마다 읽던 절이 같은 자리에 오도록 그 칸만 스크롤
    FOLD.cols.forEach(a => {
      if (!a.el || !a.el.isConnected || !a.body || !a.body.isConnected) return;
      const br = a.body.getBoundingClientRect();
      const d = Math.round((a.el.getBoundingClientRect().top - br.top) - a.off);
      if (d) a.body.scrollTop = Math.max(0, a.body.scrollTop + d);
    });
    // 3) 페이지 — 화면 위에 읽던 절이 같은 높이로
    if (FOLD.win && FOLD.win.el && FOLD.win.el.isConnected) {
      const d = Math.round((FOLD.win.el.getBoundingClientRect().top - foldTopY()) - FOLD.win.off);
      if (d) window.scrollTo(0, Math.max(0, window.scrollY + d));
    }
    // 4) 폭이 바뀌며 생긴 가로 스크롤을 없앱니다
    if (window.scrollX) window.scrollTo(0, window.scrollY);
    foldRemember();   // 보정한 자리를 새 기준으로 다시 기억합니다
    setTimeout(() => { FOLD.adjusting = false; }, 80);
  }

  /* 접힘·펼침은 resize 가 짧게 여러 번 옵니다 — 마지막 폭이 잡힌 뒤 한 번만 보정합니다.
     보정이 끝날 때까지는(resize 로 생긴 스크롤 포함) 앵커를 다시 기억하지 않습니다 —
     그러지 않으면 바뀐 줄바꿈 뒤의 엉뚱한 절을 기준으로 잡혀 위치가 점점 밀립니다.
     폭은 그대로고 높이만 살짝 바뀌는 경우(주소창·상태바)는 줄바꿈이 그대로라 자리를 건드리지 않습니다. */
  function foldOnResize() {
    const w = window.innerWidth, h = window.innerHeight;
    const wide = Math.abs(w - FOLD.lastW) >= 2;
    const tall = Math.abs(h - FOLD.lastH) >= 160;
    const cross = isWideFs() !== FOLD.lastWide;   // 600px 경계를 넘으면 글자 크기가 바뀝니다(1px 변화라도)
    clearTimeout(FOLD.timer);
    if (!wide && !tall && !cross) {
      FOLD.lastH = h;
      fitCmpBody();
      foldRemember();
      return;
    }
    FOLD.adjusting = true;
    FOLD.timer = setTimeout(() => {
      FOLD.lastW = window.innerWidth;
      FOLD.lastH = window.innerHeight;
      FOLD.lastWide = isWideFs();
      foldRestore();
    }, 140);
  }

  function verseElIn(scope, n) {
    if (!scope) return null;
    return scope.querySelector('sup.vn[data-v="' + n + '"], .po .gutter[data-v="' + n + '"]');
  }

  function flashVerse(el) {
    if (!el) return;
    el.classList.add('hit');
    setTimeout(() => el.classList.remove('hit'), 1700);
  }

  /* 절 번호를 누르면 다른 칸도 같은 절로 부드럽게 — fromCol 은 누른 칸(그 칸은 이미 그 자리) */
  function alignCmp(n, fromCol, instant) {
    S.cmpVerse = n;
    $$('#chapter .cmp-col').forEach(col => {
      const body = col.querySelector('.cmp-body');
      const el = verseElIn(body, n);
      if (!el) return;
      if (col === fromCol) { flashVerse(el); return; }
      flashVerse(el);
      const top = body.scrollTop + (el.getBoundingClientRect().top - body.getBoundingClientRect().top) - 8;
      try { body.scrollTo({ top: Math.max(0, top), behavior: instant ? 'auto' : 'smooth' }); }
      catch (e) { body.scrollTop = Math.max(0, top); }
    });
  }

  /* 번역본 시트의 ＋ / 2칸·3칸 — 보조 칸을 더하거나 빼기 */
  function toggleCmp(id) {
    if (!id) return;
    if (id === S.trId) { toast('1번 칸은 지금 읽는 번역본입니다'); return; }
    const aux = (S.cmpAux || []).slice();
    const i = aux.indexOf(id);
    if (i >= 0) {
      aux.splice(i, 1);
      toast(trName(id) + ' 칸을 닫았습니다');
    } else {
      if (aux.length >= 2) { toast('비교는 최대 3개까지입니다 — 한 칸을 닫고 더해 주세요'); return; }
      aux.push(id);
      toast(trName(id) + ' 를 ' + (aux.length + 1) + '번 칸으로 더했습니다');
    }
    S.cmpAux = aux;
    saveCmp(); updateTrUI();
    if (S.index && S.index.books && S.index.books.length) go(S.bookId, S.chap, { keepScroll: true });
  }

  /* 칸 머리의 번역본 고르기 — 그 칸만 다른 번역본으로 바꿉니다 */
  function setCmpCol(ci, id) {
    if (!id) return;
    const ids = cmpIds();
    if (ids[ci] === id) return;
    if (ci === 0) {
      if (ids.indexOf(id) > 0) { toast('이미 ' + (ids.indexOf(id) + 1) + '번 칸에 있습니다'); updateCmpSelects(); return; }
      S.cmpAux = ids.slice(1);
      activateTranslation(id);
      return;
    }
    if (ids.indexOf(id) >= 0) { toast('이미 다른 칸에 있습니다'); updateCmpSelects(); return; }
    const aux = ids.slice(1);
    aux[ci - 1] = id;
    S.cmpAux = aux;
    saveCmp(); updateTrUI();
    go(S.bookId, S.chap, { keepScroll: true });
  }

  function updateCmpSelects() {
    $$('#chapter .cmp-col').forEach(col => {
      const sel = col.querySelector('.cmp-sel');
      if (sel) sel.value = col.dataset.cmpTr;
    });
  }

  function removeCmpCol(ci) {
    const aux = cmpIds().slice(1);
    if (ci < 1 || ci > aux.length) { exitCompare(); return; }
    aux.splice(ci - 1, 1);
    S.cmpAux = aux;
    saveCmp(); updateTrUI();
    go(S.bookId, S.chap, { keepScroll: true });
    toast('칸을 닫았습니다');
  }

  function exitCompare() {
    if (!(S.cmpAux || []).length) return;
    S.cmpAux = [];
    saveCmp(); updateTrUI();
    if (S.index && S.index.books && S.index.books.length) go(S.bookId, S.chap, { keepScroll: true });
    toast('1단 보기로 돌아왔습니다');
  }

  /* ---------------- 한 권 이어 읽기 (v1.11.8) ----------------
     한 권을 한 화면에 죽 이어 놓고 읽습니다. 상·하권으로 나뉜 세 짝
     (사무엘상·하, 열왕기상·하, 역대상·하)과 한 책처럼 이어 읽는
     에스라·느헤미야는 프레시룩처럼 한 권으로 묶어,
     사무엘상 31장 아래로 사무엘하 1장이, 에스라 10장 아래로 느헤미야 1장이 그대로 이어집니다.
       · 목차·검색·처음 열기에서 고른 장이 맨 위에 오고, 아래로 내리면 다음 장,
         위로 올리면 이전 장이 앞에 붙습니다 (앞에 붙일 때는 스크롤을 그만큼 보정)
       · 긴 책(시편 150장)은 한꺼번에 올리지 않고 지금 장 앞뒤 다섯 장만 DOM에 둡니다
       · 스크롤에 따라 상단 책·장 이름, 위치 저장, 하단 < > 가 지금 보이는 장을 따릅니다
       · 화면 분할 비교는 칸마다 따로 스크롤하므로 장 단위로 맞춰 그립니다 (비교 중에는 이어 읽기를 잠시 멈춥니다) */
  const VOL_LINK = { '09': '10', '10': '09', '11': '12', '12': '11', '13': '14', '14': '13',
                     '15': '16', '16': '15' };   // 에스라·느헤미야 (v1.11.12)
  const CONT_KEEP = 5;      // 지금 장 앞뒤로 DOM에 남기는 장 수
  const CONT_EDGE = 720;    // 아래·위로 이만큼 남으면 다음 장을 붙입니다
  const CONT = { win: [], token: 0, lock: false, raf: 0, jump: 0, kick: 0, sup: 0, settle: 0, lastY: null };

  function contOn() { return +S.opts.cont !== 0 && !cmpActive(); }
  function contVerseId(bk, ch, n) { return 'c' + bk + '-' + ch + '-v' + n; }
  function contSectionId(bk, ch) { return 'cc-' + bk + '-' + ch; }

  /* 상·하권을 한 권으로 묶은 책 차례 — 그 밖의 책은 그 책 하나가 한 권입니다 */
  function volBooks(bk) {
    const p = VOL_LINK[bk];
    if (!p) return [bk];
    return [+bk < +p ? bk : p, +bk < +p ? p : bk];
  }
  function chapCountOf(bk) {
    const m = bookMeta(bk);
    return (m && m.nc) || 1;
  }
  /* 그 권 안에서 앞뒤 장 — 권의 끝이면 null */
  function contNeighbor(bk, ch, dir) {
    const bs = volBooks(bk), i = bs.indexOf(bk);
    if (i < 0) return null;
    if (dir > 0) {
      if (ch < chapCountOf(bk)) return { bk: bk, ch: ch + 1 };
      const nx = bs[i + 1];
      if (nx && bookMeta(nx)) return { bk: nx, ch: 1 };
      return null;
    }
    if (ch > 1) return { bk: bk, ch: ch - 1 };
    const pv = bs[i - 1];
    if (pv && bookMeta(pv)) return { bk: pv, ch: chapCountOf(pv) };
    return null;
  }
  function contCmp(a, b) {
    if (a.bk !== b.bk) return +a.bk < +b.bk ? -1 : 1;
    return a.ch - b.ch;
  }

  /* 장 하나를 통째로 그려 <section class="cont-chap"> 로 감쌉니다.
     절 번호 id 에는 책·장을 붙여, 여러 장이 한 화면에 있어도 겹치지 않게 합니다. */
  async function contSection(bk, ch, chron) {
    const book = await getBookFor(S.trId, bk);
    if (!book || !book.ch || !book.ch[ch - 1]) return null;
    await loadXref(bk);
    const xrItems = xrefOf(bk, ch);
    let tp = null;
    if (Number(bk) <= 5 && window.FLTorah) {
      try { await FLTorah.load(); tp = FLTorah.bannersFor(bk, ch); } catch (e) { tp = null; }
    }
    let inner = FLRender.renderChapter(book, book.ch[ch - 1], {
      mode: S.opts.mode,
      xref: S.opts.xref ? xrItems : null,
      showXref: !!S.opts.xref,
      torahBanners: S.opts.tp ? tp : null,
      strongMode: strongMode(),
      chronology: chron || S.chron,
      noteKey: noteKeyOf(S.trId, bk, ch)
    });
    if (xrItems) {
      inner += FLRender.xrefChapterHtml(xrItems)
        .replace(/id="xrChap"/g, 'id="xrChap-' + bk + '-' + ch + '"');
    }
    const en = enNameOf(bk, book.name);
    const el = document.createElement('section');
    el.className = 'cont-chap';
    el.id = contSectionId(bk, ch);
    el.dataset.bk = bk;
    el.dataset.ch = String(ch);
    el.innerHTML = '<div class="chap-sep">' +
      '<span class="cs-bk">' + esc(book.name) + '</span>' +
      '<span class="cs-n">' + ch + '</span>' +
      (en ? '<span class="cs-en">' + esc(en) + '</span>' : '') +
      '</div>' + inner;
    $$('sup.vn, .po .gutter', el).forEach(v => {
      const m = (v.textContent || '').match(/^\s*(\d+)/);
      if (m) v.id = contVerseId(bk, ch, m[1]);
    });
    if (window.FLKings) FLKings.decorate(el, bk, ch);
    return el;
  }

  /* 문서 차례를 지켜 끼워 넣고, 지금 올라와 있는 장 목록도 함께 맞춥니다 */
  function contInsert(bk, ch, el) {
    const box = $('#chapter');
    const key = { bk: bk, ch: ch };
    let i = 0;
    while (i < CONT.win.length && contCmp(CONT.win[i], key) < 0) i++;
    box.insertBefore(el, box.children[i] || null);
    CONT.win.splice(i, 0, key);
    return i;
  }

  /* 지금 화면 위(상단 바 바로 아래)에 걸린 장 */
  function contVisible() {
    const box = $('#chapter');
    if (!box) return null;
    const y = foldTopY() + 12;   // 상단 바에 막 걸친 장까지 그 장으로 봅니다
    let cur = null;
    for (const s of box.children) {
      if (!s.dataset || !s.dataset.bk) continue;
      if (s.getBoundingClientRect().top <= y) cur = s; else break;
    }
    if (cur) return cur;
    const f = box.firstElementChild;
    return (f && f.dataset && f.dataset.bk) ? f : null;
  }

  /* 상단 바의 책·장 이름과 지금 읽는 책을 그 장으로 — 시트·관주·원어도 그 장 기준 */
  function setContHeader(bk, ch) {
    S.bookId = bk;
    S.chap = ch;
    const b = S.books[S.trId + ':' + bk];
    if (b) S.book = b;
    S.xrefCh = xrefOf(bk, ch);
    const nm = (b && b.name) || ((bookMeta(bk) || {}).name) || '';
    const tb = $('#topBook');
    if (tb) tb.textContent = nm;
    const en = enNameOf(bk, nm);
    const te = $('#topBookEn');
    if (te) { te.textContent = en; te.hidden = !en; }
    const tc = $('#topChap');
    if (tc) tc.textContent = ch;
    syncTopAria();
  }

  /* 상단 두 단추의 읽어 주는 이름 — 지금 책·장을 담아 둡니다 (v1.11.37) */
  function syncTopAria() {
    const bb = $('#btn-book'), cb = $('#btn-chap');
    const bn = (($('#topBook') || {}).textContent || '').trim();
    const cn = (($('#topChap') || {}).textContent || '').trim();
    if (bb) bb.setAttribute('aria-label', '책·장·절 찾기' + (bn ? ' — ' + bn : ''));
    if (cb) cb.setAttribute('aria-label', '장·절 찾기' + (cn ? ' — ' + cn + '장' : ''));
  }

  /* 처음 열기 — 고른 장을 맨 위에 두고, 화면이 짧으면 다음 장을 미리 붙입니다 */
  async function goCont(bookId, chap, opts, book, xrItems, chron) {
    const token = ++CONT.token;
    const first = await contSection(bookId, chap, chron);
    if (token !== CONT.token) return true;        // 뒤이은 이동이 이미 시작됨
    if (!first) return false;                     // 이 번역본에 그 책·장이 없음
    const box = $('#chapter');
    box.innerHTML = '';
    box.appendChild(first);
    CONT.win = [{ bk: bookId, ch: chap }];
    CONT.jump = 0;
    CONT.lastY = window.scrollY;
    S.contActive = true;
    document.body.classList.add('cont-on');
    document.body.classList.remove('cmp-on');
    S.cmpBooks = null;
    setContHeader(bookId, chap);
    for (let i = 0; i < 3; i++) {
      if (document.documentElement.scrollHeight > window.innerHeight + 200) break;
      if (!(await contAuto(1))) break;
      if (token !== CONT.token) return true;
    }
    if (token !== CONT.token) return true;
    CONT.jump = Date.now() + 700;   // 첫 화면을 잡는 동안은 스크롤 반응을 잠시 멈춥니다
    if (!opts.keepScroll) window.scrollTo(0, opts.y || 0);
    CONT.lastY = window.scrollY;    // 이 자리에서부터 위·아래 움직임을 셉니다
    if (opts.verse) { jumpToVerse(opts.verse); contJumpStart(); }
    contKick(820);   // 화면을 잡은 뒤 한 번 더 — 짧은 장이면 다음 장을 붙입니다
    savePos();
    foldRemember();   // 새로 그린 장에서 읽던 자리를 다시 기억합니다
    return true;
  }

  /* 아래(dir 1)·위(dir -1)로 한 장 더 붙이기 — 위에 붙일 때는 스크롤을 그만큼 보정합니다 */
  async function contAuto(dir) {
    if (CONT.lock) return false;
    CONT.lock = true;
    const token = CONT.token;
    try {
      const edge = dir > 0 ? CONT.win[CONT.win.length - 1] : CONT.win[0];
      if (!edge) return false;
      const nb = contNeighbor(edge.bk, edge.ch, dir);
      if (!nb) return false;
      const sec = await contSection(nb.bk, nb.ch);
      if (!sec || token !== CONT.token) return false;
      const box = $('#chapter');
      const oldFirst = box.firstElementChild;
      const a0 = oldFirst ? oldFirst.getBoundingClientRect().top : 0;
      contInsert(nb.bk, nb.ch, sec);
      if (oldFirst) {
        const d = Math.round(oldFirst.getBoundingClientRect().top - a0);
        if (d) window.scrollBy(0, d);   // prepend — 읽던 자리가 튀지 않게
      }
      if (dir < 0) CONT.sup = Date.now() + 450;   // 붙인 직후 또 붙지 않게 잠깐 쉼니다
      contTrim();
      // 붙인 뒤에도 화면 끝에 닿아 있으면 한 장 더 — 짧은 장이 이어지는 자리에서 빈 화면이 남지 않게
      if (dir > 0 &&
          document.documentElement.scrollHeight - (window.scrollY + window.innerHeight) < CONT_EDGE) {
        setTimeout(() => { if (CONT.token === token) contAuto(1); }, 60);
      }
      return true;
    } finally {
      CONT.lock = false;
    }
  }

  /* 긴 책에서 DOM이 한없이 길어지지 않도록 — 지금 장 앞뒤 다섯 장만 남깁니다 */
  function contTrim() {
    if (CONT.win.length <= CONT_KEEP * 2 + 2) return;
    const box = $('#chapter');
    const cur = contVisible();
    if (!cur) return;
    let ci = -1;
    for (let i = 0; i < CONT.win.length; i++) {
      if (CONT.win[i].bk === cur.dataset.bk && CONT.win[i].ch === +cur.dataset.ch) { ci = i; break; }
    }
    if (ci < 0) return;
    const drop = ci - (CONT_KEEP + 1);
    if (drop > 0) {
      const anchor = cur.getBoundingClientRect().top;
      for (let i = 0; i < drop; i++) {
        if (box.firstElementChild) box.firstElementChild.remove();
        CONT.win.shift();
      }
      ci -= drop;
      const d = Math.round(cur.getBoundingClientRect().top - anchor);
      if (d) window.scrollBy(0, d);
    }
    let tail = CONT.win.length - ci - 1 - CONT_KEEP;
    while (tail-- > 0 && box.lastElementChild) {
      box.lastElementChild.remove();
      CONT.win.pop();
    }
  }

  /* 스크롤 — 보이는 장으로 제목·위치를 옮기고, 끝에 닿으면 다음 장을 붙입니다 */
  function contDo() {
    if (!S.contActive) return;
    if (Date.now() < CONT.jump) return;      // < > 로 옮기는 동안은 제목을 건드리지 않습니다
    const cur = contVisible();
    if (cur && (cur.dataset.bk !== S.bookId || +cur.dataset.ch !== S.chap)) {
      setContHeader(cur.dataset.bk, +cur.dataset.ch);
      savePos();
    }
    const y = window.scrollY;
    const dy = CONT.lastY == null ? 0 : y - CONT.lastY;   // 음수면 위로 올리는 중
    CONT.lastY = y;
    const room = document.documentElement.scrollHeight - (y + window.innerHeight);
    if (room < CONT_EDGE) contAuto(1);
    /* 위로 올릴 때만 이전 장을 붙입니다 — 붙인 뒤 스크롤을 보정하면 dy 가 다시 양수가 되어
       짧은 장이 줄줄이 붙는 일이 없습니다 (삼하 1 에서 < 를 눌렀을 때 왕상 18 까지 붙던 자리) */
    if (y < CONT_EDGE && (dy < 0 || y <= 2) && Date.now() > CONT.sup) contAuto(-1);
  }
  function contOnScroll() {
    if (!S.contActive) return;
    /* < > 나 검색으로 옮기는 중 — 부드러운 스크롤이 멈출 때까지 장을 붙이지 않습니다.
       (옮기는 도중에 앞 장을 붙이면 목표 위치가 밀려 엉길 장으로 떨어집니다) */
    if (Date.now() < CONT.jump) {
      clearTimeout(CONT.settle);
      CONT.settle = setTimeout(contSettled, 170);
      return;
    }
    if (CONT.raf) return;
    CONT.raf = requestAnimationFrame(() => { CONT.raf = 0; contDo(); });
  }
  function contJumpStart() {
    CONT.jump = Date.now() + 4000;      // 상한 — 스크롤이 멈추면 contSettled 가 풀어 줍니다
    clearTimeout(CONT.settle);
    CONT.settle = setTimeout(contSettled, 1000);
  }
  function contSettled() {
    CONT.jump = 0;
    CONT.lastY = window.scrollY;
    contDo();
  }
  /* 잠시 뒤 한 번 더 — 스크롤이 멈춘 자리에서 화면이 짧으면 다음 장을 붙입니다 */
  function contKick(ms) {
    clearTimeout(CONT.kick);
    CONT.kick = setTimeout(() => { if (S.contActive) contDo(); }, ms || 900);
  }

  /* 하단 < > · 스와이프 · 방향키 — 보이는 장의 앞뒤 장으로 (권의 끝이면 다음 책으로) */
  async function contStep(dir) {
    const cur = contVisible();
    const bk = cur ? cur.dataset.bk : S.bookId;
    const ch = cur ? +cur.dataset.ch : S.chap;
    const nb = contNeighbor(bk, ch, dir);
    if (!nb) {
      const bs = (S.index && S.index.books) || [];
      const i = bs.findIndex(b => b.id === bk);
      const t = dir > 0 ? bs[i + 1] : (i > 0 ? bs[i - 1] : null);
      if (!t) { toast(dir > 0 ? '마지막 장입니다' : '첫 장입니다'); return; }
      await go(t.id, dir > 0 ? 1 : (t.nc || 1));
      return;
    }
    let el = document.getElementById(contSectionId(nb.bk, nb.ch));
    if (!el) {
      const sec = await contSection(nb.bk, nb.ch);
      if (!sec) { toast('이 번역본에는 그 장이 없습니다'); return; }
      const oldFirst = $('#chapter').firstElementChild;
      const a0 = oldFirst ? oldFirst.getBoundingClientRect().top : 0;
      contInsert(nb.bk, nb.ch, sec);
      if (oldFirst) {
        const d = Math.round(oldFirst.getBoundingClientRect().top - a0);
        if (d) window.scrollBy(0, d);
      }
      el = sec;
      contTrim();
    }
    const top = Math.round(el.getBoundingClientRect().top + window.scrollY - foldTopY());
    contJumpStart();
    setContHeader(nb.bk, nb.ch);
    savePos();
    try { window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' }); }
    catch (e) { window.scrollTo(0, Math.max(0, top)); }
    contKick(1100);
  }

  async function go(bookId, chap, opts) {
    opts = opts || {};
    const samePlace = (S.bookId === bookId && S.chap === chap);
    if (!S.index || !S.index.books || !S.index.books.length) {
      toast(opts.notice || '먼저 성경 TXT를 불러와 주세요');
      return;
    }
    S.bookId = bookId;
    S.chap = chap;
    S.curVerse = 0;
    if (!samePlace) S.cmpVerse = 0;
    let book = null;
    try { book = await getBook(bookId); } catch (e) { book = null; }
    if (!book) { toast('본문을 불러오지 못했습니다'); return; }
    S.book = book;
    $('#topBook').textContent = book.name;
    const bnEn = enNameOf(bookId, book.name);
    const bnEnEl = $('#topBookEn');
    if (bnEnEl) { bnEnEl.textContent = bnEn; bnEnEl.hidden = !bnEn; }
    $('#topChap').textContent = chap;
    syncTopAria();

    const chObj = book.ch[chap - 1];
    await loadXref(bookId);
    const xrItems = xrefOf(bookId, chap);
    S.xrefCh = xrItems;
    const chron = await loadChronology();
    await loadStructure();

    // 한 권 이어 읽기 — 이어 읽기 모드이고 비교 중이 아니면 여러 장을 한 화면에 그립니다
    if (contOn()) {
      const done = await goCont(bookId, chap, opts, book, xrItems, chron);
      if (done) return;
    }
    S.contActive = false;
    document.body.classList.remove('cont-on');

    // 창세기~신명기: 이 장에서 시작하는 토라포션 배너
    let tpBanners = null;
    if (Number(bookId) <= 5 && window.FLTorah) {
      try {
        await FLTorah.load();
        tpBanners = FLTorah.bannersFor(bookId, chap);
      } catch (e) { tpBanners = null; }
    }

    const ids = cmpIds();
    if (ids.length > 1) {
      // 화면 분할 비교 — 여러 번역본의 같은 책·장을 한꺼번에 불러옵니다
      const books = {};
      await Promise.all(ids.map(async (id) => {
        if (id === S.trId) { books[id] = book; return; }
        try { books[id] = await getBookFor(id, bookId); } catch (e) { books[id] = null; }
      }));
      renderCompare(book, books, xrItems, chron, tpBanners);
    } else {
      S.cmpBooks = null;
      document.body.classList.remove('cmp-on');
      const body = chObj
        ? FLRender.renderChapter(book, chObj, {
            mode: S.opts.mode,
            xref: S.opts.xref ? xrItems : null,
            showXref: !!S.opts.xref,
            torahBanners: S.opts.tp ? tpBanners : null,
            strongMode: strongMode(),
            chronology: chron,
            noteKey: noteKeyOf(S.trId, bookId, chap)
          })
        : '<p class="empty">본문이 없습니다</p>';
      $('#chapter').innerHTML =
        chapterHeadHtml(book, chap, secCountOf(book, chap),
          xrItems, 1) +
        body + (xrItems ? FLRender.xrefChapterHtml(xrItems) : '');
      stampIds();
      if (window.FLKings) FLKings.decorate($('#chapter'), bookId, chap);
    }
    if (!opts.keepScroll) window.scrollTo(0, opts.y || 0);
    if (opts.verse) jumpToVerse(opts.verse);
    const open = $('#xrOpen');
    if (open) open.onclick = () => {
      const d = $('#xrChap');
      if (!d) return;
      d.open = true;
      d.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
    savePos();
    foldRemember();   // 새로 그린 장에서 읽던 자리를 다시 기억합니다
    prefetchNeighbors();
  }

  /* 절 번호에 id — 검색·목차·구약 구절 링크에서 그 절로 바로 갑니다.
     시·노래는 절 번호가 여백(gutter)에 있어 그것도 함께 붙입니다. */
  /* 절 번호 요소 — 한 권 이어 읽기에서는 책·장을 붙인 id, 한 장씩 보기에서는 #vN */
  function verseElBy(bk, ch, n) {
    return document.getElementById(contVerseId(bk, ch, n)) || document.getElementById('v' + n);
  }

  function stampIdsIn(root) {
    $$('sup.vn, .po .gutter', root).forEach(el => {
      if (el.id) return;
      const m = (el.textContent || '').match(/^\s*(\d+)/);
      if (m) el.id = 'v' + m[1];
    });
  }
  function stampIds() { stampIdsIn($('#chapter')); }

  function jumpToVerse(n) {
    const el = verseElBy(S.bookId, S.chap, n);
    if (!el) return;
    S.curVerse = n;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('hit');
    setTimeout(() => el.classList.remove('hit'), 3200);
    const blk = el.closest('.p, .st, .box, .gen-u');
    if (blk) { blk.classList.add('cur'); setTimeout(() => blk.classList.remove('cur'), 2600); }
  }

  /* ---------------- 구약 연결 주석 시트 ---------------- */
  function verseTextOf(chObj, lbl) {
    if (!chObj) return '';
    const [a, b] = String(lbl).split('-').map(Number);
    const hi = b || a;
    const out = [];
    for (const blk of chObj.b || []) {
      for (const v of blk.vs || []) {
        if (v.n < a || v.n > hi) continue;
        const t = (v.t !== undefined ? v.t : (v.l || []).join(' '))
          .replace(/⟦[^⟧]*⟧/g, '').replace(/\s+/g, ' ').trim();
        if (t) out.push(t);
      }
    }
    return out.join(' ');
  }

  function openXref(lbl, trId) {
    const items = S.xrefCh || [];
    const a = Number(String(lbl).split('-')[0]);
    const hit = items.filter(it => Number(String(it.lbl).split('-')[0]) === a);
    if (!hit.length) { toast('이 절에는 구약 연결 주석이 없습니다'); return; }
    const b = colBook(trId) || S.book;
    const chObj = b && b.ch[S.chap - 1];
    $('#xrefSub').textContent = (b ? b.name : '') + ' ' + S.chap + ':' + hit[0].lbl;
    $('#xrefBody').innerHTML = FLRender.xrefVerseHtml(hit, verseTextOf(chObj, hit[0].lbl));
    openSheet('sheet-xref');
  }

  /* ---------------- 왕 정보 시트 (v1.11.10) ----------------
     본문의 이름 뒤 ‘왕’ 배지를 누르면 열립니다 — 어느 나라 몇 대 왕인지,
     등장하는 책·장·절(누르면 그 자리로), 표에 적힌 참고 메모.
     배지 하나에 왕이 둘일 때(같은 이름의 유다·이스라엘 왕)는 둘을 함께 보여 줍니다. */
  function openKing(el) {
    if (!window.FLKings || !FLKings.ready()) { toast('왕 정보를 읽지 못했습니다'); return; }
    const ids = String(el.getAttribute('data-kb') || '').split('|').filter(Boolean);
    const names = String(el.getAttribute('data-kb-names') || '').split('|');
    if (!ids.length) return;
    const bk = el.getAttribute('data-bk') || S.bookId;
    const ch = Number(el.getAttribute('data-ch')) || S.chap;
    const vn = Number(el.getAttribute('data-v')) || 0;
    const col = el.closest('.cmp-col');
    const book = (col && colBook(col.dataset.cmpTr)) || S.book;
    const text = FLKings.verseText(bk, ch, vn) || verseTextIn(book, ch, vn);
    const k = FLKings.byId(ids[0]);
    $('#kingTitle').textContent = k ? k.nm : '';
    $('#kingSub').textContent = k ? FLKings.subtitleHtml({ id: ids[0] }, bk, ch, vn) : '';
    $('#kingBody').innerHTML = FLKings.sheetBody({ kings: ids, names: names, bookId: bk, chap: ch, vn: vn, text: text });
    openSheet('sheet-king');
  }

  /* ---------------- 개역난외주 시트 ----------------
     개역난외주 TXT 안의 표시(⟦N|번호|기호|어구|설명⟧)에서 절마다 난외주를 모아 보여 줍니다.
     설명 속 성경 구절(대상 2:1-2)은 눌러서 그 책·장·절로 갈 수 있게 만듭니다. */
  let ALIAS = null;
  function aliasMap() {
    if (ALIAS) return ALIAS;
    ALIAS = {};
    const rows = (window.FLParse && FLParse.BOOK_TABLE) || [];
    rows.forEach(r => {
      ALIAS[r[2]] = r[0];
      (r[3] || []).forEach(a => { ALIAS[a] = r[0]; });
    });
    return ALIAS;
  }
  /* 영문 약어(Gen. 1:1 · 1 Cor. 15:3 · 1.Ch.11.11) — KJV 같은 영문 본문의 난외주용.
     두 글자 약어(is·am)는 영어 낱말과 겹쳐서 쓰지 않습니다. */
  let ENALIAS = null;
  function enAliasMap() {
    if (ENALIAS) return ENALIAS;
    ENALIAS = {};
    const rows = (window.FLParse && FLParse.BOOK_TABLE) || [];
    rows.forEach(r => {
      (r[4] || []).forEach(a => {
        const k = a.toLowerCase().replace(/[.\s]/g, '');
        if (k.length >= 3) ENALIAS[k] = r[0];
      });
    });
    return ENALIAS;
  }
  const NOTE_REF_RE = /([가-힣]{1,4})\s*(\d{1,3}):(\d{1,3})(?:\s*[-–~]\s*(\d{1,3}))?|((?:[1-3]\s?\.?\s*)?[A-Z][A-Za-z]{1,11})\.?\s*(\d{1,3})\s*[:.]\s*(\d{1,3})(?:\s*[-–~]\s*(\d{1,3}))?/g;

  function refLinks(text) {
    const map = aliasMap(), en = enAliasMap();
    const src = String(text || '');
    let out = '', last = 0;
    NOTE_REF_RE.lastIndex = 0;
    let m;
    while ((m = NOTE_REF_RE.exec(src))) {
      let bid = null, ch = 0, vs = 0;
      if (m[1]) {
        bid = map[m[1]]; ch = Number(m[2]); vs = Number(m[3]);
      } else {
        const key = m[5].toLowerCase().replace(/[.\s]/g, '');
        if (key.length >= 3) bid = en[key] || null;
        ch = Number(m[6]); vs = Number(m[7]);
      }
      if (!bid || !ch || !vs) continue;
      out += esc(src.slice(last, m.index));
      out += '<button type="button" class="xr-ref" data-ot="' + bid + '|' + ch + '|' +
        vs + '">' + esc(m[0]) + '</button>';
      last = m.index + m[0].length;
    }
    return out + esc(src.slice(last));
  }

  function noteItemHtml(n, hit) {
    const mark = n.mark
      ? '<span class="note-mark">' + esc(n.mark) + '</span>'
      : '<span class="note-mark head">소제목</span>';
    return '<article class="note-item' + (hit ? ' hit' : '') + '">' +
      '<div class="note-row">' + mark +
        '<span class="note-ph">' + esc(n.phrase || '') + '</span>' +
        (n.phrase ? '<span class="note-arw">→</span>' : '') +
        '<span class="note-gl">' + refLinks(n.gloss) + '</span>' +
      '</div></article>';
  }

  function openNotes(vn, ni, trId) {
    const bid = S.bookId, ch = S.chap;
    const tid = trId || S.trId;
    const book = colBook(tid) || S.book;
    const list = (window.FLRender && FLRender.notesOf)
      ? FLRender.notesOf(bid, ch, vn, noteKeyOf(tid, bid, ch)) : [];
    if (!list.length) { toast('이 절에는 난외주가 없습니다'); return; }
    $('#noteSub').textContent = (book ? book.name : '') + ' ' + ch + ':' + vn + ' · 난외주 ' + list.length + '개';
    let html = '<p class="note-hint">난외주 · 설명 안의 성경 구절을 누르면 그 자리로 갑니다</p>' +
      '<div class="vs-self"><span class="vs-tag">이 절 · ' + esc(trName(tid) || '') + '</span>' +
      '<div class="vs-txt">' + esc(verseTextIn(book, ch, vn)) + '</div></div>' +
      '<div class="notelist">' + list.map(n => noteItemHtml(n, n.i === ni)).join('') + '</div>';
    $('#noteBody').innerHTML = html;
    openSheet('sheet-note');
    const hit = document.querySelector('#noteBody .note-item.hit');
    if (hit && hit.scrollIntoView) hit.scrollIntoView({ block: 'center' });
  }

  /* ---------------- 절 정보 시트 (관주 · 원전분해 · 원어) --------------
     · 절 번호(sup.vn · 시의 여백 번호)를 누르면 열립니다.
     · 관주는 지금 읽는 번역본 본문으로 보여 주고, 그 절이 없을 때만
       관주 원문(개역개정)을 흐리게 보여 줍니다.
     · 요한계시록의 구약 연결 주석은 따로 탭으로 나란히 둡니다. */
  const VS = { vn: 0, tab: 'xr', refs: null, rows: null, xrc: null, tx: null, limit: 15, tr: null };

  function verseTextIn(book, ch, vn) {
    if (!book || !book.ch) return '';
    const chObj = book.ch[ch - 1];
    if (!chObj) return '';
    for (const blk of chObj.b || []) {
      for (const v of blk.vs || []) {
        if (v.n !== vn) continue;
        const raw = v.t !== undefined ? v.t : (v.l || []).join(' ');
        return (window.FLStrong ? FLStrong.strip(raw) : raw).replace(/\s+/g, ' ').trim();
      }
    }
    return '';
  }

  function verseCodes() {
    const rows = VS.rows || [];
    const out = [], seen = {};
    for (const w of rows) {
      const c = w[1];
      if (!c || seen[c]) continue;
      seen[c] = 1;
      out.push({ code: c, word: w[5] || '', pron: w[3] || '', grammar: w[4] || '' });
    }
    return out;
  }

  async function openVerseSheet(vn, trId) {
    const bid = S.bookId, ch = S.chap;
    const tid = trId || S.trId;
    const b = colBook(tid) || S.book;
    const ok = window.FLStrong && FLStrong.state().ok;
    const notes = (window.FLRender && FLRender.notesOf)
      ? FLRender.notesOf(bid, ch, vn, noteKeyOf(tid, bid, ch)) : [];
    const dictOn = !!DICT.admin;
    if (!ok && !notes.length && !dictOn) {
      toast('설정 → 🔗 관주·원어팩을 불러오면 절 번호로 관주와 원어를 볼 수 있습니다');
      return;
    }
    // 팩이 있으면 늘 보던 관주부터, 없으면 난외주부터 엽니다 (관리자 모드는 단어 색부터)
    VS.vn = vn; VS.tab = ok ? 'xr' : (notes.length ? 'note' : 'dict'); VS.limit = 15;
    VS.refs = null; VS.rows = null; VS.xrc = null;
    DICT.sel = '';
    VS.tr = tid;
    $('#verseTitle').textContent = (b ? b.name : '') + ' ' + ch + ':' + vn;
    $('#verseSub').textContent = trName(tid) || '';
    $('#verseBody').innerHTML = '<div class="empty">불러오는 중…</div>';
    openSheet('sheet-verse');

    let xd = null, id = null;
    if (ok) {
      const pair = await Promise.all([
        FLStrong.xref(bid).catch(() => null),
        FLStrong.inter(bid).catch(() => null)
      ]);
      xd = pair[0]; id = pair[1];
    }
    const cs = String(ch);
    VS.refs = (xd && xd.ch && xd.ch[cs] && xd.ch[cs][vn]) || null;
    VS.tx = (xd && xd.tx) || {};
    VS.rows = (id && id.ch && id.ch[cs] && id.ch[cs][vn]) || null;
    VS.xrc = (S.xrefCh || []).filter(it => Number(String(it.lbl).split('-')[0]) === vn);

    const counts = {
      xr: VS.refs ? VS.refs.length : 0,
      w: VS.rows ? VS.rows.length : 0,
      lex: verseCodes().length,
      xrc: VS.xrc.length,
      note: notes.length
    };
    const LABEL = { xr: '관주', w: '원전분해', lex: '원어', xrc: '구약 연결', note: '난외주', dict: '✏️ 단어 색' };
    $$('#verseTabs button').forEach(btn => {
      const k = btn.dataset.vtab;
      btn.hidden = (k === 'xrc' && !counts.xrc) || (k === 'note' && !counts.note) ||
        (k === 'dict' && !dictOn) || (!ok && k !== 'note' && k !== 'dict');
      btn.textContent = LABEL[k] + (counts[k] ? ' ' + counts[k] : '');
      btn.classList.toggle('on', k === VS.tab);
      btn.onclick = () => { VS.tab = k; renderVerseTab(); };
    });
    renderVerseTab();
  }

  function renderVerseTab() {
    const body = $('#verseBody');
    if (!body) return;
    $$('#verseTabs button').forEach(b => b.classList.toggle('on', b.dataset.vtab === VS.tab));
    if (VS.tab === 'note') return renderVerseNote(body);
    if (VS.tab === 'xr') return renderVerseXr(body);
    if (VS.tab === 'w') return renderVerseWords(body);
    if (VS.tab === 'lex') return renderVerseLex(body);
    if (VS.tab === 'xrc') return renderVerseXrc(body);
    if (VS.tab === 'dict') return renderVerseDict(body);
  }

  function renderVerseNote(body) {
    const list = (window.FLRender && FLRender.notesOf)
      ? FLRender.notesOf(S.bookId, S.chap, VS.vn, noteKeyOf(VS.tr || S.trId, S.bookId, S.chap)) : [];
    if (!list.length) { body.innerHTML = '<div class="empty">이 절에는 난외주가 없습니다</div>'; return; }
    body.innerHTML = '<p class="note-hint">난외주 · 설명 안의 성경 구절을 누르면 그 자리로 갑니다</p>' +
      '<div class="notelist">' + list.map(n => noteItemHtml(n, false)).join('') + '</div>';
  }

  async function renderVerseXr(body) {
    const refs = VS.refs;
    if (!refs || !refs.length) {
      body.innerHTML = '<div class="empty">이 절에는 관주가 없습니다</div>';
      return;
    }
    body.innerHTML = '<div class="empty">관주 본문을 가져오는 중…</div>';
    const rows = await resolveRefs(refs);
    const self = verseTextIn(colBook(VS.tr) || S.book, S.chap, VS.vn);
    let html = '<div class="vs-self"><span class="vs-tag">이 절 · ' + esc(trName(VS.tr || S.trId) || '') + '</span>' +
      '<div class="vs-txt">' + esc(self) + '</div></div>';
    html += rows.slice(0, VS.limit).map(xrRowHtml).join('');
    if (rows.length > VS.limit) {
      html += '<button type="button" class="chipbtn vs-more" id="vsMore">더 보기 (' +
        (rows.length - VS.limit) + '곳)</button>';
    }
    body.innerHTML = html;
    const more = $('#vsMore');
    if (more) more.onclick = () => { VS.limit += 30; renderVerseXr(body); };
  }

  function xrRowHtml(r) {
    return '<button type="button" class="xr-row' + (r.dim ? ' dim' : '') + '" data-jump="' +
      r.bid + '|' + r.c + '|' + r.v + '" title="' + esc(r.label) + ' 로 이동">' +
      '<span class="xr-lbl">' + esc(r.label) + '</span>' +
      '<span class="xr-tx">' + esc(r.text || '') + '</span></button>';
  }

  /* 관주 대상 절의 본문 — 지금 읽는 번역본 → 없으면 관주 원문(흐림) */
  async function resolveRefs(refs) {
    const ids = [];
    for (const r of refs) if (ids.indexOf(r[0]) < 0) ids.push(r[0]);
    const books = {};
    await Promise.all(ids.map(async (id) => {
      try { books[id] = await getBook(id); } catch (e) { books[id] = null; }
    }));
    const out = [];
    for (const r of refs) {
      const bid = r[0], c = r[1], v = r[2];
      let t = books[bid] ? verseTextIn(books[bid], c, v) : '';
      let dim = false;
      if (!t) {
        const xd = await FLStrong.xref(bid).catch(() => null);
        t = (xd && xd.tx && xd.tx[c + ':' + v]) || '';
        dim = true;
      }
      out.push({ bid: bid, c: c, v: v, label: FLStrong.labelOf(bid, c, v), text: t, dim: dim });
    }
    return out;
  }

  function renderVerseWords(body) {
    const rows = VS.rows;
    if (!rows || !rows.length) {
      body.innerHTML = '<div class="empty">이 절의 원전분해 자료가 없습니다</div>';
      return;
    }
    let html = '<p class="vs-note">원전분해 · 낱말을 누르면 원어 카드가 열립니다</p><div class="wtable">';
    rows.forEach((w, i) => {
      const surf = String(w[0] || '').replace(/^\[/, '').replace(/\]$/, '');
      html += '<button type="button" class="wrow" data-w="' + i + '">' +
        '<span class="wcode">' + esc(w[1] || '') + '</span>' +
        '<span class="wsurf">' + esc(surf) + '</span>' +
        '<span class="wsay">' + esc(w[5] || '') + '</span>' +
        '<span class="wmeta">' + esc(w[3] || '') + (w[4] ? ' <em>' + esc(w[4]) + '</em>' : '') + '</span>' +
        '</button>';
    });
    body.innerHTML = html + '</div>';
    $$('#verseBody .wrow').forEach(btn => {
      btn.onclick = () => {
        const w = VS.rows[Number(btn.dataset.w)] || [];
        FLStrong.openCard(w[1], {
          word: w[5] || '', pron: w[3] || '', grammar: w[4] || '',
          verse: $('#verseTitle').textContent
        });
      };
    });
  }

  function renderVerseLex(body) {
    const codes = verseCodes();
    if (!codes.length) {
      body.innerHTML = '<div class="empty">이 절의 원어 자료가 없습니다</div>';
      return;
    }
    body.innerHTML = '<p class="vs-note">이 절에 나오는 원어 — 펼치면 사전 풀이가 열립니다</p>' +
      codes.map(c => '<details class="lexd" data-code="' + esc(c.code) + '">' +
        '<summary><span class="lc">' + esc(c.code) + '</span>' +
        '<span class="ls">' + esc(c.word) + '</span>' +
        '<span class="lm">' + esc(c.pron) + '</span></summary>' +
        '<div class="lexd-body" data-body="' + esc(c.code) + '"><div class="empty">불러오는 중…</div></div>' +
        '</details>').join('');
    $$('#verseBody .lexd').forEach(d => {
      d.addEventListener('toggle', () => {
        if (!d.open || d.dataset.loaded) return;
        d.dataset.loaded = '1';
        const code = d.dataset.code;
        const hit = codes.filter(x => x.code === code)[0] || {};
        const box = d.querySelector('[data-body]');
        FLStrong.cardHtml(code, { word: hit.word, pron: hit.pron, grammar: hit.grammar,
          verse: $('#verseTitle').textContent }).then(html => {
          box.innerHTML = html;
          if (FLStrong.bindCard) FLStrong.bindCard(box, code, { word: hit.word });
        }).catch(() => { box.innerHTML = '<div class="empty">사전 항목을 읽지 못했습니다</div>'; });
      });
    });
  }

  function renderVerseXrc(body) {
    const hit = VS.xrc || [];
    if (!hit.length) { body.innerHTML = '<div class="empty">이 절에는 구약 연결 주석이 없습니다</div>'; return; }
    const b = colBook(VS.tr) || S.book;
    const chObj = b && b.ch[S.chap - 1];
    body.innerHTML = FLRender.xrefVerseHtml(hit, verseTextOf(chObj, hit[0].lbl));
  }

  /* 본문 낱말 → 원어 카드 (그 절의 원전분해 정보를 곁들입니다) */
  async function openWordCard(code, wordText, vn) {
    let ctx = { word: wordText || '' };
    try {
      const id = await FLStrong.inter(S.bookId);
      const cs = String(S.chap);
      const rows = (id && id.ch && id.ch[cs] && id.ch[cs][vn || VS.vn]) || null;
      if (rows) {
        const hit = rows.filter(w => w[1] === code && (w[5] || '').indexOf(wordText || '') >= 0)[0] ||
          rows.filter(w => w[1] === code)[0];
        if (hit) ctx = { word: hit[5] || wordText || '', pron: hit[3] || '', grammar: hit[4] || '',
          verse: (S.book ? S.book.name : '') + ' ' + S.chap + ':' + (vn || VS.vn) };
      }
    } catch (e) {}
    FLStrong.openCard(code, ctx);
  }

  function prefetchNeighbors() {
    const i = S.index.books.findIndex(b => b.id === S.bookId);
    if (i < 0) return;
    [i - 1, i + 1].forEach(k => {
      const b = S.index.books[k];
      if (b && !S.books[S.trId + ':' + b.id]) getBook(b.id).catch(() => {});
    });
  }

  function nextChapter(dir) {
    if (S.contActive) { contStep(dir); return; }   // 한 권 이어 읽기 — 보이는 장 기준
    const idx = S.index.books.findIndex(b => b.id === S.bookId);
    let bi = idx, c = S.chap + dir;
    const cur = S.index.books[bi];
    if (c < 1) {
      bi--; if (bi < 0) { toast('첫 장입니다'); return; }
      c = S.index.books[bi].nc;
    } else if (c > cur.nc) {
      bi++; if (bi >= S.index.books.length) { toast('마지막 장입니다'); return; }
      c = 1;
    }
    go(S.index.books[bi].id, c);
  }

  /* ---------------- 탈님 전용 인명·지명·색상 사전 (관리자 모드 · v1.11.14) ----------------
     · 기본 상태에서는 수정 버튼이 하나도 보이지 않습니다(친구에게는 읽기 전용).
     · ⚙ 읽기 설정 맨 아래 정보 줄(레마 바이블 · PWA v…)을 5번 연속 누르면 「관리자
       사전 수정 모드」가 켜지고, 설정에 「✏️ 내 인명·지명·색상 사전」 줄과 절 정보
       시트의 「✏️ 단어 색」 탭이 나타납니다. 다시 5번 누르면 꺼집니다.
     · 정한 단어는 localStorage(fl.dict.v1)에 남고, FLColor.colorize 가 규칙보다 먼저
       칠합니다. 추가·해제하는 순간 go() 로 본문을 다시 그려 바로 보입니다. */
  const LS_DICT = 'fl.dict.v1';
  /* 분류 이름 — 검정(사람·족속 이름)은 v1.11.23 부터 「이름」으로 부릅니다 (옛 「인명」). */
  const DICT_CLS = [
    { v: 'c-name', n: '이름', d: '사람·족속 이름' },
    { v: 'c-place', n: '지명', d: '분홍' },
    { v: 'c-god', n: '하나님', d: '보라' },
    { v: 'c-jesus', n: '예수님', d: '빨강' },
    { v: 'c-spirit', n: '성령님', d: '진분홍' },
    { v: 'c-angel', n: '천사', d: '금색' },
    { v: 'c-speaker', n: '화자', d: '파랑' },
    { v: 'c-listener', n: '청자', d: '하늘' },
    /* v1.11.17 — 때·수의 두 색(나이·기간)까지 사전·팝업에서 고를 수 있게 더했습니다 */
    { v: 'c-age', n: '나이', d: '살·세' },
    { v: 'c-dur', n: '기간', d: '해·달·일' },
    /* v1.11.20 — 규격·수량(주황)을 새 분류로 더했습니다. 12개 → 3×4 로 딱 떨어집니다.
       자동 규칙은 두지 않고 사전·롱프레스로 정한 자리에만 주황이 칠해집니다. */
    { v: 'c-qty', n: '규격·수량', d: '규빗·자·마리·명' },
    { v: 'plain', n: '색·고딕 해제', d: '보통 글씨' }
  ];
  const DICT = { admin: 0, map: {}, memo: {}, refs: [], fonts: {}, taps: 0, tapT: 0, sel: '', scopeAuto: true };

  /* 장·절 표기 도우미 (v1.11.15) — 사전의 모든 항목에 책·장·절을 붙일 수 있습니다 */
  function p2(b) { return String(b == null ? '' : b).padStart(2, '0'); }

  let DICT_BOOKIDX = null;
  /* '창'·'창세기'·'Gen'·'01' → '01' — 파서의 66권 표를 그대로 씁니다 */
  function dictBookIdx() {
    if (DICT_BOOKIDX) return DICT_BOOKIDX;
    const idx = Object.create(null);
    const table = (window.FLParse && FLParse.BOOK_TABLE) || [];
    for (const row of table) {
      const id = row[0];
      idx[id] = id;
      idx[String(row[1] || '').replace(/\s+/g, '')] = id;       // 창세기
      idx[String(row[2] || '').replace(/\s+/g, '')] = id;       // 창
      for (const a of (row[3] || [])) idx[String(a).replace(/\s+/g, '')] = id;
      for (const a of (row[4] || [])) idx[String(a).toLowerCase().replace(/[\s.]+/g, '')] = id;
    }
    DICT_BOOKIDX = idx;
    return idx;
  }

  function dictBookId(part) {
    const p = String(part || '').replace(/[\s.]+/g, '');
    if (!p) return S.bookId || '';           // 책 이름이 없으면 지금 보는 책
    const idx = dictBookIdx();
    if (idx[p]) return idx[p];
    const low = p.toLowerCase();
    if (idx[low]) return idx[low];
    return '';
  }

  function dictBookAbbr(bid) {
    const b = window.FLParse && FLParse.BOOKS && FLParse.BOOKS[p2(bid)];
    if (b && b.abbr) return b.abbr;
    const ib = ((S.index && S.index.books) || []).find(x => x.id === p2(bid));
    return ib ? (ib.abbr || ib.name) : p2(bid);
  }

  /* {b, ch, v} → '마 4:18' · '창 5장' */
  function dictRefLabel(r) {
    if (!r || !r.b) return '';
    if (!r.ch) return dictBookAbbr(r.b);                    // v1.12.5 — 이 책만
    return dictBookAbbr(r.b) + ' ' + r.ch + (r.v ? ':' + r.v : '장');
  }
  /* v1.12.5 — 범위 이름: 이 단어만 → 이 절만 → 이 장만 → 이 책만 → 성경 전체 */
  function dictScopeLabel(r) {
    if (!r) return '';
    if (r.a) return '성경 전체';
    if (r.o !== undefined && r.o !== null) return '이 단어만';
    if (r.v) return '이 절만';
    if (r.ch) return '이 장만';
    return '이 책만';
  }

  /* 받침에 맞는 조사 — '창세기는' / '마태복음은' / '청자로' / '예수님으로' */
  function dictHasJong(word) {
    const s = String(word || '');
    const c = s.charCodeAt(s.length - 1);
    if (!s || c < 0xAC00 || c > 0xD7A3) return null;
    return (c - 0xAC00) % 28 !== 0;
  }
  function dictEun(word) {
    const j = dictHasJong(word);
    return word + (j === null ? '은(는)' : (j ? '은' : '는'));
  }
  function dictRo(word) {
    const j = dictHasJong(word);
    return word + (j === null ? '(으)로' : (j ? '으로' : '로'));
  }
  function dictJosa(name) { return dictEun(name); }

  /* '창 5:3' · '창5:3' · '창 5장 3절' · '마 5장' · '5:3'(지금 책) → {b, ch, v} (v=0 이면 그 장)
     알아보지 못하면 {bad: '안내'} 를 돌려줍니다. */
  function dictParseRef(raw) {
    let s = String(raw || '').trim().replace(/\s+/g, ' ');
    if (!s) return null;
    s = s.replace(/\s*[-–—~]\s*\d+\s*절?$/, '');             // '창 5:3-4' → '창 5:3'
    s = s.replace(/(\d+)\s*장\s*(\d+)\s*절?$/, '$1:$2');
    s = s.replace(/(\d+)\s*장$/, '$1');
    /* v1.12.5 — 「이 책만」: 숫자 없이 책 이름만 적으면 그 책 전체(ch=0)로 봅니다 */
    if (!/\d/.test(s)) {
      const b0 = dictBookId(s);
      if (!b0) return { bad: '책 이름을 알아보지 못했습니다 — 「창 5:3」처럼 적어 주십시오' };
      const ib0 = ((S.index && S.index.books) || []).find(x => x.id === b0);
      if (!ib0) return { bad: '아직 불러오지 않은 책입니다' };
      return { b: b0, ch: 0, v: 0 };
    }
    let m = /^(.*?)\s*(\d{1,3})\s*[:：]\s*(\d{1,3})\s*절?$/.exec(s);
    let book = '', ch = 0, v = 0;
    if (m) { book = m[1]; ch = +m[2]; v = +m[3]; }
    else {
      m = /^(.*?)\s*(\d{1,3})\s*(?:장)?$/.exec(s);
      if (!m) return { bad: '장·절을 알아보지 못했습니다 — 「창 5:3」처럼 적어 주십시오' };
      book = m[1]; ch = +m[2];
    }
    const bid = dictBookId(book);
    if (!bid) return { bad: '책 이름을 알아보지 못했습니다 — 「창 5:3」처럼 적어 주십시오' };
    const ib = ((S.index && S.index.books) || []).find(x => x.id === bid);
    if (!ib) return { bad: '아직 불러오지 않은 책입니다' };
    if (ch < 1 || ch > ib.nc) return { bad: dictJosa(ib.name) + ' ' + ib.nc + '장까지 있습니다' };
    return { b: bid, ch: ch, v: v };
  }

  /* 조사 떼기 — 두 글자 이상 조사와, 이름 끝에 붙기 쉬운 한 글자 조사만 봅니다.
     ('베드로'의 '로', '바울로'의 '로'처럼 이름 끝 글자를 조사로 떼지 않도록 '로'는 넣지 않았습니다) */
  /* v1.11.31 — 복수 호격 「들이여」·「들아」를 더했습니다. 창 4:23 「아내들이여」를 길게 누르면
     「아내」로 떼지지 않고 「아내들이여」가 통째로 잡혀, 색을 정해도 본문 어디에도 칠해지지
     않았습니다. 긴 조사 자리(「에게서」 앞쪽)에 두어 짧은 조사보다 먼저 보게 합니다. */
  const JOSA_STRIP = ['들이여', '들아', '들에게', '에게서', '으로부터', '에게', '에서는', '으로서', '으로써', '부터', '까지',
    '이며', '이라', '이요', '에는', '에도', '으로', '에서', '한테', '처럼', '보다', '께서',
    '이나', '라고', '라는', '들이', '들을', '들은', '이란', '라는', '이', '가', '을', '를', '은', '는',
    '의', '에', '와', '과', '도', '만', '들', '께'];
  /* 끝 글자가 조사와 같은 꼴이지만 낱말 자체인 것 — 길게 누르기 팝업에서 떼지 않습니다
     v1.11.29 — 「함께」·「누이」·「사이」·「하나」·「이에」를 더했습니다. 끝 글자가 조사 꼴이라
     「함께」를 「함」으로, 「하나」를 「하」로 떼어 엉뚱한 낱말에 색이 정해지던 자리입니다. */
  const LP_KEEP = { '여호와': 1, '여호와의': 1, '함께': 1, '누이': 1, '사이': 1, '하나': 1, '이에': 1 };

  function stripJosa(w) {
    for (const j of JOSA_STRIP) {
      if (w.length > j.length + 1 && w.slice(-j.length) === j) return w.slice(0, -j.length);
    }
    return w;
  }

  function dictLoad() {
    DICT.admin = 0; DICT.map = {}; DICT.memo = {}; DICT.refs = []; DICT.fonts = {};
    try {
      const d = JSON.parse(localStorage.getItem(LS_DICT) || 'null') || {};
      DICT.admin = d.admin ? 1 : 0;
      const m = (d.map && typeof d.map === 'object') ? d.map : {};
      for (const w in m) {
        const v = m[w];
        if (typeof v === 'string') { if (w && v) DICT.map[w] = v; continue; }
        /* 중간에 개체({c, r})로 저장된 판이 있어도 읽습니다 — v1.11.14 저장소 호환 */
        if (v && typeof v === 'object' && typeof v.c === 'string') {
          if (w && v.c) DICT.map[w] = v.c;
          if (v.f === 'gothic' || v.f === 'serif') DICT.fonts[w] = v.f;   // v1.11.23 글꼴
          const r = v.r || v;
          if (r && r.b && r.ch) DICT.memo[w] = { b: p2(r.b), ch: +r.ch, v: +r.v || 0 };
        }
      }
      if (Array.isArray(d.refs)) {
        for (const r of d.refs) {
          if (!r || !r.w || !r.c || !r.b) continue;       // v1.12.5 — ch=0 은 「이 책만」
          const e = { w: String(r.w), c: String(r.c), b: p2(r.b), ch: +r.ch };
          if (+r.v) e.v = +r.v;
          if (r.a) e.a = 1;
          if (r.f === 'gothic' || r.f === 'serif') e.f = r.f;               // v1.11.23 글꼴
          if (r.o !== undefined && r.o !== null && r.o !== '') e.o = +r.o;   // v1.11.24 이 단어만
          DICT.refs.push(e);
        }
      }
      /* 낱말별 글꼴 — 옛 판에 없으면 비어 있고, 그때는 규칙의 자동 글꼴을 따릅니다 */
      const fs = (d.fonts && typeof d.fonts === 'object') ? d.fonts : {};
      for (const w in fs) {
        if (!DICT.map[w]) continue;
        if (fs[w] === 'gothic' || fs[w] === 'serif') DICT.fonts[w] = fs[w];
      }
      const mm = (d.memo && typeof d.memo === 'object') ? d.memo : {};
      for (const w in mm) {
        const r = mm[w];
        if (r && r.b && r.ch && DICT.map[w]) DICT.memo[w] = { b: p2(r.b), ch: +r.ch, v: +r.v || 0 };
      }
    } catch (e) { DICT.admin = 0; DICT.map = {}; DICT.memo = {}; DICT.refs = []; DICT.fonts = {}; }
    pushDict();
  }
  function dictSave() {
    try {
      localStorage.setItem(LS_DICT, JSON.stringify({ admin: DICT.admin, map: DICT.map,
        memo: DICT.memo, refs: DICT.refs, fonts: DICT.fonts }));
    } catch (e) {}
  }
  function pushDict() {
    if (window.FLColor && FLColor.setDict) FLColor.setDict(DICT.map, DICT.refs, DICT.fonts);
  }

  /* 글꼴 이름 — 고딕·명조 (색상 화면·복사 목록·사전 칩이 같은 말을 씁니다) */
  function dictFontName(f) { return f === 'serif' ? '명조' : '고딕'; }
  function dictFontOf(w) { return DICT.fonts[w] === 'serif' ? 'serif' : DICT.fonts[w] === 'gothic' ? 'gothic' : ''; }

  /* 분류별로 성경 전체 단어(g)와 장·절 단어(r: refs 의 자리 번호)를 모읍니다 */
  function dictGroups() {
    const g = {};
    const get = (c) => (g[c] = g[c] || { g: [], r: [] });
    for (const w in DICT.map) get(DICT.map[w]).g.push(w);
    DICT.refs.forEach((r, i) => { if (r && r.w && r.c) get(r.c).r.push({ w: r.w, ri: i }); });
    return g;
  }
  function dictGroupCount(grp) { return grp ? grp.g.length + grp.r.length : 0; }

  /* 단어 넣기·빼기 — 같은 자리(같은 범위·같은 분류·같은 글꼴)를 다시 고르면 취소(빼기)입니다.
     ref: { b, ch, v, scope } — scope 는 'verse'(그 절) · 'chap'(그 장) · 'all'(성경 전체).
     ref 가 없거나 비면 성경 전체입니다.
     v1.11.17 — 선택 범위로 고른 여러 낱말·문장 구절도 넣을 수 있습니다(공백이 있으면 구절로 봅니다).
     v1.11.23 — 색상 화면에서 고른 글꼴(font: 'gothic'|'serif')을 함께 남깁니다. 비우면 규칙 그대로. */
  const DICT_WORD_MAX = 14;
  const DICT_PHRASE_MAX = 200;
  function dictSetOne(word, cls, ref, font) {
    let w = String(word || '').replace(/\s+/g, ' ').trim();
    const phrase = /[\s\u00b7]/.test(w) || w.length > DICT_WORD_MAX;
    if (phrase) {
      /* 구절은 고른 글자 그대로 — 앞뒤 따옴표·공백만 걷어 냅니다(문장부호는 그대로 둡니다) */
      w = w.replace(/^[\s"'“”‘’·,;:()\[\]]+/, '').replace(/["'“”‘’\s·,;:()\[\]]+$/, '');
    } else {
      w = w.replace(/^[\s,.;:!?'"“”‘’·()\[\]]+/, '').replace(/[\s,.;:!?'"“”‘’·()\[\]]+$/, '');
    }
    if (!w) { toast('단어를 입력해 주십시오'); return ''; }
    if (w.length > (phrase ? DICT_PHRASE_MAX : DICT_WORD_MAX)) {
      toast((phrase ? DICT_PHRASE_MAX : DICT_WORD_MAX) + '자까지 넣을 수 있습니다');
      return '';
    }
    if (!cls) cls = 'c-name';
    const f = (font === 'gothic' || font === 'serif') ? font : '';
    const fontTag = f ? ' · ' + dictFontName(f) : '';
    const scope = (ref && ref.scope) || 'all';
    const b = (ref && ref.b) ? p2(ref.b) : '';
    const ch = (ref && ref.ch) ? +ref.ch : 0;
    const v = (ref && ref.v) ? +ref.v : 0;
    let msg;
    /* v1.12.5 — 「이 책만」: 그 책의 모든 곳(ch=0, v=0)에만 적용하는 규칙입니다 */
    if (scope === 'book' && b) {
      const idx = DICT.refs.findIndex(r => r && !r.a && r.w === w && p2(r.b) === b && !(+r.ch || 0));
      const label = dictBookAbbr(b) + ' · 이 책만';
      if (idx >= 0) {
        if (DICT.refs[idx].c === cls && (DICT.refs[idx].f || '') === f) {
          DICT.refs.splice(idx, 1);
          msg = '「' + w + '」 ' + label + ' 규칙을 뺐습니다';
        } else {
          DICT.refs[idx].c = cls;
          if (f) DICT.refs[idx].f = f; else delete DICT.refs[idx].f;
          msg = '「' + w + '」 → ' + dictClsName(cls) + fontTag + ' (' + label + ')';
        }
      } else {
        const e = { w: w, c: cls, b: b, ch: 0 };
        if (f) e.f = f;
        DICT.refs.push(e);
        msg = '「' + w + '」 → ' + dictClsName(cls) + fontTag + ' (' + label + ')';
      }
      return msg;
    }
    if (scope === 'all' || !b || !ch) {
      if (DICT.map[w] === cls && dictFontOf(w) === f) {
        delete DICT.map[w]; delete DICT.memo[w]; delete DICT.fonts[w];
        msg = '「' + w + '」 규칙을 뺐습니다';
      } else {
        DICT.map[w] = cls;
        if (f) DICT.fonts[w] = f; else delete DICT.fonts[w];
        if (b && ch) DICT.memo[w] = { b: b, ch: ch, v: v }; else delete DICT.memo[w];
        msg = '「' + w + '」 → ' + dictClsName(cls) + fontTag +
          (b && ch ? ' (성경 전체 · ' + dictRefLabel({ b: b, ch: ch, v: v }) + ' 기록)' : '');
      }
    } else {
      const isWord = scope === 'word';
      const vv = ((scope === 'verse' || isWord) && v) ? +v : 0;
      /* 「이 단어만」(v1.11.24) — o 는 그 절 안에서 몇 번째 등장인지(0부터).
         이 절 전체(이 절만)·이 장 규칙은 o 가 없는 것으로 따로 둡니다. */
      const oo = isWord ? ((ref && ref.o !== undefined && ref.o !== null) ? +ref.o : -1) : null;
      const label = dictRefLabel({ b: b, ch: ch, v: vv });
      const where = isWord ? '이 단어만' : (vv ? '이 절' : '이 장');
      const idx = DICT.refs.findIndex(r => {
        if (!r || r.w !== w || r.a) return false;
        if (p2(r.b) !== b || +r.ch !== ch || (+r.v || 0) !== vv) return false;
        const ro = (r.o === undefined || r.o === null) ? null : +r.o;
        return ro === oo;
      });
      if (idx >= 0) {
        if (DICT.refs[idx].c === cls && (DICT.refs[idx].f || '') === f) {
          DICT.refs.splice(idx, 1);
          msg = '「' + w + '」 ' + label + ' ' + where + ' 규칙을 뺐습니다';
        } else {
          DICT.refs[idx].c = cls;
          if (f) DICT.refs[idx].f = f; else delete DICT.refs[idx].f;
          msg = '「' + w + '」 → ' + dictClsName(cls) + fontTag + ' (' + label + ' ' + where + ')';
        }
      } else {
        const e = { w: w, c: cls, b: b, ch: ch };
        if (vv) e.v = vv;
        if (oo !== null) e.o = oo;
        if (f) e.f = f;
        DICT.refs.push(e);
        msg = '「' + w + '」 → ' + dictClsName(cls) + fontTag + ' (' + label + ' ' + where + ')';
      }
    }
    return msg;
  }

  function dictSet(word, cls, ref, font) {
    const msg = dictSetOne(word, cls, ref, font);
    if (!msg) return false;
    dictSave(); pushDict(); dictPaintList(); dictRerender();
    toast(msg);
    return true;
  }

  /* 여러 조각(여러 절·대화 블록)을 한 번에 — 저장·다시 그리기·알림을 한 번만 합니다 (v1.11.23) */
  function dictSetMany(items, cls, font) {
    const msgs = [];
    for (const it of (items || [])) {
      const m = dictSetOne(it.w, cls, it.ref, font);
      if (m) msgs.push(m);
    }
    if (!msgs.length) return false;
    dictSave(); pushDict(); dictPaintList(); dictRerender();
    toast(msgs.length === 1 ? msgs[0]
      : msgs.length + '곳을 ' + dictClsName(cls) + ((font === 'serif' || font === 'gothic') ? ' · ' + dictRo(dictFontName(font)) : '로') + ' 정했습니다');
    return true;
  }

  function dictClsName(v) {
    const c = DICT_CLS.find(x => x.v === v);
    return c ? c.n : v;
  }

  function dictPaintList() {
    const box = $('#dictList');
    if (!box) return;
    const g = dictGroups();
    let html = '';
    for (const c of DICT_CLS) {
      const grp = g[c.v];
      if (!dictGroupCount(grp)) continue;
      html += '<div class="dict-grp"><div class="dict-grp-h"><b class="' + c.v + '">' + c.n + '</b>' +
        '<span>' + c.d + ' · ' + dictGroupCount(grp) + '개</span></div><div class="dict-chips">';
      html += grp.g.map(w => {
        const memo = DICT.memo[w];
        const tag = [memo ? dictRefLabel(memo) + ' · 성경 전체' : '',
                     dictFontOf(w) ? dictFontName(dictFontOf(w)) : ''].filter(Boolean).join(' · ');
        return '<button type="button" class="dict-chip" data-dw="' + esc(w) + '" title="눌러서 빼기">' +
          esc(w) + (tag ? '<em class="dict-cr">' + esc(tag) + '</em>' : '') +
          '<i aria-hidden="true">✕</i></button>';
      }).join('');
      html += grp.r.map(it => {
        const r = DICT.refs[it.ri];
        const tag = [dictRefLabel(r) + ' · ' + dictScopeLabel(r),
                     (r.f === 'serif' || r.f === 'gothic') ? dictFontName(r.f) : ''].filter(Boolean).join(' · ');
        return '<button type="button" class="dict-chip scoped" data-ri="' + it.ri + '" title="눌러서 빼기">' +
          esc(it.w) + '<em class="dict-cr">' + esc(tag) + '</em>' +
          '<i aria-hidden="true">✕</i></button>';
      }).join('');
      html += '</div></div>';
    }
    box.innerHTML = html || '<div class="empty">아직 정한 단어가 없습니다 — 위에 단어를 넣고 분류와 장·절을 골라 「추가」를 누르면 본문에 바로 칠해집니다</div>';
  }

  /* 사전을 바꾸면 지금 화면을 다시 그립니다 (비교 보기 포함)
     v1.11.19 — 다시 그리기 전에 읽던 절과 화면 위 자리를 잡아 두었다가, 그린 뒤 같은 자리로
     되돌립니다. 예전에는 그냥 go()를 불러, 한 권 이어 읽기에서는 앞장들이 DOM에서 빠져나간
     만큼 스크롤이 문서 끝(그 장의 마지막 절)으로 밀렸고, 한 장씩 보기에서도 화면이 짧아지면
     같은 일이 생겼습니다. */
  function dictRerender() {
    if (!S.index || !S.index.books || !S.index.books.length) return;
    const anchor = scrollAnchorTake();
    let p = null;
    try { p = go(S.bookId, S.chap, { keepScroll: true, quiet: true }); } catch (e) { p = null; }
    Promise.resolve(p).then(() => {
      scrollAnchorBack(anchor);
      /* 이어 읽기에서는 그린 뒤 다음 장이 붙으므로, 줄이 잡힌 다음 한 번 더 맞춥니다 */
      if (S.contActive) setTimeout(() => scrollAnchorBack(anchor), 220);
      if (sheetOpen && $('#sheet-verse').classList.contains('on') && VS.tab === 'dict') {
        setTimeout(() => { try { renderVerseTab(); } catch (e) {} }, 60);
      }
    }).catch(() => {});
  }

  /* ---------------- 다시 그린 뒤 읽던 자리 지키기 (v1.11.19) ----------------
     화면 위(상단 바 바로 아래)에 처음 걸린 절을 기억해 두고, 새로 그린 화면에서
     같은 절이 같은 높이에 오도록 스크롤을 맞춥니다. 절을 찾지 못하면 픽셀 자리로 돌립니다. */
  function scrollAnchorTake() {
    const box = $('#chapter');
    if (!box) return null;
    const hit = foldPickIn(box, foldTopY(), window.innerHeight);
    const a = { y: window.scrollY, bk: S.bookId, ch: S.chap, v: 0, off: 0, ok: false };
    if (hit && hit.el) {
      const el = hit.el;
      const n = Number(el.dataset && el.dataset.v);
      const sec = el.closest ? el.closest('.cont-chap') : null;
      if (n) {
        a.v = n;
        a.bk = (sec && sec.dataset.bk) ? sec.dataset.bk : S.bookId;
        a.ch = (sec && sec.dataset.ch) ? +sec.dataset.ch : S.chap;
        a.off = hit.off;
        a.ok = true;
      }
    }
    return a;
  }
  function scrollAnchorBack(a) {
    if (!a) return;
    let el = null;
    if (a.ok) el = verseElBy(a.bk, a.ch, a.v);
    if (el && el.isConnected) {
      const d = Math.round((el.getBoundingClientRect().top - foldTopY()) - a.off);
      if (d) { try { window.scrollTo(0, Math.max(0, window.scrollY + d)); } catch (e) {} }
    } else {
      const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
      const y = Math.min(a.y, max);
      if (Math.abs(y - window.scrollY) > 2) { try { window.scrollTo(0, y); } catch (e) {} }
    }
    savePos();
    foldRemember();
  }

  function setAdmin(on, quiet) {
    DICT.admin = on ? 1 : 0;
    dictSave();
    const row = $('#row-dict');
    if (row) row.hidden = !on;
    document.documentElement.setAttribute('data-admin', on ? '1' : '0');
    if (!on) lpSelBtnHide();
    /* 절 정보 시트의 「✏️ 단어 색」 탭 — 관리자 모드에서만 보입니다 */
    const tab = document.querySelector('#verseTabs button[data-vtab="dict"]');
    if (tab) tab.hidden = !on || !VS.vn;
    if (!quiet) toast(on ? '관리자 사전 수정 모드 켜짐 — 다시 5번 누르면 꺼집니다' : '관리자 사전 수정 모드 꺼짐');
  }

  /* 정보 줄 5번 연타 */
  function bindAdminTap() {
    const el = $('#appInfoLine');
    if (!el) return;
    el.style.cursor = 'default';
    el.addEventListener('click', () => {
      const now = Date.now();
      if (now - DICT.tapT > 1400) DICT.taps = 0;
      DICT.tapT = now;
      DICT.taps++;
      if (DICT.taps >= 5) { DICT.taps = 0; setAdmin(!DICT.admin); }
    });
  }

  /* 사전 시트 */
  function openDictSheet() {
    dictPaintList();
    dictSheetContext();
    const share = $('#dictShare');
    if (share) share.hidden = !(navigator.share && navigator.canShare);
    openSheet('sheet-dict');
  }

  /* 지금 보는 책·장을 입력칸 안내로 보여 줍니다 — 비우면 성경 전체 */
  function dictSheetContext() {
    const ref = $('#dictRef');
    const hint = $('#dictRefHint');
    const at = (S.book ? (S.book.abbr || S.book.name) : '') + ' ' + S.chap;
    if (ref) ref.placeholder = '예: ' + (S.book ? (S.book.abbr || S.book.name) : '창') + ' ' + S.chap + ':1';
    if (hint) hint.textContent = '지금 보는 곳 ' + (at.trim() || '-') + ' · 비우면 성경 전체에 적용됩니다';
    syncDictScope();
  }

  /* 장·절을 적지 않았으면 범위는 「성경 전체」로 고정됩니다 */
  function syncDictScope() {
    const ref = $('#dictRef'), sc = $('#dictScope');
    if (!ref || !sc) return;
    const has = !!String(ref.value || '').trim();
    if (!has) { DICT.scopeAuto = true; sc.value = 'all'; sc.disabled = true; return; }
    sc.disabled = false;
    if (DICT.scopeAuto) { sc.value = 'verse'; DICT.scopeAuto = false; }
  }

  function dictCopyText() {
    const g = dictGroups();
    const d = new Date();
    const pad = (n) => (n < 10 ? '0' + n : '' + n);
    let out = '[레마 바이블 인명·지명·색상 수정 목록]';
    out += '\n(' + d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' · ' +
      (trName(S.trId) || '본문') + ')\n';
    let any = false;
    for (const c of DICT_CLS) {
      const grp = g[c.v];
      if (!dictGroupCount(grp)) continue;
      const items = [];
      for (const w of grp.g) {
        const memo = DICT.memo[w];
        const f = dictFontOf(w);
        items.push(w + (f ? ' [' + dictFontName(f) + ']' : '') +
          (memo ? ' [' + dictRefLabel(memo) + ' · 성경 전체]' : ''));
      }
      for (const it of grp.r) {
        const r = DICT.refs[it.ri];
        const f = (r.f === 'serif' || r.f === 'gothic') ? r.f : '';
        items.push(it.w + (f ? ' [' + dictFontName(f) + ']' : '') +
          ' [' + dictRefLabel(r) + ' · ' + dictScopeLabel(r) + ']');
      }
      if (!items.length) continue;
      any = true;
      out += '\n· ' + c.n + '(' + c.d + ', ' + items.length + '): ' + items.join(', ');
    }
    if (!any) out += '\n\n(아직 수정한 단어가 없습니다)';
    return out;
  }

  async function copyToClipboard(tx) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(tx);
        return true;
      }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = tx;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* 절 하나의 낱말 목록 — 토큰·문장부호를 걷고 조사를 떼어 냅니다 */
  function dictWordsOf(raw) {
    const plain = String(raw || '')
      .replace(/⟦[^⟧]*⟧/g, ' ')
      .replace(/[“‘”’'"「」『』()\[\]{}]/g, ' ')
      .replace(/[.,;:!?·…·]/g, ' ');
    const out = [], seen = {};
    for (const piece of plain.split(/\s+/)) {
      let w = piece.trim();
      if (!w || w.length < 2) continue;
      if (!/^[가-힣]+$/.test(w)) continue;
      w = stripJosa(w);
      if (!w || w.length < 2 || w.length > 8 || seen[w]) continue;
      if (/다$/.test(w) && w.length >= 4) continue;      // '말씀하셨다' 같은 서술 꼴
      if (/(요|까|니|며|면|고)$/.test(w)) continue;
      seen[w] = 1;
      out.push(w);
      if (out.length >= 80) break;
    }
    return out;
  }

  /* 그 자리(절·장)에 정한 규칙 → 성경 전체 → 자동 규칙 순서로 지금 분류를 구합니다 */
  function dictLocalEntry(w, ref) {
    if (!ref || !ref.b || !ref.ch) return null;
    const b = p2(ref.b), ch = +ref.ch, v = +ref.v || 0;
    if (v) {
      const hit = DICT.refs.find(r => !r.a && r.w === w && p2(r.b) === b && +r.ch === ch && +r.v === v);
      if (hit) return hit;
    }
    return DICT.refs.find(r => !r.a && r.w === w && p2(r.b) === b && +r.ch === ch && !r.v) || null;
  }

  function dictClassOf(w, ref) {
    const loc = dictLocalEntry(w, ref);
    if (loc) return loc.c;
    if (DICT.map[w]) return DICT.map[w];
    if (window.FLColor && FLColor.classify) return FLColor.classify(w, ref || null);
    return '';
  }

  function renderVerseDict(body) {
    const book = colBook(VS.tr || S.trId) || S.book;
    const words = dictWordsOf(verseTextIn(book, S.chap, VS.vn));
    const cur = { b: S.bookId, ch: S.chap, v: VS.vn };
    if (!words.length) {
      body.innerHTML = '<div class="empty">이 절에서 고를 낱말이 없습니다</div>';
      return;
    }
    const sel = DICT.sel && words.indexOf(DICT.sel) >= 0 ? DICT.sel : '';
    let html = '<p class="note-hint">낱말을 누르면 그 낱말의 색·고딕을 바로 바꿉니다 — 같은 분류를 다시 고르면 취소됩니다</p>' +
      '<div class="dict-here"><b>' + esc(dictRefLabel(cur)) + '</b>' +
      '<span>여기서 정한 색은 이 절에만 적용됩니다 · 성경 전체는 ⚙ 사전에서</span></div>' +
      '<div class="dict-words">' + words.map(w => {
        const cls = dictClassOf(w, cur);
        const loc = !!dictLocalEntry(w, cur);
        return '<button type="button" class="dict-w' + (cls && cls !== 'plain' ? ' ' + cls : '') +
          (w === sel ? ' on' : '') + (loc ? ' loc' : '') + '" data-dw2="' + esc(w) +
          '" title="' + esc(w + (loc ? ' · ' + dictRefLabel(cur) + '에 따로 정함' : '')) + '">' +
          esc(w) + '</button>';
      }).join('') + '</div>';
    if (sel) {
      const loc = dictLocalEntry(sel, cur);
      const gcls = DICT.map[sel] || '';
      const curCls = loc ? loc.c : gcls;
      html += '<div class="dict-pick"><div class="dict-pick-h">「' + esc(sel) + '」 은(는) <b>' +
        esc(dictRefLabel(cur)) + '</b> 에서' +
        (loc ? ' <em>' + esc(dictScopeLabel(loc)) + '</em>' : (gcls ? ' <em>성경 전체 ' + esc(dictClsName(gcls)) + '</em>' : '')) +
        '</div><div class="dict-picks">' +
        DICT_CLS.map(c => '<button type="button" class="dict-pk' + (curCls === c.v ? ' on' : '') +
          '" data-pk="' + c.v + '">' + c.n + '</button>').join('') + '</div></div>';
    }
    body.innerHTML = html;
  }

  function bindDict() {
    dictLoad();
    setAdmin(!!DICT.admin, true);
    bindAdminTap();

    const btn = $('#btn-dict');
    if (btn) btn.onclick = openDictSheet;
    const cl = $('#dict-close');
    if (cl) cl.onclick = closeSheets;

    const add = $('#dictAdd');
    const input = $('#dictWord');
    const pick = $('#dictCls');
    const refIn = $('#dictRef');
    const scopeSel = $('#dictScope');
    if (refIn) refIn.addEventListener('input', syncDictScope);
    if (scopeSel) scopeSel.addEventListener('change', () => { DICT.scopeAuto = false; });
    if (add) add.onclick = () => {
      const parsed = dictParseRef(refIn ? refIn.value : '');
      if (parsed && parsed.bad) { toast(parsed.bad); if (refIn) refIn.focus(); return; }
      const scope = (scopeSel && !scopeSel.disabled) ? scopeSel.value : 'all';
      const target = parsed
        ? { b: parsed.b, ch: parsed.ch, v: parsed.v, scope: scope }
        : { scope: 'all' };
      if (dictSet(input.value, pick.value, target) && input) {
        input.value = '';
        if (refIn) refIn.value = '';
        syncDictScope();
        input.focus();
      }
    };
    if (input) input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); add && add.click(); }
    });
    if (refIn) refIn.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); add && add.click(); }
    });

    const list = $('#dictList');
    if (list) list.addEventListener('click', (e) => {
      const chip = e.target.closest('[data-dw]');
      const rchip = e.target.closest('[data-ri]');
      if (rchip) {
        const i = +rchip.dataset.ri;
        const r = DICT.refs[i];
        if (!r) return;
        DICT.refs.splice(i, 1);
        dictSave(); pushDict(); dictPaintList(); dictRerender();
        toast('「' + r.w + '」 ' + dictRefLabel(r) + ' 규칙을 뺐습니다');
        return;
      }
      if (!chip) return;
      const w = chip.dataset.dw;
      delete DICT.map[w];
      delete DICT.memo[w];
      dictSave(); pushDict(); dictPaintList(); dictRerender();
      toast('「' + w + '」 규칙을 뺐습니다');
    });

    const cp = $('#dictCopy');
    if (cp) cp.onclick = async () => {
      const tx = dictCopyText();
      const ok = await copyToClipboard(tx);
      toast(ok ? '복사했습니다 — Pickle 채팅창에 붙여넣으면 임마누엘에게 전달됩니다'
        : '복사하지 못했습니다 — 아래 공유를 눌러 주십시오');
      if (!ok && navigator.share) { try { await navigator.share({ text: tx }); } catch (e) {} }
    };
    /* 🗑 보낸 목록 비우기 (v1.11.25)
       낮 동안 정해 보낸 규칙은 앱의 기본 사전(v1.11.25)에 이미 들어갔으니,
       기기에는 남겨 두지 않고 한 번에 비울 수 있게 합니다. 실수로 지우지 않도록
       한 번 더 눌러야 비워집니다(5초 안에). */
    const clr = $('#dictClear');
    if (clr) {
      let armT = 0;
      const disarm = () => {
        clearTimeout(armT);
        clr.textContent = '🗑 보낸 목록 비우기';
        clr.classList.remove('armed');
        armT = 0;
      };
      clr.onclick = () => {
        if (!armT) {
          clr.textContent = '한 번 더 누르면 비워져요';
          clr.classList.add('armed');
          armT = setTimeout(disarm, 5000);
          return;
        }
        disarm();
        const had = Object.keys(DICT.map).length + DICT.refs.length + Object.keys(DICT.fonts).length;
        DICT.map = {};
        DICT.memo = {};
        DICT.refs = [];
        DICT.fonts = {};
        DICT.sel = '';
        dictSave(); pushDict(); dictPaintList(); dictRerender();
        toast(had ? '보낸 목록을 비웠어요' : '보낸 목록이 이미 비어 있어요');
      };
    }
    const sh = $('#dictShare');
    if (sh) {
      sh.hidden = !(navigator.share && navigator.canShare);
      sh.onclick = async () => {
        try { await navigator.share({ title: '레마 바이블 수정 목록', text: dictCopyText() }); }
        catch (e) {}
      };
    }
    const off = $('#dictOff');
    if (off) off.onclick = () => { setAdmin(false); closeSheets(); };

    /* 절 정보 시트 — 낱말 누르기 · 분류 누르기 */
    const vb = $('#verseBody');
    if (vb) vb.addEventListener('click', (e) => {
      const w = e.target.closest('[data-dw2]');
      if (w) { DICT.sel = (DICT.sel === w.dataset.dw2) ? '' : w.dataset.dw2; renderVerseTab(); return; }
      const pk = e.target.closest('[data-pk]');
      if (pk && DICT.sel) {
        /* 이 장에 이미 같은 분류로 정해 두었으면 그 절에 또 넣지 않고 알려 줍니다
           (빼는 것은 사전 목록의 칩에서 — 한 장 전체 규칙을 절 시트에서 지우지 않도록) */
        const w = DICT.sel, b = p2(S.bookId), ch = +S.chap;
        const wide = DICT.refs.find(r => !r.a && r.w === w && p2(r.b) === b && +r.ch === ch && !r.v);
        if (wide && wide.c === pk.dataset.pk) {
          toast('「' + w + '」' + (dictHasJong(w) === false ? '는' : '은') + ' 이 장에 이미 ' +
            dictRo(dictClsName(wide.c)) + ' 정해져 있습니다');
        } else {
          dictSet(w, pk.dataset.pk, { b: S.bookId, ch: S.chap, v: VS.vn, scope: 'verse' });
        }
        DICT.sel = '';
        renderVerseTab();
      }
    });

    bindLongPress();
  }

  /* ---------------- 본문 낱말 길게 누르기 → 사전 팝업 (관리자 · v1.11.16) ----------------
     · 관리자 사전 모드(fl.dict.v1.admin)가 켜져 있을 때만, 본문 낱말을 약 470ms
       누르고 있으면 그 낱말과 책·장·절이 채워진 팝업이 올라옵니다.
     · v1.11.20 — 세 단계로 거칩니다: 1. 단어·장절 → 2. 범위(이 절만/이 장만/성경 전체,
       반드시 직접 고름) → 3. 색상(12개). 2단계를 거치지 않으면 색상 단추가 열리지 않습니다.
     · v1.11.22 — 위쪽 단계 표시와 「다음: 범위 고르기」를 없애고 1단계에 합쳤습니다.
       단어·책·장·절 칸 바로 아래 「이 절만·이 장만·성경 전체」 중 하나를 누르면
       바로 색상 12개(2단계)로 넘어가고, 색 화면 아래 「← 범위 다시 고르기」로 되돌아옵니다.
     · 기본·친구 모드에서는 손대지 않습니다 — 브라우저의 낱말 선택·복사가 그대로입니다.
     · 누른 채로 9px 넘게 움직이면(스크롤) 취소합니다. */
  const LP_HOLD = 470;
  const LP_SLOP = 9;
  const LP = { t: 0, x: 0, y: 0, box: null, swallow: 0, phrase: false, arm: 0, step: 1, scope: '',
    /* v1.11.23 — 색상 화면에서 고른 색·글꼴. 한 번 누르면 고딕, 한 번 더 누르면 명조. */
    pick: { cls: '', font: 'gothic' },
    /* v1.11.24 — 「이 단어만」: 길게 누르거나 골라 둔 딱 그 1곳이 그 절 안에서 몇 번째인가.
       셀 수 없으면(여러 절을 한꺼번에 골랐거나 절 표시를 찾지 못함) null 입니다. */
    occ: null,
    /* 선택 범위를 조각(대화 블록·절)으로 나눠 둔 것 — 여러 절을 골라도 절마다 적용합니다 */
    pieces: null, selShown: '', selText: '' };
  /* 선택 범위 (v1.11.17) — 본문에서 글자를 골라 둔 채로 길게 누르거나
     「✏️ 선택 범위 색 수정」 단추를 누르면 고른 구절 전체가 팝업에 들어갑니다. */
  const LP_SEL_MAX = 200;

  /* 낱말로 볼 글자 — 한글·영문·숫자. 문장부호·따옴표에서 끊깁니다 */
  function lpIsWordCh(c) { return !!c && /[0-9A-Za-z가-힣]/.test(c); }

  /* 길게 누른 자리를 낱말 하나로 늘립니다 — 색 span 으로 나뉜 자리도 이어 붙입니다
     돌려주는 것: { text, rect, sn, so }
       rect — 그 낱말의 화면 자리
       sn·so — 그 낱말 «첫 글자»가 있는 글자 노드와 그 안에서의 자리
     v1.11.31 — 첫 글자 자리를 함께 돌려줍니다. 손가락이 낱말의 오른쪽 절반에 닿으면
       브라우저 카렛은 낱말 «끝»에 서기 때문에, 누른 카렛 자리로 등장 번호를 세면
       방금 누른 낱말까지 세어져 번호가 한 칸 밀렸습니다(창 4:23 「아내들이여」·창 18:9 「아내」).
       번호는 언제나 낱말 «첫 글자» 앞까지를 세면 손가락이 어디에 닿든 정확합니다. */
  function lpWordAt(node, off) {
    if (!node || node.nodeType !== 3) return null;
    let sn = node, so = Math.max(0, Math.min(off, node.data.length));
    let en = node, eo = so;
    while (so > 0 && lpIsWordCh(sn.data[so - 1])) so--;
    while (eo < en.data.length && lpIsWordCh(en.data[eo])) eo++;
    /* 앞뒤로 붙은 글자 span 을 넘어갑니다 (「베드로」 + 「가」) */
    while (so === 0) {
      const p = sn.previousSibling;
      if (!p || p.nodeType !== 3 || !lpIsWordCh(p.data[p.data.length - 1])) break;
      sn = p; so = p.data.length;
      while (so > 0 && lpIsWordCh(sn.data[so - 1])) so--;
    }
    while (eo === en.data.length) {
      const n = en.nextSibling;
      if (!n || n.nodeType !== 3 || !lpIsWordCh(n.data[0])) break;
      en = n; eo = 0;
      while (eo < en.data.length && lpIsWordCh(en.data[eo])) eo++;
    }
    if (sn === en && so >= eo) return null;
    try {
      const r = document.createRange();
      r.setStart(sn, so); r.setEnd(en, eo);
      return { text: r.toString(), rect: r.getBoundingClientRect(), sn: sn, so: so };
    } catch (e) { return null; }
  }

  /* 누른 좌표 → 글자 자리 */
  function lpCaret(x, y) {
    let node = null, off = 0;
    try {
      if (document.caretRangeFromPoint) {
        const r = document.caretRangeFromPoint(x, y);
        if (r) { node = r.startContainer; off = r.startOffset; }
      } else if (document.caretPositionFromPoint) {
        const p = document.caretPositionFromPoint(x, y);
        if (p) { node = p.offsetNode; off = p.offset; }
      }
    } catch (e) { return null; }
    if (!node) return null;
    /* 요소 자리에 떨어진 경우 — 그 안의 글자 노드로 옮깁니다 */
    if (node.nodeType === 1) {
      const kids = node.childNodes;
      const c = kids[Math.min(off || 0, kids.length - 1)];
      if (c && c.nodeType === 3) { node = c; off = c.data.length; }
      else return null;
    }
    return node && node.nodeType === 3 ? { node: node, off: off } : null;
  }

  /* 그 글자 앞에 놓인 마지막 절 번호 — 시의 여백 번호(.gutter)도 함께 봅니다 */
  function lpVerseOf(node) {
    const ch = $('#chapter');
    if (!ch) return 0;
    const marks = ch.querySelectorAll('sup.vn, .po .gutter');
    let best = null;
    for (const m of marks) {
      if (m.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) best = m;
      else break;
    }
    if (!best) return 0;
    const n = Number(best.dataset.v || (best.textContent || '').trim().split(/\s/)[0]);
    return n || 0;
  }

  /* 그 글자가 속한 책·장·절 — 한 권 이어 읽기에서는 장마다 붙은 data-bk·data-ch 를 씁니다 */
  function lpRefOf(node) {
    const el = node.nodeType === 3 ? node.parentNode : node;
    const sec = el && el.closest ? el.closest('.cont-chap') : null;
    const b = p2(sec && sec.dataset.bk ? sec.dataset.bk : S.bookId);
    const ch = sec && sec.dataset.ch ? +sec.dataset.ch : +S.chap;
    return { b: b, ch: ch || 0, v: lpVerseOf(node) };
  }

  /* 길게 누르기를 받을 자리 — 본문 낱말(절·시·족보 칸·상자)만. 절 번호·버튼·소제목은 뺍니다 */
  const LP_SKIP = 'button,a,sup,.gutter,.fn,.xr,.nb,.kb,input,select,textarea,label,.rail,.hdot,.box-ttl,.chap-head,.chap-sep,.xref,h1,h2';
  function lpBoxOf(t) {
    if (!t || t.nodeType !== 1) return null;
    if (t.closest(LP_SKIP)) return null;
    const box = t.closest('.v, .gen, .gen-u, .gen-l, .po');
    if (!box || !box.closest('#chapter')) return null;
    return box;
  }

  /* 조사 떼기 — 붙어 있으면 떼고, 떼고 나서 한 글자만 남아도 그대로 씁니다
     (입력칸에서 바로 고칠 수 있고, 팝업의 「… 그대로」 로 한 번에 되돌릴 수 있습니다).
     「베드로」의 「로」처럼 이름 끝 글자는 JOSA_STRIP 에 넣지 않아 떼지 않습니다.
     이미 사전에 그 말 그대로 정해 두었으면(「바닷가」 등) 떼지 않습니다 — 같은 분류를
     다시 눌러 취소할 수 있어야 하기 때문입니다. */
  function stripJosaLp(w, ref) {
    const s = String(w || '');
    if (s.length < 2) return s;
    if (DICT.map[s] || dictLocalEntry(s, ref)) return s;
    /* 끝 글자가 조사와 같은 꼴이지만 낱말 자체인 것 — '여호와'를 '여호'로 떼지 않습니다 (v1.11.22) */
    if (LP_KEEP[s]) return s;
    for (const j of JOSA_STRIP) {
      if (s.length < j.length + 1) continue;
      if (s.slice(-j.length) !== j) continue;
      const stem = s.slice(0, -j.length);
      /* v1.11.29 — 떼고 난 낱말이 정말 그 낱말의 꼴인지, 칠하기와 «같은 규칙»으로 확인합니다.
         「함께」는 「함」+「께」가 아니라 다른 낱말이고, 「누이」도 「누」+「이」가 아닙니다.
         규칙이 칠하지 못하는 꼴이면 떼지 않고 누른 그대로 둡니다. */
      if (window.FLColor && FLColor.countOcc && FLColor.countOcc(s, stem) === 0) return s;
      return stem;
    }
    return s;
  }

  function lpCancel() {
    if (LP.t) { clearTimeout(LP.t); LP.t = 0; }
  }

  /* ---------------- 「이 단어만」 — 그 절 안에서 몇 번째 그 말인가 (v1.11.24) ----------------
     길게 누르거나 드라그로 고른 딱 그 1곳만 색·글골을 바꾸려면, 그 자리가 그 절 안에서
     같은 말의 몇 번째 등장인지 알아야 합니다. 절 번호표(sup.vn·.gutter) 사이의 본문 글자만
     차례대로 모아 «누른 자리 앞까지»를 만들고, 칠하기(FLColor.countOcc)와 같은 규칙으로 셉니다. */
  const LP_VSKIP = 'sup.vn,.gutter,.qm,.fn,.xr,.nb,.kb,.wst,.st,.tp-banner,.era,.rail,.hdot';

  /* 절 표시 사이 «누른 자리 앞까지»의 본문 글자. 절 밖이면 null */
  function lpVersePrefix(node, off) {
    const ch = $('#chapter');
    if (!ch || !node) return null;
    if (node.nodeType !== 3) {              // 선택 경계가 요소 위에 떨어졌으면 첫 글자로 옮깁니다
      const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      const t = w.nextNode();
      if (!t) return null;
      node = t; off = 0;
    }
    const marks = Array.from(ch.querySelectorAll('sup.vn, .po .gutter'));
    let start = null;
    for (const m of marks) {
      if (m.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) start = m;
      else break;
    }
    if (!start) return null;
    const i = marks.indexOf(start);
    const end = (i + 1 < marks.length) ? marks[i + 1] : null;
    const walk = document.createTreeWalker(ch, NodeFilter.SHOW_TEXT);
    let tn, text = '';
    while ((tn = walk.nextNode())) {
      if (start.compareDocumentPosition(tn) & Node.DOCUMENT_POSITION_PRECEDING) continue;   // 절 앞
      if (end && (end.compareDocumentPosition(tn) & Node.DOCUMENT_POSITION_FOLLOWING)) break; // 다음 절
      if (!tn.data) continue;
      if (tn.parentElement && tn.parentElement.closest(LP_VSKIP)) continue;
      if (tn === node) {
        const k = Math.max(0, Math.min(+off || 0, tn.data.length));
        text += tn.data.slice(0, k);
        return text;
      }
      text += tn.data;
    }
    return tn ? text : null;
  }

  /* 그 말이 그 절 안에서 몇 번째(0부터). 셀 수 없으면 null */
  function lpOccOf(node, off, word) {
    const w = String(word || '');
    if (!w || !window.FLColor || !FLColor.countOcc) return null;
    const pre = lpVersePrefix(node, off);
    if (pre === null) return null;
    return FLColor.countOcc(pre, w);
  }

  /* 팝업 — 채워진 낱말·책장절 + 모든 지정색(12개 분류)
     v1.11.23 — 색을 눌러 고르고(한 번=고딕, 한 번 더=명조) 아래 「적용하기」로 한 번에 저장합니다.
     이미 정해 둔 분류(cur)는 옅게 표시하고, 지금 고른 것(pick)은 금색 테두리와 글꼴 배지로 보입니다. */
  function lpPaintPicks(word, ref, phrase) {
    const box = $('#lpPicks');
    if (!box) return;
    let cur = dictClassOf(word, ref);
    /* 고른 구절은 규칙으로 추측하지 않고, 이 자리에 이미 정해 둔 분류만 표시합니다 */
    if (phrase) {
      const loc = dictLocalEntry(word, ref);
      cur = loc ? loc.c : (DICT.map[word] || '');
    }
    box.innerHTML = DICT_CLS.map(c => {
      const on = LP.pick.cls === c.v;
      const badge = on && c.v !== 'plain'
        ? '<i class="lp-font">' + dictFontName(LP.pick.font) + '</i>' : '';
      const wasCur = !on && cur === c.v ? ' was' : '';
      return '<button type="button" class="lp-pk' + (on ? ' on' : '') + wasCur + '" data-lp="' + c.v +
        '" aria-pressed="' + (on ? 'true' : 'false') + '"><b class="' + c.v + '">' + c.n +
        '</b><em>' + c.d + '</em>' + badge + '</button>';
    }).join('');
    const ap = $('#lpApply');
    if (ap) {
      if (!LP.pick.cls) {
        ap.disabled = true;
        ap.textContent = '✓ 색을 골라 주세요';
      } else {
        ap.disabled = false;
        ap.textContent = LP.pick.cls === 'plain'
          ? '✓ 보통 글씨로 적용'
          : '✓ ' + dictClsName(LP.pick.cls) + ' · ' + dictRo(dictFontName(LP.pick.font)) + ' 적용';
      }
    }
  }

  /* 범위 값 → 화면 이름 */
  function lpScopeName(v) {
    return v === 'word' ? '이 단어만' : v === 'verse' ? '이 절만' : v === 'chap' ? '이 장만'
      : v === 'book' ? '이 책만' : v === 'all' ? '성경 전체' : '';
  }

  /* 머리말 — 지금 단어·장절과 고른 범위를 한 줄로 */
  function lpPaintSub() {
    const wh = $('#lpSub');
    if (!wh) return;
    const ref = LP.ref ? dictRefLabel(LP.ref) : '';
    wh.textContent = (ref || '책·장·절 없음') + ' · ' + (lpScopeName(LP.scope) || '범위 고르는 중');
  }

  /* 단계 옮기기 — 1(단어·장절 + 범위) · 2(색상). 뒤로 가기는 언제나 됩니다 */
  function lpSetStep(n) {
    LP.step = n;
    $$('#sheet-lp .lp-stage').forEach(st => { st.hidden = +st.dataset.stage !== n; });
    if (n === 1) lpPaintScopes();
    if (n === 2) {
      const wIn = $('#lpWord');
      lpPaintPicks(wIn ? wIn.value : '', LP.ref, LP.phrase);
      const lead = $('#lpPickLead');
      if (lead) lead.textContent = (lpScopeName(LP.scope) || '범위') +
        '에 넣을 색을 고르세요 · 한 번 누르면 고딕, 한 번 더 누르면 명조 — 아래 「적용하기」로 저장합니다';
    }
    lpPaintSub();
  }

  /* 1단계 — 네 큰 단추. 책·장·절이 없으면 「이 단어만」·「이 절만」·「이 장만」은 고를 수 없습니다 */
  function lpPaintScopes() {
    const rIn = $('#lpRef');
    const parsed = dictParseRef(rIn ? rIn.value : '');
    const has = !!(parsed && !parsed.bad && parsed.b && parsed.ch);
    const v = has && parsed.v ? parsed.v : 0;
    const wordBtn = $('#lpScopes [data-lpscope="word"]');
    const verseBtn = $('#lpScopes [data-lpscope="verse"]');
    const chapBtn = $('#lpScopes [data-lpscope="chap"]');
    const bookBtn = $('#lpScopes [data-lpscope="book"]');
    const bookOk = !!(parsed && !parsed.bad && parsed.b);
    if (verseBtn) verseBtn.disabled = !v;
    if (chapBtn) chapBtn.disabled = !has;
    if (bookBtn) bookBtn.disabled = !bookOk;
    const bk = $('#lpScopeBook');
    if (bk) bk.textContent = bookOk ? dictBookAbbr(parsed.b) + ' 모든 곳' : '책을 먼저 확인해 주세요';
    const vs = $('#lpScopeVerse'), cs = $('#lpScopeChap');
    if (has) {
      const lab = dictRefLabel({ b: parsed.b, ch: parsed.ch, v: v });
      if (vs) vs.textContent = v ? lab : lab + ' (절 없음)';
      if (cs) cs.textContent = dictRefLabel({ b: parsed.b, ch: parsed.ch, v: 0 });
    } else {
      if (vs) vs.textContent = '책·장·절이 없습니다';
      if (cs) cs.textContent = '책·장·절이 없습니다';
    }
    /* 「이 단어만」 — 길게 누르거나 골라 둔 그 1곳이 몇 번째 등장인지 알 때만 고를 수 있습니다.
       여러 곳(여러 절·여러 토막)을 한꺼번에 골랐으면 1곳으로 좁힐 수 없어 잠깁니다 (v1.11.24) */
    const multi = !!(LP.pieces && LP.pieces.length > 1);
    const canWord = has && !!v && !multi && LP.occ !== null && LP.occ !== undefined;
    if (wordBtn) wordBtn.disabled = !canWord;
    const ws = $('#lpScopeWord');
    if (ws) {
      const wIn = $('#lpWord');
      const wl = String(wIn ? wIn.value : LP.selShown || '').trim();
      ws.textContent = canWord
        ? '「' + (wl.length > 8 ? wl.slice(0, 8) + '…' : wl) + '」 ' + (+LP.occ + 1) + '번째 1곳'
        : (multi ? '한 곳을 골라야 합니다' : (LP.occ === null || LP.occ === undefined ? '방금 고른 1곳' : '책·장·절이 없습니다'));
    }
    /* 여러 절을 골라 왔으면(조각 여러 개) 「이 절만」이 「고른 N개 절마다」가 됩니다 (v1.11.23) */
    if (LP.pieces && LP.pieces.length > 1) {
      if (verseBtn) verseBtn.disabled = false;
      if (vs) vs.textContent = '고른 ' + LP.pieces.length + '개 절마다';
    }
    const warn = $('#lpScopeWarn');
    if (warn) warn.hidden = has;
    $$('#lpScopes .lp-scope').forEach(b => b.classList.toggle('on', b.dataset.lpscope === LP.scope));
  }

  function openLpSheet(raw, word, ref, opts) {
    opts = opts || {};
    LP.raw = raw; LP.ref = ref; LP.phrase = !!opts.phrase;
    LP.scope = '';                       // 범위는 언제나 사용자가 직접 고릅니다 (기본값 없음)
    LP.pick = { cls: '', font: 'gothic' };   // 색·글꼴은 새로 고릅니다 (v1.11.23)
    LP.occ = (opts.occ === undefined || opts.occ === null) ? null : +opts.occ;   // 이 단어만 (v1.11.24)
    LP.pieces = (opts.pieces && opts.pieces.length) ? opts.pieces.slice() : null;
    LP.selText = opts.selText || String(word || '');
    LP.selShown = String(word || '');
    const wIn = $('#lpWord');
    const rIn = $('#lpRef');
    const sc = $('#lpScope');
    if (wIn) wIn.value = word;
    if (rIn) rIn.value = dictRefLabel(ref);
    if (sc) { sc.disabled = false; sc.value = ''; }
    const rawEl = $('#lpRaw');
    if (rawEl) rawEl.textContent = LP.phrase
      ? ((LP.pieces && LP.pieces.length > 1)
          ? '고른 ' + LP.pieces.length + '곳을 절마다 나누어 넣었습니다 — 한 번에 모두 적용됩니다'
          : '선택한 구절 ' + word.length + '자를 그대로 넣었습니다' + (opts.trunc ? ' (앞 ' + LP_SEL_MAX + '자만)' : ''))
      : ((word !== raw)
        ? '길게 누른 말 「' + raw + '」 에서 조사를 떼었습니다'
        : '길게 누른 말 「' + raw + '」 그대로입니다');
    const back = $('#lpRawBack');
    if (back) {
      back.hidden = LP.phrase || (word === raw);
      back.textContent = '「' + raw + '」 그대로';
    }
    /* 1단계부터 — 단어·장절을 확인하고 범위를 누르면 바로 색상이 열립니다 */
    lpSetStep(1);
    openSheet('sheet-lp');
  }

  /* 1단계 단어·책·장·절 확인 — 범위를 고를 때와 색을 저장할 때 함께 씁니다 */
  function lpCheckFields() {
    const wIn = $('#lpWord'), rIn = $('#lpRef');
    const w = String(wIn ? wIn.value : '').replace(/\s+/g, ' ').trim();
    if (!w) { toast('색을 바꿀 단어를 먼저 넣어 주세요'); if (wIn) wIn.focus(); return false; }
    const parsed = dictParseRef(rIn ? rIn.value : '');
    if (parsed && parsed.bad) { toast(parsed.bad); if (rIn) rIn.focus(); return false; }
    if (parsed && parsed.b && parsed.ch) LP.ref = { b: parsed.b, ch: parsed.ch, v: parsed.v || 0 };
    else if (!String(rIn ? rIn.value : '').trim()) LP.ref = { scope: 'all' };
    return true;
  }

  /* 1단계 — 범위를 고르면 바로 색상(2단계)으로. 이 단추를 거치지 않으면 색을 고를 수 없습니다 */
  function lpPickScope(scope) {
    const btn = $('#lpScopes [data-lpscope="' + scope + '"]');
    if (!btn || btn.disabled) {
      toast(scope === 'word' ? '한 자리(한 절 안의 한 곳)만 골랐을 때 「이 단어만」을 쓸 수 있습니다'
        : scope === 'book' ? '책 이름을 먼저 확인해 주세요'
        : '책·장·절을 먼저 확인해 주세요');
      return;
    }
    if (!lpCheckFields()) return;
    LP.scope = scope;
    const sc = $('#lpScope');
    if (sc) sc.value = scope;
    $$('#lpScopes .lp-scope').forEach(b => b.classList.toggle('on', b.dataset.lpscope === scope));
    lpSetStep(2);
  }

  function lpApply(cls, font) {
    const wIn = $('#lpWord'), rIn = $('#lpRef');
    const parsed = dictParseRef(rIn ? rIn.value : '');
    if (parsed && parsed.bad) { toast(parsed.bad); if (rIn) rIn.focus(); lpSetStep(1); return; }
    /* 1단계에서 고른 범위와 지금 책·장·절이 어긋나면(장절을 지웠거나 절 번호를 뺐거나)
       저장하지 않고 1단계로 되돌려 범위를 다시 고르게 합니다 */
    const has = !!(parsed && parsed.b && parsed.ch);
    const hasBook = !!(parsed && parsed.b);
    if (!LP.scope || (LP.scope !== 'all' && (LP.scope === 'book' ? !hasBook : !has)) ||
        ((LP.scope === 'verse' || LP.scope === 'word') && !parsed.v)) {
      lpSetStep(1);
      toast('적용 범위를 다시 골라 주세요');
      return;
    }
    const scope = LP.scope;
    const typed = String(wIn ? wIn.value : '').replace(/\s+/g, ' ').trim();
    /* 「이 단어만」(v1.11.24) — 길게 누르거나 골라 둔 딱 그 1곳에만 넣습니다 (o = 몇 번째) */
    if (scope === 'word') {
      if (LP.occ === null || LP.occ === undefined) { lpSetStep(1); toast('「이 단어만」으로 쓸 자리를 다시 골라 주세요'); return; }
      if (!dictSet(typed, cls, { b: parsed.b, ch: parsed.ch, v: parsed.v, scope: 'word', o: +LP.occ }, font)) return;
      closeSheets();
      return;
    }
    /* 여러 조각(여러 절·서사+대화)을 골라 왔고 입력칸을 손대지 않았으면 — 조각마다 그 절에 적용합니다.
       한 구절로는 어느 절의 본문과도 맞지 않아 아무 데도 칠해지지 않던 자리입니다 (v1.11.23) */
    const same = typed === String(LP.selShown || '').replace(/\s+/g, ' ').trim();
    if (LP.phrase && same && LP.pieces && LP.pieces.length > 1) {
      const items = LP.pieces.slice(0, 60).map(p => ({
        w: p.text,
        ref: scope === 'all' ? { scope: 'all' }
          : scope === 'book' ? { b: p.b, ch: 0, v: 0, scope: 'book' }
          : { b: p.b, ch: p.ch, v: scope === 'verse' ? p.v : 0, scope: scope }
      }));
      if (!dictSetMany(items, cls, font)) return;
      closeSheets();
      return;
    }
    if (scope === 'book') {
      if (!dictSet(typed, cls, { b: parsed.b, ch: 0, v: 0, scope: 'book' }, font)) return;
      closeSheets();
      return;
    }
    const ref = has ? { b: parsed.b, ch: parsed.ch, v: parsed.v, scope: scope } : { scope: 'all' };
    if (!dictSet(typed, cls, ref, font)) return;
    closeSheets();
  }

  async function lpFire(x, y, box) {
    if (!DICT.admin) return;
    if (!box || !box.isConnected) return;
    /* 이미 글자를 골라 둔 상태라면 — 고른 구절 전체를 팝업에 넣습니다 (v1.11.17) */
    const seld = lpSelInfo();
    if (seld && seld.text.length > 1) {
      document.documentElement.classList.add('lp-hold');
      setTimeout(() => document.documentElement.classList.remove('lp-hold'), 900);
      LP.swallow = Date.now();
      const rb = seld.rect;
      if (rb && rb.top > window.innerHeight * 0.28) {
        try { window.scrollBy(0, rb.top - window.innerHeight * 0.18); } catch (e) {}
      }
      lpOpenSel(seld);
      return;
    }
    const c = lpCaret(x, y);
    if (!c || !box.contains(c.node)) return;
    const at = lpWordAt(c.node, c.off);
    if (!at || !at.text) return;
    const raw = at.text;
    const ref = lpRefOf(c.node);
    if (!ref.b || !ref.ch) return;
    const word = stripJosaLp(raw, ref);
    if (!word) return;
    /* 브라우저가 함께 만든 낱말 선택과 기본 메뉴를 걷어 냅니다 */
    try { const s = window.getSelection(); if (!s.isCollapsed) s.removeAllRanges(); } catch (e) {}
    document.documentElement.classList.add('lp-hold');
    setTimeout(() => document.documentElement.classList.remove('lp-hold'), 900);
    LP.swallow = Date.now();
    /* 팝업이 화면 아래를 덮으므로, 누른 낱말이 위쪽에 보이게 자리를 옮깁니다 */
    const r = at.rect;
    if (r && r.top > window.innerHeight * 0.28) {
      try { window.scrollBy(0, r.top - window.innerHeight * 0.18); } catch (e) {}
    }
    /* 이 자리가 그 절 안에서 같은 말의 몇 번째인가 — 「이 단어만」이 씁니다 (v1.11.24)
       v1.11.31 — 손가락이 닿은 카렛(c.node, c.off)이 아니라 «낱말 첫 글자»(at.sn, at.so)
       앞까지를 셉니다. 낱말 오른쪽을 누르면 카렛이 낱말 끝에 서서 번호가 한 칸 밀렸습니다. */
    openLpSheet(raw, word, ref, { occ: lpOccOf(at.sn, at.so, word) });
  }

  function bindLongPress() {
    const ch = $('#chapter');
    if (!ch) return;

    ch.addEventListener('pointerdown', (e) => {
      if (!DICT.admin) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const box = lpBoxOf(e.target);
      if (!box) return;
      lpCancel();
      /* 「🖐 손으로 범위 고르기」로 무장해 둔 한 번은 우리 롱프레스를 거두어,
         브라우저의 낱말 선택·손잡이 끌기를 그대로 하게 둡니다 (v1.11.17) */
      if (LP.arm) {
        const armed = Date.now() - LP.arm < 20000;
        LP.arm = 0;
        if (armed) { LP.hadSel = false; return; }
      }
      /* 이미 골라 둔 글자 위에서 누르면 — 팝업은 손을 떼도 / 길게 눌러도 열리도록 두고,
         여기서 타이머를 걸면 선택 손잡이를 끄는 동안 팝업이 끼어들므로 거둡니다 */
      try {
        const s = window.getSelection();
        LP.hadSel = !!(s && !s.isCollapsed && $('#chapter') && $('#chapter').contains(s.anchorNode));
        if (LP.hadSel) {
          LP.x = e.clientX; LP.y = e.clientY; LP.box = box;
          return;
        }
      } catch (err) { LP.hadSel = false; }
      LP.x = e.clientX; LP.y = e.clientY; LP.box = box;
      LP.t = setTimeout(() => { LP.t = 0; lpFire(LP.x, LP.y, LP.box); }, LP_HOLD);
    }, { passive: true });

    /* 스크롤 — 9px 넘게 움직이면 길게 누르기를 거둡니다 */
    ch.addEventListener('pointermove', (e) => {
      if (!LP.t) return;
      if (Math.abs(e.clientX - LP.x) > LP_SLOP || Math.abs(e.clientY - LP.y) > LP_SLOP) lpCancel();
    }, { passive: true });
    ['pointerup', 'pointercancel', 'pointerleave', 'dragstart'].forEach(k =>
      ch.addEventListener(k, lpCancel, { passive: true }));
    window.addEventListener('scroll', lpCancel, { passive: true, capture: true });

    /* 관리자 모드에서 길게 누르면 모바일 브라우저의 기본 메뉴(contextmenu)가
       함께 뜨지 않게 막습니다 — 본문 낱말 위에서만입니다.
       이미 글자를 골라 둔 상태라면 그 구절 그대로 팝업을 열어, 선택 위 롱프레스도 받습니다 (v1.11.17) */
    document.addEventListener('contextmenu', (e) => {
      if (!DICT.admin) return;
      if (!lpBoxOf(e.target)) return;
      e.preventDefault();
      /* 이번에 누르기 전부터 골라 둔 범위가 있어야 「선택 뒤 길게 누르기」로 봅니다
         (길게 누르기가 새로 만든 낱말 선택은 그대로 낱말 하나로 잡히도록) */
      if (!LP.hadSel) return;
      LP.hadSel = false;
      const seld = lpSelInfo();
      if (seld && seld.text.length > 1 && !sheetOpen) {
        LP.swallow = Date.now();
        lpOpenSel(seld);
      }
    });

    /* 길게 누른 손을 떼며 생기는 클릭이 팝업을 닫지 않게 한 번만 삼킵니다 */
    document.addEventListener('click', (e) => {
      if (!LP.swallow) return;
      if (e.target.closest && e.target.closest('#sheet-lp')) return;
      if (Date.now() - LP.swallow > 1200) { LP.swallow = 0; return; }
      LP.swallow = 0;
      e.preventDefault(); e.stopPropagation();
    }, true);

    /* 색상(2단계) — 한 번 누르면 그 색의 고딕, 같은 색을 한 번 더 누르면 명조로 바뀝니다 (v1.11.23).
       저장은 아래 「✓ …로 적용」 단추를 눌렀을 때 한 번만 합니다. */
    const picks = $('#lpPicks');
    if (picks) picks.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lp]');
      if (!b) return;
      const v = b.dataset.lp;
      if (LP.pick.cls === v && v !== 'plain') {
        LP.pick.font = LP.pick.font === 'gothic' ? 'serif' : 'gothic';
      } else {
        LP.pick.cls = v;
        LP.pick.font = 'gothic';
      }
      const wIn2 = $('#lpWord');
      lpPaintPicks(wIn2 ? wIn2.value : '', LP.ref, LP.phrase);
    });
    const ap = $('#lpApply');
    if (ap) ap.onclick = () => { if (LP.pick.cls) lpApply(LP.pick.cls, LP.pick.font); };
    const cl = $('#lp-close');
    if (cl) cl.onclick = () => closeSheets();
    /* 1단계 범위 — 큰 단추 하나를 누르면 바로 색상(2단계)이 열립니다 */
    const scopes = $('#lpScopes');
    if (scopes) scopes.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lpscope]');
      if (b) lpPickScope(b.dataset.lpscope);
    });
    /* 색상 화면 「← 범위 다시 고르기」 — 단어·장절과 범위를 다시 고르는 화면으로 */
    const rangeBack = $('#lpRangeBack');
    if (rangeBack) rangeBack.onclick = () => lpSetStep(1);
    /* 「손으로 범위 고르기」 — 팝업을 닫고 다음 한 번의 길게 누르기는 우리가 가로채지 않습니다 */
    const armSel = () => {
      LP.arm = Date.now();
      lpSelBtnHide();
      closeSheets();
      toast('본문을 길게 눌러 손잡이를 끌어 범위를 고르세요 · 고르면 ✏️ 단추가 뜹니다');
    };
    const sg = $('#lpSelGo');
    if (sg) sg.onclick = armSel;
    /* 「…」 그대로 — 조사를 떼지 않은 원래 말로 되돌립니다 */
    const back = $('#lpRawBack');
    if (back) back.onclick = () => {
      const wIn = $('#lpWord');
      if (wIn && LP.raw) wIn.value = LP.raw;
      back.hidden = true;
      const rawEl = $('#lpRaw');
      if (rawEl) rawEl.textContent = '길게 누른 말 「' + LP.raw + '」 그대로입니다';
      if (LP.ref && LP.step === 2) lpPaintPicks(wIn ? wIn.value : '', LP.ref, LP.phrase);
    };
    /* 입력칸에서 낱말을 고치면 색상 화면의 분류 표시도 따라 바뀝니다 */
    const wIn = $('#lpWord');
    if (wIn) wIn.addEventListener('input', () => {
      if (LP.step === 2) lpPaintPicks(wIn.value, LP.ref, LP.phrase);
    });
    /* 책·장·절을 고치면 범위 단추 이름과 켜짐이 따라 바뀝니다 (고른 범위는 그대로) */
    const rIn = $('#lpRef');
    if (rIn) rIn.addEventListener('input', () => { lpPaintScopes(); });
    bindSelRange();
  }

  /* ---------- 선택 범위 → 색 수정 (v1.11.17) ----------
     모바일 브라우저는 선택 영역 위의 롱프레스를 자기 선택·메뉴로 가로채므로 두 길을 둡니다.
       ① 선택 범위 위에서 길게 누르면(우리 타이머·contextmenu 둘 다) 팝업
       ② 선택하면 화면에 뜨는 작은 단추 「✏️ 선택 범위 색 수정」 */
  function lpSelText(r) {
    let t = '';
    try {
      const d = document.createElement('div');
      d.appendChild(r.cloneContents());
      /* 절 번호·여백 번호는 글자 자리에 공백으로 바꿉니다(절을 건너뛰어도 낱말이 붙지 않게) */
      d.querySelectorAll('sup.vn,.gutter').forEach(e => e.replaceWith(document.createTextNode(' ')));
      d.querySelectorAll('.qm,.fn,.xr,.nb,.kb,.tp-banner,.era,.rail,.hdot').forEach(e => e.remove());
      t = (d.textContent || '').replace(/\s+/g, ' ').trim();
    } catch (e) { return ''; }
    t = t.replace(/^[\s"'“”‘’·,;:]+/, '').replace(/[\s"'“”‘’·,;:]+$/, '');
    return t;
  }

  /* 범위의 끝이 요소 자리일 때(절 번호 뒤·블록 끝) 그 자리의 글자 노드로 옮깁니다 */
  function lpSelNode(node, off) {
    if (node && node.nodeType === 3) return node;
    if (!node || node.nodeType !== 1) return node;
    const kids = node.childNodes;
    if (!kids.length) return node;
    const c = kids[Math.min(Math.max(0, off || 0), kids.length - 1)];
    return c || node;
  }

  /* 고른 범위를 「한 번에 칠할 수 있는 덩어리」로 나눕니다 (v1.11.17 → v1.11.23)
     색은 화면에서 서술 한 마디·대화 한 토막 단위로 칠해지므로, 여러 절이나 서술+대화에
     걸쳐 고르면 한 구절로는 어디에도 맞지 않습니다. 그래서 고른 글자를 그 덩어리
     (대화 블록 .dq, 그 밖은 절·시 줄·족보 칸)별로 모읍니다.
     v1.11.23 — 덩어리 안에서도 «절이 바뀌는 자리»와 «글자가 빠진 자리(사이에 다른 블록)»에서
     한 번 더 나뉘니다. 예전에는 창 6:18~19처럼 한 대화 블록(.dq.dw)이 여러 절을 덮으면
     두 절의 글자가 한 구절로 묶여 어느 절에서도 찾지 못했습니다.
     돌려주는 것: [{ text, verse, node, box }] */
  function lpSelGroups(r) {
    const ch = $('#chapter');
    if (!ch) return [];
    const marks = Array.from(ch.querySelectorAll('sup.vn, .po .gutter'));
    const verseOf = (m) => {
      const n = Number(m.dataset.v || (m.textContent || '').trim().split(/\s/)[0]);
      return n || 0;
    };
    const groups = [];
    const walk = document.createTreeWalker(ch, NodeFilter.SHOW_TEXT);
    let tn, mi = 0, verse = 0, last = null, gap = true;
    while ((tn = walk.nextNode())) {
      /* 이 글자 앞에 놓인 마지막 절 번호 (시의 여백 번호 .gutter 도 함께) */
      while (mi < marks.length &&
             (marks[mi].compareDocumentPosition(tn) & Node.DOCUMENT_POSITION_FOLLOWING)) {
        verse = verseOf(marks[mi]); mi++;
      }
      if (!tn.data) continue;
      if (tn.parentElement && tn.parentElement.closest('sup.vn,.gutter,.qm,.fn,.xr,.nb,.kb,.tp-banner,.era,.rail,.hdot')) continue;
      let inside = false;
      try { inside = r.intersectsNode(tn); } catch (e) { inside = false; }
      if (!inside) { gap = true; continue; }
      const rr = document.createRange();
      rr.selectNodeContents(tn);
      if (rr.compareBoundaryPoints(Range.START_TO_START, r) < 0) {
        try { rr.setStart(r.startContainer, r.startOffset); } catch (e) {}
      }
      if (rr.compareBoundaryPoints(Range.END_TO_END, r) > 0) {
        try { rr.setEnd(r.endContainer, r.endOffset); } catch (e) {}
      }
      const piece = rr.toString();
      if (!piece) { gap = true; continue; }
      const box = (tn.parentElement && (tn.parentElement.closest('.dq') ||
        tn.parentElement.closest('.v, .po .ln, .gen, .gen-u, .gen-l, .po'))) || ch;
      if (!last || last.box !== box || last.verse !== verse || gap) {
        last = { text: '', verse: verse, node: tn, box: box };
        groups.push(last);
      }
      gap = false;
      last.text += piece;
    }
    for (const g of groups) {
      g.text = String(g.text || '').replace(/\s+/g, ' ').trim()
        .replace(/^[\s"'“”‘’·,;:]+/, '').replace(/[\s"'“”‘’·,;:]+$/, '');
    }
    return groups.filter(g => g.text);
  }

  /* 지금 골라 둔 범위 — 관리자 모드이고 본문 안이 아니면 null */
  function lpSelInfo() {
    if (!DICT.admin) return null;
    const ch = $('#chapter');
    if (!ch) return null;
    let s = null;
    try { s = window.getSelection(); } catch (e) { return null; }
    if (!s || !s.rangeCount || s.isCollapsed) return null;
    let r = null;
    try { r = s.getRangeAt(0); } catch (e) { return null; }
    if (!r || !ch.contains(r.startContainer) || !ch.contains(r.endContainer)) return null;
    let rect = null, first = null, last = null;
    try { rect = r.getBoundingClientRect(); } catch (e) {}
    try {
      const rs = Array.prototype.slice.call(r.getClientRects()).filter(x => x.width || x.height);
      if (rs.length) { first = rs[0]; last = rs[rs.length - 1]; }
    } catch (e) {}
    const groups = lpSelGroups(r).filter(g => g.text.length > 1);
    if (!groups.length) return null;
    /* 가장 길게 고른 덩어리 — 한 곳만 골랐을 때 팝업의 낱말이 됩니다 */
    let pick = groups[0];
    for (const g of groups) if (g.text.length > pick.text.length) pick = g;
    const ref = lpRefOf(pick.node);
    if (!ref.b || !ref.ch) return null;
    if (!ref.v && pick.verse) ref.v = pick.verse;
    /* 조각마다 그 책·장·절 — 여러 절을 골랐으면 절마다 따로 적용합니다 (v1.11.23) */
    const pieces = groups.map(g => {
      const rf = lpRefOf(g.node);
      return { text: g.text.slice(0, LP_SEL_MAX), b: rf.b, ch: rf.ch, v: g.verse || rf.v };
    }).filter(p => p.text && p.v);
    const selText = groups.map(g => g.text).join(' ').slice(0, LP_SEL_MAX);
    if (!pieces.length) return null;
    return { text: pick.text.slice(0, LP_SEL_MAX), pieces: pieces,
             selText: selText, selField: (pieces.length > 1) ? selText : pick.text.slice(0, LP_SEL_MAX),
             trunc: groups.map(g => g.text).join(' ').length > LP_SEL_MAX,
             narrowed: pieces.length > 1, ref: ref, rect: rect, first: first, last: last, multi: !ref.v,
             /* 「이 단어만」— 고른 자리가 그 절 안에서 몇 번째인지 셀 때 씁니다 (v1.11.24) */
             startNode: r.startContainer, startOff: r.startOffset };
  }

  function lpSelBtnHide() {
    const b = $('#lpSelBtn');
    if (b) b.hidden = true;
  }

  /* 고른 범위가 바뀌거나 화면이 움직일 때 단추 자리를 다시 잡습니다 */
  function lpSelBtnSync() {
    const b = $('#lpSelBtn');
    if (!b) return;
    if (!DICT.admin || sheetOpen) { b.hidden = true; return; }
    const info = lpSelInfo();
    if (!info) { b.hidden = true; return; }
    const r = info.last || info.rect;
    if (!r || (!r.width && !r.height)) { b.hidden = true; return; }
    b.hidden = false;
    b.textContent = '✏️ 선택 범위 색 수정';
    const w = b.offsetWidth || 150, h = b.offsetHeight || 34;
    const vw = window.innerWidth, vh = window.innerHeight;
    let left = r.left + r.width / 2 - w / 2;
    left = Math.max(8, Math.min(left, vw - w - 8));
    /* v1.11.33 — 단추는 고른 글 «위»에 띄웁니다.
       안드로이드 크롬은 선택 영역 «바로 아래»(끝 핸들)에 하늘색 물방울 핸들을 띄우는데,
       예전처럼 아래에 두면 그 핸들을 덮어 범위를 늘일 수 없었습니다(탈님 제보).
       위쪽에 자리가 없을 때만 아래로 내리되 핸들 높이(약 40px)를 피해 46px 더 띄웁니다. */
    const bar = document.querySelector('header.bar');
    const topSafe = Math.max(6, (bar ? bar.getBoundingClientRect().bottom : 0) + 6);
    /* 여러 줄을 골랐으면 «첫 줄» 위에 띄웁니다 — 마지막 줄 위에 두면 고른 글 가운데를 덮습니다 */
    const first = info.first || r;
    const whole = info.rect || r;
    let top = first.top - h - 12;                   // 기본 — 고른 글 위
    if (top < topSafe) {
      const below = whole.bottom + 46;              // 핸들을 피해 아래로
      if (below + h <= vh - 8) top = below;
      else top = Math.max(topSafe, vh - 63 - 8 - h);  // 둘 다 모자라면 하단 메뉴 바로 위
    }
    /* 고른 글이 화면 밖에 있어도 단추는 화면 안에 둡니다 */
    top = Math.max(topSafe, Math.min(top, vh - h - 8));
    b.style.left = Math.round(left) + 'px';
    b.style.top = Math.round(top) + 'px';
  }

  /* 선택 범위 팝업 열기 — 여러 절에 걸치면 절마다 나누어 넣습니다 (v1.11.23) */
  function lpOpenSel(info) {
    if (!info) return;
    LP.arm = 0;
    lpSelBtnHide();
    const ref = { b: info.ref.b, ch: info.ref.ch, v: info.pieces.length > 1 ? info.pieces[0].v : info.ref.v };
    const field = info.selField || info.text;
    /* 한 곳만 골랐으면 그 자리의 등장 번호도 함께 — 「이 단어만」(v1.11.24) */
    const occ = (info.pieces.length > 1) ? null : lpOccOf(info.startNode, info.startOff, field);
    openLpSheet(field, field, ref, { phrase: true, trunc: !!info.trunc, narrowed: !!info.narrowed,
      pieces: info.pieces, selText: info.selText, occ: occ });
  }

  function bindSelRange() {
    const b = $('#lpSelBtn');
    if (b) {
      /* 손을 떼는 순간의 클릭이 팝업을 닫지 않게 막습니다 */
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); }, { passive: true });
      b.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        LP.swallow = Date.now();
        lpOpenSel(lpSelInfo());
      });
    }
    let t = 0;
    document.addEventListener('selectionchange', () => {
      if (!DICT.admin) { lpSelBtnHide(); return; }
      if (t) clearTimeout(t);
      t = setTimeout(() => { t = 0; lpSelBtnSync(); }, 120);
    });
    window.addEventListener('scroll', () => {
      if (LP.selT) clearTimeout(LP.selT);
      LP.selT = setTimeout(() => { LP.selT = 0; if (!sheetOpen) lpSelBtnSync(); }, 140);
    }, { passive: true, capture: true });
  }

  /* ---------------- 시트 ---------------- */
  /* v1.11.26 — 시트 흐름(trail). 한 시트에서 다른 시트를 열면 되돌아올 자리(시트·스크롤)를
     쌓아 두고, 위쪽 「‹ 뒤로」와 기기 뒤로 가기가 한 단계씩 물러나게 합니다. */
  let sheetOpen = false;
  const SHEET_TRAIL = [];          // [{ id, top }]
  function sheetCurId() {
    const on = $$('.sheet.on');
    return on.length ? on[on.length - 1].id : '';
  }
  function sheetTopOf(id) {
    const el = document.getElementById(id);
    return el ? el.scrollTop : 0;
  }
  /* 시트 한 장만 보이게 (기록·흐름은 건드리지 않습니다) */
  function sheetShow(id) {
    $$('.sheet').forEach(s => s.classList.remove('on'));
    const el = document.getElementById(id);
    if (!el) return null;
    el.classList.add('on');
    $('#veil').classList.add('on');
    lpSelBtnHide();
    return el;
  }
  function openSheet(id) {
    if (!id || !document.getElementById(id)) return;
    const cur = sheetCurId();
    if (cur === id) { sheetShow(id); return; }
    if (cur) SHEET_TRAIL.push({ id: cur, top: sheetTopOf(cur) });
    else SHEET_TRAIL.length = 0;        // 본문에서 새로 열면 새 흐름입니다
    /* v1.11.40 — 「시트가 떠 있는가」를 기억값이 아니라 «화면»에서 다시 봅니다.
       기억값이 어긋나면 기록을 안 쌓아, 안드로이드 뒤로가기가 시트를 닫지 않고
       앱을 끝내 버렸습니다. */
    const wasOn = !!document.querySelector('.sheet.on');
    const el = sheetShow(id);
    if (!el) return;
    // 읽기 설정은 열 때마다 번역본 목록을 접은 채로 시작합니다
    if (id === 'sheet-settings') { setTrOpen(false); syncPrintSection(); }
    el.scrollTop = 0;
    sheetOpen = true;
    /* v1.12.6 — 시트가 뜨면 «지금 기록 상태»가 {fl:'sheet'} 인지까지 봅니다.
       첫 진입 기록이 없거나 다른 상태인데 wasOn 만 믿으면, 뒤로가기가 시트를 거치지
       않고 앱 밖으로 나가 버립니다. */
    if (!wasOn || !history.state || history.state.fl !== 'sheet') {
      try { history.pushState({ fl: 'sheet' }, ''); } catch (e) {}
    }
  }
  /* 한 단계 물러나기 — 색상 화면 2단계은 범위 고르기로, 그 밖에는 직전 시트로 */
  function sheetStepBack() {
    const lp = document.getElementById('sheet-lp');
    if (lp && lp.classList.contains('on') && LP.step === 2) { lpSetStep(1); return true; }
    const prev = SHEET_TRAIL.pop();
    if (!prev || !prev.id) return false;
    const el = sheetShow(prev.id);
    if (!el) return false;
    if (prev.id === 'sheet-settings') syncPrintSection();
    el.scrollTop = prev.top || 0;
    return true;
  }
  /* 「‹ 뒤로」 — 한 단계 물러나고, 더 없으면 시트를 닫고 본문으로 */
  function sheetBack() {
    if (!sheetOpen) return;
    if (sheetStepBack()) return;
    closeSheets();
  }
  /* 부록·출력처럼 앱 위에 덮는 화면이 떠 있으면 그 화면이 뒤로 가기를 맡습니다 */
  function overlayOn() {
    const apx = document.getElementById('apx');
    if (apx && apx.classList.contains('on')) return true;
    const pm = document.getElementById('fl-modal');
    if (pm && pm.classList.contains('on')) return true;
    return false;
  }
  /* 모든 시트 위쪽에 「‹ 뒤로」 단추를 붙입니다 (v1.11.26) */
  function mountSheetBacks() {
    $$('.sheet').forEach(sec => {
      if (sec.querySelector('.sback')) return;
      const bar = document.createElement('div');
      bar.className = 'sback';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sback-btn';
      b.setAttribute('data-sheet-back', '');
      b.setAttribute('aria-label', '뒤로');
      b.innerHTML = '<span class="ar" aria-hidden="true">‹</span><span>뒤로</span>';
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); sheetBack(); });
      bar.appendChild(b);
      const grab = sec.querySelector('.grab');
      sec.insertBefore(bar, grab ? grab.nextSibling : sec.firstChild);
    });
  }
  function closeSheets(fromPop) {
    const had = sheetOpen || !!document.querySelector('.sheet.on');
    $$('.sheet').forEach(s => s.classList.remove('on'));
    $('#veil').classList.remove('on');
    SHEET_TRAIL.length = 0;
    sheetOpen = false;
    /* v1.12.6 — 현재 기록이 «우리가 세운 시트 칸»일 때만 history.back() 을 부릅니다.
       그렇지 않으면 history.back() 이 앱 자체를 종료시킬 수 있습니다. */
    if (had && !fromPop && history.state && history.state.fl === 'sheet') {
      try { history.back(); } catch (e) {}
    }
  }

  /* ---------------- 목차 ---------------- */
  /* 시트를 닫은 뒤에 본문으로 이동해야 할 때 — 뒤로 가기(popstate)로 브라우저가
     되돌려 놓는 스크롤 위치가 끝난 다음에 이동합니다. */
  function closeSheetsThen(fn) {
    if (!sheetOpen) { fn(); return; }
    let done = false;
    const run = () => {
      if (done) return;
      done = true;
      window.removeEventListener('popstate', run);
      setTimeout(fn, 0);
    };
    window.addEventListener('popstate', run);
    closeSheets();
    setTimeout(run, 220);
  }

  /* ---------------- 목차 (3단: 책 | 장 | 절) ---------------- */
  /* 영어 책 제목 — 책 이름이 이미 영문인 본문에서는 빈 값 */
  function enNameOf(bookId, name) {
    return window.FLToc3 ? FLToc3.enName(bookId, name) : '';
  }

  /* 지금 메모리에 있는 본문이 있으면 그 장의 실제 절 수를 씁니다 */
  function tocVerseCount(bookId, chap) {
    let b = null;
    if (S.book && S.bookId === bookId) b = S.book;
    if (!b) b = S.books[S.trId + ':' + bookId] || null;
    if (!b) {
      const mem = S.memTr[S.trId];
      if (mem && mem.books && mem.books[bookId]) b = mem.books[bookId];
    }
    const ch = b && b.ch ? b.ch[chap - 1] : null;
    if (ch) {
      let top = 0;
      for (const blk of ch.b || []) {
        for (const v of blk.vs || []) if ((v.n || 0) > top) top = v.n;
      }
      if (top) return top;
    }
    return window.FLToc3 ? FLToc3.verseCount(bookId, chap) : 0;
  }

  /* 아직 불러오지 않은 책은 표의 절 수로 먼저 보여 주고, 본문이 오면 실제 값으로 고칩니다 */
  let tocRefine = 0;
  function refineTocVerses() {
    if (!S.toc3 || !S.index || !S.index.books || !S.index.books.length) return;
    const bid = S.toc3.state.pick;
    if (S.books[S.trId + ':' + bid] || (S.book && S.bookId === bid)) return;
    const token = ++tocRefine;
    getBook(bid).then(b => {
      if (token !== tocRefine || !b || !S.toc3) return;
      if (S.toc3.state.pick !== bid) return;
      S.toc3.refresh();
    }).catch(() => {});
  }

  /* =========================================================
     성경 찾기 — 두 갈래 (v1.11.37)
     · 상단 책 제목 → 책 | 장 | 절 3단 스크롤 창 (sheet-book)
     · 상단 장 번호 → 이 책의 장 | 절 2단 스크롤 창 (sheet-chap)
     · 하단 ≡ 목차 → 직접 입력 + 초성·숫자 빠른 찾기만 (sheet-menu)
     ========================================================= */
  function bookNameOf(id) {
    const b = S.books[S.trId + ':' + id];
    if (b && b.name) return b.name;
    return (bookMeta(id) || {}).name || '';
  }

  function tocReady() {
    return !!(window.FLToc3 && window.FLTocMeta && S.index && S.index.books && S.index.books.length);
  }

  function emptyTocMsg(box, txt) {
    if (box) { box.hidden = false; box.innerHTML = '<div class="t3empty">' + esc(txt) + '</div>'; }
  }

  /* 지금 화면 맨 위에 걸린 절 — 목차 창이 «보고 있는 자리»를 골라 보여 줄 때 씁니다 (v1.11.37)
     화면을 맨 위에 두어 아직 첫 절이 바에 안 닿았으면 그 장의 첫 절을 씁니다. */
  function currentVerseNo() {
    const y = foldTopY() + 14;
    /* 한 권 이어 읽기에서는 앞뒤 장이 한 화면에 있으므로 «지금 장» 안에서만 셉니다 */
    let root = $('#chapter');
    if (S.contActive && S.bookId && S.chap) {
      root = $('#chapter [data-bk="' + S.bookId + '"][data-ch="' + S.chap + '"]') || root;
    }
    const bottom = window.innerHeight - 8;
    let n = 0, first = 0;
    for (const s of root.querySelectorAll('sup.vn')) {
      const v = Number(s.dataset.v) || 0;
      if (!v) continue;
      if (!first) first = v;
      if (s.getBoundingClientRect().top <= y) n = v; else break;
    }
    n = n || first;
    /* 방금 골라 온 절(목차·관주 등)이 아직 화면에 보이면 그 절을 «보고 있는 절»로 */
    if (S.curVerse && S.curVerse !== n) {
      const el = root.querySelector('sup.vn[data-v="' + S.curVerse + '"]');
      if (el) {
        const r = el.getBoundingClientRect();
        if (r.top >= y - 6 && r.top <= bottom) n = S.curVerse;
      }
    }
    return n;
  }

  /* 상단 책 제목 — 책 · 장 · 절 3단 */
  function openBookSheet() {
    const box = $('#tocBook');
    const sub = $('#bookSub');
    const vs = currentVerseNo();
    if (vs) S.curVerse = vs;
    if (sub) sub.textContent = bookNameOf(S.bookId) + (S.chap ? ' ' + S.chap + '장' : '');
    if (box) {
      if (!tocReady()) {
        emptyTocMsg(box, '성경 TXT를 불러오면 책·장·절 목록이 나타납니다');
      } else {
        if (!S.toc3) {
          S.toc3 = FLToc3.create({
            host: box,
            all: true,                 /* v1.11.39 — 구약 아래 신약까지 66권을 이어서 */
            verseCount: tocVerseCount,
            onSelect: () => { refineTocVerses(); bookSubSync(); },
            onVerse: (bid, c, v) => { closeSheetsThen(() => go(bid, c, { verse: v })); }
          });
        }
        box.hidden = false;
        S.toc3.reset({
          all: true,
          testament: (+S.bookId >= 40 ? 'nt' : 'ot'),
          pick: S.bookId, chap: S.chap,
          cur: { bookId: S.bookId, chap: S.chap, verse: S.curVerse || 0 }
        });
        refineTocVerses();
      }
    }
    openSheet('sheet-book');
  }
  function bookSubSync() {
    const sub = $('#bookSub');
    if (!sub || !S.toc3) return;
    const st = S.toc3.state;
    sub.textContent = bookNameOf(st.pick) + (st.chap ? ' ' + st.chap + '장' : '');
  }

  /* 상단 장 번호 — 이 책의 장 · 절 2단 */
  function openChapSheet() {
    const box = $('#tocChap');
    const nm = $('#chapBookName'), sub = $('#chapSub');
    const vs = currentVerseNo();
    if (vs) S.curVerse = vs;
    if (nm) nm.textContent = bookNameOf(S.bookId) || '성경';
    if (sub) sub.textContent = S.chap ? S.chap + '장' : '장 · 절';
    if (box) {
      if (!tocReady()) {
        emptyTocMsg(box, '성경 TXT를 불러오면 장·절 목록이 나타납니다');
      } else {
        if (!S.tocChap) {
          S.tocChap = FLToc3.create({
            host: box, cols: 'cv',
            verseCount: tocVerseCount,
            onVerse: (bid, c, v) => { closeSheetsThen(() => go(bid, c, { verse: v })); }
          });
        }
        box.hidden = false;
        S.tocChap.reset({
          pick: S.bookId, chap: S.chap,
          cur: { bookId: S.bookId, chap: S.chap, verse: S.curVerse || 0 }
        });
      }
    }
    openSheet('sheet-chap');
  }

  /* 장이 바뀌면 열려 있는 두 창의 「지금 자리」도 같이 옮깁니다 */
  function syncTocCur() {
    if (S.toc3) { try { S.toc3.setCur(S.bookId, S.chap); } catch (e) {} }
    if (S.tocChap) {
      try {
        S.tocChap.reset({ pick: S.bookId, chap: S.chap,
          cur: { bookId: S.bookId, chap: S.chap, verse: S.curVerse || 0 } });
      } catch (e) {}
    }
  }

  /* 옛 격자 목차·3단 목차를 쓰던 자리 — v1.11.37 부터는 위 두 창이 맡습니다 */
  function renderBookGrid() { syncTocCur(); }


  /* =========================================================
     성경 찾기 — 초성·약어·숫자 원스톱 빠른 찾기 (v1.11.32)
     · 「ㅇㄷㅅ」 → 역대상, 「ㅅ」 → 사사기·사무엘상…. 초성만으로 66권이 좁혀집니다.
     · 「창」·「삼상」·「계」 같은 약어와 영어 책 이름도 같이 맞춥니다.
     · 「ㅇㄷㅅ 11 5」·「창 3:16」·「시 23」처럼 장·절을 이어 적으면 곧장 그 자리로 갑니다.
     · 책이 하나로 좁혀지면 키패드가 숫자로 저절로 바뀝니다.
     ========================================================= */
  const LS_RECENT = 'fl.recent.v1';     // 옛 「최근 본 장」 기록 — v1.11.33 에 단추를 없앴습니다
  const LS_QPAD = 'fl.qfpad.v1';        // 키패드를 펴 둔 채 열지(1) 접어 둘지(0)
  const QF_CHO19 = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';   // 초성 19자 (낱자 분해용)
  const QF_CHO_KEY = 'ㄱㄴㄷㄹㅁㅂㅅㅇㅈㅊㅋㅌㅍㅎ';            // 키패드에 세울 14자
  /* 책 메타의 약자와 다른, 흔히 쓰는 별칭 */
  const QF_ALIAS = {
    '고전': '46', '고후': '47', '살전': '52', '살후': '53', '딤전': '54', '딤후': '55',
    '벧전': '60', '벧후': '61', '요일': '62', '요이': '63', '요삼': '64',
    '요한1': '62', '요한2': '63', '요한3': '64', '요한1서': '62', '요한2서': '63', '요한3서': '64',
    '애가': '25', '예레애가': '25', '예레미야애가': '25', '아가서': '22', '시편': '19',
    '전도': '21', '잠언서': '20', '사도': '44', '행전': '44', '롬서': '45',
    '고린도': '46', '히브리': '58', '야고보': '59', '유다': '65',
    '계시록': '66', '요한계': '66', '묵시록': '66', '계시': '66'
  };

  /* 한글 낱말의 초성만 남깁니다 — 「역대상」 → 「ㅇㄷㅅ」 */
  function qfChosung(s) {
    let out = '';
    for (const ch of String(s == null ? '' : s)) {
      const c = ch.charCodeAt(0);
      if (c >= 0xAC00 && c <= 0xD7A3) out += QF_CHO19.charAt(Math.floor((c - 0xAC00) / 588));
      else if (c >= 0x3131 && c <= 0x314E) out += ch;       // 이미 낱자로 적힌 초성
      else if (c >= 0x314F && c <= 0x3163) continue;        // 모음은 버립니다
      else if (/[0-9a-zA-Z]/.test(ch)) out += ch.toLowerCase();
    }
    return out;
  }

  /* 책 목록 색인 — 초성·약어·영어 이름을 미리 만들어 둡니다 (한 번만) */
  let QF_INDEX = null;
  function qfIndex() {
    if (QF_INDEX) return QF_INDEX;
    const meta = (window.FLTocMeta && window.FLTocMeta.books) || [];
    const src = meta.length ? meta : ((S.index && S.index.books) || []);
    QF_INDEX = src.map(b => {
      const name = String(b.name || '');
      const abbr = String(b.abbr || '');
      return {
        id: b.id, name: name, abbr: abbr, nc: b.nc || 0,
        nname: name.replace(/\s+/g, ''), low: name.toLowerCase(),
        cho: qfChosung(name), acho: qfChosung(abbr),
        nen: String(b.en || '').toLowerCase().replace(/[^a-z0-9]/g, '')
      };
    });
    return QF_INDEX;
  }

  /* 한 줄 입력을 책 / 장 / 절로 풀어 놓습니다 — 「ㅇㄷㅅ 11 5」·「창 3:16」·「시 23」 */
  function qfParse(raw) {
    const s = String(raw == null ? '' : raw).replace(/\s+/g, ' ').trim();
    const out = { book: s, ch: 0, vs: 0 };
    if (!s) { out.book = ''; return out; }
    let m = s.match(/^(.*?)\s*(\d{1,3})\s*[:：]\s*(\d{1,3})$/);
    if (m && m[1]) { out.book = m[1].trim(); out.ch = +m[2]; out.vs = +m[3]; return out; }
    m = s.match(/^(.*[^\d\s])\s+(\d{1,3})\s+(\d{1,3})$/);
    if (m) { out.book = m[1].trim(); out.ch = +m[2]; out.vs = +m[3]; return out; }
    m = s.match(/^(.*[^\d\s])\s*(\d{1,3})$/);
    if (m) { out.book = m[1].trim(); out.ch = +m[2]; return out; }
    return out;
  }

  /* 적은 글에 맞는 책들을 «맞는 순서»로 — 같은 점수면 성경 순서 */
  function qfMatch(text) {
    const q = String(text == null ? '' : text).replace(/\s+/g, '');
    if (!q) return [];
    const lower = q.toLowerCase();
    const choOnly = /^[ㄱ-ㅎ]+$/.test(q);
    const aliasId = QF_ALIAS[q] || '';
    const hits = [];
    for (const b of qfIndex()) {
      let s = 99;
      if (choOnly) {
        if (b.cho && b.cho === q) s = 0;
        else if (b.acho && b.acho === q) s = 0;
        else if (b.cho && b.cho.indexOf(q) === 0) s = 1;
        else if (b.acho && b.acho.indexOf(q) === 0) s = 1;
      } else if (b.nname === q || b.abbr === q || b.low === lower) s = 0;
      else if (b.nen && b.nen === lower) s = 0;
      else if (b.nname.indexOf(q) === 0 || (b.abbr && b.abbr.indexOf(q) === 0)) s = 1;
      else if (b.nen && b.nen.indexOf(lower) === 0) s = 2;
      else if (b.nname.indexOf(q) > 0) s = 3;
      if (s === 99 && aliasId && aliasId === b.id) s = 0;
      if (s < 99) hits.push({ id: b.id, s: s });
    }
    hits.sort((a, b) => a.s - b.s || a.id.localeCompare(b.id));
    return hits.map(h => h.id);
  }

  function qfMeta(id) {
    if (window.FLToc3 && FLToc3.meta) return FLToc3.meta(id);
    return qfIndex().find(b => b.id === id) || null;
  }
  function qfName(id) {
    const m = qfMeta(id);
    return (m && m.name) || String(id || '');
  }

  /* v1.11.33 — 찾기 창의 「최근 본 장」 알약 단추는 없앴습니다(탈님 요청).
     그 자리만큼 성경 목록(책|장|절 3열)이 위로 올라옵니다. 예전에 쌓인
     localStorage 값(fl.recent.v1)은 그대로 두되 더 쓰지 않습니다. */

  /* ---------- 키패드 · 입력 ---------- */
  let qfPad = 'cho';        // 지금 키패드 종류 — 'cho' | 'num'
  let qfPadAuto = false;    // 책이 하나로 좁혀져 저절로 숫자로 바뀐 상태
  let qfManual = '';        // 사용자가 직접 고른 키패드 (자동 전환을 막습니다)
  /* v1.11.37 — 3단 목록이 목차 창에서 «상단 책 제목» 창으로 나갔으므로, 빠른 찾기는
     입력이 가리키는 책·장을 이 안에 담아 두고 「이동」이 그 자리로 갑니다. */
  const QF = { pick: '', chap: 0 };

  function qfPadPref() {
    try { return localStorage.getItem(LS_QPAD) === '0' ? false : true; } catch (e) { return true; }
  }
  function qfPadType(mode, auto) {
    qfPad = mode === 'num' ? 'num' : 'cho';
    qfPadAuto = !!auto;
    const cho = $('#qfCho'), num = $('#qfNum');
    if (cho) cho.hidden = qfPad !== 'cho';
    if (num) num.hidden = qfPad !== 'num';
    $$('#qfMode button').forEach(b => b.classList.toggle('on', b.dataset.pad === qfPad));
  }
  function qfPadOpen(on, save) {
    const k = $('#qfKeys'), menu = $('#sheet-menu'), tg = $('#qfPadBtn');
    if (k) k.hidden = !on;
    if (menu) menu.classList.toggle('kpad', !!on);
    if (tg) {
      tg.setAttribute('aria-pressed', String(!!on));
      tg.setAttribute('aria-label', on ? '초성·숫자 키패드 접기' : '초성·숫자 키패드 펼치기');
    }
    if (save) { try { localStorage.setItem(LS_QPAD, on ? '1' : '0'); } catch (e) {} }
  }
  function qfHint(text, cls) {
    const el = $('#qfHint');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('on', cls === 'on');
    el.classList.toggle('no', cls === 'no');
  }
  /* v1.11.33 — 예시 문구는 입력창 placeholder(「ㅇㄷㅅ · 창 3:16 · 시 23」)에 이미 있습니다.
     기본 상태에서는 안내 줄을 비워 두어 그 높이만큼 성경 목록이 위로 올라오게 합니다
     (책 이름이 잡힐 때만 「역대상 — 이동을 누르세요」 같은 안내가 그 줄에 뜽니다). */
  function qfHintDefault() {
    qfHint('');
  }

  /* 지금 읽는 책의 장 수 — 숫자 키가 장을 넘어서면 절 칸으로 넘기기 위해 */
  function qfChapMax(bookId) {
    const m = qfMeta(bookId);
    return (m && m.nc) || 150;
  }

  function qfInputNow() {
    const inp = $('#qfInput');
    return inp ? inp.value : '';
  }
  function qfSetInput(v) {
    const inp = $('#qfInput');
    if (inp) inp.value = v;
  }

  /* 입력이 바뀔 때마다 — 책 목록을 좁히고 첫 책을 골라 장 칸을 채웁니다 */
  function qfUpdate() {
    const p = qfParse(qfInputNow());
    const menu = $('#sheet-menu');
    if (!p.book) {
      QF.pick = ''; QF.chap = 0;
      if (menu) menu.classList.remove('qf-on');
      qfManual = '';
      qfHintDefault();
      return;
    }
    const ids = qfMatch(p.book);
    if (menu) menu.classList.add('qf-on');
    if (!ids.length) {
      QF.pick = ''; QF.chap = 0;
      qfHint('‘' + p.book + '’에 맞는 책이 없습니다 — ㅇㄷㅅ·창·시처럼 적어 보세요', 'no');
      if (qfPadAuto) qfPadType('cho', false);
      return;
    }
    const bid = ids[0];
    const nc = qfChapMax(bid);
    const ch = p.ch ? Math.max(1, Math.min(p.ch, nc)) : 0;
    QF.pick = bid; QF.chap = ch;
    const verse = p.vs ? Math.max(1, Math.min(p.vs, 200)) : 0;
    if (ids.length === 1) {
      qfHint(qfName(bid) + (ch ? ' ' + ch + '장' : '') + (verse ? ' ' + verse + '절' : '') + ' — 이동을 누르세요', 'on');
    } else {
      const head = ids.slice(0, 3).map(qfName).join('·');
      qfHint(head + (ids.length > 3 ? ' 외 ' + (ids.length - 3) + '권' : '') + (ch ? ' — 첫 책 ' + ch + '장' : ''));
    }
    /* 키패드를 숫자로 바꿀 때 — 책이 하나뿐이거나, 적은 초성·약어가 첫 책 이름을 «끝까지»
       가리킬 때(「ㅇㄷㅅ」→역대상, 「삼상」)입니다. 「ㅅ」처럼 아직 더 적을 수 있는 동안은
       초성 자판을 그대로 둡니다. */
    const bi = qfIndex().find(x => x.id === bid) || {};
    const typed = p.book.replace(/\s+/g, '');
    const done = ids.length === 1 || (!!bi.cho && bi.cho === typed) || (!!bi.abbr && bi.abbr === typed);
    if (done && qfPad !== 'num' && qfManual !== 'cho') qfPadType('num', true);
    else if (!done && qfPadAuto) qfPadType('cho', false);
  }

  /* 곧장 그 책·장·절로 — 창을 닫고 본문으로 */
  function qfJump() {
    const p = qfParse(qfInputNow());
    const ids = p.book ? qfMatch(p.book) : [];
    let bid = ids.length ? ids[0] : '';
    if (!bid && !p.book) bid = QF.pick || S.bookId;
    if (!bid) {
      toast('책을 찾지 못했습니다 — ㅇㄷㅅ·창·시처럼 적어 보세요');
      return;
    }
    const nc = qfChapMax(bid);
    let ch = p.ch;
    if (!ch) ch = (QF.pick === bid && QF.chap) ? QF.chap : 1;
    ch = Math.max(1, Math.min(ch, nc));
    const vs = p.vs ? Math.max(1, Math.min(p.vs, 200)) : 0;
    closeSheetsThen(() => go(bid, ch, vs ? { verse: vs } : undefined));
  }

  /* 키패드 한 글자 — 숫자는 장 수를 넘어서면 절 칸으로 넘깁니다 (「ㅇㄷㅅ 11」+「5」= 「ㅇㄷㅅ 11 5」) */
  function qfKeyText(t) {
    const v = qfInputNow();
    qfSetInput(v + t);
    qfUpdate();
  }
  function qfKeyDigit(d) {
    const v = qfInputNow();
    /* 글자(초성·약어) 뒤에 처음 누르는 숫자는 한 칸 띄웁니다 — 「ㅇㄷㅅ」+「1」= 「ㅇㄷㅅ 1」 */
    if (v && !/[0-9]$/.test(v)) {
      qfSetInput(v + ' ' + d);
      qfUpdate();
      return;
    }
    const before = qfParse(v);
    let bid = before.book ? (qfMatch(before.book)[0] || '') : '';
    if (!bid) bid = QF.pick || S.bookId || '';
    const nc = bid ? qfChapMax(bid) : 150;
    const joined = qfParse(v + d);
    if (before.ch && !before.vs && joined.vs === 0 && joined.ch > nc) {
      qfSetInput(v + ' ' + d);       // 장이 넘쳤습니다 — 절 번호로 넘깁니다
    } else {
      qfSetInput(v + d);
    }
    qfUpdate();
  }
  function qfKeyColon() {
    const v = qfInputNow();
    if (!/[0-9]$/.test(v)) return;               // 콜론은 장 숫자 뒤에만 붙습니다
    qfSetInput(v + ':');
    qfUpdate();
  }
  function qfKeyDel() {
    const v = qfInputNow();
    if (!v) return;
    qfSetInput(v.slice(0, -1).replace(/\s+$/, ''));
    qfUpdate();
  }

  /* 찾기 창을 열 때·탭을 바꿀 때 — 입력과 찾는 값을 처음으로 */
  function qfHardReset() {
    qfSetInput('');
    qfManual = '';
    QF.pick = ''; QF.chap = 0;
    const menu = $('#sheet-menu');
    if (menu) menu.classList.remove('qf-on');
    qfHintDefault();
    qfPadType('cho', false);
    qfPadOpen(qfPadPref(), false);
  }

  function qfBind() {
    const inp = $('#qfInput');
    if (!inp) return;
    const cho = $('#qfCho'), num = $('#qfNum');
    if (cho) cho.innerHTML = QF_CHO_KEY.split('').map(k =>
      '<button type="button" data-k="' + k + '">' + k + '</button>').join('');
    if (num) num.innerHTML = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', ':', '이동'].map(k =>
      '<button type="button" data-k="' + k + '"' + (k === '이동' ? ' class="go"' : '') + '>' + k + '</button>').join('');

    inp.addEventListener('input', qfUpdate);
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); qfJump(); }
    });
    const keys = $('#qfKeys');
    if (keys) keys.addEventListener('click', (e) => {
      const b = e.target.closest ? e.target.closest('[data-k]') : null;
      if (!b) return;
      const k = b.dataset.k;
      if (k === '이동') { qfJump(); return; }
      if (k === ':') { qfKeyColon(); return; }
      if (/^[0-9]$/.test(k)) { qfKeyDigit(k); return; }
      qfKeyText(k);
    });
    const del = $('#qfDel');
    if (del) del.onclick = qfKeyDel;
    const tg = $('#qfPadBtn');
    if (tg) tg.onclick = () => qfPadOpen($('#qfKeys').hidden, true);
    $$('#qfMode button').forEach(b => b.onclick = () => {
      qfManual = b.dataset.pad;
      qfPadType(b.dataset.pad, false);
    });
    const goBtn = $('#qfGo');
    if (goBtn) goBtn.onclick = qfJump;
    const close = $('#menu-close');
    if (close) close.onclick = () => closeSheets();
    qfPadType('cho', false);
    qfPadOpen(qfPadPref(), false);
    qfHintDefault();
  }

  /* ---------------- 토라포션 · 부록 ---------------- */
  /* v1.12.16 — 카드(#sheet-menu)가 화면 높이를 넘어 스크롤된 상태에서도 방금 연 패널이
     바로 보이게, 카드 안에서 패널 첫 줄로 스크롤합니다 (탈님 12-17 제보). */
  function showPanelInView(panel) {
    if (!panel) return;
    const menu = $('#sheet-menu');
    const place = () => {
      if (!menu) { try { panel.scrollIntoView({ block: 'nearest' }); } catch (e) {} return; }
      if (!menu.classList.contains('on')) return;
      const top = panel.offsetTop - menu.offsetTop - 6;
      const max = Math.max(0, menu.scrollHeight - menu.clientHeight);
      const want = Math.max(0, Math.min(max, top));
      if (Math.abs(menu.scrollTop - want) > 2) menu.scrollTop = want;
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(place);
    setTimeout(place, 60);
  }

  function hideTorahPanel() {
    const p = $('#torahPanel');
    if (p) { p.style.display = 'none'; p.innerHTML = ''; }
    const a = $('#appendixPanel');
    if (a) a.style.display = 'none';
    $$('.menuchips .mchip').forEach(b => b.classList.remove('on'));
    const sub = $('#menuSub');
    if (sub) sub.textContent = '직접 입력 · 초성';
  }

  /* v1.11.37 — 구약·신약 탭과 3단 목록은 상단 책 제목 창으로 옮겼습니다 */
  function hideToc() {}

  /* ---------------- 부록 ---------------- */
  function showAppendixPanel() {
    const panel = $('#appendixPanel');
    if (!panel) return;
    hideToc();
    const t = $('#torahPanel');
    if (t) { t.style.display = 'none'; t.innerHTML = ''; }
    $$('.menuchips .mchip').forEach(b => b.classList.toggle('on', b.id === 'menu-appendix'));
    const sub = $('#menuSub');
    if (sub) sub.textContent = '기도 · 예배문 · 교독문 · 찬송가';
    /* v1.12.16 — 펼쳐진 초성·숫자 키패드가 패널을 카드 밖으로 밀어 내던 자리입니다
       (탈님 12-17: 「부록을 누르면 아래가 잘려 아무것도 안 보인다」).
       키패드를 «먼저» 접고(save=false — 사용자의 펼침 설정 fl.qpad.v1 은 그대로) 패널을 그립니다. */
    qfPadOpen(false, false);
    panel.style.display = 'block';
    try { if (window.FLAppendix) window.FLAppendix.mount(panel); }
    catch (e) { panel.innerHTML = '<div class="empty">부록을 불러오는 중입니다</div>'; }
    showPanelInView(panel);
  }

  function showTorahPanel() {
    const panel = $('#torahPanel');
    if (!panel) return;
    hideToc();
    const a = $('#appendixPanel');
    if (a) a.style.display = 'none';
    $$('.menuchips .mchip').forEach(b => b.classList.toggle('on', b.id === 'menu-torah'));
    const sub = $('#menuSub');
    if (sub) sub.textContent = '54개 주간 단락';
    panel.style.display = 'block';
    panel.innerHTML = '<div class="empty">토라포션을 불러오는 중…</div>';
    /* v1.12.16 — 부록과 같은 이유로 키패드를 접고 패널을 화면 안으로 (탈님 12-17) */
    qfPadOpen(false, false);
    showPanelInView(panel);
    FLTorah.load().then(() => {
      const week = FLTorah.weekFor(new Date());
      panel.innerHTML = FLTorah.weekCardHtml(week) + FLTorah.listHtml();
      const cur = week && week.cur;
      if (cur && cur.p && cur.p.length === 1) {
        const row = $('#tpRow' + cur.p[0]);
        if (row) row.classList.add('cur');
      }
      showPanelInView(panel);
    }).catch(() => {
      panel.innerHTML = '<div class="empty">토라포션 자료를 불러오지 못했습니다</div>';
    });
  }

  function openTorahSheet(n) {
    const p = window.FLTorah && FLTorah.portion(n);
    if (!p) { toast('토라포션 자료를 불러오는 중입니다'); return; }
    $('#torahSub').textContent = 'PARASHA ' + p.n + ' / 54';
    $('#torahBody').innerHTML = FLTorah.detailHtml(n);
    openSheet('sheet-torah');
  }

  function showChapters(bookId) {
    /* 3단 목차로 바뀌어 더는 쓰지 않습니다 (옛 장 격자) */
    closeSheets();
    go(bookId, 1);
  }

  /* ---------------- 관주 · 원어팩 (설정) ---------------- */
  function updateStrongRow() {
    const hint = $('#strongHint'), del = $('#btn-strong-del'), load = $('#btn-strong-load');
    if (!window.FLStrong) return;
    const st = FLStrong.state();
    S.strongOk = !!st.ok;
    if (hint) hint.textContent = st.ok
      ? FLStrong.statusText(st.meta)
      : '관주·원전분해·원어사전을 한 번에 불러옵니다 (저작권 자료 — 이 기기에만)';
    if (del) del.hidden = !st.ok;
    if (load) load.textContent = st.ok ? '다시 불러오기' : '불러오기';
  }

  function strongLoadToast(ok, meta) {
    updateStrongRow();
    if (ok) {
      toast('관주·원어팩을 불러왔습니다 · 절 번호를 누르면 관주와 원어가 열립니다');
      if (S.index && S.book) go(S.bookId, S.chap, { keepScroll: true });
    } else {
      toast((meta && meta.error) || '팩을 불러오지 못했습니다');
    }
  }

  /* ---------------- 색상 범례 ---------------- */
  function renderLegend() {
    let html = '';
    for (const grp of FLColor.LEGEND) {
      html += '<div class="grp">' + grp.grp + '</div>';
      for (const it of grp.items) {
        html += '<div class="item"><span class="dot" style="background:' + it.color + '"></span>' +
          '<span class="name">' + it.name + '</span>' +
          '<span class="ex ' + it.cls + '">' + it.ex + '</span></div>';
      }
    }
    $('#legendBody').innerHTML = html;
  }

  /* ---------------- 책 개요 ---------------- */
  async function openOverview() {
    const meta = bookMeta(S.bookId);
    const book = S.book || await getBook(S.bookId);
    if (!meta || !book) return;
    $('#ovName').textContent = meta.name;
    $('#ovGenre').textContent = (meta.g || '') + ' · ' + meta.nc + '장';
    $('#ovText').textContent = meta.ov || '';
    const ov = (window.FLStruct && FLStruct.ready())
      ? (FLStruct.outlineOf(S.bookId) || book.outline || []) : (book.outline || []);
    $('#ovStats').innerHTML =
      '<span>장 ' + meta.nc + '</span>' +
      '<span>절 ' + meta.vs.toLocaleString() + '</span>' +
      '<span>소제목 ' + ov.length + '</span>' +
      '<span>' + (meta.g || '') + '</span>';
    $('#ovOutline').innerHTML = ov.length
      ? ov.map(o => '<button data-c="' + o.c + '" data-v="' + o.v + '"' +
          (o.l === 2 ? ' class="lv2"' : '') + '>' +
          '<span class="oc">' + o.c + ':' + o.v + '</span>' +
          '<span class="ot">' +
            (o.col ? '<i class="odot" aria-hidden="true" style="background:' + esc(o.col) + '"></i>' : '') +
            esc(o.t) + '</span></button>').join('')
      : '<div class="empty">이 책에는 소제목이 없습니다</div>';
    $$('#ovOutline button').forEach(btn => {
      btn.onclick = () => {
        closeSheetsThen(() => go(S.bookId, +btn.dataset.c).then(() => {
          const el = verseElBy(S.bookId, +btn.dataset.c, btn.dataset.v);
          if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }));
      };
    });
    openSheet('sheet-overview');
  }

  /* ---------------- 각주 ---------------- */
  let fnCache = { table: [], chap: 0 };
  function openFootnotes(id, trId) {
    const tid = trId || S.trId;
    const book = colBook(tid) || S.book;
    const ch = book.ch[S.chap - 1];
    const table = (ch && ch.fn) || [];
    fnCache = { table, chap: S.chap };
    $('#fnSub').textContent = book.name + ' ' + S.chap + '장' +
      (tid !== S.trId ? ' · ' + (trName(tid) || '') : '');
    $('#fnBody').innerHTML = table.length
      ? table.map((f, i) =>
        '<div class="fnitem" id="fni' + i + '"><span class="letter">' + esc(f[0]) + '</span>' +
        '<span class="fnbody">' + esc(f[1]) + '</span></div>').join('')
      : '<div class="empty">이 장에는 각주가 없습니다</div>';
    openSheet('sheet-fn');
    if (id !== undefined) {
      const target = $('#fni' + id);
      if (target) setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'center' }), 320);
    }
  }

  /* ---------------- 검색 (단어 1~3 · 모두 포함 AND / 하나라도 OR) ----------------
     · 입력칸 세 개(#searchInput · #searchInput2 · #searchInput3)에서 공백이 아닌
       단어를 모읍니다. 같은 단어는 한 번만, 영문은 대소문자를 가리지 않습니다.
     · AND 는 한 절에 모든 단어가, OR 는 한 단어라도 들어 있을 때 찾습니다.
     · 각주 기호(⟦1⟧)를 뺀 본문으로 찾고, 보여 줄 때도 뺀 본문을 씁니다. */
  let searchToken = 0;
  let searchMode = 'and';                 // 'and' | 'or' — 앱을 여는 동안만 기억(기본 AND)
  const SEARCH_FIELDS = ['searchInput', 'searchInput2', 'searchInput3'];
  const SEARCH_CAP = 240;

  /* ---------------- 검색 범위 (v1.12.4) ----------------
     전체 | 대분류(구약·신약) | 중분류(성경 구조) | 소분류(책)
     · toc3.js 의 FLToc3.scopeIds/scopeLabel 이 tocmeta 의 책 분류(g)로 범위를 가립니다.
     · searchScope.lv 가 지금 고른 단계, test/grp/book 은 그 단계에서 고른 값입니다. */
  const SEARCH_SCOPE_LV = ['all', 'test', 'group', 'book'];
  let searchScope = { lv: 'all', test: null, grp: null, book: null };

  function scopeBooks() { return (S.index && S.index.books) || []; }
  function scopeCurBookId() {
    const bs = scopeBooks();
    if (!bs.length) return '01';
    return bs.some(b => b.id === S.bookId) ? S.bookId : bs[0].id;
  }
  function scopeGroupDefs() {
    return (window.FLToc3 && FLToc3.scopeGroups) ? FLToc3.scopeGroups() : [];
  }
  function scopeDefaultGrp() {
    const n = +scopeCurBookId();
    const g = scopeGroupDefs().find(x => n >= x.from && n <= x.to);
    return g ? g.key : 'law';
  }
  function scopeDefaultTest() { return +scopeCurBookId() >= 40 ? 'nt' : 'ot'; }
  function currentScope() {
    const bs = scopeBooks();
    const out = { lv: SEARCH_SCOPE_LV.indexOf(searchScope.lv) >= 0 ? searchScope.lv : 'all', test: null, grp: null, book: null };
    if (out.lv === 'test') {
      out.test = (searchScope.test === 'nt' || searchScope.test === 'ot') ? searchScope.test : scopeDefaultTest();
    } else if (out.lv === 'group') {
      out.grp = scopeGroupDefs().some(g => g.key === searchScope.grp) ? searchScope.grp : scopeDefaultGrp();
    } else if (out.lv === 'book') {
      out.book = bs.some(b => b.id === searchScope.book) ? searchScope.book : scopeCurBookId();
    }
    return out;
  }
  function scopeBookIds() {
    return (window.FLToc3 && FLToc3.scopeIds) ? FLToc3.scopeIds(scopeBooks(), currentScope()) : scopeBooks().map(b => b.id);
  }
  function scopeLabelNow() {
    return (window.FLToc3 && FLToc3.scopeLabel) ? FLToc3.scopeLabel(scopeBooks(), currentScope()) : '전체';
  }
  function scopeAbbrList() {
    return (window.FLToc3 && FLToc3.scopeAbbrs) ? FLToc3.scopeAbbrs(scopeBooks(), currentScope()) : [];
  }
  function scopeSubText() {
    const sc = currentScope(), label = scopeLabelNow(), n = scopeBookIds().length;
    if (sc.lv === 'book') return label;
    /* v1.12.5 — 중분류를 고르면 그 분류의 책 약어를 모두 보여 줍니다
       (모세오경 (5권) · 창 · 출 · 레 · 민 · 신) */
    if (sc.lv === 'group') {
      const ab = scopeAbbrList();
      return label + ' (' + n + '권)' + (ab.length ? ' · ' + ab.join(' · ') : '');
    }
    return label + ' · ' + n + '권';
  }

  /* 검색 범위 선택 UI — 단계 탭 아래에 단계별 칩/책 선택을 그립니다 */
  function renderSearchScope() {
    const pane = $('#searchScopePane');
    if (!pane) return;
    const sc = currentScope(), bs = scopeBooks();
    $$('#seg-scope button').forEach(b => {
      const on = b.dataset.lv === sc.lv;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const sub = $('#searchSub');
    if (sub) sub.textContent = bs.length ? scopeSubText() : '전체';
    if (!bs.length) {
      pane.innerHTML = '<div class="sscope-note">본문을 불러오면 검색 범위를 고를 수 있습니다</div>';
      return;
    }
    let html = '';
    if (sc.lv === 'all') {
      const ot = bs.filter(b => +b.id <= 39).length;
      html = '<div class="sscope-note">성경 전체 ' + bs.length + '권에서 찾습니다 <span>구약 ' + ot + '권 · 신약 ' + (bs.length - ot) + '권</span></div>';
    } else if (sc.lv === 'test') {
      const ot = bs.filter(b => +b.id <= 39).length, nt = bs.length - ot;
      html = '<div class="schips">' +
        '<button type="button" class="schip' + (sc.test === 'ot' ? ' on' : '') + '" data-scope-test="ot">구약 <em>' + ot + '권</em></button>' +
        '<button type="button" class="schip' + (sc.test === 'nt' ? ' on' : '') + '" data-scope-test="nt">신약 <em>' + nt + '권</em></button>' +
        '</div>';
    } else if (sc.lv === 'group') {
      [['ot', '구약'], ['nt', '신약']].forEach(([t, lab]) => {
        html += '<div class="sgrp-row"><span class="sgrp-lab">' + lab + '</span><div class="schips">';
        scopeGroupDefs().filter(g => g.test === t).forEach(g => {
          const cnt = bs.filter(b => { const n = +b.id; return n >= g.from && n <= g.to; }).length;
          const rng = (window.FLToc3 && FLToc3.scopeRange) ? FLToc3.scopeRange(g.key) : '';
          html += '<button type="button" class="schip schip-grp' + (sc.grp === g.key ? ' on' : '') + '" data-scope-grp="' + g.key + '">' +
            '<span class="schip-t">' + esc(g.name) + ' <em>' + cnt + '</em></span>' +
            (rng ? '<small class="schip-rng">' + esc(rng) + '</small>' : '') + '</button>';
        });
        html += '</div></div>';
      });
      const ab = scopeAbbrList();
      if (ab.length) {
        html += '<div class="sscope-books">' + esc(scopeLabelNow()) + ' (' + ab.length + '권) · ' + esc(ab.join(' · ')) + '</div>';
      }
    } else {
      const curId = scopeCurBookId();
      const curName = (bs.find(b => b.id === curId) || {}).name || '';
      /* v1.12.5 — 네이티브 <select> 대신 앱 테마를 따르는 작은 팝오버 메뉴
         (안드로이드 시스템 다크 메뉴가 화이트 모드에서도 떠 폭이 넓게 열리던 자리) */
      const curB = bs.find(b => b.id === sc.book) || bs.find(b => b.id === curId) || {};
      html = '<div class="sbook-row">' +
        '<button type="button" class="schip schip-cur' + (sc.book === curId ? ' on' : '') + '" data-scope-cur="1" title="지금 읽는 책으로 찾기">현재: <b>' + esc(curName) + '</b></button>' +
        '<div class="sbook-pick">' +
          '<button type="button" class="sbook-btn" id="scopeBookBtn" aria-haspopup="listbox" aria-expanded="false">' +
            '<span>' + esc(curB.name || '책 고르기') + '</span><i aria-hidden="true">▾</i></button>' +
          '<div class="sbook-menu" id="scopeBookMenu" role="listbox" aria-label="검색할 책 고르기" hidden>';
      [['ot', '구약 39권'], ['nt', '신약 27권']].forEach(([t, lab]) => {
        const grp = bs.filter(b => (t === 'nt' ? +b.id >= 40 : +b.id <= 39));
        if (!grp.length) return;
        html += '<div class="sbm-grp">' + lab + '</div>';
        grp.forEach(b => {
          html += '<button type="button" role="option" class="sbm-item' + (b.id === sc.book ? ' on' : '') +
            '" data-book="' + b.id + '" aria-selected="' + (b.id === sc.book ? 'true' : 'false') + '">' +
            esc(b.name) + '</button>';
        });
      });
      html += '</div></div></div>';
    }
    pane.innerHTML = html;
    $$('#searchScopePane [data-scope-test]').forEach(b => b.onclick = () => {
      searchScope.test = b.dataset.scopeTest; searchScope.lv = 'test'; afterScopePick();
    });
    $$('#searchScopePane [data-scope-grp]').forEach(b => b.onclick = () => {
      searchScope.grp = b.dataset.scopeGrp; searchScope.lv = 'group'; afterScopePick();
    });
    const curBtn = pane.querySelector('[data-scope-cur]');
    if (curBtn) curBtn.onclick = () => {
      searchScope.book = scopeCurBookId(); searchScope.lv = 'book'; afterScopePick();
    };
    /* v1.12.5 — 커스텀 책 팝오버: 열고, 고르면 그 책으로 범위를 바꿉니다 */
    const bkBtn = pane.querySelector('#scopeBookBtn');
    const bkMenu = pane.querySelector('#scopeBookMenu');
    if (bkBtn && bkMenu) {
      const closeMenu = () => { bkMenu.hidden = true; bkBtn.setAttribute('aria-expanded', 'false'); };
      bkBtn.onclick = (ev) => {
        ev.stopPropagation();
        const on = bkMenu.hidden;
        bkMenu.hidden = !on;
        bkBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
        if (on) {
          const cur = bkMenu.querySelector('.sbm-item.on');
          if (cur) setTimeout(() => cur.scrollIntoView({ block: 'center' }), 30);
        }
      };
      bkMenu.querySelectorAll('[data-book]').forEach(it => {
        it.onclick = (ev) => {
          ev.stopPropagation();
          searchScope.book = it.dataset.book; searchScope.lv = 'book';
          closeMenu(); afterScopePick();
        };
      });
      pane.addEventListener('click', (ev) => {
        if (!bkMenu.hidden && !bkMenu.contains(ev.target) && ev.target !== bkBtn) closeMenu();
      }, { once: true });
    }
  }

  function afterScopePick() {
    renderSearchScope();
    if (searchTerms().length) runSearch();      // 검색어가 있으면 곧바로 다시 찾습니다
  }

  function setScopeLevel(lv) {
    if (SEARCH_SCOPE_LV.indexOf(lv) < 0) lv = 'all';
    if (lv === 'test' && !searchScope.test) searchScope.test = scopeDefaultTest();
    if (lv === 'group' && !searchScope.grp) searchScope.grp = scopeDefaultGrp();
    if (lv === 'book') {
      const bs = scopeBooks();
      if (!searchScope.book || !bs.some(b => b.id === searchScope.book)) searchScope.book = scopeCurBookId();
    }
    searchScope.lv = lv;
    afterScopePick();
  }

  function searchTerms() {
    const out = [];
    const add = t => {
      t = t.replace(/\s+/g, ' ').trim();
      if (!t || out.length >= 3) return;                       // 최대 3개
      if (!out.some(x => x.toLowerCase() === t.toLowerCase())) out.push(t);
    };
    SEARCH_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      // 한 칸에 쉼표로 여러 단어를 넣어도 됩니다("사랑, 믿음")
      el.value.split(',').forEach(add);
    });
    return out;
  }

  /* 입력칸마다 ✕(비우기)를 값이 있을 때만 보이게 */
  function syncSearchClear() {
    SEARCH_FIELDS.forEach(id => {
      const el = document.getElementById(id);
      const btn = document.querySelector('.searchbox .sclr[data-clr="' + id + '"]');
      if (btn) btn.hidden = !(el && el.value.trim());
    });
  }

  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

  /* 한 절에서 입력한 단어를 모두 <mark> 로 감쌉니다 */
  function markTerms(text, terms) {
    if (!terms.length) return esc(text);
    const re = new RegExp('(' + terms.slice().sort((a, b) => b.length - a.length).map(escRe).join('|') + ')', 'gi');
    let out = '', last = 0, m;
    while ((m = re.exec(text)) !== null) {
      if (!m[0]) { re.lastIndex++; continue; }
      out += esc(text.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
    }
    return out + esc(text.slice(last));
  }

  /* 결과에 보여 줄 토막 — 160자 이하면 절 전체, 길면 매칭된 단어가 빠지지 않게 자릅니다 */
  function snippetOf(clean, terms) {
    if (clean.length <= 160) return clean;
    const low = clean.toLowerCase();
    let lo = -1, hi = 0;
    terms.forEach(t => {
      const i = low.indexOf(t.toLowerCase());
      if (i < 0) return;
      if (lo < 0 || i < lo) lo = i;
      if (i + t.length > hi) hi = i + t.length;
    });
    if (lo < 0) { lo = 0; hi = 0; }
    let s = Math.max(0, lo - 30);
    let e = Math.max(hi + 40, s + 150);
    if (e > clean.length) { e = clean.length; s = Math.max(0, Math.min(s, e - 150)); }
    return (s > 0 ? '…' : '') + clean.slice(s, e) + (e < clean.length ? '…' : '');
  }

  /* “사랑” · “믿음” (AND · 모두 포함) · 구약 · 12곳 */
  function searchCondHtml(terms, mode, n) {
    const qs = terms.map(t => '“' + esc(t) + '”').join(' · ');
    return qs + ' <b>(' + (mode === 'or' ? 'OR · 하나라도' : 'AND · 모두 포함') + ')</b>' +
      ' · <b class="s-scope">' + esc(scopeLabelNow()) + '</b>' +
      (n === null ? '' : ' <span class="n">· ' + n + '곳' +
        (n >= SEARCH_CAP ? ' (일부만 표시)' : '') + '</span>');
  }

  async function runSearch() {
    const terms = searchTerms();
    const mode = searchMode === 'or' ? 'or' : 'and';
    const box = $('#searchResults');
    const cond = $('#searchCond');
    if (!terms.length) {
      if (cond) { cond.hidden = true; cond.innerHTML = ''; }
      box.innerHTML = '<div class="empty">찾을 단어를 하나 이상 넣어 주세요</div>';
      const first = document.getElementById('searchInput');
      if (first) first.focus();
      return;
    }
    const token = ++searchToken;
    const lows = terms.map(t => t.toLowerCase());
    if (cond) { cond.hidden = false; cond.innerHTML = searchCondHtml(terms, mode, null); }
    box.innerHTML = '<div class="empty">검색 중…</div>';
    const hits = [];
    /* v1.12.4 — 고른 검색 범위의 책만 순회합니다 */
    const scNow = currentScope();
    const scopeIds = scopeBookIds();
    const books = scNow.lv === 'all'
      ? S.index.books
      : S.index.books.filter(b => scopeIds.indexOf(b.id) >= 0);
    for (let i = 0; i < books.length; i++) {
      if (token !== searchToken) return;
      const meta = books[i];
      let book;
      try { book = await getBook(meta.id); } catch (e) { continue; }
      if (!book) continue;
      for (const ch of book.ch) {
        for (const blk of ch.b) {
          for (const v of (blk.vs || [])) {
            const raw = v.t !== undefined ? v.t : (v.l || []).join(' ');
            const clean = raw.replace(/⟦[^⟧]*⟧/g, '');
            const low = clean.toLowerCase();
            const ok = mode === 'or'
              ? lows.some(t => low.indexOf(t) >= 0)
              : lows.every(t => low.indexOf(t) >= 0);
            if (ok) {
              hits.push({ book: meta.name, bid: meta.id, c: ch.n, v: v.n, t: clean });
              if (hits.length >= SEARCH_CAP) break;
            }
          }
          if (hits.length >= SEARCH_CAP) break;
        }
        if (hits.length >= SEARCH_CAP) break;
      }
      if (hits.length >= SEARCH_CAP) break;
      if (i % 6 === 0) box.innerHTML = '<div class="empty">검색 중… ' + (i + 1) + '/' + books.length + '</div>';
    }
    if (token !== searchToken) return;
    if (cond) cond.innerHTML = searchCondHtml(terms, mode, hits.length);
    if (!hits.length) {
      box.innerHTML = '<div class="empty">' + esc(terms.join(' · ')) + ' — 찾지 못했습니다' +
        (mode === 'and'
          ? '<br>모든 단어가 들어 있는 절이 없습니다. <b>하나라도(OR)</b>로 바꿔 보세요.'
          : '') + '</div>';
      return;
    }
    box.innerHTML = hits.map((h, i) =>
      '<div class="res" data-bid="' + h.bid + '" data-c="' + h.c + '" data-v="' + h.v + '" data-i="' + i + '">' +
      '<div class="r-top">' + h.book + ' ' + h.c + ':' + h.v + '</div>' +
      '<div class="r-tx">' + markTerms(snippetOf(h.t, terms), terms) + '</div></div>').join('') +
      '<div class="empty">' + hits.length + '곳' + (hits.length >= SEARCH_CAP ? ' (일부만 표시)' : '') + '</div>';
    $$('#searchResults .res').forEach(el => {
      el.onclick = () => {
        // 시트를 닫은 뒤에 이동 — 뒤로 가기로 브라우저가 되돌리는 스크롤이 끝난 다음에 가야
        // 그 절이 화면에 남습니다 (v1.11.8 한 권 이어 읽기)
        closeSheetsThen(() => go(el.dataset.bid, +el.dataset.c).then(() => {
          const v = verseElBy(el.dataset.bid, +el.dataset.c, el.dataset.v);
          if (v) {
            v.scrollIntoView({ behavior: 'smooth', block: 'center' });
            v.classList.add('cur');
            setTimeout(() => v.classList.remove('cur'), 2600);
          }
        }));
      };
    });
  }

  /* ---------------- 번역본 (여러 TXT 저장 · 전환) ----------------
     · 내장 새번역(BUILTIN)은 data/ 에서 읽고,
     · 불러온 번역본은 IndexedDB 에 책별로 나누어 저장합니다.
     · 번역본을 바꾸면 읽던 책·장 자리를 그대로 두고 본문만 갈아끼웁니다. */
  /* 파일 이름에 들어 있는 번역본 이름을 먼저 알아봅니다 (긴 이름부터) */
  const KNOWN_TR = ['표준새번역', '새번역', '개역개정', '개역한글', '개역한글판', '쉬운성경', '우리말성경',
    '현대인의성경', '현대어성경', '공동번역', '메시지', 'NASB', 'ESV', 'NIV', 'KJV', 'NKJV', 'NLT', 'CSB', 'AMP'];
  function suggestName(fname) {
    const raw = String(fname || '');
    for (const k of KNOWN_TR) {
      const re = /[a-z]/i.test(k) ? new RegExp(k, 'i') : null;
      if (re ? re.test(raw) : raw.includes(k)) return k;
    }
    let s = raw.replace(/\.[a-z0-9]{1,5}$/i, '');
    s = s.replace(/[-_ ]?[0-9a-f]{8,}$/i, '');      // 내려받은 파일에 붙는 해시
    s = s.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
    return s || '내 성경';
  }

  /* 저장된 번역본 상태 — { active, order }
     order 는 읽기 설정에서 ▲▼ 로 조정한 목록 순서입니다. active 만 바꿀 때도
     order 를 지우지 않도록 한 곳에서 함께 씁니다. */
  function trState() {
    let st = null;
    try { st = JSON.parse(localStorage.getItem(LS_TR) || 'null'); } catch (e) {}
    return st && typeof st === 'object' ? st : {};
  }
  function trSave(patch) {
    const st = trState();
    Object.keys(patch).forEach(k => { st[k] = patch[k]; });
    try { localStorage.setItem(LS_TR, JSON.stringify(st)); } catch (e) {}
    return st;
  }
  function trOrder() {
    const o = trState().order;
    return Array.isArray(o) ? o : [];
  }

  /* 저장된 order 에 있는 번역본은 그 차례대로, order 에 없는(새로 불러온) 번역본은
     기존처럼 뒤에 at 오름차순으로 붙입니다. order 가 없으면 builtin 먼저 · at 순. */
  function sortTrList() {
    const order = trOrder();
    const at = (t) => { const i = order.indexOf(t.id); return i < 0 ? -1 : i; };
    S.trList.sort((a, b) => {
      const pa = at(a), pb = at(b);
      if (pa >= 0 || pb >= 0) {
        if (pa < 0) return 1;
        if (pb < 0) return -1;
        return pa - pb;
      }
      if (!!a.builtin !== !!b.builtin) return a.builtin ? -1 : 1;
      return (a.at || 0) - (b.at || 0);
    });
  }

  async function loadTrList() {
    let list = [];
    try { list = await idbAll(ST_TR); } catch (e) { list = []; }
    list = list.filter(t => t && t.id && t.index && Array.isArray(t.index.books));
    if (S.hasBuiltin) {
      const bi = await loadBuiltinMeta();
      const books = bi ? Object.keys(bi).length : 66;
      list.unshift({ id: BUILTIN, name: S.builtinName || '표준새번역', builtin: true,
                     books: books, verses: (S.builtinIndex ? S.builtinIndex.books.reduce((a, b) => a + (b.vs || 0), 0) : 0) });
    } else {
      list = list.filter(t => t.id !== BUILTIN);
    }
    S.trList = list;
    sortTrList();
    return list;
  }

  function trSummary(t) {
    const bits = [];
    if (t.books) bits.push(t.books + '권');
    if (t.verses) bits.push(t.verses.toLocaleString() + '절');
    if (t.format === 'chapter-verse') bits.push('장절 형식');
    return bits.join(' · ');
  }

  function trRowHtml(t, ctx, i, n) {
    const on = t.id === S.trId;
    const manage = ctx !== 'quick';
    /* 화면 분할 비교 — 빠른 전환 목록에서만. ＋ 로 2·3번 칸을 더하고, 이미 든 칸은 번호를 보여 줍니다. */
    let cmpBtn = '';
    if (ctx === 'quick') {
      const ids = S.cmpIds || [S.trId];
      const ci = ids.indexOf(t.id);
      if (on) {
        cmpBtn = ids.length > 1
          ? '<span class="trcmp on" title="1번 칸 — 지금 읽는 번역본">1칸</span>' : '';
      } else if (ci > 0) {
        cmpBtn = '<button type="button" class="trcmp on" data-cmpadd="' + esc(t.id) +
          '" title="' + esc(t.name) + ' 칸 닫기" aria-label="' + esc(t.name) + ' 칸 닫기">' +
          (ci + 1) + '칸</button>';
      } else {
        cmpBtn = '<button type="button" class="trcmp" data-cmpadd="' + esc(t.id) +
          '" title="' + esc(t.name) + ' 를 나란히 놓고 비교 (최대 3개)" aria-label="' +
          esc(t.name) + ' 를 비교 칸으로 더하기">＋</button>';
      }
    }
    /* ≡ — 설정(관리) 목록에서만. 이 손잡이를 잡고 위아래로 끌면 그 자리에서 순서가 바뀝니다 (v1.11.36).
       화면 읽기 프로그램에는 ▲▼ 가 같은 일을 하므로 손잡이는 aria-hidden 으로 둡니다. */
    const grab = manage ?
      '<span class="trgrab" data-trgrab="' + esc(t.id) + '" aria-hidden="true"' +
        ' title="잡고 위아래로 끌어 순서 바꾸기">≡</span>' : '';
    /* ▲▼ — 설정(관리) 목록에서만. 내장 본문도 자리를 옮길 수 있고,
       이름·지우기(✎ ✕)만 내장 본문에서 뺍니다. */
    const ord = manage ?
      '<span class="trord">' +
        '<button type="button" class="trmv" data-trmv="' + esc(t.id) + '" data-dir="-1"' +
          (i <= 0 ? ' disabled' : '') + ' title="위로 옮기기" aria-label="' + esc(t.name) + ' 위로 옮기기">▲</button>' +
        '<button type="button" class="trmv" data-trmv="' + esc(t.id) + '" data-dir="1"' +
          (i >= n - 1 ? ' disabled' : '') + ' title="아래로 옮기기" aria-label="' + esc(t.name) + ' 아래로 옮기기">▼</button>' +
      '</span>' : '';
    return '<div class="trrow' + (on ? ' on' : '') + '" data-trid="' + esc(t.id) + '">' +
      grab +
      '<button type="button" class="trpick" data-trpick="' + esc(t.id) + '" aria-pressed="' + on + '">' +
        '<span class="trdot" aria-hidden="true">' + (on ? '✓' : '') + '</span>' +
        '<span class="trtxt"><span class="trnm">' + esc(t.name) + '</span>' +
        '<span class="trmeta">' + (t.builtin ? '내장 본문 · ' : '') + esc(trSummary(t)) + '</span></span>' +
      '</button>' +
      cmpBtn +
      (!t.builtin && manage ?
        '<button type="button" class="trx" data-trren="' + esc(t.id) + '" title="이름 바꾸기" aria-label="' + esc(t.name) + ' 이름 바꾸기">✎</button>' +
        '<button type="button" class="trx trdel" data-trdel="' + esc(t.id) + '" title="지우기" aria-label="' + esc(t.name) + ' 지우기">✕</button>' : '') +
      ord +
      '</div>';
  }

  function renderTrList() {
    const list = S.trList;
    const empty = '<div class="empty">불러온 번역본이 없습니다</div>';
    const box = $('#trList');
    if (box) box.innerHTML = list.length
      ? list.map((t, i) => trRowHtml(t, 'manage', i, list.length)).join('') : empty;
    const quick = $('#trQuick');
    if (quick) quick.innerHTML = list.length
      ? list.map((t, i) => trRowHtml(t, 'quick', i, list.length)).join('') : empty;
  }

  /* ▲▼ — 이웃 번역본과 자리를 바꾸고 그 순서를 저장합니다.
     설정 시트의 📚 번역본 은 펼친 채로 두고 목록만 다시 그립니다. */
  function moveTranslation(id, dir) {
    const list = S.trList;
    const i = list.findIndex(t => t.id === id);
    if (i < 0) return;
    const j = i + (dir < 0 ? -1 : 1);
    if (j < 0 || j >= list.length) return;
    const tmp = list[i]; list[i] = list[j]; list[j] = tmp;
    trSave({ order: list.map(t => t.id) });
    setTrOpen(true);
    updateTrUI();
    /* 목록을 다시 그렸으니, 같은 자리를 누를 수 있게 초점을 옮겨 둡니다 */
    const btns = Array.from(document.querySelectorAll('#trList [data-trmv]'))
      .filter(b => b.dataset.trmv === id);
    const next = btns.find(b => b.dataset.dir === String(dir) && !b.disabled) ||
                 btns.find(b => !b.disabled);
    if (next) next.focus();
  }

  /* ---------- 번역본 순서 — 행을 잡고 위아래로 끌어 옮기기 (v1.11.36) ----------
     탈님 요청: 「번역본 순서 바꾸는 방식이 손이 너무 많이가서 불편해 / 전역본을 잡고
     위아래로 좀 미는 방식이 편하던데」. ▲▼ 은 그대로 두고(보조·화면 읽기 프로그램),
     관리 목록의 각 행 왼쪽 ≡ 손잡이를 잡으면 손가락·마우스 모두 그 자리에서 순서가 바뀝니다.
     - 손잡이에 touch-action:none — 목록 스크롤과 엉키지 않게 (app.css)
     - 끌고 있는 행은 살짝 뜨고(그림자·확대), 지나가는 자리의 행들이 밀려나 비어 있는 자리가 보입니다
     - 목록 위·아래 가장자리에 닿으면 목록이 저절로 따라 내려갑니다
     - 놓는 순간 localStorage(fl.tr.v1) 에 순서를 저장하고 목록·상단 칩을 다시 그립니다 */
  const TR_DRAG_EDGE = 46;

  function bindTrDrag(box) {
    if (!box || box.dataset.trdrag) return;
    box.dataset.trdrag = '1';
    let drag = null, raf = 0;

    /* 손가락(마우스)이 다른 행의 가운데를 지날 때마다 그 자리로 행을 옮깁니다.
       행은 늘 흐름 안에 있으므로 이웃을 가리지 않고, 비어 있는 자리 없이 바로 자리를 바꿉니다. */
    function follow(y) {
      const row = drag.row;
      drag.lastY = y;
      let before = null;
      for (const r of box.querySelectorAll('.trrow')) {
        if (r === row) continue;
        const rc = r.getBoundingClientRect();
        if (y < rc.top + rc.height / 2) { before = r; break; }
      }
      if (before) { if (row.nextElementSibling !== before) before.parentNode.insertBefore(row, before); }
      else if (row.nextElementSibling) box.appendChild(row);
    }

    /* 목록 위·아래 가장자리에 닿으면 목록이 저절로 따라 내려갑니다 (번역본이 많을 때) */
    function edgeScroll() {
      raf = 0;
      if (!drag) return;
      const rc = box.getBoundingClientRect();
      const y = drag.lastY;
      let d = 0;
      if (y < rc.top + TR_DRAG_EDGE) d = -Math.ceil((rc.top + TR_DRAG_EDGE - y) / 3);
      else if (y > rc.bottom - TR_DRAG_EDGE) d = Math.ceil((y - (rc.bottom - TR_DRAG_EDGE)) / 3);
      if (d) {
        const was = box.scrollTop;
        box.scrollTop = was + d;
        if (box.scrollTop !== was) follow(y);
      }
      if (drag) raf = requestAnimationFrame(edgeScroll);
    }

    box.addEventListener('pointerdown', (e) => {
      const g = e.target.closest && e.target.closest('[data-trgrab]');
      if (!g || e.button > 0 || e.isPrimary === false) return;
      const row = g.closest('.trrow');
      if (!row) return;
      e.preventDefault();
      drag = { row: row, grabY: e.clientY, lastY: e.clientY, pid: e.pointerId, moved: false };
      try { g.setPointerCapture(e.pointerId); } catch (err) {}
      if (!raf) raf = requestAnimationFrame(edgeScroll);
    });

    box.addEventListener('pointermove', (e) => {
      if (!drag || e.pointerId !== drag.pid) return;
      if (!drag.moved) {
        if (Math.abs(e.clientY - drag.grabY) < 3) return;
        drag.moved = true;
        drag.row.classList.add('drag');
        document.body.classList.add('tr-dragging');
      }
      e.preventDefault();
      follow(e.clientY);
    });

    function drop(e) {
      if (!drag || (e && e.pointerId !== drag.pid)) return;
      const row = drag.row, moved = drag.moved;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      row.classList.remove('drag');
      document.body.classList.remove('tr-dragging');
      drag = null;
      if (!moved) return;                       // 눌렀다 뗀 것 — 아무것도 바뀌지 않습니다
      const ids = Array.from(box.querySelectorAll('.trrow')).map(r => r.dataset.trid).filter(Boolean);
      const byId = Object.create(null);
      S.trList.forEach(t => { byId[t.id] = t; });
      const next = ids.map(id => byId[id]).filter(Boolean);
      if (next.length === S.trList.length) S.trList = next;
      trSave({ order: ids });
      setTrOpen(true);
      updateTrUI();
      toast('번역본 순서를 저장했습니다');
    }
    box.addEventListener('pointerup', drop);
    box.addEventListener('pointercancel', drop);
  }

  function updateTrUI() {
    syncCmp();
    const name = trName(S.trId) || '본문 없음';
    const extra = Math.max(0, (S.cmpIds || []).length - 1);
    const label = name + (extra ? ' + ' + extra : '');
    const btn = $('#btn-tr');
    if (btn) {
      btn.hidden = S.trList.length < 2 || !S.index;
      const tx = $('#btn-tr-tx');
      if (tx) tx.textContent = label;
      btn.title = '번역본 바꾸기 — 지금 ' + label;
      btn.setAttribute('aria-label', '번역본 바꾸기, 지금 ' + label);
      btn.classList.toggle('cmp', extra > 0);
    }
    renderTrList();
    const legend = $('#trNow');
    if (legend) legend.textContent = name;
    updateCmpUI();
  }

  /* 화면 분할 비교 상태 — 번역본 시트의 머리 줄과 상단 칩 */
  function updateCmpUI() {
    const ids = cmpIds();
    const n = ids.length - 1;
    const bar = $('#cmpBar');
    if (bar) {
      bar.hidden = n < 1;
      const tx = $('#cmpBarTx');
      if (tx) tx.textContent = ids.map((id, i) => (i + 1) + '번 ' + (trName(id) || '?')).join(' · ');
    }
  }

  /* 읽기 설정의 📚 번역본 — 기본은 접힘. 머리를 누를 때만 목록을 펼칩니다.
     (펼친 상태를 기억하지 않습니다 — 바로 아래 🔄 새로고침을 누르려다 ✕ 를 누르는 일을 막는 게 목적) */
  function setTrOpen(open) {
    const sec = $('#trSection');
    if (!sec) return;
    sec.classList.toggle('open', !!open);
    const head = $('#trHead');
    if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
  }

  /* ---------- 출력 / PDF 글씨 조절 (v1.11.18) ----------
     환경설정의 「출력 / PDF」를 펼치면 글자 크기·두께·진하기를 그 자리에서 바꿉니다.
     값은 print.js 의 fl.print.v1 에 함께 저장되어, 출력 시트를 열면 같은 값이 서 있습니다. */
  const PRINT_PAPER_FS = { a4: 10.4, b5: 9.8, a5: 8.9 };
  const PRINT_W_LABEL = { 300: '얇게', 400: '보통', 600: '두껍게' };
  const PRINT_I_LABEL = { soft: '흐리게', normal: '보통', deep: '진하게' };

  function printCfgNow() {
    if (window.FLPrint && window.FLPrint.getCfg) return window.FLPrint.getCfg();
    return { size: 0, paper: 'a4', weight: 400, ink: 'normal' };
  }
  function printSizeNow(c) {
    const n = Number(c && c.size);
    return n > 0 ? n : (PRINT_PAPER_FS[(c && c.paper) || 'a4'] || 10.4);
  }
  function setPrintOpen(open) {
    const sec = $('#printSection');
    if (!sec) return;
    sec.classList.toggle('open', !!open);
    const head = $('#printHead');
    if (head) head.setAttribute('aria-expanded', open ? 'true' : 'false');
  }
  function syncPrintSection() {
    if (!$('#printBody')) return;
    const c = printCfgNow();
    const fs = printSizeNow(c);
    const fv = $('#pfs-val');
    if (fv) fv.textContent = fs.toFixed(1) + 'pt';
    $$('#seg-pweight button').forEach(b => b.classList.toggle('on', Number(b.dataset.v) === Number(c.weight || 400)));
    $$('#seg-pink button').forEach(b => b.classList.toggle('on', b.dataset.v === (c.ink || 'normal')));
    const now = $('#printNow');
    if (now) now.textContent = fs.toFixed(1) + 'pt · ' + (PRINT_W_LABEL[Number(c.weight) || 400]) + ' · ' +
      (PRINT_I_LABEL[c.ink || 'normal']);
  }
  function printSetCfg(patch) {
    if (!(window.FLPrint && window.FLPrint.setCfg)) return;
    window.FLPrint.setCfg(patch);
    syncPrintSection();
  }

  /* 번역본 전환 — 읽던 책·장 자리를 그대로 유지합니다 */
  async function activateTranslation(id, opts) {
    opts = opts || {};
    if (id === S.trId && !opts.force) { updateTrUI(); return; }
    // 한 권 이어 읽기에서는 '보이는 장 안에서의 자리'로 옮겨야 그 자리에 그대로 남습니다 (v1.11.8)
    let y = window.scrollY;
    if (S.contActive) {
      const cur = contVisible();
      if (cur) y = Math.max(0, Math.round(foldTopY() - cur.getBoundingClientRect().top));
    }
    const pos = { b: S.bookId, c: S.chap, y: y };
    S.trId = id;
    S.index = null;
    S.books = {};
    trSave({ active: id });
    await loadIndex();
    updateTrUI();
    if (!S.index || !S.index.books || !S.index.books.length) { showWelcome(); return; }
    hideWelcome();
    const meta = bookMeta(pos.b) || S.index.books[0];
    const c = Math.max(1, Math.min(pos.c || 1, meta.nc || 1));
    await go(meta.id, c, { y: pos.y });
    const tab = ($('.tabs button.on') || {}).dataset;
    renderBookGrid(tab && tab.testament === 'nt' ? 'nt' : 'ot');
  }

  /* 파일 → 파싱 → 이름 확인 → 저장 */
  async function pickTxtFile(file) {
    if (!file) return;
    toast('본문을 읽는 중…');
    let parsed = null;
    const t0 = Date.now();
    try {
      const buf = await file.arrayBuffer();
      const text = FLParse.decode(buf);
      await new Promise(r => setTimeout(r, 20));
      parsed = FLParse.parse(text, { name: suggestName(file.name), meta: S.builtinMeta || {} });
    } catch (e) {
      toast('파일을 해석하지 못했습니다');
      return;
    }
    const n = parsed.index.books.length;
    if (n < 20) { toast('성경 TXT 형식이 아닌 것 같습니다 (책 ' + n + '권)'); return; }
    S.pending = { parsed: parsed, file: file, ms: Date.now() - t0 };
    openTrNameSheet(suggestName(file.name), parsed, file);
  }

  function openTrNameSheet(name, parsed, file) {
    const input = $('#trName');
    if (input) input.value = name;
    const info = $('#trInfo');
    if (info) {
      const total = parsed.index.books.reduce((a, b) => a + b.vs, 0);
      info.textContent = (file ? file.name + ' · ' : '') + parsed.index.books.length + '권 ' +
        (parsed.stats.chapters || '') + '장 ' + total.toLocaleString() + '절';
    }
    const ok = $('#trNameOk');
    if (ok) ok.textContent = S.pending && S.pending.renameId ? '이름 바꾸기' : '추가하기';
    const ttl = $('#trNameTitle');
    if (ttl) ttl.textContent = S.pending && S.pending.renameId ? '번역본 이름 바꾸기' : '번역본 추가';
    openSheet('sheet-trname');
    setTimeout(() => { if (input) { input.focus(); input.select(); } }, 260);
  }

  async function saveTranslation(parsed, name) {
    const id = 'tr' + Date.now().toString(36) + Math.floor(Math.random() * 1e4).toString(36);
    const books = parsed.index.books;
    const total = books.reduce((a, b) => a + b.vs, 0);
    const meta = {
      id: id, name: name, at: Date.now(),
      books: books.length, verses: total, chapters: parsed.stats.chapters || 0,
      format: parsed.stats.format || '', index: parsed.index
    };
    let stored = true;
    try {
      await idbSet(ST_TR, id, meta);
      let i = 0;
      for (const bm of books) {
        await idbSet(ST_TRB, id + ':' + bm.id, parsed.books[bm.id]);
        i++;
        if (i % 8 === 0) toast('저장 중… ' + i + '/' + books.length + '권');
      }
    } catch (e) {
      stored = false;
      // 중간에 실패하면 반쯤 저장된 레코드를 지워, 다음 실행에 깨진 번역본이 남지 않게 합니다
      try { await idbDel(ST_TR, id); } catch (e2) {}
      try { await idbDelPrefix(ST_TRB, id + ':'); } catch (e2) {}
    }
    if (!stored) {
      // 저장소가 막혔거나 공간이 부족한 경우 — 이번 실행 동안만 쓸 수 있게
      S.memTr[id] = { meta: meta, books: parsed.books };
    }
    S.trList = S.trList.filter(t => t.id !== id).concat([meta]);
    sortTrList();
    await activateTranslation(id, { force: true });
    toast(stored
      ? name + ' · ' + books.length + '권 ' + total.toLocaleString() + '절을 저장했습니다'
      : name + ' 불러옴 (저장 공간이 없어 이번 실행에만 적용)');
    return stored;
  }

  async function renameTranslation(id, name) {
    const t = S.trList.find(x => x.id === id);
    if (!t || t.builtin) return;
    t.name = name;
    try {
      const rec = await idbGet(ST_TR, id) || {};
      rec.name = name;
      await idbSet(ST_TR, id, rec);
    } catch (e) {}
    updateTrUI();
    toast('이름을 “' + name + '”(으)로 바꿨습니다');
  }

  async function deleteTranslation(id) {
    const t = S.trList.find(x => x.id === id);
    if (!t || t.builtin) return;
    if (!window.confirm('“' + t.name + '” 번역본을 이 기기에서 지울까요?\n(가진 TXT 파일은 그대로 있고, 언제든 다시 불러올 수 있습니다.)')) return;
    const auxBefore = (S.cmpAux || []).slice();
    try { await idbDel(ST_TR, id); } catch (e) {}
    try { await idbDelPrefix(ST_TRB, id + ':'); } catch (e) {}
    delete S.memTr[id];
    S.trList = S.trList.filter(x => x.id !== id);
    trSave({ order: S.trList.map(x => x.id) });   // 지운 번역본은 순서에서도 뺍니다
    if (S.trId === id) {
      const next = S.trList.find(x => x.id === BUILTIN) || S.trList[0];
      if (next) { S.trId = ''; await activateTranslation(next.id, { force: true }); }
      else { S.trId = ''; S.index = null; updateTrUI(); showWelcome(); }
    } else {
      updateTrUI();
      // 비교 칸으로 보고 있던 번역본을 지우면 그 칸만 사라집니다
      if (auxBefore.indexOf(id) >= 0 && S.index && S.index.books && S.index.books.length) {
        go(S.bookId, S.chap, { keepScroll: true });
      }
    }
    toast('번역본을 지웠습니다');
  }

  function bindTrButtons(root) {
    if (!root) return;
    root.addEventListener('click', (e) => {
      const cmp = e.target.closest('[data-cmpadd]');
      if (cmp) { toggleCmp(cmp.dataset.cmpadd); return; }
      const pick = e.target.closest('[data-trpick]');
      if (pick) {
        const id = pick.dataset.trpick;
        closeSheets();
        setTrOpen(false);   // 번역본을 고른 뒤에는 목록을 다시 접습니다
        if (id !== S.trId) activateTranslation(id);
        return;
      }
      const ren = e.target.closest('[data-trren]');
      if (ren) {
        const t = S.trList.find(x => x.id === ren.dataset.trren);
        if (!t) return;
        S.pending = { renameId: t.id };
        openTrNameSheet(t.name, { index: { books: [] }, stats: {} });
        const info = $('#trInfo');
        if (info) info.textContent = '이 기기에 저장된 번역본의 이름만 바꿉니다';
        return;
      }
      const mv = e.target.closest('[data-trmv]');
      if (mv) {
        if (!mv.disabled) moveTranslation(mv.dataset.trmv, +mv.dataset.dir);
        return;
      }
      const del = e.target.closest('[data-trdel]');
      if (del) deleteTranslation(del.dataset.trdel);
    });
  }

  /* 옛 단일 본문(localStorage + IndexedDB 'custom')을 첫 번역본으로 옮깁니다 */
  async function migrateLegacy() {
    let old = null;
    try { old = await idbGet(ST_DOCS, 'custom'); } catch (e) { return; }
    if (!old || !old.index || !old.books) return;
    let fname = '';
    try { fname = (JSON.parse(localStorage.getItem(LS_CUSTOM) || '{}') || {}).name || ''; } catch (e) {}
    const name = suggestName(fname) || '내가 불러온 본문';
    const id = 'tr-old';
    const index = old.index;
    const meta = { id: id, name: name, at: Date.now() - 1, books: (index.books || []).length,
      verses: (index.books || []).reduce((a, b) => a + (b.vs || 0), 0), index: index,
      format: index.stats ? index.stats.format : '' };
    try {
      await idbSet(ST_TR, id, meta);
      for (const bid of Object.keys(old.books)) await idbSet(ST_TRB, id + ':' + bid, old.books[bid]);
      trSave({ active: id });
      await idbDel(ST_DOCS, 'custom');
      localStorage.removeItem(LS_CUSTOM);
    } catch (e) {}
  }

  /* ---------------- 시작 화면 (본문 없이 배포된 경우) ---------------- */
  function showWelcome() {
    document.body.classList.add('no-text');
    S.contActive = false;
    document.body.classList.remove('cont-on');
    const w = $('#welcome');
    if (w) w.hidden = false;
    const ch = $('#chapter');
    if (ch) ch.innerHTML = '';
    const tb = $('#topBook');
    if (tb) tb.textContent = '성경';
    const te = $('#topBookEn');
    if (te) { te.textContent = ''; te.hidden = true; }
    const tc = $('#topChap');
    if (tc) tc.textContent = 'TXT';
    syncTopAria();
  }

  function hideWelcome() {
    document.body.classList.remove('no-text');
    const w = $('#welcome');
    if (w) w.hidden = true;
  }

  /* ---------------- 기타 ---------------- */
  function esc(s) { return FLColor.esc(String(s == null ? '' : s)); }

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('on'), 2600);
  }

  /* ---------------- 앱 설치 ----------------
     설정 메뉴 아래 '앱 설치' 행은 항상 보입니다.
       · beforeinstallprompt 가 준비돼 있으면(안드로이드·PC 크롬/엣지) 바로 네이티브 설치 창을 띄웁니다.
       · 프롬프트가 없거나 사파리처럼 지원하지 않는 환경이면 기기별 설치 순서를 시트로 안내합니다.
       · 이미 앱(standalone)으로 열려 있으면 '설치됨'으로 표시합니다. */
  function isStandalone() {
    try {
      if (window.navigator.standalone === true) return true;      // iOS 홈 화면 앱
      const q = (m) => window.matchMedia && window.matchMedia('(display-mode: ' + m + ')').matches;
      if (q('standalone') || q('fullscreen') || q('minimal-ui') || q('window-controls-overlay')) return true;
    } catch (e) {}
    return false;
  }

  function installHint() {
    const ua = navigator.userAgent || '';
    const touchMac = /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
    const iOS = /iPad|iPhone|iPod/.test(ua) || touchMac;
    const android = /Android/.test(ua);
    const samsung = /SamsungBrowser/.test(ua);
    const firefox = /Firefox\//.test(ua) || /FxiOS\//.test(ua);

    if (location.protocol === 'file:') {
      return {
        sub: 'PC 파일',
        lead: '지금은 PC용 HTML 파일로 열려 있어 설치가 필요하지 않습니다. 이 파일을 원하는 폴더에 두고 더블클릭하면 언제든 바로 열립니다.',
        steps: [
          '이 HTML 파일을 바탕화면이나 원하는 폴더로 옮깁니다.',
          '파일을 더블클릭하면 브라우저에서 앱처럼 바로 열립니다.'
        ],
        note: '휴대폰에서 앱처럼 쓰려면 https://talkang.github.io/freshlook-bible/ 를 열어 홈 화면에 추가하세요.'
      };
    }
    if (iOS) {
      return {
        sub: 'iPhone · iPad',
        lead: '사파리에서 홈 화면에 추가하면 앱처럼 열 수 있습니다.',
        steps: [
          '화면 아래(또는 위)의 공유 버튼(□에 ↑)을 누릅니다.',
          "목록을 내려 '홈 화면에 추가'를 고릅니다.",
          "오른쪽 위 '추가'를 누릅니다."
        ],
        note: '크롬 등 다른 앱에서 열었다면 사파리로 열어야 홈 화면에 추가할 수 있습니다.'
      };
    }
    if (samsung) {
      return {
        sub: '삼성 인터넷',
        lead: '삼성 인터넷 메뉴에서 홈 화면에 추가하면 앱처럼 열 수 있습니다.',
        steps: [
          '오른쪽 아래 ≡ 메뉴를 누릅니다.',
          "'홈 화면에 추가'를 고릅니다.",
          "'추가'를 누릅니다."
        ],
        note: '메뉴에 항목이 없으면 페이지를 새로 고친 뒤 다시 해 보세요.'
      };
    }
    if (android) {
      return {
        sub: 'Android',
        lead: '크롬 메뉴에서 홈 화면에 추가하면 앱처럼 열 수 있습니다.',
        steps: [
          '오른쪽 위 메뉴 버튼(점 세 개)을 누릅니다.',
          "'앱 설치' 또는 '홈 화면에 추가'를 고릅니다.",
          "'설치'를 누르면 홈 화면에 레마 바이블 아이콘이 생깁니다."
        ],
        note: '메뉴에 항목이 없으면 페이지를 아래로 당겨 새로 고친 뒤 다시 해 보세요.'
      };
    }
    if (firefox) {
      return {
        sub: 'Firefox',
        lead: '이 브라우저는 앱 설치를 지원하지 않습니다. 크롬이나 엣지에서 열면 앱처럼 설치할 수 있습니다.',
        steps: [
          '크롬이나 엣지에서 https://talkang.github.io/freshlook-bible/ 를 엽니다.',
          '주소창 오른쪽의 설치 아이콘 또는 메뉴(점 세 개) → 앱 설치를 누릅니다.'
        ],
        note: '파이어폭스에서도 그대로 읽을 수는 있습니다.'
      };
    }
    return {
      sub: 'PC 브라우저',
      lead: '크롬·엣지에서 주소창의 설치 아이콘으로 앱처럼 설치할 수 있습니다.',
      steps: [
        '주소창 오른쪽의 설치 아이콘(모니터에 ↓)을 누릅니다. 아이콘이 없으면 오른쪽 위 메뉴(점 세 개)를 엽니다.',
        "'레마 바이블 설치'를 고릅니다.",
        "'설치'를 누르면 별도 창으로 열립니다."
      ],
      note: '설치 아이콘이 보이지 않으면 이 주소를 크롬이나 엣지에서 열어 보세요.'
    };
  }

  function refreshInstallUI() {
    const row = $('#row-install');
    if (!row) return;
    row.style.display = 'flex';                 // 브라우저가 프롬프트를 주지 않아도 항상 보입니다
    const installed = isStandalone();
    const btn = $('#btn-install');
    if (btn) {
      btn.textContent = installed ? '설치됨' : '설치';
      btn.setAttribute('aria-disabled', installed ? 'true' : 'false');
    }
    const hint = $('#installHint');
    if (hint) hint.textContent = installed
      ? '이미 앱으로 설치되어 실행 중입니다'
      : '오프라인에서도 성경을 열 수 있습니다';
    row.classList.toggle('installed', installed);
  }

  function openInstallGuide() {
    const h = installHint();
    const sub = $('#installSub');
    if (sub) sub.textContent = h.sub;
    const lead = $('#installLead');
    if (lead) lead.textContent = h.lead;
    const steps = $('#installSteps');
    if (steps) steps.innerHTML = h.steps.map(s => '<li>' + esc(s) + '</li>').join('');
    const note = $('#installNote');
    if (note) {
      note.textContent = h.note || '';
      note.style.display = h.note ? '' : 'none';
    }
    openSheet('sheet-install');
  }

  async function doInstall() {
    if (isStandalone()) { toast('이미 앱으로 설치되어 실행 중입니다'); return; }
    if (S.installEvent) {
      try {
        S.installEvent.prompt();
        const choice = await S.installEvent.userChoice;
        S.installEvent = null;
        toast(choice && choice.outcome === 'accepted'
          ? '앱을 설치하는 중입니다'
          : '설치를 취소했습니다 · 설정에서 다시 설치할 수 있습니다');
      } catch (e) {
        S.installEvent = null;
        openInstallGuide();
      }
      refreshInstallUI();
      return;
    }
    openInstallGuide();
  }

  function tickProgress() {
    const h = document.documentElement.scrollHeight - window.innerHeight;
    const p = h > 0 ? Math.min(1, window.scrollY / h) : 0;
    $('#progressbar').style.width = (p * 100).toFixed(1) + '%';
  }

  /* ---------------- 초기화 ---------------- */
  async function init() {
    loadSettings();
    applyOptions();
    applyTheme(readTheme(), false);
    renderLegend();
    mountSheetBacks();          // 모든 시트 위쪽 「‹ 뒤로」 (v1.11.26)
    if (window.FLStrong) {
      FLStrong.ready().then(updateStrongRow).catch(() => {});
    }

    // 내장 본문이 서버에 있는지 확인하고, 옛 단일 본문이 있으면 번역본으로 옮깁니다
    await loadBuiltinMeta();
    S.hasBuiltin = !!S.builtinMeta;
    try { await migrateLegacy(); } catch (e) {}
    await loadTrList();

    // 마지막에 읽던 번역본
    let active = '';
    try { active = (JSON.parse(localStorage.getItem(LS_TR) || 'null') || {}).active || ''; } catch (e) {}
    if (!S.trList.some(t => t.id === active)) {
      active = S.trList.length ? S.trList[0].id : '';
    }
    S.trId = active;
    S.books = {};
    bindDict();         // 탈님 전용 사전 (관리자 모드 · localStorage)
    loadCmp();          // 지난번에 비교하던 칸이 있으면 이어서
    await loadIndex();
    updateTrUI();
    renderSearchScope();        // 검색 범위 버튼 (v1.12.4)

    let pos = null;
    try { pos = JSON.parse(localStorage.getItem(LS_POS) || 'null'); } catch (e) {}
    if (S.index && S.index.books && S.index.books.length) {
      const first = S.index.books[0];
      const bid = pos && bookMeta(pos.b) ? pos.b : first.id;
      const c = pos && pos.c ? pos.c : 1;
      await go(bid, Math.max(1, Math.min(c, (bookMeta(bid) || first).nc || 1)), { y: pos ? pos.y : 0 });
      renderBookGrid('ot');
    } else {
      showWelcome();
    }
    /* v1.12.23 — 레마 노트와 같은 첫 화면: 최소 1.6초 머문 뒤 부드럽게 걷습니다.
       웹폰트가 준비되면(또는 1.6초가 지나면) 걷되, 스플래시가 뜬 뒤 1.6초가 차기 전에는
       걷지 않습니다. 화면을 한 번 누르면 아래의 hideSplash 가 곧바로 닫습니다. */
    try {
      await Promise.race([
        (document.fonts && document.fonts.ready) || Promise.resolve(),
        new Promise(r => setTimeout(r, SPLASH_MIN_MS)),
      ]);
    } catch (e) {}
    const splashLeft = SPLASH_MIN_MS - (Date.now() - splashStarted);
    if (splashLeft > 0) await new Promise(r => setTimeout(r, splashLeft));
    hideSplash();

    qfBind();          // 성경 찾기 — 초성·숫자 빠른 찾기 (v1.11.32)

    // 이벤트
    $('#btn-menu2').onclick = () => {
      hideTorahPanel();
      qfHardReset();                 // 빠른 찾기는 늘 깨끗한 상태로 (v1.11.32)
      openSheet('sheet-menu');
    };
    $('#veil').onclick = closeSheets;
    /* 토라포션 · 부록 — 한 번 누르면 열리고 다시 누르면 접힙니다 */
    $('#menu-torah').onclick = () => {
      const on = $('#menu-torah').classList.contains('on');
      qfHardReset();
      if (on) { hideTorahPanel(); return; }
      showTorahPanel();
    };
    $('#menu-appendix').onclick = () => {
      const on = $('#menu-appendix').classList.contains('on');
      qfHardReset();
      if (on) { hideTorahPanel(); return; }
      showAppendixPanel();
    };
    /* 상단 책 제목 → 책·장·절 3단 / 장 번호 → 장·절 2단 (v1.11.37) */
    $('#btn-book').onclick = openBookSheet;
    $('#btn-chap').onclick = openChapSheet;
    const bookClose = $('#book-close'), chapClose = $('#chap-close');
    if (bookClose) bookClose.onclick = () => closeSheets();
    if (chapClose) chapClose.onclick = () => closeSheets();
    const ovBtn = $('#book-overview');
    if (ovBtn) ovBtn.onclick = () => openOverview();
    $('#btn-prev').onclick = () => nextChapter(-1);
    $('#btn-next').onclick = () => nextChapter(1);
    $('#btn-search').onclick = () => {
      openSheet('sheet-search'); syncSearchClear(); renderSearchScope();
      setTimeout(() => $('#searchInput').focus(), 300);
    };
    $('#btn-legend').onclick = () => openSheet('sheet-legend');
    $('#btn-settings').onclick = () => openSheet('sheet-settings');
    const sClose = $('#settings-close');
    if (sClose) sClose.onclick = () => closeSheets();
    $('#btn-theme').onclick = toggleTheme;
    $$('#seg-theme button').forEach(b => b.onclick = () => applyTheme(b.dataset.v, true));
    $('#btn-mode').onclick = () => {
      const order = ['all', 'essential', 'plain'];
      S.opts.mode = order[(order.indexOf(S.opts.mode) + 1) % 3];
      saveSettings(); applyOptions(); go(S.bookId, S.chap, { keepScroll: true });
      toast({ all: '전체 색상', essential: '핵심 색상 (하나님·예수·성령·화자)', plain: '기본 흑백' }[S.opts.mode]);
    };

    // 설정
    $$('#seg-mode button').forEach(b => b.onclick = () => {
      S.opts.mode = b.dataset.v; saveSettings(); applyOptions();
      go(S.bookId, S.chap, { keepScroll: true });
    });
    $$('#seg-lh button').forEach(b => b.onclick = () => { S.opts.lh = parseFloat(b.dataset.v); saveSettings(); applyOptions(); });
    $$('#seg-fn button').forEach(b => b.onclick = () => { S.opts.fn = +b.dataset.v; saveSettings(); applyOptions(); });
    $$('#seg-xref button').forEach(b => b.onclick = () => {
      S.opts.xref = +b.dataset.v; saveSettings(); applyOptions();
      go(S.bookId, S.chap, { keepScroll: true });
    });
    $$('#seg-tp button').forEach(b => b.onclick = () => {
      S.opts.tp = +b.dataset.v; saveSettings(); applyOptions();
      if (S.book) go(S.bookId, S.chap, { keepScroll: true });
    });
    /* 왕 정보 각주 — 배지는 그려 둔 채 CSS 로 보이거나 숨깁니다(다시 그리지 않습니다) */
    $$('#seg-kb button').forEach(b => b.onclick = () => {
      S.opts.kings = +b.dataset.v; saveSettings(); applyOptions();
      toast(S.opts.kings === 0 ? '왕 정보 각주를 숨겼습니다'
        : '왕 이름 뒤에 작은 ‘왕’ 배지를 붙입니다 — 누르면 그 왕의 정보가 열립니다');
    });
    // 읽기 방식 — 한 권 이어 읽기 / 한 장씩 보기 (v1.11.8)
    $$('#seg-cont button').forEach(b => b.onclick = () => {
      const on = b.dataset.v !== '0';
      if ((+S.opts.cont !== 0) === on) return;         // 이미 그 방식입니다
      const cur = S.contActive ? contVisible() : null;
      const y = cur ? Math.max(0, Math.round(foldTopY() - cur.getBoundingClientRect().top)) : window.scrollY;
      S.opts.cont = on ? 1 : 0;
      saveSettings(); applyOptions();
      go(S.bookId, S.chap, { y: y });
      if (on && cmpActive()) toast('이어 읽기 — 비교 칸은 같은 장을 맞춰 보여 줍니다');
      else toast(on ? '한 권 이어 읽기 — 아래로 내리면 다음 장이 이어집니다' : '한 장씩 보기');
    });
    $$('#seg-strong button').forEach(b => b.onclick = () => {
      S.opts.strong = b.dataset.v; saveSettings(); applyOptions();
      toast({ dot: '원어가 있는 낱말에 은은한 점선을 그립니다 — 누르면 원어 카드',
        code: '낱말 뒤에 작은 원어 코드(H7225)를 답니다',
        hide: '표시 없이 깨끗한 본문 — 낱말을 누르면 원어 카드' }[b.dataset.v]);
      if (S.book) go(S.bookId, S.chap, { keepScroll: true });
    });
    if ($('#btn-strong-load')) $('#btn-strong-load').onclick = () => {
      if (window.FLStrong) FLStrong.pickPack(strongLoadToast);
    };
    if ($('#btn-strong-del')) $('#btn-strong-del').onclick = async () => {
      if (!window.confirm('관주·원어팩 자료를 이 기기에서 지울까요?\n(설정에서 언제든 다시 불러올 수 있습니다.)')) return;
      await FLStrong.clearPack();
      updateStrongRow();
      toast('관주·원어 자료를 지웠습니다');
    };
    $('#fs-up').onclick = () => { S.opts.fs = Math.min(26, S.opts.fs + 1); saveSettings(); applyOptions(); };
    $('#fs-down').onclick = () => { S.opts.fs = Math.max(13, S.opts.fs - 1); saveSettings(); applyOptions(); };

    // 한글 글꼴 · 인명·지명 강조 · 소제목 고딕 · 글자 굵기
    $$('#fontcards .fcard').forEach(b => b.onclick = () => {
      S.opts.font = b.dataset.v;
      saveSettings(); applyOptions();
      toast(FONTS[fontKind()].label + ' 글꼴');
    });
    if ($('#sw-nameemph')) $('#sw-nameemph').onclick = () => {
      S.opts.nameemph = S.opts.nameemph === 0 ? 1 : 0;
      saveSettings(); applyOptions();
    };
    if ($('#sw-headfont')) $('#sw-headfont').onclick = () => {
      S.opts.headfont = S.opts.headfont === 0 ? 1 : 0;
      saveSettings(); applyOptions();
    };
    /* 삼위 호칭 글꼴 — 고딕(기본) / 명조 (v1.11.21) */
    $$('#seg-divine button').forEach(b => b.onclick = () => {
      setDivineKind(b.dataset.v);
      toast(b.dataset.v === 'serif' ? '하나님·예수님·성령님 호칭 — 명조' : '하나님·예수님·성령님 호칭 — 고딕');
    });
    $$('#seg-fw button').forEach(b => b.onclick = () => {
      S.opts.fw = b.dataset.v; saveSettings(); applyOptions();
    });

    // 각주 클릭
    $('#chapter').addEventListener('click', (e) => {
      const chip = e.target.closest('.fn');
      if (chip) {
        const col = chip.closest('.cmp-col');
        openFootnotes(Number(chip.dataset.fn), col ? col.dataset.cmpTr : S.trId);
      }
    });

    // 구약 연결 배지·절 · 구약 구절 이동 (본문·시트 어디서든)
    document.addEventListener('click', (e) => {
      // 화면 분할 비교 — 1단으로 돌아가기 · 칸 닫기
      const cmpOne = e.target.closest('[data-cmp-one]');
      if (cmpOne) { e.preventDefault(); exitCompare(); return; }
      const cmpX = e.target.closest('[data-cmp-x]');
      if (cmpX) { e.preventDefault(); removeCmpCol(Number(cmpX.dataset.cmpX)); return; }
      const nb = e.target.closest('.nb, .xn');
      if (nb) {
        e.preventDefault();
        const col = nb.closest('.cmp-col');
        openNotes(Number(nb.dataset.note) || 0, nb.dataset.ni == null ? -1 : Number(nb.dataset.ni),
          col ? col.dataset.cmpTr : S.trId);
        return;
      }
      const ws = e.target.closest('.wst[data-strong]');
      if (ws) {
        e.preventDefault();
        openWordCard(ws.dataset.strong, (ws.textContent || '').trim(), +ws.dataset.v || 0);
        return;
      }
      const tp = e.target.closest('[data-tp]');
      if (tp) { openTorahSheet(Number(tp.dataset.tp)); return; }
      const jump = e.target.closest('[data-jump]');
      if (jump) {
        const p = String(jump.dataset.jump).split('|');
        closeSheetsThen(() => go(p[0], +p[1], { verse: +p[2] }));
        return;
      }
      const xr = e.target.closest('[data-xr]');
      if (xr) {
        const xcol = xr.closest('.cmp-col');
        openXref(xr.dataset.xr, xcol ? xcol.dataset.cmpTr : S.trId);
        return;
      }
      const kb = e.target.closest('.kb');
      if (kb) { e.preventDefault(); openKing(kb); return; }
      const ref = e.target.closest('.xr-ref');
      if (ref) {
        const p = String(ref.dataset.ot).split('|');
        closeSheetsThen(() => go(p[0], +p[1], { verse: +String(p[2]).split('-')[0] }));
        return;
      }
      const vn = e.target.closest('#chapter sup.vn, #chapter .po .gutter');
      if (vn && !e.target.closest('.xr')) {
        const n = Number(vn.dataset.v || (vn.textContent || '').trim().split(/\s/)[0]);
        if (!n) return;
        const col = vn.closest('.cmp-col');
        if (!col) { openVerseSheet(n); return; }
        // 비교 중 — 한 번 누르면 칸을 맞추고, 같은 칸의 같은 절을 다시 누르면 관주·원어
        const tid = col.dataset.cmpTr;
        const now = Date.now();
        const again = S.cmpTap && S.cmpTap.n === n && S.cmpTap.tr === tid && (now - S.cmpTap.t) < 700;
        if (again) {
          S.cmpTap = null;
          openVerseSheet(n, tid);
        } else {
          S.cmpTap = { n: n, tr: tid, t: now };
          alignCmp(n, col);
        }
      }
    });

    // 비교 칸의 번역본 고르기
    document.addEventListener('change', (e) => {
      const sel = e.target.closest('.cmp-sel[data-cmp-sel]');
      if (sel) setCmpCol(Number(sel.dataset.cmpSel), sel.value);
    });

    // 검색 — 단어 1~3 · 모두 포함(AND) / 하나라도(OR)
    SEARCH_FIELDS.map(id => document.getElementById(id)).filter(Boolean).forEach(el => {
      el.addEventListener('input', syncSearchClear);
      el.addEventListener('keydown', e => {
        if (e.key === 'Enter') { e.preventDefault(); el.blur(); runSearch(); }
        else if (e.key === 'Escape') { el.value = ''; syncSearchClear(); }
      });
    });
    $$('#seg-andor button').forEach(b => b.onclick = () => {
      searchMode = b.dataset.v === 'or' ? 'or' : 'and';
      $$('#seg-andor button').forEach(x => x.classList.toggle('on', x === b));
      if (searchTerms().length) runSearch();      // 조건을 바꾸면 바로 다시 찾습니다
    });
    /* v1.12.4 — 검색 범위 단계 탭(전체·대분류·중분류·소분류) */
    $$('#seg-scope button').forEach(b => b.onclick = () => setScopeLevel(b.dataset.lv));
    renderSearchScope();
    $('#searchGo').onclick = () => runSearch();
    $$('.searchbox .sclr').forEach(b => b.onclick = () => {
      const el = document.getElementById(b.dataset.clr);
      if (el) { el.value = ''; el.focus(); }
      syncSearchClear();
    });

    // 파일 불러오기 (번역본 추가)
    const fileInput = $('#file-input');
    const openFile = () => fileInput.click();
    if ($('#btn-import')) $('#btn-import').onclick = openFile;
    if ($('#btn-add-tr')) $('#btn-add-tr').onclick = openFile;
    if ($('#trHead')) $('#trHead').onclick = () => setTrOpen(!$('#trSection').classList.contains('open'));
    if ($('#btn-import-main')) $('#btn-import-main').onclick = openFile;
    fileInput.onchange = (e) => {
      const f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) pickTxtFile(f);
    };

    // 번역본 이름 시트
    const nameOk = $('#trNameOk');
    if (nameOk) nameOk.onclick = async () => {
      const input = $('#trName');
      const name = (input ? input.value : '').trim() || '내 성경';
      const p = S.pending;
      S.pending = null;
      closeSheets();
      if (!p) return;
      if (p.renameId) await renameTranslation(p.renameId, name);
      else await saveTranslation(p.parsed, name);
    };
    if ($('#trName')) $('#trName').addEventListener('keydown', e => {
      if (e.key === 'Enter') { e.preventDefault(); if ($('#trNameOk')) $('#trNameOk').click(); }
    });
    if ($('#trNameCancel')) $('#trNameCancel').onclick = () => { S.pending = null; closeSheets(); };

    // 빠른 전환 칩 · 번역본 관리
    if ($('#btn-tr')) $('#btn-tr').onclick = () => { updateCmpUI(); renderTrList(); openSheet('sheet-version'); };
    if ($('#cmpOne')) $('#cmpOne').onclick = () => { closeSheets(); exitCompare(); };
    if ($('#btn-tr-manage')) $('#btn-tr-manage').onclick = () => {
      openSheet('sheet-settings');        // 번역본 시트 위에 설정을 엽니다 — 「‹ 뒤로」로 번역본으로 돌아옵니다
      setTrOpen(true);   // 번역본 관리를 누르고 들어왔으면 바로 목록을 펼쳐 둡니다
      syncPrintSection();
      const sec = $('#trSection');
      if (sec) setTimeout(() => sec.scrollIntoView({ block: 'start' }), 130);
    };
    bindTrButtons($('#trList'));
    bindTrButtons($('#trQuick'));
    bindTrDrag($('#trList'));

    // 출력 / PDF (여백성경 조판)
    if ($('#printHead')) $('#printHead').onclick = () => {
      setPrintOpen(!$('#printSection').classList.contains('open'));
      syncPrintSection();
    };
    if ($('#pfs-down')) $('#pfs-down').onclick = () => {
      const c = printCfgNow();
      printSetCfg({ size: Math.max(7.5, Math.round((printSizeNow(c) - 0.2) * 10) / 10) });
    };
    if ($('#pfs-up')) $('#pfs-up').onclick = () => {
      const c = printCfgNow();
      printSetCfg({ size: Math.min(13, Math.round((printSizeNow(c) + 0.2) * 10) / 10) });
    };
    $$('#seg-pweight button').forEach(b => b.onclick = () => {
      printSetCfg({ weight: Number(b.dataset.v) });
    });
    $$('#seg-pink button').forEach(b => b.onclick = () => {
      printSetCfg({ ink: b.dataset.v });
    });
    $('#btn-print').onclick = () => {
      /* 출력 화면을 닫으면 읽기 설정으로 돌아옵니다 (v1.11.26) */
      const from = (sheetCurId() === 'sheet-settings')
        ? { top: sheetTopOf('sheet-settings') } : null;
      closeSheets();
      if (!window.FLPrint) { toast('출력 기능을 불러오지 못했습니다'); return; }
      window.FLPrint.open({
        index: S.index, getBook: getBook, bookId: S.bookId, chap: S.chap, font: fontKind(),
        chronology: S.chron,
        onClose: from ? () => {
          openSheet('sheet-settings');
          const el = document.getElementById('sheet-settings');
          if (el) el.scrollTop = from.top || 0;
        } : null
      });
    };

    // 스크롤 진행률 / 위치 저장
    let saveTimer;
    window.addEventListener('scroll', () => {
      tickProgress();
      clearTimeout(saveTimer);
      saveTimer = setTimeout(savePos, 400);
      foldOnScroll();   // 화면 위에 읽던 절을 기억해 둡니다 (접힘·펼침 보정용)
      contOnScroll();   // 한 권 이어 읽기 — 보이는 장과 다음 장 붙이기 (v1.11.8)
    }, { passive: true });
    window.addEventListener('resize', foldOnResize, { passive: true });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', foldOnResize, { passive: true });

    /* ---------- 본문 두 손가락 핀치 — 화면 확대 없이 글자 크기만 (v1.10.18) ----------
       · 벌리면 커지고, 오므리면 설정에 지정한 기본 크기까지만 돌아옵니다 (그 아래로는 내려가지 않음)
       · #reader 의 touch-action:pan-y 가 브라우저 기본 핀치 줌을 막고, CSS --fs / --fs-base 만 바꿉니다
       · 읽는 동안에는 핀치한 크기를 유지하고, 앱을 새로 열거나 설정에서 크기를 바꾸면 기본으로 돌아갑니다 */
    let pinchDist0 = 0, pinchFs0 = 0, pinchBadgeTimer = 0;
    const pinchBadge = document.createElement('div');
    pinchBadge.className = 'fs-badge';
    pinchBadge.setAttribute('aria-live', 'polite');
    document.body.appendChild(pinchBadge);
    function pinchCur() { return rawFsNow(); }
    function pinchBadgeShow(px, autoHide) {
      const base = effectiveFs(S.opts.fs);   // 지금 화면에서 보이는 기본 크기
      pinchBadge.textContent = px > base + 0.01 ? '글자 ' + px + 'px' : '기본 ' + base + 'px';
      pinchBadge.classList.add('show');
      clearTimeout(pinchBadgeTimer);
      if (autoHide) pinchBadgeTimer = setTimeout(() => pinchBadge.classList.remove('show'), 900);
    }
    function pinchApply(px) {
      S.pinchFs = px;          // 기기 기본 크기(접은 화면 기준)로 기억합니다
      return applyEffectiveFs();   // 화면에는 그 폭에 맞는 크기로 그립니다
    }
    function pinchStart(t) {
      pinchDist0 = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY) || 1;
      pinchFs0 = pinchCur();
      pinchBadgeShow(effectiveFs(pinchFs0), false);
    }
    function pinchMove(t) {
      if (!pinchDist0) return;
      const d = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
      const base = S.opts.fs;
      const next = Math.min(pinchMaxRaw(), Math.max(base, Math.round(pinchFs0 * (d / pinchDist0) * 2) / 2));
      const shown = next !== S.pinchFs ? pinchApply(next) : effectiveFs(S.pinchFs);
      pinchBadgeShow(shown, false);
    }
    function pinchFinish() {
      pinchDist0 = 0;
      pinchBadgeShow(effectiveFs(pinchCur()), true);
      fitCmpBody();   // 글자가 커져도 비교 칸 높이를 화면에 맞춥니다
    }

    // 좌우 스와이프(한 손가락) · 두 손가락 핀치
    let tx = 0, ty = 0;
    let wasPinch = false;   // 핀치가 한 번이라도 시작되면 손을 뗄 때 장 이동을 막습니다
    $('#reader').addEventListener('touchstart', e => {
      if (e.touches.length === 2) { wasPinch = true; pinchStart(e.touches); return; }
      if (wasPinch) return;
      tx = e.touches[0].clientX; ty = e.touches[0].clientY;
    }, { passive: true });
    $('#reader').addEventListener('touchmove', e => {
      if (!wasPinch || e.touches.length !== 2) return;
      e.preventDefault();          // 브라우저 기본 핀치 줌(화면 확대) 차단
      pinchMove(e.touches);
    }, { passive: false });
    const pinchEnd = e => {
      if (!wasPinch) return;
      if (e.touches && e.touches.length > 0) return;   // 아직 손가락이 남아 있으면 기다립니다
      wasPinch = false;
      pinchFinish();
    };
    $('#reader').addEventListener('touchend', e => {
      if (wasPinch) { pinchEnd(e); return; }           // 핀치였다면 장이 넘어가지 않습니다
      const dx = e.changedTouches[0].clientX - tx;
      const dy = e.changedTouches[0].clientY - ty;
      if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.6) nextChapter(dx < 0 ? 1 : -1);
    }, { passive: true });
    $('#reader').addEventListener('touchcancel', pinchEnd, { passive: true });

    /* v1.11.40 — 앱 첫 화면에도 기록을 한 칸 세워 둡니다. 시트·부록을 모두 닫은 뒤
       뒤로가기 한 번에 앱이 끝나지 않고 앱 안으로 한 번 돌아옵니다. */
    try { history.pushState({ fl: 'app' }, ''); } catch (e) {}
    // 뒤로 가기 → 시트 한 단계 (되돌아갈 곳이 없으면 시트를 닫고 본문으로)
    window.addEventListener('popstate', () => {
      /* v1.12.6 — 기억값(sheetOpen)이 아니라 «화면»도 함께 봅니다. 기억값이 어긋났을 때
         시트가 떠 있는데도 그냥 지나가며 앱이 닫히던 자리를 막습니다. */
      if (!sheetOpen && !document.querySelector('.sheet.on')) return;
      if (overlayOn()) return;                 // 부록·출력 화면이 위에 떠 있으면 그 화면이 맡습니다
      if (sheetStepBack()) {
        try { history.pushState({ fl: 'sheet' }, ''); } catch (e) {}   // 시트가 남아 있으니 자리를 다시 세워 둡니다
        return;
      }
      closeSheets(true);
    });
    /* v1.12.6 — 크롬의 History Manipulation Intervention 은 «사용자 제스처 없이» 부른
       pushState 를 무시합니다. 첫 터치·클릭·키 입력 때 기록이 비어 있으면 {fl:'app'} 칸을
       한 번 세워 두어, 그 뒤 시트를 열고 닫을 때 기록이 어긋나지 않게 합니다. */
    let histPrimed = false;
    const primeHistory = () => {
      if (histPrimed) return;
      histPrimed = true;
      try {
        if (!history.state || !history.state.fl) history.pushState({ fl: 'app' }, '');
      } catch (e) {}
    };
    window.addEventListener('pointerdown', primeHistory, { capture: true, passive: true });
    window.addEventListener('touchstart', primeHistory, { capture: true, passive: true });
    window.addEventListener('click', primeHistory, { capture: true });
    window.addEventListener('keydown', primeHistory, { capture: true });

    // 키보드
    window.addEventListener('keydown', e => {
      if (e.target.matches('input,textarea')) return;
      if (e.key === 'ArrowRight') nextChapter(1);
      if (e.key === 'ArrowLeft') nextChapter(-1);
      if (e.key === 'Escape' && !overlayOn()) sheetBack();
    });

    // 앱 설치 (설정 메뉴 아래 행 — 항상 보임)
    refreshInstallUI();
    if ($('#btn-install')) $('#btn-install').onclick = doInstall;
    if ($('#btn-install-close')) $('#btn-install-close').onclick = closeSheets;

    // 최신 버전으로 새로고침 (설정 시트) — 이전 캐시에 갇혔을 때 한 번에 벗어납니다
    if ($('#btn-refresh')) $('#btn-refresh').onclick = hardRefresh;

    // 서비스 워커
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }
    tickProgress();
  }

  /* 이전 캐시에 갇혔을 때: 캐시를 지우고 서비스 워커 업데이트를 확인한 뒤 새로 엽니다.
     인터넷이 없으면 지우지 않고 안내만 합니다(오프라인 상태에서 캐시를 날리면 앱이 안 열립니다). */
  async function hardRefresh() {
    const btn = $('#btn-refresh');
    if (!navigator.onLine) {
      toast('인터넷에 연결된 뒤 다시 눌러 주세요');
      return;
    }
    if (btn) { btn.disabled = true; btn.textContent = '받는 중…'; }
    toast('최신 버전을 받는 중…');
    try {
      if (window.caches) {
        const keys = await caches.keys();
        await Promise.all(keys.map(k => caches.delete(k)));
      }
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.getRegistration();
        if (reg && reg.update) { try { await reg.update(); } catch (e) {} }
      }
    } catch (e) {}
    setTimeout(() => location.reload(), 300);
  }

  /* beforeinstallprompt 는 페이지가 뜬 직후 한 번만 옵니다.
     init(DOMContentLoaded) 안에서 걸면 놓칠 수 있어 스크립트가 읽히는 즉시 걸어 둡니다. */
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    S.installEvent = e;
    refreshInstallUI();
  });
  window.addEventListener('appinstalled', () => {
    S.installEvent = null;
    refreshInstallUI();
    toast('레마 바이블을 설치했습니다');
  });

  window.FLApp = {
    go, S, openSheet, closeSheets, toast, applyTheme, readTheme, openXref, openVerseSheet, openKing,
    /* 접힘·펼침 보정 상태 — 검증용으로 현재 기억한 앵커를 읽을 수 있게 열어 둡니다 */
    fold: {
      remember: foldRemember,
      restore: foldRestore,
      state: () => ({
        width: window.innerWidth, height: window.innerHeight,
        scrollY: Math.round(window.scrollY), scrollX: Math.round(window.scrollX),
        top: foldTopY(),
        win: FOLD.win ? { v: (FOLD.win.el.textContent || '').trim(), off: FOLD.win.off } : null,
        cols: FOLD.cols.map(a => ({ v: (a.el.textContent || '').trim(), off: a.off }))
      })
    },
    install: { isStandalone, hint: installHint, refresh: refreshInstallUI, run: doInstall, guide: openInstallGuide },
    /* 한 권 이어 읽기 — 검증용 (지금 올라와 있는 장 목록·보이는 장·한 장 더 붙이기) */
    cont: {
      on: contOn,
      active: () => !!S.contActive,
      win: () => CONT.win.slice(),
      visible: () => {
        const s = contVisible();
        return s ? { bk: s.dataset.bk, ch: +s.dataset.ch } : null;
      },
      more: (dir) => contAuto(dir > 0 ? 1 : -1),
      step: contStep,
      vol: volBooks,
      neighbor: contNeighbor
    },
    /* 화면 폭에 따른 글자 크기 보정 — 검증용 (펼친 화면이면 기본의 85%) */
    fs: {
      apply: applyEffectiveFs,
      effective: effectiveFs,
      raw: rawFsNow,
      wide: isWideFs,
      max: () => pinchMaxRaw()
    },
    /* 성경 찾기 빠른 찾기 — 검증용 (v1.11.32) */
    qf: {
      parse: qfParse,
      match: qfMatch,
      update: qfUpdate,
      jump: qfJump,
      reset: qfHardReset,
      input: qfInputNow,
      setInput: (v) => { qfSetInput(v); qfUpdate(); },
      key: (k) => (/^[0-9]$/.test(k) ? qfKeyDigit(k) : (k === ':' ? qfKeyColon() : (k === '⌫' ? qfKeyDel() : qfKeyText(k)))),
      pad: () => ({ type: qfPad, auto: qfPadAuto, open: !$('#qfKeys') ? false : !$('#qfKeys').hidden }),
      /* v1.11.33 —「최근 본 장」 알약 단추는 없앴습니다(탈님 요청) */
      chips: () => []
    },
    /* 검색 범위 — 검증용 (v1.12.4) */
    search: {
      scope: () => currentScope(),
      label: () => scopeLabelNow(),
      ids: () => scopeBookIds(),
      setLevel: setScopeLevel,
      setTest: (t) => { searchScope.test = t === 'nt' ? 'nt' : 'ot'; searchScope.lv = 'test'; afterScopePick(); },
      setGroup: (k) => { searchScope.grp = k; searchScope.lv = 'group'; afterScopePick(); },
      setBook: (id) => { searchScope.book = id; searchScope.lv = 'book'; afterScopePick(); },
      run: runSearch
    }
  };

  /* 처음 화면(스플래시) — 레마 노트와 같습니다 (v1.12.23): 최소 1.6초 머문 뒤 부드럽게 걷고,
     화면을 한 번 누르면 바로 닫습니다. 스플래시는 스크립트보다 위에 있어 여기서 바로 잡습니다. */
  const SPLASH_MIN_MS = 1600;
  const splashStarted = Date.now();
  const splashEl = $('#splash');
  const hideSplash = () => {
    if (splashEl && !splashEl.classList.contains('off')) splashEl.classList.add('off');
  };
  if (splashEl) splashEl.addEventListener('click', hideSplash);

  document.addEventListener('DOMContentLoaded', init);
})();
