/* =========================================================
   genealogy.js — 족보 구간 조판 (v1.11.5)

   성경의 족보·명단 35개 구간을 세대/가문/지파 단위로 끊어 한 줄씩 놓고,
   은은한 교차 배경(얼룩말 줄무늬)으로 묶습니다. 표준새번역뿐 아니라
   사용자가 불러온 모든 번역본에 책·장·절 번호로 똑같이 적용됩니다.

   구간마다 세 가지 조판 방식이 있습니다.
     block — 한 족장(출생~향수~죽음)이 여러 절에 걸친 곳(창 5장·11:10-26).
             지정한 시작 절부터 다음 시작 절 앞까지를 한 묶음으로 보고,
             둘째 줄부터는 한 단계 들여씁니다.
     gen   — 한 절 안에 여러 세대가 들어 있는 곳(마 1장·눅 3장·룻 4장).
             '낳고 / 낳았다 / 아들이요 / 그 위는 / begat / the son of'에서
             끊어 세대마다 한 줄씩 놓습니다.
     list  — 지파·가문·명단(창 10장·민 26장·대상 1~9장·스 2장 등).
             절 하나를 한 항목으로 놓고, 한 절에 여러 문장이 있으면
             첫 문장을 머리말로, 나머지를 들여쓴 하위 항목으로 나눕니다.

   끊는 자리는 번역본의 문장부호와 말투를 함께 봅니다 — 가운뎃점(·),
   쉼표·세미콜론, '낳고'·'그 위는'·'the son of'·';' 같은 표지를 살립니다.
   ⟦H7225⟧ 같은 원어·난외주 토큰은 건드리지 않습니다.
   ========================================================= */
