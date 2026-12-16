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
      { c: 1, a: 5, b: 46, m: 'list' },     // 지파 지도자 명단 + 인구 조사 (v1.11.13 — 조사 인원수까지)
      { c: 3, a: 18, b: 39, m: 'list' },   // v1.12.1 — 3:1~17은 서사·말씀이라 표에서 뺍니다
      { c: 26, a: 5, b: 62, m: 'list' }
    ],
    '06': [
      { c: 12, a: 9, b: 24, m: 'list' }      // v1.12.3 — 쳐부순 서른한 왕의 명단 (한 절에 둘씩)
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
    '11': [
      { c: 4, a: 2, b: 19, m: 'list' }      // v1.12.6 — 솔로몬의 신하들과 열두 지방 관장 명단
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

  const GEN_KO = /낳(?:았으며|았으니|았는데|았더라|았습니다|았나이다|았고|았다|았|으니라|으므로|고|아|으|는다|니라)/g;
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

  /* =========================================================
     칸 나누기 (v1.11.13) — 줄을 정렬 기준이 되는 자리에서 칸으로 나눕니다.

       lead  · age  · rest   창 5장 같은 `이름은 N세에 …를 낳고` 형
       lead  · verb          마 1장 같은 `…은 …을 낳고` 형 (끝 동사를 오른쪽에)
       lead  · count         스 2장 같은 `… 자손이 … 명이요` 형 (수를 오른쪽에)
       prefix· names         눅 3장 `그 위는 …` 형
       label · names         창 46장 `…의 아들들은 …` 형
       lead  · begat · rest  KJV `… begat …` 형

     나눌 수 없거나(따옴표·서사) 어울리지 않으면 나누지 않고 한 칸으로 둡니다.
     ========================================================= */
  const QUOTE_RE = /["'\u201c\u201d\u2018\u2019\u300c\u300d\u300e\u300f]/;
  /* v1.11.30 — 「…명이라」·「…명이었더라」로 끝나는 소계 줄도 오른쪽 수 칸으로 뺍니다.
       (창 46:18 「모두 십육 명이라」·46:25 「칠 명이라」·46:27 「칠십 명이었더라」가
        왼쪽에 붙어 있던 자리 — 탈님이 12-15 16:14 화면으로 짚었습니다) */
  const COUNT_TAIL = /^(.*\S)\s+((?:[가-힣]{1,8}\s+){0,4}(?:[가-힣]{1,8}|\d[\d,]*)\s?(?:명|사람)(?:이요|이다|이며|입니다|이나|이라|이었더라|이더라|이었더이다|이었습니다|이었다)[,.]?)$/;
  const VERB_TAIL = /^(.*\S)\s+(낳(?:았으며|았으니|았는데|았더라|았습니다|았나이다|았고|았다|았|으니라|으므로|고|아|으|은|을|는다|니라))(?=[\s,.;:，、\u0003]*$)/;
  const AGE_MID = /^(\S+?[은는이가])\s+((?:[가-힣]{1,6}\s+){0,2}[가-힣]{1,6}\s*(?:살|세|년)(?:에|을|이)?)\s+(\S.*)$/;
  const PREFIX_KO = /^((?:그\s?(?:위는|이상은|윗대는|위로|위)|그\s?윗대로\s+거슬러\s+올라가면|그\s?위로\s+거슬러\s+올라가면))\s+(\S.*)$/;
  const PREFIX_EN = /^((?:(?:which|who)\s+(?:was|is)\s+)?the\s+(?:son|father)\s+of)\s+(\S.*)$/i;
  const BEGAT_EN = /^(.*?)\s+((?:begat|begot|fathered|(?:was\s+)?the\s+father\s+of))\s+(\S.*)$/i;
  const LABEL_END = /(?:아들들은|아들들인|아들들이|아들인|아들은|자손들은|자손은|자손들이|딸들은|딸은|가족들은|가족은|종족들은|종족은|족장들은|족장은|형제들은|형제는|사람들은|사람들인|명단은)$/;

  /* ---------- v1.11.35 — 탈님이 12-16에 짚어 준 창 36장 족장 명단 줄 나눔 ----------
     「…의 자손으로는 / 데만 족장,」처럼 머리말과 명단을 한 줄에 붙이지 않고,
     「아말렉 족장이니 / 이들은 …」처럼 명단이 끝난 자리에서 줄을 바꿉니다.
     값이 '^'로 시작하면 그 낱말 «앞»에서, 아니면 낱말 «뒤»에서 줄을 나눕니다.

     v1.11.37 — 줄을 나눈 «뒤» 줄의 들여쓰기를 자리마다 정합니다(둘째 값).
     창 36장 족장 명단은 「데만 족장,」·「나핫 족장,」·「이들은 …」이 한 칸씩 들어가
     첫 줄만 오른쪽으로 밀려 보였습니다(탈님 12-16 사진). 이제 창 36장은 모두 0 —
     머리말·족장 이름·「이들은」 줄이 왼쪽 기준선에 나란히 섭니다.
     창 22:20 은 대화(.dq)가 이미 들여쓰기를 맡으므로 1(하위 항목) 그대로 둡니다. */
  const LINE_X = {
    '01|22|20': [['이르기를', 1], ['^하였더라', 1]],   // 족보 명단 안의 대화 (창 22:20~24 list)
    '01|36|15': [['자손으로는', 0]],
    '01|36|16': [['^이들은', 0]],
    '01|36|17': [['자손으로는', 0], ['^이들은', 0]],
    '01|36|18': [['아들들은', 0], ['^이들은', 0]],
    '01|36|29': [['족장들은', 0]],
    '01|36|30': [['^이들은', 0]],
    '01|36|40': [['나누면 이러하니', 0]],
    '01|36|43': [['^이들은', 0]]
  };

  /* ---------- v1.11.35 — 수가 줄 가운데 오는 합계 줄 (창 46:26·27) ----------
     「… 며느리들 외에 육십육 명이니 이는 다 …」처럼 수가 줄 끝이 아닌 자리에서도
     다른 합계 줄(46:15·18·22·25)과 같이 수를 오른쪽 칸으로 뺍니다.
     칸 뒤에 남는 문장은 다음 줄로 내립니다. */
  const MID_COUNT = {
    '01|46|26': /^(.*\S)\s+((?:[가-힣\d]{1,8}\s+)?[가-힣\d]{1,8}\s?명(?:이니|이며|이라|이요|이다))\s+(\S.*)$/,
    '01|46|27': /^(.*\S)\s+((?:[가-힣\d]{1,8}\s+)?[가-힣\d]{1,8}\s?명(?:이니|이며|이라|이요|이다))\s+(\S.*)$/
  };
  /* v1.11.39 — 46:26·27 은 수 뒤에 남는 문장도 «왼쪽 기준선»에 둡니다 (탈님 12-16 사진:
     「이는 다 야곱의 몸에서 태어난 자이며」가 한 칸 들어가 「27 애굽에서 …」와 어긋났습니다).
     다른 합계 줄(46:15·18·22·25)은 뒷문장이 없어 예전처럼 1칸입니다. */
  const MID_COUNT_X = { '01|46|26': 0, '01|46|27': 0 };

  const ROLES = {
    a: ['lead', 'age', 'rest'],
    v: ['lead', 'verb'],
    c: ['lead', 'count'],
    p: ['prefix', 'names'],
    l: ['label', 'names'],
    e: ['lead', 'begat', 'rest']
  };

  /* 낱말 위치 — 가린 글자열에서 띄어쓰기로 낱말 경계를 찾습니다 */
  function wordSpans(m) {
    const out = [];
    const re = /[^\s]+/g;
    let mt;
    while ((mt = re.exec(m))) out.push([mt.index, mt.index + mt[0].length]);
    return out;
  }

  /* 원어·난외주 토큰을 같은 길이의 빈칸으로 바꾼 글자열 — 자리(index)는 원문과 같고,
     낱말 경계가 토큰에 막히지 않습니다 (칸 나누기에서만 씁니다) */
  function blankTokens(text) {
    return String(text).replace(TOK_RE, (x) => ' '.repeat(x.length));
  }

  /* 정규식이 잡은 칸들의 자리 — 가린 글자열(m)이 아니라 원문에서 잘라 쓸 수 있게 */
  function groupSpans(m, mt) {
    const spans = [];
    let k = 0;
    for (let i = 1; i < mt.length; i++) {
      const v = mt[i];
      if (v === undefined) { spans.push(null); continue; }
      const at = m.indexOf(v, k);
      spans.push([at, at + v.length]);
      k = at + v.length;
    }
    return spans;
  }

  /* …의 아들들은 / …의 자손은 같은 머리말의 끝을 찾습니다 (앞 6낱말 안에서) */
  function labelCut(t, m) {
    const ws = wordSpans(m);
    let cut = -1;
    for (let i = 0; i < Math.min(ws.length - 1, 6); i++) {
      const w = m.slice(ws[i][0], ws[i][1]).replace(/[,.;:，、]+$/, '');
      if (LABEL_END.test(w)) cut = ws[i][1];
    }
    if (cut < 0) return null;
    const label = t.slice(0, cut).trim();
    const rest = t.slice(cut).trim();
    if (!label || !rest) return null;
    if (label.length > 16) return null;
    return [label, rest];
  }

  /**
   * 줄 하나를 칸으로 나눕니다.
   * @return [{t, r}] 또는 null (나누지 않음)
   */
  function fieldsOf(t, mode) {
    const s = String(t);
    if (QUOTE_RE.test(s)) return null;             // 대화가 있는 줄은 건드리지 않습니다
    const m = blankTokens(s);
    const plain = s.replace(TOK_RE, '');
    if (!plain.trim()) return null;
    let mt, sp;

    /* 칸의 자리는 앞 칸이 끝나는 곳(다음 칸이 시작하는 곳)으로 잡습니다 —
       칸 사이에 낀 원어·난외주 토큰도 빠짐없이 앞 칸에 들어갑니다. */
    const fields = (cuts, roles) => {
      const out = [];
      for (let i = 0; i < roles.length; i++) {
        const a = i === 0 ? 0 : cuts[i - 1];
        const b = i < cuts.length ? cuts[i] : s.length;
        out.push({ t: s.slice(a, b).trim(), r: roles[i] });
      }
      if (!out[0].t || !out[out.length - 1].t) return null;
      return out;
    };

    /* ④ 명수 — `… 자손이 이천백칠십이 명이요,` */
    mt = m.match(COUNT_TAIL);
    if (mt) {
      sp = groupSpans(m, mt);
      const f = fields([sp[1][0]], ['lead', 'count']);
      if (f) {
        const head = f[0].t.split(/\s+/);
        let moved = '';
        while (head.length > 1 && /^[영일이삼사오육칠팔구십백천만억조\d,]+$/.test(head[head.length - 1])) {
          moved = head.pop() + ' ' + moved;
        }
        const cnt = (moved + f[1].t).trim();
        const cw = cnt.split(/\s+/);
        const numword = cw.length > 1 ? cw[cw.length - 2] : '';
        if (/^(?:명|사람)/.test(cw[cw.length - 1] || '') &&
            /^[영일이삼사오육칠팔구십백천만억조\d,]+$/.test(numword)) {
          /* v1.12.1 — 수 칸이 너무 길면(「사만 삼천칠백삼십 명이었더라」) 오른쪽 칸이 폭을
             다 먹어 왼쪽 글이 한 낱말씩 줄바꿈됩니다 (민 26장). 그런 줄은 칸을 나누지 않고
             한 줄로 그립니다. */
          if (emOf(cnt) > 12) return null;
          return [{ t: head.join(' '), r: 'lead' }, { t: cnt, r: 'count' }];
        }
      }
    }

    /* ③ 족장 생애 — `아담은 백서른 살에 셋을 낳고` (verb 보다 먼저 봅니다) */
    if (mode === 'block') {
      mt = m.match(AGE_MID);
      if (mt) {
        sp = groupSpans(m, mt);
        const f = fields([sp[1][0], sp[2][0]], ['lead', 'age', 'rest']);
        if (f && f[0].t.length <= 24 && f[2].t.length <= 26 && !/[,;，、]/.test(f[2].t)) return f;
      }
    }

    /* ① 낳고 — 문장 끝이 낳고/낳았다 로 끝나는 줄 */
    mt = m.match(VERB_TAIL);
    if (mt) {
      sp = groupSpans(m, mt);
      const f = fields([sp[1][0]], ['lead', 'verb']);
      if (f) return f;
    }

    /* ② 그 위는 / which was the son of */
    mt = m.match(PREFIX_KO) || m.match(PREFIX_EN);
    if (mt) {
      sp = groupSpans(m, mt);
      const f = fields([sp[1][0]], ['prefix', 'names']);
      if (f) return f;
    }

    /* KJV `… begat …` */
    mt = m.match(BEGAT_EN);
    if (mt) {
      sp = groupSpans(m, mt);
      const f = fields([sp[1][0], sp[2][0]], ['lead', 'begat', 'rest']);
      if (f) return f;
    }

    /* ⑤ …의 아들들은 / 자손은 */
    if (mode === 'list') {
      const lc = labelCut(s, m);
      if (lc) {
        const first = lc[1].replace(TOK_RE, '').split(/\s+/)[0].replace(/[,.;:，、]+$/, '');
        if (!/^(이름|다음|이러|수는|그의|이들)/.test(first) && isName(first)) {
          return [{ t: lc[0], r: 'label' }, { t: lc[1], r: 'names' }];
        }
      }
    }
    return null;
  }

  /* 칸 너비 어림 — 한글 1em, 숫자·영문은 그보다 좁게 */
  function emOf(str) {
    let w = 0;
    const t = String(str).replace(TOK_RE, '');
    for (const ch of t) {
      const c = ch.codePointAt(0);
      if ((c >= 0xAC00 && c <= 0xD7A3) || (c >= 0x3131 && c <= 0x318E)) w += 1;
      else if (ch === ' ') w += 0.28;
      else if (c >= 0x30 && c <= 0x39) w += 0.58;
      else if (c >= 0x41 && c <= 0x5A) w += 0.76;
      else if (c >= 0x61 && c <= 0x7A) w += 0.56;
      else if (',.;:!?()[]·…-'.includes(ch)) w += 0.3;
      else w += 0.6;
    }
    return w;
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
   * @return [{t: 글자, lv: 0|1, fs?: [{t, r}]}]
   */
  /* ---------- block 조판에서 머리말 문장 떼어 내기 (v1.11.18) ----------
     창 11:10 은 한 절 안에 족보 머리말('셈의 족보는 이러하니라' / '셈의 족보는 이러하다.')
     과 출생 문장('셈은 백 세 곧 홍수 후 이 년에 아르박삿을 낳았고')이 함께 들어 있습니다.
     한 줄로 두면 긴 머리말이 줄을 넘기면서 낳고/낳았다 칸이 첫 줄 오른쪽 위로
     떠 버립니다 — 머리말을 윗줄로 떼고 출생 문장만 아래 줄에 놓습니다.
     머리말은 문장 끝(마침표)이나 '…은/는 이러하니라·이러하다' 꼴에서 자릅니다. */
  const HEAD_TAIL = /(?:이러하(?:니라|다|되|므로|였|며|니|고|라)|다음과 같(?:으니라|다|으므로|으며|고))/;
  const GEN_HAS = /낳|죽었|죽고|죽으|살았|살고|살았으며/;

  function headSplit(text) {
    const src = String(text || '');
    if (!src) return null;
    const m = blankTokens(src);          // 원어·난외주 토큰은 빈칸 — 자리는 그대로
    let cut = -1;

    /* ① 문장 끝(마침표·물음표) 뒤 — 표준새번역·새한글처럼 문장부호가 있는 역본 */
    SENT.lastIndex = 0;
    const ms = SENT.exec(m);
    if (ms && ms.index > 0 && ms.index <= 44) cut = ms.index;

    /* ② '셈의 족보는 이러하니라' — 문장부호가 없는 개역개정·개역한글·국한문·원어 */
    if (cut < 0) {
      const mh = HEAD_TAIL.exec(m);
      if (mh && mh.index > 0 && mh.index <= 38) {
        let k = mh.index + mh[0].length;
        while (k < src.length && (m[k] === ' ' || m[k] === '\u0003')) k++;
        cut = k;
      }
    }
    if (cut <= 0 || cut >= src.length) return null;

    const head = src.slice(0, cut).trim();
    const rest = cleanSeg(src.slice(cut));
    if (!head || !rest) return null;
    if (head.length > 44) return null;
    if (GEN_HAS.test(head)) return null;              // 머리말이 아니라 족보 문장이면 그대로
    if (!GEN_HAS.test(rest)) return null;             // 아래 문장에 출생·향수 표지가 없으면 나누지 않음
    return { head: head, rest: rest };
  }

  function split(text, mode, key) {
    if (mode === 'block') {
      const hs = headSplit(text);
      const lines = hs ? [{ t: hs.head, lv: 0 }, { t: hs.rest, lv: 0 }]
        : [{ t: text, lv: 0 }];
      for (const s of lines) s.fs = fieldsOf(s.t, mode) || undefined;
      return lines;
    }
    // v1.11.35 — 수가 줄 가운데 오는 합계 줄: 수를 오른쪽 칸으로 빼고 뒷문장은 다음 줄로
    const mc = (mode === 'list' && key) ? MID_COUNT[key] : null;
    if (mc) {
      const mm = mc.exec(text);
      if (mm) {
        const l1 = { t: mm[1], lv: 0, fs: [{ t: mm[1], r: 'lead' }, { t: mm[2], r: 'count' }] };
        const l2 = { t: cleanSeg(mm[3]), lv: (MID_COUNT_X[key] !== undefined ? MID_COUNT_X[key] : 1) };
        if (l1.t && l2.t) {
          l2.fs = fieldsOf(l2.t, mode) || undefined;
          return [l1, l2];
        }
      }
    }
    const cuts = cutsFor(text, mode);
    /* v1.11.35 — 탈님이 짚어 준 자리(창 36장 족장 명단)에서 줄을 하나 더 나뉩니다 */
    const ex = (mode === 'list' && key) ? LINE_X[key] : null;
    if (ex) {
      const mq = mask(text);
      for (const it of ex) {
        /* v1.11.37 — [낱말, 들여쓰기] 꼴. 옛 꼴(낱말만 적은 것)은 1로 봅니다 */
        const w = Array.isArray(it) ? it[0] : it;
        const lvx = Array.isArray(it) && it.length > 1 ? (Number(it[1]) ? 1 : 0) : 1;
        const before = w.charAt(0) === '^';
        const word = before ? w.slice(1) : w;
        const k = mq.indexOf(word);
        if (k < 0) continue;
        cuts.push([before ? k : skipTail(mq, k + word.length), lvx]);
      }
      cuts.sort((a, b) => a[0] - b[0]);
    }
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
    for (const s of out) s.fs = fieldsOf(s.t, mode) || undefined;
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
  function plan(items, cfg, bookId, chap) {
    const out = { plain: [], units: [], mode: cfg ? cfg.m : null };
    if (!items || !items.length || !cfg) return out;
    const chNo = chap || cfg.c;
    const keyOf = (n) => String(bookId == null ? '01' : bookId).padStart(2, '0') + '|' + Number(chNo) + '|' + Number(n);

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
        /* 한 절이 머리말 + 출생 문장으로 되어 있으면 두 줄로 (v1.11.18) */
        const segs = split(it.t, 'block', keyOf(it.n));
        for (const s of segs) {
          cur.lines.push({ n: it.n, t: s.t, lv: cur.lines.length ? 1 : 0, fs: s.fs });
        }
      }
      return layout(out);
    }

    for (const it of items) {
      if (isSkip(cfg, it.n)) {
        out.units.push({ plain: true, lines: [{ n: it.n, t: it.t, lv: 0 }] });
        continue;
      }
      const segs = split(it.t, cfg.m, keyOf(it.n));
      if (!segs.length) continue;
      if (cfg.m === 'gen') {
        // 한 세대 = 한 줄 = 한 묶음 (줄무늬가 한 줄씩 번갈아 듭니다)
        for (const s of segs) out.units.push({ lines: [{ n: it.n, t: s.t, lv: 0, fs: s.fs }] });
      } else {
        out.units.push({ lines: segs.map(s => ({ n: it.n, t: s.t, lv: s.lv, fs: s.fs })) });
      }
    }
    return layout(out);
  }

  /* ---------- 표 전체의 정렬 모양 정하기 ----------
     한 구간 안에서 가장 많이 나오는 칸 모양을 그 표의 모양으로 삼고,
     칸 너비는 그 모양에 맞는 줄들의 글자 너비로 잡습니다. */
  function layout(out) {
    const units = out.units || [];
    const cnt = {};
    for (const u of units) for (const l of u.lines || []) {
      if (!l.fs) continue;
      const key = l.fs.map(f => f.r).join('|');
      cnt[key] = (cnt[key] || 0) + 1;
    }
    let lay = null;
    if (cnt['lead|age|rest'] >= 1) lay = 'a';
    else if (cnt['lead|count'] >= 1) lay = 'c';
    else if (cnt['lead|verb'] >= 2) lay = 'v';
    else if (cnt['label|names'] >= 2) lay = 'l';
    else if (cnt['prefix|names'] >= 2) lay = 'p';
    else if (cnt['lead|begat|rest'] >= 1 && out.mode === 'gen') lay = 'e';   // begat 은 한 세대씩 놓는 표에서만
    if (!lay) {
      for (const u of units) for (const l of u.lines || []) delete l.fs;
      return out;
    }
    const want = ROLES[lay].join('|');
    let w1 = 3, w2 = 3;
    for (const u of units) for (const l of u.lines || []) {
      if (!l.fs) continue;
      const ok = l.fs.map(f => f.r).join('|') === want;
      if (!ok) { delete l.fs; continue; }
      l.lay = lay;
      w1 = Math.max(w1, emOf(l.fs[0].t));
      if (lay === 'a') w2 = Math.max(w2, emOf(l.fs[1].t));
      if (lay === 'e') w1 = Math.max(w1, emOf(l.fs[0].t));
    }
    /* 목록형(list)은 절 번호가 칸 안에 서므로 그만큼 더 잡습니다.
       영문(begat·which was the son of)은 글자 폭이 넉넉해야 하므로 조금 더 둡니다. */
    const supW = (lay === 'l' || lay === 'p') ? 0.9 : 0;
    const latW = (lay === 'e') ? 0.5 : 0;
    w1 = Math.min(12, Math.round((w1 + 0.35 + supW + latW) * 10) / 10);
    w2 = Math.min(12, Math.round((w2 + 0.35) * 10) / 10);
    for (const u of units) for (const l of u.lines || []) {
      if (l.lay) { l.w1 = w1; l.w2 = w2; }
    }
    out.lay = lay;
    return out;
  }

  global.FLGenealogy = {
    RANGES: RANGES,
    rangesOf: rangesOf,
    at: at,
    plan: plan,
    split: split,
    fieldsOf: fieldsOf,
    isName: isName,
    ready: function () { return true; }
  };
})(window);
