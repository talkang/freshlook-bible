/* =========================================================
   render.js — 레마 바이블 조판 렌더러
   · 대화: 담화 전체를 하나의 들여쓴 블록으로(여러 절에 걸쳐도 이어짐)
   · 따옴표 없는 한국어 본문(개역개정·개역한글·국한문·난외주·원어)은
     발화 도입어(이르시되·가라사대…)와 인용 종결구(…라 하시니)로 대화를 나눔
   · 시: 행 · 연 여백
   · 편지·칙령 박스 / 성경 인용 박스
   · 개요 세로 막대 · 각주 칩
   · 예수 어록 빨간 글자 / 신적 발언
   · 구약 연결 주석: 절 옆 배지 + 장 끝 주석 목록
   ========================================================= */
(function (global) {
  'use strict';
  const { colorize, esc } = global.FLColor;

  const NT_FROM = 40;
  const RAIL_COLORS = ['#4A6B8A', '#6D5578', '#4E6E5B', '#7A6440', '#4B5275', '#7A4F52'];

  const SPEECH_RE = /([가-힣\u4e00-\u9fff]{1,10})(이|가|께서)\s+([^"'.!?]{0,45}?)(말하였|말했|말하|물었|물어|대답하|대답했|이르되|이르시|외치|부르짖|여쭈|명하|명령하|일렀|전하|가르치|대답|말씀하|가로되|가라사대|일러)/g;
  /* '천사는 … 말하였다'처럼 주제 조사(은/는)를 쓴 화자 (v1.11.6) —
     낱말이 두 글자 이상이고 사람·천사 자리에 오는 말일 때만 화자로 봅니다 */
  const SPEECH_TOPIC_RE = new RegExp('([가-힣\u4e00-\u9fff]{2,10})(은|는)\\s+([^"\'.!?]{0,45}?)(?:' +
    '말하였|말했|말하|말한다|말합니다|물었|물어|대답하|대답했|이르되|이르시|외치|부르짖|여쭈|' +
    '명하|명령하|일렀|전하|가르치|대답|말씀하|가로되|가라사대)', 'g');
  const TOPIC_STOP = /^(것|이것|그것|저것|무엇|모든|오직|이에|그러나|그러므로|그런즉|이때|그때|이날|그날|오늘|내일|저녁|아침|말|말씀|이같|누구|어느|만일|진실로|무릇)$/;
  /* '여자에게는'·'남자에게는'처럼 여격·부사격에 주제 조사가 붙은 꼴은 주어가 아닙니다 */
  const TOPIC_OBJ = /(에게|께|더러|한테|에|로|으로|에서|부터|까지|처럼|보다)$/;
  const DIVINE_SUBJ = /하나님|하느님|주님|여호와|예수|그리스도|성령|주 하나님/;
  /* 천사 — 호칭·이름·모습 (v1.11.6). '사자'·'그룹'은 맹수·무리·지명과
     글자가 같아, 앞말이 여호와·하나님·주일 때만 천사로 봅니다. */
  const ANGEL_SUBJ = /^(천사|천사들|천사장|天使|天使들|使者|가브리엘|미가엘|그룹|그룹들|스랍)$/;
  const ANGEL_PRE = /(여호와|하나님|주님|주|耶和華|主)의\s*$/;
  const ANGEL_EN = /(^|[^A-Za-z])(angel|angels|archangel|Gabriel|Michael|cherub|cherubim|cherubims|seraph|seraphim)\b/i;
  /* 영문 화자 — 'the angel said' · 'the LORD God said' · 'Jesus said'처럼
     주어와 말하기 동사가 한 문장 안에서 가까울 때만 봅니다 (v1.11.6) */
  const SPEECH_EN = /\b(angel|angels|archangel|Gabriel|Michael|the LORD God|LORD God|the LORD|LORD|the Lord|God|Jesus|Christ)\b[^.!?]{0,32}?\b(said|say|says|saith|answered|answer|spoke|spake|cried|asked)\b/i;
  /* 영문에서 사람이 말한 자리 — 'And he said' · 'The woman said' */
  const EN_OTHER = /\b(he|she|they|the man|the woman|the serpent|the disciples|his disciples|Peter|Paul|Moses)\b[^.!?]{0,32}?\b(said|say|says|answered|spoke|cried|asked)\b/i;

  function isNT(bookId) { return Number(bookId) >= NT_FROM; }

  /* ---------- 구약 연결 주석 ---------- */
  const XR_LEVEL = { 3: '가까운 대응', 2: '뚜렷한 암시', 1: '주제 반향' };

  function xrBadge(vn, count) {
    return '<button type="button" class="xr" data-xr="' + vn + '" title="' +
      vn + '절 구약 연결 주석 ' + count + '개" aria-label="' + vn +
      '절 구약 연결 주석 ' + count + '개 보기">구약</button>';
  }

  /* 절 번호 옆에 붙일 배지 (이 절에 주석이 있을 때만) */
  function xrFor(vn, ctx) {
    if (!ctx.xmap || ctx.showXref === false) return '';
    const n = ctx.xmap[Number(vn)];
    return n ? xrBadge(vn, n) : '';
  }

  /* ---------- 개역난외주 ----------
     사용자가 불러온 개역난외주 TXT 안에는 난외주가 이렇게 들어 있습니다.
        ⟦N|번호|기호|어구|설명⟧   예) ⟦N|0|②|소원은|사모가⟧
     기호가 비어 있으면 소제목 상호참조(〔소제목〕 …)나 시편 표제처럼 가리킬
     낱말이 없는 난외주입니다. 본문 글자는 건드리지 않고 표시만 걷어 냅니다. */
  const NOTE_SRC = /⟦N\|(\d+)\|([^|⟧]*)\|([^|⟧]*)\|([^⟧]*)⟧/g;
  const NOTE_TOK = /\u0001N\|(\d+)\|([^|\u0002]*)\|([^|\u0002]*)\|([^\u0002]*)\u0002/g;
  const NOTE_STORE = {};        // '책|장' → {절: [{i, mark, phrase, gloss}]}

  function noteList(text) {
    const out = [];
    if (text == null) return out;
    const s = String(text);
    NOTE_SRC.lastIndex = 0;
    let m;
    while ((m = NOTE_SRC.exec(s))) {
      out.push({ i: Number(m[1]), mark: m[2], phrase: m[3], gloss: m[4], kind: m[2] ? 'word' : 'head' });
    }
    return out;
  }

  function collectNotes(chObj) {
    const map = {};
    for (const blk of (chObj && chObj.b) || []) {
      for (const v of blk.vs || []) {
        const raw = v.t !== undefined ? v.t : (v.l || []).join(' ');
        const list = noteList(raw);
        if (list.length) map[v.n] = list;
      }
    }
    return map;
  }

  /** 지금 그린 장의 한 절 난외주 (시트에서 씁니다) */
  function notesOf(bookId, chap, vn, key) {
    const map = NOTE_STORE[key || (String(bookId) + '|' + String(chap))];
    return (map && map[Number(vn)]) || [];
  }

  /* 절 번호 옆 ✦난외주 배지 */
  function noteBadge(vn, ctx) {
    if (ctx.showNotes === false || !ctx.noteMap) return '';
    const list = ctx.noteMap[Number(vn)];
    if (!list || !list.length) return '';
    return '<button type="button" class="xn" data-note="' + vn + '" title="' + vn +
      '절 난외주 ' + list.length + '개" aria-label="' + vn + '절 난외주 ' + list.length +
      '개 보기">난외주</button>';
  }

  /* 낱말 뒤 작은 기호(①) — 누르면 난외주 시트 */
  function noteBtn(n, vn, ctx) {
    if (ctx.showNotes === false) return '';
    if (!n.mark) return '';        // 소제목 참조처럼 본문에 붙일 기호가 없는 난외주는 배지로만
    const mark = n.mark;
    return '<button type="button" class="nb" data-note="' + (vn || 0) + '" data-ni="' + n.i +
      '" title="난외주 ' + esc(n.mark ? n.mark + ' ' : '') + esc(n.phrase || '') + ' → ' +
      esc(n.gloss) + '" aria-label="난외주 보기">' + esc(mark) + '</button>';
  }

  function xrRefBtn(r) {
    const label = esc(r.bk + ' ' + r.ch + (r.vs ? ':' + r.vs : ''));
    return '<button type="button" class="xr-ref" data-ot="' + r.bid + '|' + r.ch + '|' +
      esc(r.vs || '1') + '" title="' + esc(r.name) + ' ' + r.ch + (r.vs ? ':' + r.vs : '') + ' 로 이동">' +
      label + '</button>';
  }

  /* 장 끝에 펼쳐 보는 주석 목록 — 모티프 · 구약 구절 · 강도 · 해설 */
  function xrefChapterHtml(items) {
    if (!items || !items.length) return '';
    let html = '<details class="xr-chap" id="xrChap">' +
      '<summary><span class="xrc-ttl">구약 연결 주석</span>' +
      '<span class="xrc-sub">' + items.length + '항목 · 눌러 펼치기</span></summary>' +
      '<div class="xrc-body">';
    for (const it of items) {
      html += '<article class="xrc-item">' +
        '<div class="xrc-head">' +
          '<button type="button" class="xrc-v" data-xr="' + Number(String(it.lbl).split('-')[0]) + '">' +
            esc(it.lbl) + '절</button>' +
          '<span class="xrc-motif">' + esc(it.motif) + '</span>' +
          '<span class="xrc-lvl l' + it.level + '">' + (XR_LEVEL[it.level] || '') + '</span>' +
        '</div>' +
        '<div class="xrc-refs">' + (it.refs || []).map(xrRefBtn).join('') + '</div>' +
        '<p class="xrc-note">' + esc(it.note) + '</p>' +
      '</article>';
    }
    return html + '</div></details>';
  }

  /* 한 절(또는 절 범위)의 주석 카드 — 시트·패널에서 씁니다 */
  function xrefVerseHtml(items, verseText) {
    if (!items || !items.length) return '<div class="empty">이 절에는 구약 연결 주석이 없습니다</div>';
    let html = verseText ? '<p class="xrv-text">' + esc(verseText) + '</p>' : '';
    html += items.map(it => '<article class="xrc-item">' +
        '<div class="xrc-head"><span class="xrc-v static">' + esc(it.lbl) + '절</span>' +
          '<span class="xrc-motif">' + esc(it.motif) + '</span>' +
          '<span class="xrc-lvl l' + it.level + '">' + (XR_LEVEL[it.level] || '') + '</span></div>' +
        '<div class="xrc-refs">' + (it.refs || []).map(xrRefBtn).join('') + '</div>' +
        '<p class="xrc-note">' + esc(it.note) + '</p></article>').join('');
    return html;
  }

  function chip(id, fnTable) {
    const rec = fnTable && fnTable[Number(id)];
    const letter = rec ? rec[0] : String.fromCharCode(97 + (Number(id) % 26));
    return '<button class="fn" data-fn="' + id + '">' + esc(letter) + '</button>';
  }

  /* ---------- 따옴표 없는 한국어 본문의 대화 자동 분리 ----------
     개역개정·개역한글·개역개정 국한문·개역난외주·개역개정(원어)처럼 본문에
     큰따옴표가 없는 번역본은, 발화 도입어(이르시되·가라사대…) 뒤에서 대화를
     열고 인용 종결구(…라 하시니 · …니라 하시고) 앞에서 닫아, 대화를 들여쓴
     블록(.dq)으로 나눕니다. 원문에 없는 따옴표는 넣지 않고(⟨i.qm⟩ 없음),
     원어·난외주 토큰(⟦H430⟧) 안은 건드리지 않습니다. */
  const AUTO_OPEN_SRC = '이르시기를|이르기를|말씀하시기를|묻기를|아뢰기를|대답하시되|말씀하시되|' +
    '대답하되|고하되|증언하되|선포하되|부르짖되|명령하되|이르시되|가라사대|' +
    '여짜오되|여쭈오되|묻되|아뢰되|외치되|명하되|전하되|여쭈되|이르되|가로되|말하시되|말하되|물으시되';
  const AUTO_OPEN_RE = new RegExp(AUTO_OPEN_SRC, 'g');
  const AUTO_HONOR = /이르시|말씀하시|대답하시|여쭈오|물으시|가라사대/;
  const AUTO_TERM_SRC = '하시니라|하시니|하시고|하시매|하시며|하시더라|하시도다|하셨느니라|하셨더라|' +
    '하셨으니|하셨나니|하셨도다|하셨다|하셨더니|하시더니|하였더니|하더니|하신대|하시기로|' +
    '하였느니라|하였더라|하였으니|하였으나|하였으며|하였고|' +
    '하였도다|하였노라|하였나이다|하노라|하니라|하더라|하느니라|하는도다|하니|하매|하며|하고|하나';
  const AUTO_TERM_RE = new RegExp(AUTO_TERM_SRC, 'g');
  // 인용이 끝난 자리 — 종결구 앞 낱말이 이 꼴로 끝나야 대화가 닫힙니다
  const AUTO_FINAL = /(라|다|냐|까|세|오|요|죠|자|지|소서|지어다|도다|로다|구나|니다|이다|니까|습니까)$/;
  // 장소·시간 조사 뒤의 '이르다(도달하다)'는 발화가 아닙니다 (그 곳에 이르되 …)
  const AUTO_ARRIVE = /(곳|성전|성읍|마을|광야|우물|동산|바다|강|기한|저녁|아침|낮|밤)(에|까지|로|으로)$/;
  // 새 서사 — 주어 + 발화 동사 (… 여자가 이르되 …)
  const AUTO_SUBJ = new RegExp('([가-힣]{1,10})(이|가|께서|은|는)[\\s\\u0003]+[^.!?\\n]{0,45}?(?:' +
    AUTO_OPEN_SRC + ')', 'g');
  // 이어지는 서사의 접속 표지 — 앞 절의 대화를 여기서 닫습니다
  const AUTO_NEW = /^(이에|그 때에|이 때부터|그 후에|이 후에|그런데|그 날에|그 무렵)[\s\u0003]/;
  // 앞 절이 맺은 문장 뒤에 새 서사가 시작되는지 볼 때 쓰는 말
  const AUTO_CONT = new RegExp('^(내|네|나|너|너희|우리|저|제|그|그들|이|이것|그것|저것|무엇|아무|' +
    '누구|모든|각|온|당신|자기|스스로|여기|거기|오늘|이제|내일|또|그러나|그러므로|그런즉|' +
    '이는|이같|이렇|그렇|어떤|어느|만일|오직|진실로|누구든지|무릇|하나님|하느님|여호와|주|' +
    '예수|그리스도|성령|인자|하늘|땅|아버지|아들)$');
  const AUTO_CONN = /(요|고|며|니|서|면|야|나|지|데|러|려|아|어|여|매)$/;
  const AUTO_ADDR = /(너희|너는|너를|너의|네가|네게|네|내가|내게|나를|나의|우리|당신|자네)/;
  // 계보·명단의 줄 — 대화가 열려 있어도 여기서는 서사로 돌립니다
  const AUTO_LIST = /(명이요|명이라|명이니|자손이요|아들이요|손자요|이상은|계보|명수는)/;

  /* ⟦…⟧ 토큰을 같은 길이의 자리표로 가린 글자열 (패턴은 원문 위치 그대로 찾습니다) */
  function maskTokens(text) {
    let out = '';
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '⟦') {
        const j = text.indexOf('⟧', i);
        if (j > i) { out += '\u0003'.repeat(j - i + 1); i = j; continue; }
      }
      out += text[i];
    }
    return out;
  }

  /* ⟦H430⟧ → \u0001H430\u0002 (parseRuns 와 같은 꼴) */
  function toTokenText(s) {
    if (s.indexOf('⟦') < 0) return s;
    let out = '';
    for (let i = 0; i < s.length; i++) {
      if (s[i] === '⟦') {
        const j = s.indexOf('⟧', i);
        if (j > i) { out += '\u0001' + s.slice(i + 1, j) + '\u0002'; i = j; continue; }
      }
      out += s[i];
    }
    return out;
  }

  /* 이 절에 진짜 대화 따옴표가 있는가 (원어 표기본의 "⟦G1437⟧ 자리표는 빼고) */
  function hasQuotes(text) {
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch !== '"' && ch !== "'" && ch !== '\u201c' && ch !== '\u201d' &&
          ch !== '\u2018' && ch !== '\u2019') continue;
      if (ch === '"' || ch === '\u201c' || ch === '\u201d') {
        let p = i - 1, n = i + 1;
        while (p >= 0 && text[p] === ' ') p--;
        while (n < text.length && text[n] === ' ') n++;
        if (text[p] === '⟧' || text[n] === '⟦') continue;   // 원어 표기본의 표 어긋난 따옴표
        return true;
      }
      /* 작은따옴표 — 빈 짝('')은 원어 변환 자국이지 인용이 아닙니다
         (개역개정(원어) 눅 1:62의 '' 하나로 눅 1장 전체가 뒤집히던 자리).
         영문 소유격·축약형(don't, brother's)도 인용이 아닙니다. */
      if (ch === "'") {
        if (text[i + 1] === "'") { i++; continue; }
        const p2 = text[i - 1] || '', n2 = text[i + 1] || '';
        if (/[A-Za-z]/.test(p2) && /[A-Za-z]/.test(n2)) continue;
        return true;
      }
      return true;
    }
    return false;
  }

  /* 장 전체에 대화 따옴표가 없을 때만 자동 분리를 켭니다 */
  function chapterHasQuotes(chObj) {
    if (chObj && chObj.q) return true;      // 파서가 인용 박스를 빼기 전에 센 값
    for (const blk of (chObj && chObj.b) || []) {
      for (const v of blk.vs || []) {
        const raw = v.t !== undefined ? v.t : (v.l || []).join(' ');
        if (hasQuotes(raw)) return true;
      }
    }
    return false;
  }

  /* ---------- 역본(책) 단위 따옴표 판정 (v1.11.6) ----------
     원어 표기본에는 원문에 없는 따옴표 자국이 남아 있습니다. 장 단위로만 보면
     그 한 글자 때문에 그 장이 '따옴표 역본'으로 뒤집혀 자동 대화 분리가 꺼집니다.
     그래서 그 책(역본)의 장 가운데 따옴표가 있는 장의 비율을 먼저 보고, 거의 없는
     책은 장과 상관없이 따옴표 없는 역본으로 봅니다. 진짜 따옴표 역본(표준새번역·
     새한글·쉬운말·ESV·NASB…)은 79~91%의 장에 따옴표가 있어 그대로입니다. */
  const BOOK_QUOTE = (typeof WeakMap === 'function') ? new WeakMap() : null;
  const QUOTE_LESS_RATIO = 0.35;

  function bookQuoteProfile(book) {
    if (!book || !book.ch) return { n: 0, q: 0, less: false };
    if (BOOK_QUOTE && BOOK_QUOTE.has(book)) return BOOK_QUOTE.get(book);
    let n = 0, q = 0;
    for (const ch of book.ch) {
      if (!ch) continue;
      n++;
      if (ch.q) { q++; continue; }
      let has = false;
      for (const blk of ch.b || []) {
        for (const v of blk.vs || []) {
          const raw = v.t !== undefined ? v.t : (v.l || []).join(' ');
          if (hasQuotes(raw)) { has = true; break; }
        }
        if (has) break;
      }
      if (has) q++;
    }
    const prof = { n: n, q: q, less: n > 0 && (q / n) < QUOTE_LESS_RATIO };
    if (BOOK_QUOTE) BOOK_QUOTE.set(book, prof);
    return prof;
  }

  const isSpaceAt = (s, i) => i < 0 || i >= s.length || s[i] === ' ';
  const isHangulAt = (s, i) => !!s && i >= 0 && i < s.length && s[i] >= '\uac00' && s[i] <= '\ud7a3';
  const isWordEdge = (s, i) => !isHangulAt(s, i);

  /* i 위치의 낱말 앞부분(토큰 자리표는 걷어 냄) */
  function wordBefore(mask, i) {
    let k = i - 1;
    while (k >= 0 && mask[k] === ' ') k--;
    while (k >= 0 && mask[k] === '\u0003') k--;      // 낱말 뒤에 붙은 원어 토큰
    let j = k;
    while (j >= 0 && mask[j] !== ' ' && mask[j] !== '\u0003') j--;
    return mask.slice(j + 1, k + 1);
  }

  /* 대화를 닫을 자리 — 인용 종결구 앞. {at, closed} */
  function autoClose(text, mask, from) {
    let at = text.length, closed = false;
    AUTO_TERM_RE.lastIndex = from;
    let m;
    while ((m = AUTO_TERM_RE.exec(mask))) {
      if (!isSpaceAt(mask, m.index - 1) && m.index > 0) continue;   // 낱말 중간의 '하고' 등
      if (!isWordEdge(mask, m.index + m[0].length)) continue;       // '하나' + '님' 같은 낱말 조각
      if (!AUTO_FINAL.test(wordBefore(mask, m.index))) continue;
      at = m.index; closed = true; break;
    }
    return { at: at, closed: closed };
  }

  /* from 뒤 첫 발화 도입어 — {start, sp, word} (sp: 대화가 시작하는 자리) */
  function autoOpener(mask, from) {
    AUTO_OPEN_RE.lastIndex = from;
    let m;
    while ((m = AUTO_OPEN_RE.exec(mask))) {
      if (!isSpaceAt(mask, m.index - 1)) continue;
      if (!isWordEdge(mask, m.index + m[0].length)) continue;
      if (AUTO_ARRIVE.test(wordBefore(mask, m.index))) continue;
      let k = m.index + m[0].length;
      while (k < mask.length && (mask[k] === '\u0003' || mask[k] === ' ')) k++;
      return { start: m.index, sp: k, word: m[0] };
    }
    return null;
  }

  /* 앞 절에서 열린 대화를 이 절에서 닫아야 하는가 */
  function autoNewTurn(mask, prevEnd) {
    let i = 0;
    while (i < mask.length && mask[i] === ' ') i++;
    if (i >= mask.length) return false;
    AUTO_OPEN_RE.lastIndex = i;
    const mo = AUTO_OPEN_RE.exec(mask);
    if (mo && mo.index === i && !AUTO_ARRIVE.test(wordBefore(mask, i))) return true;
    AUTO_SUBJ.lastIndex = 0;
    const ms = AUTO_SUBJ.exec(mask);
    if (ms && ms.index <= i + 12) return true;
    if (AUTO_NEW.test(mask.slice(i))) return true;
    if (AUTO_LIST.test(mask.slice(i))) return true;      // …명이요 / …의 아들이요 같은 명단
    // 앞 절이 문장을 맺었고(…하시니라 · …하더라) 이 절이 인물 주어로 시작하면서
    // 듣는 이에게 말하는 꼴(너희·내가)이 없으면 새 서사로 봅니다
    if (prevEnd && !AUTO_CONN.test(prevEnd)) {
      let k = i;
      while (k < mask.length && mask[k] !== ' ') k++;
      const w = mask.slice(i, k);
      const w2 = w.replace(/\u0003+$/, '');
      const mm = /^(.+?)(이|가|께서|은|는)$/.exec(w2);
      if (mm && mm[1].length >= 2 && !AUTO_CONT.test(mm[1]) && !AUTO_CONT.test(w2) &&
          !AUTO_ADDR.test(mask)) return true;
    }
    return false;
  }

  /* ⟦…⟧ 토큰을 걷어 낸 글자열 + 원문 위치 지도 (v1.11.6)
     원어 표기본은 낱말 안에 토큰이 끼어 있습니다 — '말씀⟦G3004⟧하시되'.
     그대로 찾으면 '말씀하시되'를 찾지 못해 눅 7:24 같은 자리가 빠집니다.
     토큰을 지운 글자열에서 도입어를 찾은 뒤, 지도로 원문 위치를 되찾습니다. */
  function cleanWithMap(text) {
    if (text.indexOf('⟦') < 0) return { s: text, map: null };
    const map = [];
    let out = '';
    for (let i = 0; i < text.length; i++) {
      if (text[i] === '⟦') {
        const j = text.indexOf('⟧', i);
        if (j > i) { i = j; continue; }
      }
      map.push(i);
      out += text[i];
    }
    return { s: out, map: map };
  }

  /* 절 하나 → 런 목록 (자동 대화: 'a' 열기 · 'a2' 이어짐 · '/' 닫기) */
  function autoRuns(rawText, ctx) {
    const st = ctx.state;
    if (!rawText) return [];
    if (hasQuotes(rawText)) {                    // 따옴표가 섞인 절은 기존 흐름 그대로
      const runs = [];
      if (st.adq) { runs.push({ type: '/' }); st.adq = false; st.adqSpan = false; }
      const pr = parseRuns(rawText, st);
      updateSpeaker(pr.filter(r => r.type === 'n').map(r => r.text).join(' '), st, ctx.bookId);
      return runs.concat(pr);
    }
    const cm = cleanWithMap(rawText);
    const text = cm.s;
    const at = (i) => (!cm.map ? i : (i < cm.map.length ? cm.map[i] : rawText.length));
    const mask = text;                           // 토큰을 걷어 냈으니 그대로 찾습니다
    const pieces = [];
    const runs = [];
    const seen = { c: 1 };
    let i = 0;

    if (st.adq) {
      let cont = true;
      if (st.emptyOpen) st.emptyOpen = false;             // 도입어만 있고 대화는 이 절부터
      else if (autoNewTurn(mask, st.prevEnd)) {           // 새 서사 — 직전 절 끝에서 닫음
        pieces.push(seen); st.adq = false; st.adqSpan = false; cont = false;
      }
      if (cont) {
        const stop = autoClose(text, mask, 0);
        if (stop.at > 0) {
          pieces.push({ k: 'a', s: 0, e: stop.at, open: !st.adqSpan });
          st.adqSpan = true;
        }
        if (stop.closed) { pieces.push(seen); st.adq = false; st.adqSpan = false; i = stop.at; }
        else i = text.length;
      }
    }

    while (i < text.length) {
      const op = autoOpener(mask, i);
      if (!op) { pieces.push({ k: 'n', s: i, e: text.length }); break; }
      const narr = text.slice(i, op.sp);
      const stop = autoClose(text, mask, op.sp);
      // 화자: 도입 문장의 주어 → 없으면 도입어의 높임말
      if (!updateSpeaker(narr, st, ctx.bookId)) {
        if (AUTO_HONOR.test(op.word)) st.speaker = isNT(ctx.bookId) ? 'jesus' : 'divine';
        else st.speaker = 'other';
      }
      pieces.push({ k: 'n', s: i, e: op.sp });
      if (stop.at > op.sp) {
        pieces.push({ k: 'a', s: op.sp, e: stop.at, open: true });
        st.adqSpan = true;
      }
      if (stop.closed) { pieces.push(seen); i = stop.at; st.adqSpan = false; }
      else {
        st.adq = true;
        st.emptyOpen = !(stop.at > op.sp);      // '입을 열어 … 이르시되'처럼 도입어로 끝난 절
        i = text.length; break;
      }
    }

    for (const p of pieces) {
      if (p.c) { runs.push({ type: '/' }); continue; }
      const body = toTokenText(rawText.slice(at(p.s), at(p.e)));
      if (!body) continue;
      if (p.k === 'n') runs.push({ type: 'n', text: body });
      else runs.push({ type: p.open ? 'a' : 'a2', text: body, open: !!p.open });
    }
    const tail = mask.replace(/\s+$/, '');
    const cut = tail.lastIndexOf(' ');
    st.prevEnd = tail.slice(cut + 1).replace(/\u0003/g, '');
    return runs;
  }

  /* ---------- 텍스트 → 런(따옴표 상태 유지) ----------
     run.type: 'n'(서사) 'q'(큰따옴표) 's'(작은따옴표) '/'(닫힘)          */
  function parseRuns(text, st) {
    const runs = [];
    let cur = { type: st.dq ? 'q' : (st.sq ? 's' : 'n'), lvl: st.dq ? (st.sq ? 2 : 1) : (st.sq ? 1 : 0), text: '' };
    /* 빈 인용 run 이라도 'open' 은 남깁니다. 절이 따옴표 하나로 끝나면
       (NASB 창 3:4 … 「"」) 그 span 이 열리지 않은 채 state.dq 만 켜져,
       다음 절에서 닫는 따옴표가 바깥 span 을 닫아 버리던 자리입니다. */
    const flush = () => { if (cur.text || cur.open) runs.push(cur); };
    let contAt = -1;
    {
      const openQ = st.dq ? '"' : (st.sq ? "'" : null);
      if (openQ) {
        let k = 0;
        while (k < text.length && text[k] === ' ') k++;
        if (text[k] === openQ) {
          let n = 0;
          for (let i = k; i < text.length; i++) if (text[i] === openQ) n++;
          if (n >= 2) contAt = k;
        }
      }
    }

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (i === contAt) continue;
      if (ch === '⟦') {
        const j = text.indexOf('⟧', i);
        if (j > i) {
          cur.text += '\u0001' + text.slice(i + 1, j) + '\u0002';
          i = j;
          continue;
        }
      }
      if (ch === '"') {
        if (st.dq) {
          flush();
          runs.push({ type: '/', lvl: st.lvl });
          st.dq = false; st.lvl = 0;
          cur = { type: st.sq ? 's' : 'n', lvl: st.sq ? 1 : 0, text: '' };
        } else {
          flush();
          st.dq = true; st.lvl = st.sq ? 2 : 1;
          cur = { type: 'q', lvl: st.lvl, text: '', open: true };
        }
        continue;
      }
      // 영어 본문의 소유격·축약형(brother's, don't)과 복수 소유격(sons', days')은 인용부호로 보지 않습니다
      const prevEn = /[A-Za-z]/.test(text[i - 1] || '');
      const nextEn = /[A-Za-z]/.test(text[i + 1] || '');
      if (ch === "'" && !(prevEn && (nextEn || !st.sq))) {
        if (st.sq) {
          flush();
          runs.push({ type: '/', lvl: st.dq ? 2 : 1 });
          st.sq = false;
          cur = { type: st.dq ? 'q' : 'n', lvl: st.dq ? 1 : 0, text: '' };
        } else {
          flush();
          st.sq = true;
          cur = { type: 's', lvl: st.dq ? 2 : 1, text: '', open: true };
        }
        continue;
      }
      cur.text += ch;
    }
    flush();
    return runs;
  }

  /* ---------- 화자 추적 ----------
     주어를 찾았으면 그 종류(jesus·divine·angel·other)를 state.speaker 에 넣고 true.
     천사는 파랑(화자)보다 금색이 먼저입니다 — 대화 블록에 'aw' 가 붙습니다. */
  function speakerKind(subj, before, bookId) {
    if (!subj) return null;
    if (ANGEL_SUBJ.test(subj)) return 'angel';
    if (/^(사자|使者)$/.test(subj) && ANGEL_PRE.test(before || '')) return 'angel';
    if (/예수|그리스도|메시아|인자/.test(subj)) return 'jesus';
    if (DIVINE_SUBJ.test(subj)) {
      return (isNT(bookId) && /주님/.test(subj) && !/하나님/.test(subj)) ? 'jesus' : 'divine';
    }
    return 'other';
  }

  /* 영문 화자 — 'the angel said' · 'Jesus said' · 'the LORD God said' */
  function englishSpeaker(narration, bookId) {
    if (!narration || !/[A-Za-z]/.test(narration)) return null;
    const m = SPEECH_EN.exec(narration);
    if (m) {
      const nm = m[1];
      if (/^(angel|angels|archangel|Gabriel|Michael)$/i.test(nm)) return 'angel';
      if (/^(Jesus|Christ)$/i.test(nm)) return 'jesus';
      if (/^the Lord$/.test(nm)) return isNT(bookId) ? 'jesus' : 'divine';
      return 'divine';
    }
    /* 'And he said' · 'The woman said' — 사람이 말한 자리 (앞 절 화자를 물려받지 않게) */
    if (EN_OTHER.test(narration)) return 'other';
    return null;
  }

  /* 화자 판정용 글자 — 원어·난외주 토큰을 걷어 냅니다
     ('천사⟦G32⟧가' → '천사가'처럼 토큰이 조사 앞을 갈라 놓기 때문) */
  function speechText(s) {
    return String(s == null ? '' : s)
      .replace(/⟦[^⟧]*⟧/g, '')
      .replace(/\u0001[^\u0001\u0002]*\u0002/g, '')
      .replace(/\u0005\d+\u0006/g, '');
  }

  function updateSpeaker(narration, st, bookId) {
    if (!narration) return false;
    narration = speechText(narration);
    if (!narration) return false;
    SPEECH_RE.lastIndex = 0;
    let m, last = null;
    while ((m = SPEECH_RE.exec(narration))) last = m;
    if (last) {
      const subj = last[1];
      st.speaker = speakerKind(subj, narration.slice(Math.max(0, last.index - 12), last.index), bookId) || 'other';
      return true;
    }
    /* '천사는 … 말하였다' — 주제 조사(은/는)를 쓴 화자 */
    SPEECH_TOPIC_RE.lastIndex = 0;
    let t2 = null;
    while ((m = SPEECH_TOPIC_RE.exec(narration))) {
      if (TOPIC_STOP.test(m[1]) || TOPIC_OBJ.test(m[1])) continue;
      t2 = m;
    }
    if (t2) {
      st.speaker = speakerKind(t2[1], narration.slice(Math.max(0, t2.index - 12), t2.index), bookId) || 'other';
      return true;
    }
    const en = englishSpeaker(narration, bookId);
    if (!en) return false;
    st.speaker = en;
    return true;
  }

  function headingHtml(text, ctx) {
    return esc(String(text).replace(/⟦N\|[^⟧]*⟧/g, '').replace(/⟦[HG]\d{1,4}[ab]?⟧/g, ''))
      .replace(/⟦(\d+)⟧/g, (_, id) => chip(id, ctx.fnTable));
  }

  /* ---------- 소제목 옆 연대 꼬리표 (v1.10.14) ----------
     연대 자료(data/chronology.json)는 번역본 소제목 문구가 아니라
     책·장·절 범위([장, 시작절, 끝절, 표기])로 적혀 있습니다.
     그 장의 소제목 절이 범위에 들어오면 표기를 붙이고, 같은 범위에
     소제목이 여럿이면 맨 처음 소제목에만 붙입니다(used).
     소제목이 없는 번역본·장에서는 아무것도 넣지 않습니다. */
  function eraListFor(chron, bookId, ch) {
    if (!chron) return null;
    const books = chron.books || chron;
    const rows = books[String(bookId)];
    if (!rows || !rows.length) return null;
    const out = [];
    for (const r of rows) {
      if (Number(r[0]) !== Number(ch)) continue;
      out.push({ v0: Number(r[1]), v1: Number(r[2]), era: String(r[3]), used: false });
    }
    return out.length ? out : null;
  }

  function eraOf(blk, ctx) {
    const list = ctx && ctx.eraList;
    if (!list || !blk || blk.v === null || blk.v === undefined) return '';
    const v = Number(blk.v);
    for (const e of list) {
      if (e.used) continue;
      if (v >= e.v0 && v <= e.v1) { e.used = true; return e.era; }
    }
    return '';
  }

  /* 소제목(블록)에 붙일 연대 꼬리표 — 인쇄 조판도 이 함수를 씁니다 */
  function eraHtml(blk, ctx) {
    const era = eraOf(blk, ctx);
    if (!era) return '';
    return '<span class="era" aria-label="연대 ' + esc(era) + '">' + esc(era) + '</span>';
  }

  /* ---------- 원어 표시(⟦H7225⟧) → 낱말 버튼 ----------
     원자료는 낱말 바로 뒤에 태그가 붙습니다('태초에⟦H7225⟧').
     색 입힌 HTML 에서 태그 앞의 마지막 낱말을 찾아 그 낱말만 감쌉니다.
     (색 규칙은 문장 전체로 먼저 계산하므로 색은 그대로입니다) */
  const ST_TOKEN = /\u0001([HG]\d{1,4}[ab]?)\u0002/g;

  /* HTML 을 [태그 | 글자 | 원어 토큰] 으로 나눈 뒤, 토큰 바로 앞 낱말만 감쌉니다.
     문자열 위치를 밀고 당기며 고치면 앞에서 넣은 버튼 때문에 뒤 위치가 틀어지므로
     조각 목록으로 만든 뒤 한 번에 이어 붙입니다.
     색 입힌 <span> 이 낱말을 '하나님' + '이' 처럼 가른 때는 조사 '이' 를 따로 감싸지 않고
     앞 요소까지 함께 감쌉니다(낱말 하나 = 버튼 하나). */
  const JOSA = /^(이|가|의|을|를|은|는|에|께|께서|에게|에게서|와|과|도|로|으로|만|들|부터|까지|에서|으로서|으로써|이라|이란|이며|이니|이신|이시|이요|이여|이었|이고|이나|이오|이야|란|라|며|니|여|요|나)$/;

  function wrapStrong(html, mode, ctxV) {
    if (html.indexOf('\u0001') < 0 && html.indexOf('\u0005') < 0) return html;
    const re = /<[^>]*>|\u0001([HG]\d{1,4}[ab]?)\u0002/g;
    const segs = [];
    let last = 0, m;
    while ((m = re.exec(html))) {
      if (m.index > last) segs.push({ t: 'x', s: html.slice(last, m.index) });
      if (m[1]) segs.push({ t: 'k', c: m[1] });
      else segs.push({ t: 'g', s: m[0] });
      last = m.index + m[0].length;
    }
    if (last < html.length) segs.push({ t: 'x', s: html.slice(last) });
    if (!segs.some(sg => sg.t === 'k')) return html;

    const startAt = {};   // 조각 번호 → {off, code}
    const endAt = {};     // 토큰 조각 번호 → code
    const isClose = (sg) => sg && sg.t === 'g' && sg.s.slice(0, 2) === '</';
    const isOpen = (sg) => sg && sg.t === 'g' && sg.s.charAt(0) === '<' && sg.s.charAt(1) !== '/';

    /* textSeg 바로 앞 요소의 시작 태그 (없으면 -1) */
    function openBefore(textSeg) {
      let k = textSeg - 1;
      if (isOpen(segs[k])) return k;
      if (!isClose(segs[k])) return -1;
      k--;
      while (k >= 0) {
        if (isOpen(segs[k])) return k;
        k--;
      }
      return -1;
    }

    for (let i = 0; i < segs.length; i++) {
      if (segs[i].t !== 'k') continue;
      const code = segs[i].c;
      let k = i - 1, skipped = 0;
      while (isClose(segs[k])) { skipped++; k--; }
      if (k < 0 || segs[k].t !== 'x') continue;
      const textSeg = k;
      // 난외주 자리표(\u0005n\u0006)·남은 토큰은 낱말로 치지 않습니다.
      // 원자료가 '하셨다 ⟦H1961⟧'처럼 토큰을 띄어 붙인 자리는 앞 낱말에 붙입니다
      const clean = segs[textSeg].s.replace(/(\u0005\d+\u0006|\u0001[^\u0001\u0002]*\u0002)+$/, '')
        .replace(/\s+$/, '');
      const mm = /(\S+)$/.exec(clean);
      if (!mm || !mm[1]) continue;
      let startSeg = textSeg, off = mm.index, closeAt = i;
      const o = openBefore(textSeg);
      let busy = false;
      for (const k2 in startAt) if (+k2 > o && +k2 <= textSeg) busy = true;
      if (skipped > 0) {
        // 태그 안쪽 낱말 — 요소가 곧 그 낱말이면 요소째, 아니면 안쪽에서
        if (o === textSeg - 1 && mm.index === 0) { startSeg = o; off = 0; }
        else { closeAt = i - skipped; }
      } else if (JOSA.test(mm[1]) && o >= 0 &&
                 segs[o + 1] && segs[o + 1].t === 'x' && !busy) {
        // '하나님' + '이' 처럼 색 span 이 가른 조사 — 앞 낱말과 함께 한 버튼
        startSeg = o; off = 0;
      }
      if (startAt[startSeg] || startAt[textSeg] || endAt[closeAt]) continue;
      startAt[startSeg] = { off: off, code: code };
      endAt[closeAt] = code;
    }
    if (!Object.keys(endAt).length) return html;

    let out = '';
    for (let i = 0; i < segs.length; i++) {
      const sg = segs[i];
      const st = startAt[i];
      const closeHere = !!endAt[i];
      const closeFirst = closeHere && isClose(sg);   // 닫는 태그 앞에서 닫습니다
      if (closeFirst) out += '</button>';
      if (sg.t === 'g') {
        if (st && st.off === 0) out += openBtn(st.code, ctxV);
        out += sg.s;
      } else if (sg.t === 'x') {
        if (st && st.off > 0) out += sg.s.slice(0, st.off) + openBtn(st.code, ctxV) + sg.s.slice(st.off);
        else if (st) out += openBtn(st.code, ctxV) + sg.s;
        else out += sg.s;
      }
      if (closeHere && !closeFirst) out += '</button>';
    }
    return out;
  }

  function openBtn(code, ctxV) {
    return '<button type="button" class="wst" data-strong="' + code + '"' +
      (ctxV ? ' data-v="' + ctxV + '"' : '') +
      ' title="' + code + ' 원어 보기">';
  }

  function inner(r, ctx) {
    /* 난외주 표시는 색 입히기 전에 빼 둡니다 — 어구 안의 이름·지명이
       색 span 으로 갈라지면 표시가 깨지기 때문입니다. */
    let src = r.text;
    const slots = [];
    if (src.indexOf('\u0001N|') >= 0) {
      src = src.replace(NOTE_TOK, (mm, i, mark, phrase, gloss) => {
        slots.push({ i: Number(i), mark: mark, phrase: phrase, gloss: gloss });
        return '\u0005' + (slots.length - 1) + '\u0006';
      });
    }
    /* 원어 토큰(⟦H430⟧→\u0001H430\u0002)과 각주·난외주 자리표를 색칠 전에 떼어 둡니다.
       토큰이 글자 사이에 끼면 '옷⟦G2440⟧에서'의 '에서'가 낱말 첫머리처럼 보여
       인명 '에서'로 칠해지기 때문입니다. 순수 한글 본문만 colorize()에 넘기고,
       색칠된 HTML 에 토큰을 원래 어절 위치에 되붙입니다(span 경계는 colorize 가 지킵니다). */
    const toks = [];
    if (src.indexOf('\u0001') >= 0 || src.indexOf('\u0005') >= 0) {
      let plain = '', last = 0, mt;
      const re = /\u0001[^\u0001\u0002]*\u0002|\u0005\d+\u0006/g;
      while ((mt = re.exec(src))) {
        plain += src.slice(last, mt.index);
        toks.push({ at: plain.length, text: mt[0] });
        last = mt.index + mt[0].length;
      }
      plain += src.slice(last);
      src = plain;
    }
    let html = colorize(src, Object.assign({}, ctx.opts, toks.length ? { tokens: toks } : null));
    html = html.replace(/\u0001(\d+)\u0002/g, (_, id) => chip(id, ctx.fnTable));
    const mode = ctx.strongMode || 'dot';
    if (mode === 'off') html = html.replace(ST_TOKEN, '');
    else html = wrapStrong(html, mode, ctx.curVerse);
    if (slots.length) {
      html = html.replace(/\u0005(\d+)\u0006/g, (_, k) => noteBtn(slots[Number(k)], ctx.curVerse, ctx));
    }
    // 낱말 하나에 원어 코드가 둘 붙은 자리(밴⟦G2192⟧⟦G1064⟧)나 이미 버튼이 된
    // 낱말에 띄어 붙은 코드는 풀리지 않고 남습니다 — 글자는 그대로 두고 표만 걷어 냅니다
    html = html.replace(/\u0001[^\u0001\u0002]*\u0002/g, '');
    if (ctx.autoDq) html = html.replace(/[⟦⟧]/g, '');
    return html;
  }

  /* ---------- 절 흐름 → HTML (따옴표 블록은 담화 전체를 감싼다) ---------- */
  function renderStream(vs, ctx, opts) {
    opts = opts || {};
    const inline = !!opts.inline;       // 시 · 편지 박스 안에서는 한 줄 흐름
    const headless = !!opts.headless;   // <p> 태그 없이
    let html = '';
    let prevN = ctx.prevVerse || 0;
    let first = true;

    // 앞 블록에서 열린 담화는 이 블록에서 다시 열어 이어 준다
    const auto = !!ctx.autoDq && !inline;      // 따옴표 없는 한국어 본문
    if (!ctx.qstack) ctx.qstack = [];
    let emitted = ctx.qstack.length;
    for (const cls of ctx.qstack) html += '<span class="' + cls + '">';

    for (const v of vs) {
      ctx.curVerse = v.n;
      const runs = auto ? autoRuns(v.t || '', ctx) : parseRuns(v.t || '', ctx.state);
      if (!auto) {
        const narration = runs.filter(r => r.type === 'n').map(r => r.text).join(' ');
        updateSpeaker(narration, ctx.state, ctx.bookId);
      }

      let pendingVn = (v.n !== prevN) ? '<sup class="vn" data-v="' + v.n + '">' + v.n + '</sup>' +
        xrFor(v.n, ctx) + noteBadge(v.n, ctx) : null;
      if (!pendingVn && !first) html += ' ';
      if (pendingVn && !first && !inline) html += ' ';

      for (const r of runs) {
        if (r.type === '/') {
          if (emitted > 0) { html += '</span>'; emitted--; if (ctx.qstack.length) ctx.qstack.pop(); }
          continue;
        }
        if (r.type === 'n') {
          if (pendingVn) { html += pendingVn; pendingVn = null; }
          html += inner(r, ctx);
          continue;
        }
        if (r.open) {
          let cls;
          if (r.type === 'a') {
            cls = 'dq' + speakerCls(ctx.state);
          } else if (r.type === 'q') {
            cls = (r.lvl >= 2 ? 'dq dq2' : 'dq') + (r.lvl >= 2 ? '' : speakerCls(ctx.state));
          } else {
            const long = (r.text || '').replace(/\u0001\d+\u0002/g, '').length >= 30;
            cls = (r.lvl >= 2 ? 'dq dq2 sq' : 'dq sq') + (long ? ' sqbox' : '') +
              (r.lvl >= 2 ? '' : speakerCls(ctx.state));
          }
          if (inline) cls += ' inl';
          ctx.qstack.push(cls); emitted++;
          html += '<span class="' + cls + '">';
          if (pendingVn && !inline) { html += pendingVn; pendingVn = null; }
          if (r.type !== 'a') html += '<i class="qm">' + (r.type === 'q' ? '"' : "'") + '</i>';
        }
        if (pendingVn) { html += pendingVn; pendingVn = null; }
        html += inner(r, ctx);
      }
      if (pendingVn) html += pendingVn;
      prevN = v.n;
      first = false;
    }
    while (emitted-- > 0) html += '</span>';
    // 문단 경계에서 대화를 닫습니다. 다만 인쇄처럼 절 하나씩(headless) 그릴 때는
    // 따옴표 블록과 같이 다음 절로 이어 줍니다.
    // 도입어로 끝난 절(… 이르시되)은 다음 절·시 블록에서 대화가 열리므로 열어 둡니다 (v1.11.6)
    if (auto && !headless) {
      if (!ctx.state.emptyOpen) { ctx.state.adq = false; ctx.state.adqSpan = false; }
      ctx.qstack.length = 0;
    }
    ctx.prevVerse = prevN;
    return headless ? html : '<p class="v">' + html + '</p>';
  }

  /* ---------- 시 ----------
     따옴표 없는 역본도 시 블록에서 대화를 나눕니다(v1.11.6, 눅 1:68 사가랴의
     예언 등). 대화 span 은 줄마다 닫고, 다음 줄에서 다시 열어 이어 줍니다
     — 줄(<span class="ln">)을 넘어 span 이 열린 채로 남지 않게 합니다. */
  function speakerCls(st) {
    const sp = st && st.speaker;
    return sp === 'jesus' ? ' jw' : sp === 'divine' ? ' dw' : sp === 'angel' ? ' aw' : '';
  }

  function renderPoemVerses(vs, ctx) {
    let html = '', prevN = ctx.prevVerse || 0;
    if (!ctx.qstack) ctx.qstack = [];
    const auto = !!ctx.autoDq;
    for (const v of vs) {
      ctx.curVerse = v.n;
      const lines = v.l || [];
      const stanza = (v.sb && prevN && v.n !== prevN) ? ' stanza' : '';
      let linesHtml = '';
      lines.forEach((ln) => {
        const runs = auto ? autoRuns(ln, ctx) : parseRuns(ln, ctx.state);
        if (!auto) {
          const narration = runs.filter(r => r.type === 'n').map(r => r.text).join(' ');
          updateSpeaker(narration, ctx.state, ctx.bookId);
        }
        let lh = '';
        let local = 0;
        // 앞 줄에서 열린 대화는 이 줄에서 다시 열어 이어 줍니다
        for (const cls of ctx.qstack) { lh += '<span class="' + cls + '">'; local++; }
        for (const r of runs) {
          if (r.type === '/') {
            if (local > 0) { lh += '</span>'; local--; ctx.qstack.pop(); }
            continue;
          }
          if (r.type === 'n') { lh += inner(r, ctx); continue; }
          if (r.open) {
            const spk = (r.lvl >= 2) ? '' : speakerCls(ctx.state);
            const cls = r.type === 'a'
              ? ('dq inl' + spk)
              : ('dq inl' + (r.lvl >= 2 ? ' dq2' : '') + (r.type === 's' ? ' sq' : '') + spk);
            ctx.qstack.push(cls); local++;
            lh += '<span class="' + cls + '">' +
              (r.type === 'a' ? '' : '<i class="qm">' + (r.type === 'q' ? '"' : "'") + '</i>');
          }
          lh += inner(r, ctx);
        }
        while (local-- > 0) lh += '</span>';
        linesHtml += '<span class="ln">' + lh + '</span>';
      });
      const g = (v.n !== prevN) ? v.n + xrFor(v.n, ctx) : '';
      html += '<div class="st' + stanza + '"><span class="gutter" data-v="' + v.n + '">' + g + '</span>' +
        '<div class="lines">' + linesHtml + noteBadge(v.n, ctx) + '</div></div>';
      prevN = v.n;
    }
    ctx.qstack.length = 0;
    if (auto) {
      if (!ctx.state.emptyOpen) { ctx.state.adq = false; ctx.state.adqSpan = false; }
    }
    ctx.prevVerse = prevN;
    return html;
  }

  /* ---------- 렌더 문맥 ----------
     장 하나를 이어서 그릴 때 쓰는 상태(따옴표·화자·각주표)입니다.
     출력 조판처럼 블록을 잘라 다시 그릴 때도 같은 문맥을 넘겨 씁니다. */
  function makeCtx(book, chObj, opts) {
    opts = opts || { mode: 'all' };
    const ctx = {
      bookId: book.id, chap: chObj && chObj.n, opts, fnTable: (chObj && chObj.fn) || [],
      state: { dq: false, sq: false, lvl: 0, speaker: null }, prevVerse: 0, qstack: [],
      xmap: null, showXref: opts.showXref !== false,
      strongMode: opts.strongMode || 'dot',
      showNotes: opts.showNotes !== false,
      noteMap: collectNotes(chObj),
      // 대화 따옴표가 없는 한국어 본문(개역개정·개역한글·국한문·난외주·원어)은
      // 발화 도입어와 인용 종결구로 대화를 자동 분리합니다.
      // 장 하나에 남은 따옴표 자국 하나로 장이 뒤집히지 않도록, 그 책(역본)이
      // 따옴표를 거의 쓰지 않는 책이면 장과 상관없이 자동 분리를 켭니다 (v1.11.6)
      autoDq: opts.autoDq !== false && (bookQuoteProfile(book).less || !chapterHasQuotes(chObj)),
      eraList: eraListFor(opts.chronology, book.id, chObj && chObj.n)
    };
    // 장의 구약 연결 주석 → 절 번호별 개수 (배지 표시용)
    if (opts.xref && opts.xref.length) {
      ctx.xmap = {};
      for (const it of opts.xref) {
        const n = Number(String(it.lbl).split('-')[0]);
        if (n) ctx.xmap[n] = (ctx.xmap[n] || 0) + 1;
      }
    }
    return ctx;
  }

  /* ---------- 족보 조판 (v1.11.5) ----------
     구간(data 는 genealogy.js)에 든 절은 세대/가문 단위로 끊어 한 줄씩 놓고,
     은은한 교차 배경으로 묶습니다. 나머지 절은 지금처럼 문단으로 그립니다. */
  function hasGenealogy() {
    return !!(global.FLGenealogy && global.FLGenealogy.ready && global.FLGenealogy.ready());
  }

  /* 한 블록의 절들을 [보통 문단 | 족보 구간] 으로 이어지는 대로 나눕니다 */
  function genealogyRuns(vs, bookId, chap) {
    const out = [];
    let cur = null;
    for (const v of vs || []) {
      const cfg = hasGenealogy() ? global.FLGenealogy.at(bookId, chap, v.n) : null;
      if (cur && cur.cfg === cfg) { cur.vs.push(v); continue; }
      cur = { cfg: cfg, vs: [v] };
      out.push(cur);
    }
    return out;
  }

  function verseText(v) { return v.t !== undefined ? v.t : (v.l || []).join(' '); }

  /* 한 줄 — 절 번호는 그 절이 처음 나오는 줄에만 붙습니다(renderStream 이 판단) */
  function genLineHtml(line, ctx) {
    const body = renderStream([{ n: line.n, t: line.t }], ctx, { headless: true });
    return '<span class="gen-l' + (line.lv ? ' lv1' : '') + '">' + body + '</span>';
  }

  /* 한 묶음(세대·가문·한 절) = 얼룩말 줄무늬 한 칸 */
  function genUnitHtml(unit, ctx) {
    if (unit.plain) {
      return '<div class="gen-p"><p class="v">' +
        renderStream([{ n: unit.lines[0].n, t: unit.lines[0].t }], ctx, { headless: true }) + '</p></div>';
    }
    let html = '<div class="gen-u">';
    for (const line of unit.lines) html += genLineHtml(line, ctx);
    return html + '</div>';
  }

  /* 족보 구간 하나 → 묶음 목록 */
  function genUnits(vs, ctx, cfg) {
    const P = global.FLGenealogy.plan(vs.map(v => ({ n: v.n, t: verseText(v), v: v })), cfg);
    const out = [];
    for (const v of P.plain) {
      out.push({ plain: true, html: '<div class="gen-p"><p class="v">' +
        renderStream([{ n: v.n, t: v.t }], ctx, { headless: true }) + '</p></div>' });
    }
    for (const u of P.units) out.push({ plain: !!u.plain, html: genUnitHtml(u, ctx) });
    return out;
  }

  function genHtml(vs, ctx, cfg) {
    const units = genUnits(vs, ctx, cfg);
    if (!units.length) return '';
    // 전부 보통 문단(족보 표 앞뒤의 머리말)이면 표로 감싸지 않습니다
    if (!units.some(u => !u.plain)) return units.map(u => u.html).join('');
    let html = '<div class="gen" data-gen="' + cfg.m + '">';
    for (const u of units) html += u.html;
    return html + '</div>';
  }

  /* 문서·명부 상자(box) 안의 본문 — 족보 구간이면 표로 (느 7:6-73 '명부') */
  function boxBody(vs, ctx) {
    if (hasGenealogy() && ctx.bookId && ctx.chap) {
      const runs = genealogyRuns(vs, ctx.bookId, ctx.chap);
      if (runs.some(r => r.cfg)) {
        return runs.map(r => r.cfg ? genHtml(r.vs, ctx, r.cfg)
          : '<div class="p">' + renderStream(r.vs, ctx) + '</div>').join('');
      }
    }
    return renderStream(vs, ctx, { inline: true });
  }

  /* ---------- 장 ---------- */
  /* 한 블록 안에 토라포션 시작 절이 있으면 그 절 앞에서 블록을 끊고 배너를 넣습니다. */
  function blockHtml(blk, ctx, banners) {
    const poem = blk.k === 'po';
    const wrap = (vs) => poem
      ? '<div class="po">' + renderPoemVerses(vs, ctx) + '</div>'
      : '<div class="p">' + renderStream(vs, ctx) + '</div>';
    // 족보 구간 — 절 흐름을 구간별로 끊어 그립니다 (시 블록은 그대로)
    if (!poem && hasGenealogy() && ctx.bookId && ctx.chap) {
      const runs = genealogyRuns(blk.vs, ctx.bookId, ctx.chap);
      if (runs.some(r => r.cfg)) {
        let html = '';
        for (const r of runs) {
          if (!r.cfg) { html += wrap(r.vs); continue; }
          let pre = '';
          if (banners) for (const v of r.vs) if (banners[v.n]) pre += banners[v.n].html;
          html += pre + genHtml(r.vs, ctx, r.cfg);
        }
        return html;
      }
    }
    if (!banners) return wrap(blk.vs);

    const vs = blk.vs || [];
    const segs = [];
    let cur = { vs: [], banner: null };
    for (const v of vs) {
      if (banners[v.n]) {
        if (cur.vs.length) segs.push(cur);
        cur = { vs: [], banner: banners[v.n] };
      }
      cur.vs.push(v);
    }
    if (cur.vs.length) segs.push(cur);
    if (segs.length === 1 && !segs[0].banner) return wrap(blk.vs);
    return segs.map(s => (s.banner ? s.banner.html : '') + wrap(s.vs)).join('');
  }

  function renderChapter(book, chObjIn, opts) {
    /* 프레시룩 구조(data/freshlook-structure.json)가 있으면, 어떤 번역본이든
       옛 소제목·문단·상자를 걷어내고 프레시룩 소제목·단락·시가 연·상자로 다시 세웁니다 */
    const chObj = (global.FLStruct && global.FLStruct.ready())
      ? global.FLStruct.apply(book, chObjIn, opts) : chObjIn;
    const ctx = makeCtx(book, chObj, opts);
    // 시트(난외주)가 이 장의 표시를 다시 읽을 수 있게 남겨 둡니다
    // noteKey — 화면 분할 비교에서는 번역본마다 따로 보관합니다
    ctx.noteKey = opts.noteKey || (String(book.id) + '|' + String(chObj.n));
    NOTE_STORE[ctx.noteKey] = ctx.noteMap;
    const blocks = chObj.b || [];
    let banners = opts.torahBanners || null;
    let html = '';
    let sec1 = false, sec2 = false;
    let secIdx = 0;

    // 1절에서 시작하는 포션은 소제목보다 위(장 머리)에 배너를 둡니다
    if (banners && banners[1]) {
      html += banners[1].html;
      banners = Object.assign({}, banners);
      delete banners[1];
      if (!Object.keys(banners).length) banners = null;
    }

    /* 색 세 가지 — 기본 / 어두운 화면용 / 밝은 화면용 */
    const cols = (blk) => {
      const c = (global.FLStruct && global.FLStruct.colorOf && blk && blk.col)
        ? global.FLStruct.colorOf(blk.col) : null;
      return c || null;
    };
    const styleOf = (c, i) => c
      ? ' style="--oc:' + c[0] + ';--ocd:' + c[1] + ';--ocl:' + c[2] + '"' : (i >= 0 ? ' style="--oc:' + RAIL_COLORS[i % RAIL_COLORS.length] + '"' : '');

    const closeSec2 = () => { if (!sec2) return ''; sec2 = false; return '</div></section>'; };
    const closeSec1 = () => {
      let out = closeSec2();
      if (sec1) { sec1 = false; out += '</div></section>'; }
      return out;
    };
    const openSec1 = (blk, cont) => {
      let out = closeSec1();
      const c = cols(blk);
      const st = c ? styleOf(c) : styleOf(null, secIdx++);
      const title = blk && blk.t ? String(blk.t).replace(/⟦\d+⟧/g, '') : '';
      out += '<section class="sec' + (title ? '' : ' sec-norail') + '"' + st + '>' +
        (title ? '<div class="rail" aria-hidden="true"><span>' + esc(title) + '</span></div>' : '') +
        '<div class="sec-body">';
      sec1 = true;
      if (blk && !cont) {
        out += '<h2 class="h1">' + dot(blk) + headingHtml(blk.t, ctx) + eraHtml(blk, ctx) + '</h2>';
      }
      return out;
    };
    const openSec2 = (blk) => {
      if (!sec1) return openSec3(blk);
      let out = closeSec2();
      const c = cols(blk);
      out += '<section class="sec sec2"' + (c ? styleOf(c) : styleOf(null, secIdx++)) + '>' +
        '<div class="rail rail2" aria-hidden="true"></div>' +
        '<div class="sec-body">';
      sec2 = true;
      if (blk.ct) return out;      // 앞 장에서 이어지는 2단계 — 막대만 잇고 제목은 다시 쓰지 않습니다
      out += '<p class="h2">' + dot(blk) + headingHtml(blk.t, ctx) + eraHtml(blk, ctx) + '</p>';
      return out;
    };
    const dot = (blk) => {
      const c = cols(blk);
      return '<i class="hdot" aria-hidden="true"' + (c ? styleOf(c) : '') + '></i>';
    };
    const head3 = (blk) => '<p class="h3">' + dot(blk) + headingHtml(blk.t, ctx) + eraHtml(blk, ctx) + '</p>';
    function openSec3(blk) {
      return '<p class="h3">' + dot(blk) + headingHtml(blk.t, ctx) + eraHtml(blk, ctx) + '</p>';
    }

    for (const blk of blocks) {
      if (blk.k === 'h') {
        if (blk.l === 1) {
          html += openSec1(blk, blk.ct);
        } else if (blk.l === 2) {
          html += openSec2(blk);
        } else {
          html += head3(blk);
        }
        continue;
      }
      if (blk.k === 'p' || blk.k === 'po') {
        html += blockHtml(blk, ctx, banners);
      } else if (blk.k === 'lt') {
        if (banners) {
          for (const v of blk.vs || []) if (banners[v.n]) html += banners[v.n].html;
        }
        const cls = blk.bt === 'ins' ? 'box box-ins' : (blk.bt === 'quo' ? 'box box-quo' : 'box');
        html += '<div class="' + cls + '"><div class="box-ttl">' + esc(blk.ttl || '문서') + '</div>' +
          boxBody(blk.vs, ctx) + '</div>';
      }
    }
    html += closeSec1();
    return html;
  }

  global.FLRender = { renderChapter, makeCtx, renderStream, renderPoemVerses, RAIL_COLORS,
    xrefChapterHtml, xrefVerseHtml, XR_LEVEL, wrapStrong, ST_TOKEN, autoRuns,
    notesOf, noteList, noteBadge, eraHtml, eraListFor,
    hasQuotes, bookQuoteProfile, speakerKind, updateSpeaker, speakerCls,
    genealogyRuns, genHtml, genUnits, verseText, boxBody };
})(window);