(function (global) {
  'use strict';

  /* ---------- 39개 구간 ---------- */
  const RANGES = {
    '01': [
      { c: 4, a: 17, b: 24, m: 'list' },
      { c: 5, a: 1, b: 32, m: 'block', starts: [3, 6, 9, 12, 15, 18, 21, 25, 28, 32] },
      { c: 10, a: 1, b: 32, m: 'list' },
      { c: 11, a: 10, b: 26, m: 'block', starts: [10, 12, 14, 16, 18, 20, 22, 24, 26] },
      { c: 11, a: 27, b: 32, m: 'list' },
      { c: 22, a: 20, b: 24, m: 'list' },
      { c: 25, a: 1, b: 4, m: 'list' },
      { c: 25, a: 12, b: 18, m: 'list' },
      { c: 35, a: 22, b: 26, m: 'list' },
      { c: 36, a: 1, b: 43, m: 'list' },
      { c: 46, a: 8, b: 27, m: 'list' }
    ],
    '02': [
      { c: 6, a: 14, b: 25, m: 'list' }
    ],
    '04': [
      { c: 1, a: 5, b: 15, m: 'list' },
      { c: 3, a: 1, b: 39, m: 'list' },
      { c: 26, a: 5, b: 62, m: 'list' }
    ],
    '08': [
      { c: 4, a: 18, b: 22, m: 'gen' }
    ],
    '09': [
      { c: 9, a: 1, b: 1, m: 'list' },
      { c: 14, a: 49, b: 51, m: 'list' }
    ],
    '10': [
      { c: 3, a: 2, b: 5, m: 'list' },
      { c: 5, a: 13, b: 16, m: 'list' }
    ],
    '13': [
      { c: 1, a: 1, b: 54, m: 'list' },
      { c: 2, a: 1, b: 55, m: 'list' },
      { c: 3, a: 1, b: 24, m: 'list' },
      { c: 4, a: 1, b: 43, m: 'list' },
      { c: 5, a: 1, b: 26, m: 'list' },
      { c: 6, a: 1, b: 81, m: 'list' },
      { c: 7, a: 1, b: 40, m: 'list' },
      { c: 8, a: 1, b: 40, m: 'list' },
      { c: 9, a: 1, b: 44, m: 'list' }
    ],
    '15': [
      { c: 2, a: 1, b: 70, m: 'list' },
      { c: 7, a: 1, b: 5, m: 'list' },
      { c: 8, a: 1, b: 14, m: 'list' },
      { c: 10, a: 18, b: 44, m: 'list' }      // 이방 여자와 결혼한 사람 명단 (v1.11.9)
    ],
    '16': [
      { c: 7, a: 6, b: 73, m: 'list' },
      { c: 10, a: 1, b: 27, m: 'list' },      // 언약에 서명한 사람 명단 (v1.11.9)
      { c: 11, a: 3, b: 36, m: 'list' },
      { c: 12, a: 1, b: 26, m: 'list' }
    ],
    '40': [
      { c: 1, a: 1, b: 17, m: 'gen', skip: [1, 17] }
    ],
    '42': [
      { c: 3, a: 23, b: 38, m: 'gen' }
    ]
  };

  /* ---------- 토큰 가리기 (⟦…⟧ → 같은 길이의 \u0003) ---------- */
  const TOK_RE = /⟦[^⟧]*⟧/g;
  function mask(text) {
    return String(text).replace(TOK_RE, m => '\u0003'.repeat(m.length));
  }

  /* ---------- 끊는 자리 찾기 ----------
     모든 패턴은 가린 글자열(mask)에서 찾고, 같은 위치를 원문에 그대로 씁니다. */
  const HANGUL = '\\uAC00-\\uD7A3';
  const PUNCT = ',.;:\uFF0C\u3001';
  const HANGUL_TAIL = /[가-힣]/;

  const GEN_KO = /낳(?:았으며|았으니|았는데|았더라|았습니다|았나이다|았고|았다|았|으니라|으므로|고|아|으|은|을|는다|니라)/g;
  const CONT_KO = /(?=그\s?위로|그\s?위는|그\s?이상은|그\s?윗대는|그\s?윗대로|그의\s?아버지는|그\s?아버지는)/g;
  const SON_KO = /아들이(?:요|니|라|다|었)/g;
  const LIST_KO = /(?:가족|가문|종족|지파|명|사람|아들|자손|형제)(?:과|와|이며|이고|이다|이요|이라|이니)[,\uFF0C](?=\s)/g;
  const YIO_KO = /(?:이요|요)(?=[,\uFF0C]\s)/g;
  const EN_SONOF = /,\s*(?:which\s+(?:was|is)\s+)?the\s+son\s+of\b/gi;
  const EN_BEGAT = /;\s+/g;
  const EN_ANDF = /,\s*and\s+(?=[A-Z][a-z]+(?:\s+[A-Z][a-z]+)?\s+(?:the\s+father\s+of|the\s+son\s+of|begat|begot))/g;
  const SENT = /(?<=[.!?])["'”’]?\s+(?=[가-힣A-Za-z(⟦"“])/g;

  const STRIP = ['이었다', '이다', '이요', '이라', '이니', '이며', '이고', '에게서', '에게', '에서',
    '으로', '은', '는', '이', '가', '을', '를', '의', '에', '과', '와', '도', '만', '로', '께', '부터', '까지'];
  const REJECT = ['데', '며', '니', '면', '고', '서', '지', '자', '려', '러', '여', '어', '아', '든',
    '지만', '면서', '니까', '는데', '라고', '해서', '한', '할', '된', '될', '인', '들이', '들을', '들과'];
  const STOP = ('아들 딸 그 이 저 것 등 및 곧 또 다 때 날 곳 수 안 못 말 일 사람 여자 남자 모두 ' +
    '이들 그들 우리 너희 나는 너는 예수 하나님 여호와 아버지 어머니 형제 자손 가족 이름').split(' ');

  function nameCore(w) {
    w = String(w).replace(/^[\s,.;:，、]+|[\s,.;:，、]+$/g, '').replace(/\s+/g, '');
    for (const e of STRIP) {
      if (w.length > e.length + 1 && w.slice(-e.length) === e) { w = w.slice(0, -e.length); break; }
    }
    return w;
  }

  /* 이름 하나로 볼 수 있는가 (명단의 쉼표 끊기에만 씁니다) */
  function isName(p) {
    const w = nameCore(p);
    if (!w || w.length > 6) return false;
    for (let i = 0; i < w.length; i++) {
      const c = w.charCodeAt(i);
      if (c < 0xAC00 || c > 0xD7A3) return false;
    }
    if (STOP.indexOf(w) >= 0) return false;
    for (const e of REJECT) if (w.length > 1 && w.slice(-e.length) === e) return false;
    return true;
  }

  /* 낱말 경계에서 앞 낱말 / 뒤 낱말 */
  function wordBefore(m, i) {
    let k = i - 1;
    while (k >= 0 && m[k] === ' ') k--;
    let j = k;
    while (j >= 0 && m[j] !== ' ' && m[j] !== '\u0003') j--;
    return m.slice(j + 1, k + 1);
  }
  function wordAfter(m, i) {
    let k = i + 1;
    while (k < m.length && m[k] === ' ') k++;
    let j = k;
    while (j < m.length && m[j] !== ' ' && ',.;:，、'.indexOf(m[j]) < 0) j++;
    return m.slice(k, j);
  }

  /* 쉼표 양쪽이 이름일 때 (아담, 셋, 에노스 …) */
  function commaNameCuts(m, out) {
    for (let i = 0; i < m.length; i++) {
      const ch = m[i];
      if (ch !== ',' && ch !== '\uFF0C') continue;
      if (isName(wordBefore(m, i)) && isName(wordAfter(m, i))) out.push([i + 1, 0]);
    }
  }

  /* 끊은 자리 뒤의 문장부호·토큰·빈칸을 함께 넘깁니다 */
  function skipTail(m, k) {
    while (k < m.length && (PUNCT.indexOf(m[k]) >= 0 || m[k] === ' ' || m[k] === '\u0003')) k++;
    return k;
  }

  /* 이어지는 문장에 세대 표지가 있는가 (gen 모드의 문장 끊기 조건) */
  const GEN_ANY = /낳|아들이(?:요|니|라|다|었)|그\s?위는|그\s?이상은|그\s?윗대는|\bbegat\b|\bbegot\b|\bfathered\b|the\s+father\s+of|the\s+son\s+of/i;

  function cutsFor(text, mode) {
    const m = mask(text);
    const pos = [];
    let mt;

    GEN_KO.lastIndex = 0;
    while ((mt = GEN_KO.exec(m))) {
      const end = mt.index + mt[0].length;
      if (end < m.length && HANGUL_TAIL.test(m[end])) continue;   // 낳았습니다만 같은 꼬리
      pos.push([skipTail(m, end), 0]);
    }
    CONT_KO.lastIndex = 0;
    while ((mt = CONT_KO.exec(m))) {
      pos.push([mt.index, 0]);
      if (mt[0] === '') CONT_KO.lastIndex = mt.index + 1;   // 빈 너비 패턴은 한 칸씩
    }

    SON_KO.lastIndex = 0;
    while ((mt = SON_KO.exec(m))) {
      const end = mt.index + mt[0].length;
      if (end < m.length && HANGUL_TAIL.test(m[end])) continue;   // 아들이었다 같은 꼬리
      pos.push([skipTail(m, end), 0]);
    }

    if (mode === 'list') {
      LIST_KO.lastIndex = 0;
      while ((mt = LIST_KO.exec(m))) pos.push([skipTail(m, mt.index + mt[0].length), 1]);
      YIO_KO.lastIndex = 0;
      while ((mt = YIO_KO.exec(m))) {
        let k = mt.index + mt[0].length;
        while (k < m.length && (m[k] === ' ' || m[k] === '\u0003')) k++;
        pos.push([k, 1]);
      }
    }

    EN_SONOF.lastIndex = 0;
    while ((mt = EN_SONOF.exec(m))) pos.push([mt.index, 0]);
    EN_BEGAT.lastIndex = 0;
    while ((mt = EN_BEGAT.exec(m))) pos.push([mt.index + mt[0].length, 0]);
    EN_ANDF.lastIndex = 0;
    while ((mt = EN_ANDF.exec(m))) pos.push([mt.index, 0]);

    commaNameCuts(m, pos);

    SENT.lastIndex = 0;
    while ((mt = SENT.exec(m))) {
      if (mode === 'gen') {
        const rest = text.slice(mt.index);
        const next = rest.split(/(?<=[.!?])["'”’]?\s+/)[0];
        if (!GEN_ANY.test(next)) continue;     // 이어지는 문장이 세대가 아니면 그대로 둡니다
      }
      pos.push([mt.index, mode === 'list' ? 1 : 0]);
    }

    pos.sort((a, b) => a[0] - b[0]);
    const out = [];
    let last = -1;
    for (const p of pos) {
      if (p[0] <= 0 || p[0] >= text.length || p[0] === last) continue;
      last = p[0];
      out.push(p);
    }
    return out;
  }

  /* 앞머리에 남은 쉼표·and 를 걷어 냅니다 */
  function cleanSeg(s) {
    s = String(s).replace(/^\s+|\s+$/g, '');
    s = s.replace(/^[,;:，、]\s*/, '');
    s = s.replace(/^(?:and|And)\s*(?:⟦[^⟧]*⟧)*\s+/, '');
    return s.replace(/^\s+|\s+$/g, '');
  }

  /**
   * 절 하나를 줄 목록으로 나눕니다.
   * @return [{t: 글자, lv: 0|1}]
   */
  function split(text, mode) {
    if (mode === 'block') return [{ t: text, lv: 0 }];
    const cuts = cutsFor(text, mode);
    const parts = [];
    let last = 0, lv = 0;
    for (const p of cuts) {
      const seg = cleanSeg(text.slice(last, p[0]));
      if (seg) parts.push({ t: seg, lv: lv });
      last = p[0]; lv = p[1];
    }
    const seg = cleanSeg(text.slice(last));
    if (seg) parts.push({ t: seg, lv: lv });

    // 글자 없이 문장부호만 남은 조각은 앞 줄에 붙입니다
    const out = [];
    for (const s of parts) {
      const plain = s.t.replace(TOK_RE, '').replace(/^[\s,.;:，、]+|[\s,.;:，、]+$/g, '');
      if (out.length && !plain) out[out.length - 1].t += ' ' + s.t;
      else out.push(s);
    }
    return out;
  }

  /* ---------- 구간 찾기 ---------- */
  function rangesOf(bookId, ch) {
    const list = RANGES[String(bookId).padStart(2, '0')];
    if (!list) return null;
    const out = [];
    for (const r of list) if (Number(r.c) === Number(ch)) out.push(r);
    return out.length ? out : null;
  }

  function at(bookId, ch, vn) {
    const list = rangesOf(bookId, ch);
    if (!list) return null;
    const n = Number(vn);
    for (const r of list) if (n >= r.a && n <= r.b) return r;
    return null;
  }

  const isSkip = (cfg, vn) => !!(cfg && cfg.skip && cfg.skip.indexOf(Number(vn)) >= 0);

  /* ---------- 한 묶음 계획 ----------
     @param items [{n, t}]  (한 블록 안의 절들, 화면에 보이는 순서)
     @return {plain: [item], units: [{lines: [{n, t, lv}]}]}
       plain — 족보 표 앞뒤의 보통 문단(창 5:1-2 같은 머리말) */
  function plan(items, cfg) {
    const out = { plain: [], units: [] };
    if (!items || !items.length || !cfg) return out;

    if (cfg.m === 'block') {
      const starts = cfg.starts || null;
      const isStart = (it) => starts ? starts.indexOf(Number(it.n)) >= 0 : true;
      let i = 0;
      while (i < items.length && !isStart(items[i])) i++;
      out.plain = items.slice(0, i);
      let cur = null;
      for (; i < items.length; i++) {
        const it = items[i];
        if (!cur || isStart(it)) { cur = { lines: [] }; out.units.push(cur); }
        cur.lines.push({ n: it.n, t: it.t, lv: cur.lines.length ? 1 : 0 });
      }
      return out;
    }

    for (const it of items) {
      if (isSkip(cfg, it.n)) { out.units.push({ plain: true, lines: [{ n: it.n, t: it.t, lv: 0 }] }); continue; }
      const segs = split(it.t, cfg.m);
      if (!segs.length) continue;
      if (cfg.m === 'gen') {
        // 한 세대 = 한 줄 = 한 묶음 (줄무늬가 한 줄씩 번갈아 듭니다)
        for (const s of segs) out.units.push({ lines: [{ n: it.n, t: s.t, lv: 0 }] });
      } else {
        out.units.push({ lines: segs.map(s => ({ n: it.n, t: s.t, lv: s.lv })) });
      }
    }
    return out;
  }

  global.FLGenealogy = {
    RANGES: RANGES,
    rangesOf: rangesOf,
    at: at,
    plan: plan,
    split: split,
    isName: isName,
    ready: function () { return true; }
  };
})(window);
