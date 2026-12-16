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

  const SPEECH_RE = /([가-힣\u4e00-\u9fff]{1,10})(이|가|께서)\s+([^"'.!?]{0,45}?)(?<![가-힣])(?:말하였|말했|말하|물었|물어|대답하|대답했|이르되|이르시|외치|부르짖|여쭈|명하|명령하|일렀|전하|가르치|대답|말씀하|가로되|가라사대|일러)/g;
  /* '천사는 … 말하였다'처럼 주제 조사(은/는)를 쓴 화자 (v1.11.6) —
     낱말이 두 글자 이상이고 사람·천사 자리에 오는 말일 때만 화자로 봅니다 */
  const SPEECH_TOPIC_RE = new RegExp('([가-힣\u4e00-\u9fff]{2,10})(은|는)\\s+([^"\'.!?]{0,45}?)(?:' +
    '(?<![가-힣])(?:말하였|말했|말하|말한다|말합니다|물었|물어|대답하|대답했|이르되|이르시|외치|부르짖|여쭈|' +
    '명하|명령하|일렀|전하|가르치|대답|말씀하|가로되|가라사대))', 'g');
  const TOPIC_STOP = /^(것|이것|그것|저것|무엇|모든|오직|이에|그러나|그러므로|그런즉|이때|그때|이날|그날|오늘|내일|저녁|아침|말|말씀|이같|누구|어느|만일|진실로|무릇)$/;
  /* '여자에게는'·'남자에게는'처럼 여격·부사격에 주제 조사가 붙은 꼴은 주어가 아닙니다 */
  const TOPIC_OBJ = /(에게|께|더러|한테|에|로|으로|에서|부터|까지|처럼|보다)$/;
  /* '말하는·가르치는·생각하는'처럼 동사 꼴이 주제 조사와 붙어 주어처럼 보이는 자리를
     가립니다 (v1.11.14). 마 5:22 '얼간이라고 말하는 사람은 …'에서 화자가 '말하'로
     바뀌어, 그 뒤부터 예수님 말씀의 빨강(.jw)이 풀리던 자리입니다. */
  const TOPIC_VERB = /(하|치|되)$/;
  const TOPIC_SPEECHWORD = /^(말하|말씀하|이르|대답하|가르치|물어|물었|외치|부르짖|여쭈|명하|전하|일러|일렀|묻)/;
  function topicIsVerb(w) { return TOPIC_VERB.test(w) || TOPIC_SPEECHWORD.test(w); }
  /* v1.11.27 — 공동번역·가톨릭의 '야훼'·'그분'도 하나님으로 봅니다 (창 18:29 대화 주인) */
  const DIVINE_SUBJ = /하나님|하느님|주님|여호와|야훼|예수|그리스도|성령|주 하나님|그분/;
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
    /* v1.11.23 — '…주리라 하신지라' (창 12:7). '하신지라'가 종결구에 없어 하나님이 이 땅을
       네 자손에게 주리라 하신 뒤의 서사(자기에게 나타나신 여호와께 그가 그 곳에서 제단을
       쌓고 · 창 12:8~9)가 하나님 말씀(.dq.dw) 안으로 빨려 들어갔습니다. */
    '하신지라|' +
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
  /* 앞 절이 물음(…느냐·…이까)으로 끝났으면 같은 화자가 이어 말하는 자리입니다 (v1.11.23 창 18:17~19).
     따옴표 없는 역본은 「내가 하려는 것을 아브라함에게 숨기겠느냐」 뒤 18~19절이 계속 하나님 말씀인데,
     다음 절이 인물 주어로 시작한다는 이유로 새 서사로 돌리면 말씀 블록이 17절에서 끊겼습니다. */
  const AUTO_CONN = /(요|고|며|니|서|면|야|나|지|데|러|려|아|어|여|매|냐)$/;
  /* 한 글자 이름(롯·셈·함·욥·옷)이 주어이고 다음 낱말이 서술 꼴이면 서사입니다.
     창 19:3 「롯이 간청하매」처럼 주어가 한 글자라 주어로 보지 못해, 앞 절 19:2 의 대화가
     열린 채 3~4절 서사가 대화 블록 안으로 빨려 들어가던 자리를 바로잡습니다 (v1.11.23). */
  const AUTO_NARR_PRED = /(하매|하니|하므로|하거늘|하더라|하니라|하여|해서|한지라|하였다|하시니라|하시매|하시고|하시더라|하셨다|하셨더라|되매|되어|되었|니다)$/;
  /* 높임 서술의 끝 — 주어가 가려져도 이 꼴로 맺으면 서사입니다 ('…들어가시니') */
  const AUTO_NARR_VERB = /(.{2,})(시니|시고|시매|시더라|시니라|셨다|셨더라|셨으니)$/;
  const AUTO_ADDR = /(너희|너는|너를|너의|네가|네게|네|내가|내게|나를|나의|우리|당신|자네)/;
  // 계보·명단의 줄 — 대화가 열려 있어도 여기서는 서사로 돌립니다
  const AUTO_LIST = /(명이요|명이라|명이니|자손이요|아들이요|손자요|이상은|계보|명수는)/;
  /* 말씀을 마치신 서사 — 「여호와께서 아브라함과 말씀을 마치시고 가시니」(창 18:33).
     여호와·하나님이 주어라도 «말씀을 마치시고·가시니»가 이어지면 그 절부터는 서사입니다.
     여호와·하나님은 화자의 말 안에서도 자주 주어로 나와(AUTO_CONT) 주어 규칙만으로는
     새 서사를 가릴 수 없어, «말씀을 마치»라는 맺음말을 따로 봅니다 (v1.11.24). */
  const AUTO_DISC_END2 = /(여호와|하나님|주|예수)[^.!?]{0,40}?(?:말씀|말|이야기|비유|명령)[^.!?]{0,10}?(?:마치|끝내)(?:시|셨|신)/;
  /* 말씀의 끝 — '예수께서 이 말씀을 마치시매'(마 7:28) · '명하기를 마치시고'(마 11:1)
     · '이 모든 비유를 마치신 후에'(마 13:53)처럼 예수님이 말씀을 마치셨다는 서술이
     나오면 그 자리에서 대화를 닫습니다 (v1.11.14). '마치시매'는 앞말 '마치'에 붙어
     있어 종결구 목록(하시매…)으로는 잡히지 않습니다. */
  const AUTO_DISC_END = /예수님?[^.!?]{0,60}?(?:마치|끝내)(?:시|셨|신)/;
  function autoDiscourseEnd(mask) {
    const m = AUTO_DISC_END.exec(mask || '');
    return m ? m.index : -1;
  }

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

  /* 대화를 닫을 자리 — 인용 종결구 앞. {at, closed}
     honorOnly 이면 높임말 종결구(하시니라·하셨느니라 …)만 닫는 자리로 봅니다 (v1.11.11).
     예수님·하나님의 대화는 '…라 하였느니라'처럼 안에 든 인용(사 6:9~10 · 마 13:14~15)의
     끝에서 닫히지 않고, 그 말씀 자체가 끝나는 '…하시니라'에서 닫혀야 합니다. */
  const AUTO_TERM_HONOR = /^(하시|하신|하셨)/;
  /* 인용 속 인용의 끝 (v1.11.18)
     창 3:3 '…너희가 죽을까 하노라 하셨느니라'에서 '하노라'는 여자가 하나님의 말씀을
     옮긴 1인칭 종결어미이고, 발화를 닫는 인용 종결구는 그 뒤의 '하셨느니라'입니다.
     종결구 후보 바로 뒤에 말을 전하는 동사(하시·하셨·하였·한다·하더)가 이어지면
     그 후보는 대화의 끝이 아니라 «인용 속 인용»의 끝이므로 넘깁니다. */
  const AUTO_SPEECH_NEXT = /^(?:하시|하셨|하였|한다|하더|하신)/;
  function wordAfter(mask, i) {
    let k = i;
    while (k < mask.length && (mask[k] === ' ' || mask[k] === '\u0003')) k++;
    const s = k;
    while (k < mask.length && mask[k] !== ' ' && mask[k] !== '\u0003') k++;
    return mask.slice(s, k);
  }

  function autoClose(text, mask, from, honorOnly) {
    let at = text.length, closed = false;
    AUTO_TERM_RE.lastIndex = from;
    let m;
    while ((m = AUTO_TERM_RE.exec(mask))) {
      if (!isSpaceAt(mask, m.index - 1) && m.index > 0) continue;   // 낱말 중간의 '하고' 등
      if (!isWordEdge(mask, m.index + m[0].length)) continue;       // '하나' + '님' 같은 낱말 조각
      if (honorOnly && !AUTO_TERM_HONOR.test(m[0])) continue;       // 인용 속 낱말의 끝
      /* '…할까 하노라' — 하노라는 인용을 맺는 말 자체입니다 (창 19:15 천사의 말
         「이 성의 죄악 중에 함께 멸망할까 하노라」). 앞 낱말이 까·랴로 끝나면 «하노라 뒤»에서
         닫습니다 — 잘라 내면 하노라가 대화 밖으로 나가고, 건너뛰면 뒤 서사가 대화 안으로
         빨려 들어갑니다 (v1.11.24).
         창 3:3 「죽을까 하노라 하셨느니라」는 위의 AUTO_SPEECH_NEXT 에서 먼저 걸러
         뒤의 하셨느니라 자리에서 닫히므로 그대로입니다. */
      if (m[0] === '하노라' && /(까|랴)$/.test(wordBefore(mask, m.index))) {
        at = m.index + m[0].length; closed = true; break;
      }
      if (!AUTO_FINAL.test(wordBefore(mask, m.index))) continue;
      // '…하노라 하셨느니라' — 뒤에 말을 전하는 동사가 이어지면 인용 속 인용의 끝입니다
      if (AUTO_SPEECH_NEXT.test(wordAfter(mask, m.index + m[0].length))) continue;
      at = m.index; closed = true; break;
    }
    return { at: at, closed: closed };
  }

  /* ---------- v1.11.28 — 탈님이 짚어 준 대화·문단 자리 ----------
     탈님은 2026-12-15 에 창세기 3·12·14·24·25·26·27장에서 «대화 블록이 어디서 닫히고
     어디서 이어지는가»를 낱말로 짚어 보냈습니다. 자동 분리는 규칙으로도 대부분 맞지만,
     「어찌할꼬 / 하고 가서」·「맹세하라 / 에서가」처럼 «인용이 끝나는 낱말»이 종결구 목록에
     없는 자리는 규칙만으로 갈라지지 않습니다. 그래서 그 자리만 표로 굳혀 둡니다.

       keep       이 절 첫머리에서 앞 대화를 닫지 않습니다 (이어지는 말)
       close a    a 글자 뒤(after:false 이면 앞)에서 대화를 닫습니다
       nest on/off a  a 앞뒤에서 겹인용(안쪽 수직선 .dq2)을 열거나 닫습니다
                  nest on 에 spk:'divine' 을 적으면 안쪽 인용이 「하나님 말씀」 색(.dw)입니다
       cut a      a 앞뒤에서 문단을 나눕니다 (같은 <p> 안의 빈 줄)
       closeEnd   이 절 끝에서 대화를 닫습니다

     낱말은 개역개정 본문 기준입니다 — 같은 낱말을 쓰는 개역한글·난외주·원어판에도
     같이 걸리고, 표기가 다른 역본(국한문 등)에서는 걸리지 않습니다. */
  const DQ_FIX = {
    /* v1.11.29 — 창 3:3 「하나님의 말씀에 …하노라」는 여자의 말(.dq) «안에» 든 하나님의 말씀입니다.
       그래서 「말씀에」 뒤에서 안쪽 수직선(.dq2, 하나님 말씀 색 .dw)을 열고 「하노라」 뒤에서 닫습니다
       (자동 분리가 「하노라」를 인용의 끝으로 보고 대화를 닫아 두므로, 안쪽 인용은 그 앞에서 닫아야 합니다).
       「하셨느니라」는 예전처럼 close 로 여자의 말(.dq) 안에 도로 당겨 옵니다. */
    '01|3|3':   [{ k: 'nest', a: '말씀에', on: 1, spk: 'divine' }, { k: 'nest', a: '하노라', on: 0, after: 1 },
                 { k: 'close', a: '하셨느니라' }],
    '01|12|12': [{ k: 'keep' }, { k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '아내라', on: 0, after: 1 }],
    '01|14|24': [{ k: 'keep' }],
    '01|24|7':  [{ k: 'keep' }, { k: 'nest', a: '이르시기를', on: 1 }, { k: 'nest', a: '하셨으니', on: 0 }],
    '01|24|8':  [{ k: 'keep' }, { k: 'closeEnd' }],
    '01|24|37': [{ k: 'keep' }, { k: 'nest', a: '이르되', on: 1 }, { k: 'nest', a: '하시기로', on: 0 }],
    '01|24|38': [{ k: 'keep' }, { k: 'nest', a: '하시기로', on: 0 }],
    '01|24|39': [{ k: 'keep' }, { k: 'nest', a: '여쭈되', on: 1 }, { k: 'nest', a: '어찌하리이까', on: 0, after: 1 }],
    '01|24|40': [{ k: 'keep' }, { k: 'nest', a: '이르되', on: 1 }, { k: 'nest', a: '하시기로', on: 0 }],
    '01|24|41': [{ k: 'keep' }, { k: 'nest', a: '하시기로', on: 0 }],
    /* 24:42~44 — v1.11.45 (탈님 12-16 22:29): 「42 말하기를 / 내 주인 아브라함의 하나님이여 …
       44 주신 자가 되리이다 / 하며」 — 종이 라반에게 보고하는 말(.dq) 안에서 자기 기도를
       겹인용(.dq2)으로 42절 「내 주인」부터 44절 「되리이다」까지 한 줄로 잇고, 「하며」는 바깥 대화입니다.
       (43절의 「청하기를」·44절 「당신은」 안쪽 인용은 이 한 줄에 묻혀 사라지므로 걷어 냈습니다.) */
    '01|24|42': [{ k: 'cut', a: '말하기를' }, { k: 'nest', a: '내 주인', on: 1, after: 0 }],
    '01|24|43': [{ k: 'keep' }],
    '01|24|44': [{ k: 'keep' }, { k: 'nest', a: '되리이다', on: 0, after: 1 },
                 { k: 'cut', a: '하며', after: 0 }],
    '01|25|22': [{ k: 'close', a: '어찌할꼬' }, { k: 'cut', a: '어찌할꼬' }],
    '01|25|30': [{ k: 'close', a: '먹게 하라' }, { k: 'cut', a: '먹게 하라' }],
    '01|25|33': [{ k: 'close', a: '맹세하라' }, { k: 'cut', a: '맹세하라' }],
    '01|26|5':  [{ k: 'keep' }, { k: 'close', a: '하시니라', after: 0 }, { k: 'cut', a: '하시니라', after: 0 }],
    /* 창 26:7 — 표는 아래 v1.11.40/41 한 곳으로 합쳤습니다 (v1.11.41 — 같은 절 키가
       두 번 있으면 뒤의 것이 앞의 것을 덮어 「말하기를」·「누이라」·줄 나눔이 사라졌습니다). */
    /* 창 27:1 — 탈님 12-16: 「1절 /내 아들아/하매 그가 이르되/내가 여기..」.
       「하매」는 이삭의 말이 아니라 서사입니다 — 대화를 「아들아」에서 닫습니다. */
    '01|27|1':  [{ k: 'close', a: '아들아', after: 1 }],
    '01|27|6':  [{ k: 'nest', a: '이르시기를', on: 1 }],
    '01|27|7':  [{ k: 'keep' }, { k: 'nest', a: '하라', on: 0, after: 1 }, { k: 'cut', a: '하셨으니', after: 0 }],
    '01|27|13': [{ k: 'closeEnd' }],
    '01|27|25': [{ k: 'close', a: '축복하리라' }, { k: 'cut', a: '축복하리라' }],

    /* ── v1.11.33 — 탈님이 2026-12-15 저녁에 보낸 창세기 18건 가운데 표가 없던 자리 ──
       (같은 목록의 24~50장 손 표는 아래 v1.11.30 줄들이 맡고, 여기서는 그때 빠졌거나
        이번에 자리가 달라진 절만 적습니다.) */
    /* 창 22:16~18 — 사자의 말(.dq) 안에 여호와의 말씀(.dq2, 하나님 색)이 든 겹인용.
       「준행하였음이니라」에서 안쪽을 닫고, 「하셨다」는 사자의 말, 「하니라」는 서술입니다. */
    /* ── v1.11.35 — 탈님이 2026-12-16 00:25에 보낸 창세기 단락·겹인용 ──
       「/」는 문단 나눔(cut), 「+」는 한 문단으로 잇기(p 목록에서 뺀다)입니다. */
    /* 창 22:1 — 「그를 부르시되 / 아브라함아 / 하시니」: 부르시되 뒤에서 하나님의 말이 열리고
       (도입어 목록에 없는 낱말이라 표로 엽니다), 「아브라함아」 다음 문단에서 서사로 돌아갑니다.
       v1.11.39 — 탈님 12-16: 「22장 1절/2절 여호와께서 이르시되/ 네 아들..」.
       아브라함의 대답 「내가 여기 있나이다」를 하나님 말씀 블록(.dw)에서 빼내 사람의 말로
       닫고(「있나이다」 뒤), 2절은 새 문단에서 시작합니다(freshlook-structure.json p). */
    '01|22|1':  [{ k: 'open', a: '부르시되', spk: 'divine' },
                 { k: 'close', a: '하시니', after: 0 }, { k: 'cut', a: '하시니', after: 0 },
                 { k: 'open', a: '이르되' }, { k: 'close', a: '있나이다', after: 1 }],
    /* 창 22:11 — 「아브라함아 아브라함아 / 하시는지라 아브라함이 이르되」 */
    '01|22|11': [{ k: 'close', a: '하시는지라', after: 0 }, { k: 'cut', a: '하시는지라', after: 0 }],
    '01|22|16': [{ k: 'open', a: '여호와께서', after: 0, spk: 'angel' },
                 { k: 'nest', a: '내가 나를', on: 1, after: 0, spk: 'divine' }],
    '01|22|17': [{ k: 'keep' }],
    '01|22|18': [{ k: 'keep' }, { k: 'nest', a: '하셨다', on: 0 }, { k: 'close', a: '하니라', after: 0 }],
    /* 창 22:20 — v1.11.36 (탈님 2026-12-16 확정): 「이 일 후에 어떤 사람이 아브라함에게 알리어
       이르기를」까지가 한 줄의 서사로 이어지고(대화는 «이르기를» 뒤에서 열림),
       「밀가가 … 자녀를 낳았다」만 일반 대화(.dq) 한 줄, 「하였더라」는 대화 밖 서사입니다.
       (예전에는 「알리어」에서 대화를 열고 그 안에 다시 겹인용(.dq2)을 열어 두 줄로 보였습니다.)
       이 절은 22:20~24 족보 명단(list) 안이라 문단(¶)이 아니라 «줄 나눔»입니다
       (genealogy.js LINE_X — 「이르기를」 뒤·「하였더라」 앞). */
    '01|22|20': [{ k: 'open', a: '밀가가', after: 0 },
                 { k: 'close', a: '하였더라', after: 0 }],
    /* 창 24:65 — 「누구냐」까지 리브가의 말, 「이는 내 주인이니이다」는 종의 말,
       「리브가가 너울을 …」은 새 문단의 서술 */
    '01|24|65': [{ k: 'close', a: '누구냐' }, { k: 'open', a: '이르되' }, { k: 'close', a: '주인이니이다' },
                 { k: 'cut', a: '리브가가', after: 0 }],
    /* 창 31:29 — 28절 라반의 말이 이어지고(.dq), 「말씀하시기를 … 말라」는 하나님 말씀(.dq2) */
    '01|31|29': [{ k: 'keep' }, { k: 'nest', a: '말씀하시기를', on: 1, spk: 'divine' },
                 { k: 'nest', a: '하셨느니라', on: 0 }],
    '01|31|30': [{ k: 'keep' }],
    /* 창 35:18 — 「베노니라」·「베냐민이라」는 부르는 말, 나머지는 서술 */
    '01|35|18': [{ k: 'open', a: '베노니라', after: 0 }, { k: 'close', a: '불렀으나', after: 0 },
                 { k: 'open', a: '베냐민이라', after: 0 }, { k: 'close', a: '불렀더라', after: 0 }],
    /* 창 38:22 — 「내가 그를 찾지 못하였고 … 이르기를」까지가 종의 보고(.dq),
       「거기에는 창녀가 없다」가 그 안의 인용(.dq2), 「하더이다」는 보고, 「하더라」는 서술
       (v1.11.35 에 «창녀가 없느니라 / 그가 유다에게로» 줄 나눔을 더해 아래 표로 합쳤습니다) */
    /* 창 41:43 — 「소리 지르기를 엎드리라 하더라」 — 「엎드리라」만 대화 */
    '01|41|43': [{ k: 'open', a: '지르기를' }, { k: 'close', a: '엎드리라' }],
    /* 창 50:11 — 「이는 애굽 사람의 큰 애통이라」까지가 백성의 말, 뒤는 서술 */
    '01|50|11': [{ k: 'open', a: '이르되' }, { k: 'close', a: '큰 애통이라' }],

    /* ── v1.11.30 — 창세기 24~50장 (탈님이 2026-12-15 16:56에 보낸 목록) ──
       낱말은 개역개정 본문 그대로입니다(다른 역본에서는 그 낱말이 없으면 그대로 지나갑니다).
       14·45·46·47절은 겹인용(안쪽 수직선)과 45~47절 대화 연결을 함께 잡았습니다. */
    '01|24|14': [{ k: 'keep' }, { k: 'nest', a: '청하건대', on: 1, after: 0 }, { k: 'nest', a: '마시게 하라', on: 0, after: 1 },
                 /* v1.11.45 — 탈님 12-16 22:29: 「…하리니 그의 대답이 / 마시라 … 마시게 하리라 / 하면 …」
                    「마시라 … 마시게 하리라」는 소녀의 대답이라 겹인용(.dq2) 수직선을 두르고,
                    「하면」부터는 다시 바깥 대화(종의 기도)입니다. */
                 { k: 'nest', a: '마시라', on: 1, after: 0 }, { k: 'nest', a: '마시게 하리라', on: 0, after: 1 },
                 { k: 'cut', a: '마시라', after: 0 }, { k: 'cut', a: '하면', after: 0 }],
    '01|24|45': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '마시게 하라', on: 0, after: 1 }],
    '01|24|46': [{ k: 'keep' }, { k: 'nest', a: '이르되', on: 1 }, { k: 'nest', a: '하리라', on: 0, after: 1 }],
    '01|24|47': [{ k: 'keep' }, { k: 'nest', a: '묻기를', on: 1 }, { k: 'nest', a: '딸이냐', on: 0, after: 1 },
                  { k: 'nest', a: '이르되', on: 1 }, { k: 'nest', a: '딸이라', on: 0, after: 1 }],
    '01|24|59': [{ k: 'close', a: '그들이 그 누이', after: 0 }],
    '01|24|60': [{ k: 'keep' }],
    '01|27|9':  [{ k: 'keep' }],
    '01|27|10': [{ k: 'keep' }, { k: 'closeEnd' }],
    /* v1.11.33 — 탈님 요청: 「내가 여기 있노라 내 아들아 네가 누구냐」 뒤에서 문단을 나누고
       19절을 그 문단에 잇습니다. 예전에는 「내 아버지여」 뒤에서 나눠 18절이 두 동강 났습니다. */
    '01|27|18': [{ k: 'open', a: '나아가서' }, { k: 'close', a: '내 아버지여' }, { k: 'cut', a: '누구냐' }],
    '01|29|15': [{ k: 'closeEnd' }],
        '01|31|11': [{ k: 'keep' }, { k: 'nest', a: '야곱아', on: 1, after: 0 }, { k: 'nest', a: '하기로', on: 0 },
                 { k: 'nest', a: '대답하기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    /* 창 31:12+13 — 하나님 말씀이 12절에서 13절 「돌아가라」까지 이어집니다(겹인용).
       「보았노라」에서 닫으면 13절 「나는 벧엘의 하나님이라 …」가 야곱의 말로 떨어집니다 (탈님 12-16). */
    '01|31|12': [{ k: 'keep' }, { k: 'nest', a: '이르시되', on: 1, spk: 'divine' }],
    '01|31|13': [{ k: 'keep' }, { k: 'nest', a: '돌아가라', on: 0, after: 1 }],
    '01|32|4':  [{ k: 'nest', a: '말하기를', on: 1 }],
    /* 창 32:9 — v1.11.45 (탈님 12-16 22:29): 「…명하시기를 / 네 고향, … 베풀리라 / 하셨나이다」.
       야곱의 기도(.dq) 안에 든 하나님의 말씀이라 「네 고향」부터 「베풀리라」까지가 겹인용(.dq2)입니다. */
    '01|32|9':  [{ k: 'cut', a: '명하시기를' },
                 { k: 'nest', a: '네 고향', on: 1, after: 0 }, { k: 'nest', a: '베풀리라', on: 0, after: 1 },
                 { k: 'cut', a: '하셨나이다', after: 0 }],
    /* 창 32:5 — 「… 원하나이다 / 하라 / 하였더니」: 안쪽 인용은 「원하나이다」에서 닫고,
       「하라」는 바깥 대화, 「하였더니」는 서사입니다 (v1.11.35). */
    '01|32|5':  [{ k: 'keep' }, { k: 'nest', a: '원하나이다', on: 0, after: 1 },
                 { k: 'cut', a: '하라', after: 0 }, { k: 'close', a: '하였더니', after: 0 },
                 { k: 'cut', a: '하였더니', after: 0 }],
    /* 창 32:11~12 — 「때문이니이다+12절 주께서 말씀하시기를 / 내가 반드시 … 많게 하리라 / 하셨나이다」:
       11절에서 닫지 않고 12절까지 야곱의 말이 이어지며, 그 안에 하나님 말씀(.dq2)이 듭니다. */
    '01|32|11': [{ k: 'keep' }],
    '01|32|12': [{ k: 'keep' }, { k: 'nest', a: '말씀하시기를', on: 1, spk: 'divine' },
                 { k: 'cut', a: '말씀하시기를' }, { k: 'nest', a: '하리라', on: 0, after: 1 },
                 { k: 'cut', a: '하셨나이다', after: 0 }],
    /* 창 32:17~18 — 「묻기를 / 네가 누구의 … 것이냐 / 하거든 18절 … 있나이다 / 하라 / 하고」 */
    '01|32|17': [{ k: 'nest', a: '묻기를', on: 1 }, { k: 'cut', a: '묻기를' },
                 { k: 'nest', a: '것이냐', on: 0, after: 1 }, { k: 'cut', a: '하거든', after: 0 }],
    '01|32|18': [{ k: 'keep' }, { k: 'nest', a: '대답하기를', on: 1 }, { k: 'cut', a: '대답하기를' },
                 { k: 'nest', a: '있나이다', on: 0, after: 1 }, { k: 'cut', a: '하라', after: 0 },
                 { k: 'close', a: '하고', after: 0 }],
    '01|32|20': [{ k: 'nest', a: '주의 종', on: 1, after: 0 }, { k: 'nest', a: '있다', on: 0, after: 1 },
                 { k: 'open', a: '내가 내', after: 0 }, { k: 'close', a: '받아 주리라' },
                 { k: 'cut', a: '함이었더라', after: 0 }],   // v1.11.35 — 「함이었더라」는 제 줄
    '01|32|30': [{ k: 'close', a: '함이더라', after: 0 }],   // v1.11.33 —「함이더라」는 대화 밖
    /* 창 37:17 — v1.11.45 (탈님 12-16 22:29): 「… 들으니 / 도단으로 가자 / 하더라 / 하니라 …」.
       어떤 사람의 말(.dq) 안에 든 「도단으로 가자」만 겹인용(.dq2), 「하더라」는 그 사람의 말,
       「하니라 요셉이 …」는 대화 밖 서술입니다. */
    '01|37|17': [{ k: 'cut', a: '들으니' },
                 { k: 'nest', a: '도단으로 가자', on: 1, after: 0 },
                 { k: 'nest', a: '가자', on: 0, after: 1 }, { k: 'cut', a: '가자', after: 1 },
                 { k: 'open', a: '하더라', after: 0 },
                 { k: 'close', a: '하니라', after: 0 },
                 { k: 'cut', a: '하니라', after: 0 }],
    '01|34|12': [{ k: 'closeEnd' }],
        /* 창 38:21~22 — 「… 창녀가 없느니라 / 그가 유다에게로 돌아와 이르되 …」: 뒷줄은 대화가 아니고
       새 문단에서 종의 보고가 다시 열립니다 (v1.11.35 — 탈님 12-16) */
    '01|38|22': [{ k: 'keep' }, { k: 'close', a: '그가 유다에게로', after: 0 },
                 { k: 'cut', a: '그가 유다에게로', after: 0 }, { k: 'open', a: '이르되' },
                 { k: 'nest', a: '이르기를', on: 1 },
                 { k: 'nest', a: '하더이다', on: 0 }, { k: 'close', a: '하더라', after: 0 }],
    '01|39|12': [{ k: 'close', a: '그러나', after: 0 }],    // v1.11.33 —「그러나」부터 서술
    '01|39|19': [{ k: 'close', a: '하는 말을', after: 0 }],
    '01|41|10': [{ k: 'keep' }],
    '01|41|11': [{ k: 'keep' }],
    '01|41|12': [{ k: 'keep' }],
    '01|41|13': [{ k: 'keep' }],
    '01|41|15': [{ k: 'keep' }, { k: 'close', a: '하더라' }],
    '01|41|22': [{ k: 'keep' }],
    '01|41|23': [{ k: 'keep' }],
    '01|41|24': [{ k: 'keep' }, { k: 'close', a: '없느니라' }],
    '01|41|25': [{ k: 'open', a: '아뢰되' }, { k: 'nest', a: '이르기를', on: 1 }],
    '01|41|26': [{ k: 'keep' }],
    '01|41|27': [{ k: 'keep' }],
    '01|41|28': [{ k: 'keep' }, { k: 'nest', a: '이것이라', on: 0, after: 1 }],
    '01|41|29': [{ k: 'keep' }, { k: 'open', a: '온 애굽 땅', after: 0 }],   // v1.11.33 — 29~36 요셉의 말
    '01|41|30': [{ k: 'keep' }],
    '01|41|31': [{ k: 'keep' }],
    '01|41|32': [{ k: 'keep' }],
    '01|41|33': [{ k: 'keep' }],
    '01|41|34': [{ k: 'keep' }],
    '01|41|35': [{ k: 'keep' }],
    '01|41|36': [{ k: 'keep' }, { k: 'closeEnd' }],
    /* 창 42:31~34 — 「이르되 / 우리는 … 땅에 있나이다 / 하였더니 … 이르되 / … 무역하리라 / 하더이다」
       형들이 야곱에게 아뢰는 말(.dq) 안에, 그들이 그 사람에게 한 말과 그 사람이 한 말이 겹인용(.dq2)으로 듭니다. */
    '01|42|31': [{ k: 'keep' }, { k: 'nest', a: '이르되', on: 1 }, { k: 'cut', a: '이르되' }],
    '01|42|32': [{ k: 'keep' }, { k: 'nest', a: '있나이다', on: 0, after: 1 }, { k: 'cut', a: '하였더니', after: 0 }],
    '01|42|33': [{ k: 'keep' }, { k: 'nest', a: '이르되', on: 1 }, { k: 'cut', a: '이르되' }],
    '01|42|34': [{ k: 'keep' }, { k: 'nest', a: '무역하리라', on: 0, after: 1 }, { k: 'cut', a: '하더이다', after: 0 },
                 { k: 'close', a: '하고', after: 0 }],
    '01|43|4':  [{ k: 'keep' }],
        '01|43|7':  [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '있느냐', on: 0, after: 1 }],
    /* 창 44:4~5 — v1.11.45 (탈님 12-16 22:29): 「… 따라 + 가서 그들에게 이르기를 / 너희가 …
       5절 … 악하도다 / 하라」. 요셉이 청지기에게 시킨 말(.dq)이 「따라 가서 그들에게 이르기를」까지
       끊기지 않고(hold — 자동 종결구로 닫지 않음) 이어지고, 그 안의 전할 말이 겹인용(.dq2)입니다. */
    '01|44|4':  [{ k: 'hold' },
                 { k: 'nest', a: '너희가', on: 1, after: 0 }, { k: 'cut', a: '너희가', after: 0 }],
    '01|44|5':  [{ k: 'keep' }, { k: 'nest', a: '악하도다', on: 0, after: 1 },
                 /* v1.11.43 — 「…악하도다 / 하라 / 6절 청지기가 …」 */ 
                 { k: 'cut', a: '하라', after: 0 }],
    '01|44|6':  [{ k: 'close', a: '청지기가', after: 0 }, { k: 'cut', a: '청지기가', after: 0 }],
    '01|44|10': [{ k: 'closeEnd' }],
        '01|44|14': [{ k: 'close', a: '유다와', after: 0 }, { k: 'cut', a: '유다와', after: 0 }],
    /* v1.11.41 — 창 44:18~34 는 유다의 한 대화입니다. 19~34절을 keep 으로 이어 붙이고,
       19·20절(「우리가 내 주께 아뢰되」까지)과 32~34절(「하였사오니」+33·34)을 끊지 않습니다. */
    '01|44|19': [{ k: 'keep' }, { k: 'nest', a: '물으시되', on: 1 }, { k: 'nest', a: '하시기에', on: 0 }],
        '01|44|20': [{ k: 'keep' }, { k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하였더니', on: 0 }],
    '01|44|21': [{ k: 'keep' }, { k: 'nest', a: '이르시되', on: 1 }, { k: 'nest', a: '하시기로', on: 0 }],
    '01|44|22': [{ k: 'keep' }, { k: 'nest', a: '말씀드리기를', on: 1 }, { k: 'nest', a: '죽겠나이다', on: 0, after: 1 }],
    '01|44|23': [{ k: 'keep' }, { k: 'nest', a: '말씀하시되', on: 1 }, { k: 'nest', a: '못하리라', on: 0, after: 1 }],
    '01|44|24': [{ k: 'keep' }],
    '01|44|25': [{ k: 'keep' }],
    '01|44|26': [{ k: 'keep' }, { k: 'nest', a: '이르되', on: 1 }, { k: 'nest', a: '없음이니이다', on: 0, after: 1 }],
    '01|44|27': [{ k: 'keep' }, { k: 'nest', a: '이르되', on: 1 }],
    '01|44|28': [{ k: 'keep' }],
    /* 27절 「이르되」부터 연 아버지의 인용(.dq2)은 29절 「하리라」 뒤에서 닫힙니다 */
    '01|44|29': [{ k: 'keep' }, { k: 'nest', a: '하리라', on: 0, after: 1 }],
    '01|44|30': [{ k: 'keep' }],
    '01|44|31': [{ k: 'keep' }],
    '01|44|33': [{ k: 'keep' }],
    '01|44|34': [{ k: 'keep' }, { k: 'closeEnd' }],
    /* 창 45:3 — v1.11.45 (탈님 12-16 22:29): 「… 살아 계시니이까(여기까지만 대화) / 형들이 …」.
       요셉의 말은 「살아 계시니이까」에서 닫고, 「형들이 그 앞에서 놀라서 …」는 서술입니다. */
    '01|45|3':  [{ k: 'close', a: '형들이', after: 0 }, { k: 'cut', a: '형들이', after: 0 }],
    '01|45|5':  [{ k: 'keep' }],
    '01|45|6':  [{ k: 'keep' }],
    '01|45|7':  [{ k: 'keep' }],
    '01|45|8':  [{ k: 'keep' }],
    '01|45|9':  [{ k: 'keep' }, { k: 'nest', a: '아뢰기를', on: 1 }],
    '01|45|10': [{ k: 'keep' }],
    '01|45|11': [{ k: 'keep' }, { k: 'nest', a: '하겠나이다', on: 0, after: 1 }],
    '01|45|12': [{ k: 'keep' }],
    '01|45|13': [{ k: 'keep' }, { k: 'close', a: '내려오소서' }],   // v1.11.33 —「하며」는 대화 밖
    '01|45|26': [{ k: 'close', a: '되었더이다' }],
    '01|46|31': [{ k: 'nest', a: '이르기를', on: 1 }],
    '01|46|32': [{ k: 'keep' }, { k: 'nest', a: '왔나이다', on: 0, after: 1 }],
    '01|46|33': [{ k: 'nest', a: '너희의 직업이', on: 1, after: 0 }, { k: 'nest', a: '무엇이냐', on: 0, after: 1 }],
    '01|46|34': [{ k: 'keep' }, { k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '그러하니이다', on: 0, after: 1 }],
    '01|47|16': [{ k: 'closeEnd' }],
        '01|47|22': [{ k: 'closeEnd' }],
        '01|48|1':  [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '병들었다', on: 0, after: 1 }],
    '01|48|2':  [{ k: 'keep' }],
    /* 창 48:4~7 — 「하셨느니라」부터 7절까지도 야곱의 말이라 회색 수직선 안에 있어야 합니다
       (탈님 12-16). 4절 「이르시되 … 하셨느니라」는 그 안의 겹인용(.dq2, 하나님 말씀)으로 바꿉니다. */
    '01|48|4':  [{ k: 'keep' }, { k: 'nest', a: '이르시되', on: 1, spk: 'divine' }, { k: 'nest', a: '하셨느니라', on: 0 }],
    '01|48|5':  [{ k: 'keep' }],
    '01|48|6':  [{ k: 'keep' }],
    '01|48|7':  [{ k: 'keep' }, { k: 'closeEnd' }],
    /* 창 49장 — 1절 「이르되」부터 27절까지 이어지는 야곱의 유언.
       아들별 절수대로 문단을 나누고(빈 줄) 대화 수직선은 27절까지 이어 붙입니다. */
    '01|49|2': [{ k: 'keep' }],
    '01|49|3': [{ k: 'keep' }],
    '01|49|4': [{ k: 'keep' }],
    '01|49|5': [{ k: 'keep' }],
    '01|49|6': [{ k: 'keep' }],
    '01|49|7': [{ k: 'keep' }],
    '01|49|8': [{ k: 'keep' }],
    '01|49|9': [{ k: 'keep' }],
    '01|49|10': [{ k: 'keep' }],
    '01|49|11': [{ k: 'keep' }],
    '01|49|12': [{ k: 'keep' }],
    '01|49|13': [{ k: 'keep' }],
    '01|49|14': [{ k: 'keep' }],
    '01|49|15': [{ k: 'keep' }],
    '01|49|16': [{ k: 'keep' }],
    '01|49|17': [{ k: 'keep' }],
    '01|49|18': [{ k: 'keep' }],
    '01|49|19': [{ k: 'keep' }],
    '01|49|20': [{ k: 'keep' }],
    '01|49|21': [{ k: 'keep' }],
    '01|49|22': [{ k: 'keep' }],
    '01|49|23': [{ k: 'keep' }],
    '01|49|24': [{ k: 'keep' }],
    '01|49|25': [{ k: 'keep' }],
    '01|49|26': [{ k: 'keep' }],
    '01|49|27': [{ k: 'keep' }],
    '01|49|28': [{ k: 'close', a: '이들은 이스라엘의', after: 0 }],
    '01|49|29': [],
    '01|49|30': [{ k: 'keep' }],
    '01|49|31': [{ k: 'keep' }],
    '01|49|32': [{ k: 'keep' }],
    '01|49|33': [{ k: 'close', a: '야곱이', after: 0 }],
    '01|50|4':  [{ k: 'keep' }],
    /* 창 50:5 — v1.11.45 (탈님 12-16 22:29, «아까 내 설명이 틀렸어 다시»):
       「/ 하였나니 / 나로 올라가서 … 오리이다 / 하라 / 하였더니 + 6절 바로가 …」.
       요셉의 말(.dq) 안에서 「나로 올라가서 … 오리이다」가 바로에게 전할 말이라 겹인용(.dq2)이고,
       「하라」는 바깥 대화, 「하였더니」는 서술이라 대화를 닫고 6절과 한 줄로 둡니다. */
    '01|50|5':  [{ k: 'keep' }, { k: 'cut', a: '하였나니', after: 0 },
                 { k: 'nest', a: '나로 올라가서', on: 1, after: 0 }, { k: 'cut', a: '나로 올라가서', after: 0 },
                 { k: 'nest', a: '오리이다', on: 0, after: 1 },
                 { k: 'cut', a: '하라 하였더니', after: 0 },
                 { k: 'close', a: '하였더니', after: 0 }, { k: 'cut', a: '하였더니', after: 0 }],
    '01|50|16': [{ k: 'close', a: '요셉에게', after: 0 },
                 /* v1.11.45 — 「… 명령하여 이르시기를 / 17절 너희는 … 이르라 / 네 형들이 … 용서하라 /
                    하셨나니 … 용서하소서 / 하매 …」 — 3겹 인용(.dq3)까지 씁니다.
                    안쪽 인용은 「이르시기를」 뒤 빈 자리에서 열어 다음 절 17 번호부터 들어가게 하고,
                    문단도 그 자리에서 나눕니다. */
                 { k: 'nest', a: '이르시기를', on: 1, after: 1 },
                 { k: 'cut', a: '이르시기를', after: 1 }],
    '01|50|17': [{ k: 'keep' },
                 { k: 'nest', a: '이르라', on: 0, after: 1, lvl: 2 },
                 { k: 'nest', a: '네 형들이', on: 1, after: 0, lvl: 3 },
                 { k: 'cut', a: '네 형들이', after: 0 },
                 { k: 'nest', a: '용서하라', on: 0, after: 1, lvl: 3 },
                 { k: 'cut', a: '하셨나니', after: 0 }, { k: 'cut', a: '하매', after: 0 },
                 { k: 'close', a: '하매', after: 0 }],
    '01|50|25': [{ k: 'nest', a: '내 해골을', on: 1, after: 0 }, { k: 'nest', a: '올라가겠다', on: 0, after: 1 }],

    /* ── v1.11.40 — 탈님 12-16 제보: 창세기 단락·겹인용 14건 ──
       («/» = 줄·문단 나눔, «+» = 한 대화로 이어 붙임) */
    /* 20:13 — 「말하기를/ 이후로…은혜라/ 하였었노라」: 아내에게 한 말이 겹인용(.dq2) */
    '01|20|13': [{ k: 'nest', a: '말하기를', on: 1 },
                 { k: 'cut', a: '이후로', after: 0 }, { k: 'nest', a: '이후로', on: 1, after: 0 },
                 { k: 'nest', a: '은혜라', on: 0, after: 1 }, { k: 'cut', a: '하였었노라', after: 0 }],
    /* 26:7 — v1.11.41 (탈님 12-16): 「… 물으매 그가 말하기를 / 그는 내 누이라 / 하였으니 …
       죽일까 하여 / 그는 내 아내라 / 하기를 두려워함이었더라」.
       「그는 내 누이라」·「그는 내 아내라」는 각각 제 줄의 대화(.dq)이고 나머지는 서사입니다.
       (v1.11.39 줄 나눔 + v1.11.40 「그는 내 아내라」 대화를 이 한 표로 합쳤습니다) */
    '01|26|7':  [{ k: 'open', a: '말하기를' }, { k: 'cut', a: '말하기를' },
                 { k: 'close', a: '누이라' }, { k: 'cut', a: '누이라' },
                 { k: 'cut', a: '죽일까 하여', after: 1 },
                 { k: 'open', a: '그는 내 아내라', after: 0, spk: 'other' },
                 { k: 'close', a: '아내라', after: 1 },
                 { k: 'cut', a: '하기를', after: 0 }],
    /* 38:13 — 「딤나에 올라왔다 / 한지라」: 「한지라」는 대화 밖 서사라 대화를 닫고 새 줄로 (v1.11.43) */
    '01|38|13': [{ k: 'close', a: '한지라', after: 0 }, { k: 'cut', a: '한지라', after: 0 }],
    /* 38:18 — 「…지팡이로 하라」에서 대화를 닫고 「유다가 …」는 서사로 */
    '01|38|18': [{ k: 'close', a: '하라', after: 1 }],
    /* 38:29 — v1.11.43 (탈님 12-16, 제보 「나오느나」→본문 「나오느냐」): 「…나오느냐 / 하였으므로 …」 */
    '01|38|29': [{ k: 'close', a: '하였으므로', after: 0 }, { k: 'cut', a: '하였으므로', after: 0 }],
    /* 38:23 — 「당할까 하노라 + 내가 이 염소 새끼를…」: 한 대화로 이어 붙임 */
    '01|38|23': [{ k: 'close', a: '못하였느니라', after: 1 }],
    /* 38:25~26 — v1.11.42 (탈님 12-16): 「… 누구의 것이니이까 / 한지라 26 유다가 …」.
       「누구의 것이니이까」에서 대화를 닫아 「한지라」가 대화 수직선 밖으로 나오고,
       문단은 끊지 않아 26절 「유다가」와 한 줄로 잇습니다 (after:0 — 닫는 자리가 「한지라」 앞). */
    '01|38|25': [{ k: 'close', a: '한지라', after: 0 }],
    /* 42:2 — 「있다 + 하니 … 죽지 아니하리라 / 하매」: 하니 이하도 야곱의 말 안으로 */
    '01|42|2':  [{ k: 'close', a: '죽지 아니하리라', after: 1 }, { k: 'cut', a: '하매', after: 0 }],
    /* 42:28 — 「행하셨는가 / 하고」: 하고는 대화 밖 */
    '01|42|28': [{ k: 'close', a: '하고', after: 0 }],
    /* 42:36 — 「가고자 + 하니 … 함이로다」: 한 대화로 이어 붙임 */
    '01|42|36': [{ k: 'close', a: '함이로다', after: 1 }],
    /* 43:3~5 — v1.11.41 (탈님 12-16 첨부 그림): 유다가 아버지에게 하는 한 대화(.dq)가 3절
       「이르되」 뒤부터 5절 「하였음이니이다」까지 끊기지 않고 이어지고, 그 안의 두 경고 말은
       겹인용(.dq2)입니다. 「하였으니」(3절 끝)와 4절 「아버지께서」는 한 줄로 잇습니다. */
    '01|43|3':  [{ k: 'hold' }, { k: 'nest', a: '너희 아우가', on: 1, after: 0 },
                 { k: 'nest', a: '못하리라', on: 0, after: 1 }],
    '01|43|5':  [{ k: 'keep' }, { k: 'nest', a: '너희의 아우가', on: 1, after: 0 },
                 { k: 'nest', a: '못하리라', on: 0, after: 1 }, { k: 'closeEnd' }],
    /* 44:32 — v1.11.41: 18~34절 유다의 한 대화 안에서 「담보하기를 … 지리이다」만 겹인용(.dq2).
       「하였사오니 + 33절 + 34절」은 끊지 않고, 바깥 대화 화자는 사람(유다, 기본 색)입니다. */
    '01|44|32': [{ k: 'keep' }, { k: 'nest', a: '담보하기를', on: 1 }, { k: 'nest', a: '지리이다', on: 0, after: 1 }],

    /* ── v1.11.30 — 성경 전체 겹인용문 전수 점검에서 「이르기를 … 하라」 꼴인데
       안쪽 수직선(.dq2)이 빠져 있던 257개 절을 표로 굳혔습니다 (창세기는 위의 손 표). ── */
    '02|3|14': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|3|15': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|3|18': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|4|10': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '02|4|23': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|7|9': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|12|27': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|16|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|16|12': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|19|23': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '02|21|5': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '03|17|2': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '04|11|20': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '04|16|24': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '04|23|7': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '05|1|28': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하기로', on: 0 }],
    '05|1|42': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '05|18|16': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '05|33|9': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '06|1|11': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '06|1|13': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '06|3|8': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '06|4|3': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '06|4|7': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '06|4|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '06|7|13': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '06|9|11': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '06|17|4': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '07|4|20': [{ k: 'nest', a: '묻기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '07|6|10': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '07|6|13': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '07|7|3': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '07|7|18': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '07|7|24': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '07|9|38': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '07|9|54': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '07|11|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '07|12|5': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '07|12|6': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '07|13|7': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하더이다', on: 0 }],
    '07|21|18': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '07|21|22': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '08|2|21': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하더이다', on: 0 }],
    '08|3|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하더이다', on: 0 }],
    '09|3|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '09|11|9': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '09|13|12': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '09|14|28': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '09|14|34': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '09|18|1': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '09|18|22': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '09|18|25': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '09|19|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '09|19|24': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '09|20|6': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '09|20|42': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '09|23|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '09|25|6': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '09|26|19': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '09|27|11': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '09|27|12': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '09|29|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|4|8': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|5|2': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|7|3': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|9|11': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|10|5': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|11|3': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|11|10': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|11|11': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하기로', on: 0 }],
    '10|11|15': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '10|11|21': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '10|11|25': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '10|12|18': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하셨나니', on: 0 }],
    '10|13|5': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '10|13|6': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|14|7': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|15|10': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '10|16|16': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|17|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '10|18|28': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|19|1': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|19|13': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '10|19|30': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|19|41': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '10|20|16': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '10|24|10': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '10|24|12': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '10|24|18': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '11|1|5': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '11|1|47': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '11|3|26': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '11|12|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '11|13|18': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '11|18|8': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '11|18|10': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '11|18|11': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '11|18|14': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '11|18|44': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '11|20|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '11|20|28': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '11|20|32': [{ k: 'nest', a: '청하기를', on: 1 }, { k: 'nest', a: '하더이다', on: 0 }],
    '11|20|42': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하기로', on: 0 }],
    '11|21|4': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '11|21|13': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '11|21|19': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '11|22|27': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '12|4|26': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '12|6|28': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '12|7|6': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '12|7|12': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '12|8|10': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '12|8|14': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하더이다', on: 0 }],
    '12|9|3': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '12|14|9': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '12|18|22': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '13|11|2': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '13|21|8': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '13|21|10': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '13|21|17': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '14|10|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '14|11|4': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '14|18|26': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '14|23|11': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '14|24|20': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하셨나니', on: 0 }],
    '14|25|18': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '14|32|12': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '14|34|23': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '16|4|12': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하기로', on: 0 }],
    '16|4|14': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '16|5|8': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '16|5|12': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하기로', on: 0 }],
    '16|5|13': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '16|6|2': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '16|6|3': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '16|7|3': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '16|8|11': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '16|8|15': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '16|13|21': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '18|6|23': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '18|8|18': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '18|29|18': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '19|14|1': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '19|35|25': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '19|36|1': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '20|26|19': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '20|30|20': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '22|5|2': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '23|4|1': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|7|4': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|8|19': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|12|4': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|23|4': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '23|29|15': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '23|29|16': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '23|30|10': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|35|4': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|36|7': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|38|1': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|40|9': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|41|9': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '23|44|5': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '23|44|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|48|20': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|49|4': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '23|49|20': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '23|51|23': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '23|56|1': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|2|23': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '24|2|35': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '24|5|4': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '24|5|12': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '24|5|19': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|10|11': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|11|4': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|13|12': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|15|2': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하시니라', on: 0 }],
    '24|18|11': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|20|15': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '24|21|8': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|23|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '24|27|16': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하셨나니', on: 0 }],
    '24|32|14': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|33|10': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|35|15': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '24|38|25': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|41|8': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '24|42|20': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|44|25': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|46|14': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|48|20': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '24|50|5': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|50|7': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '24|51|62': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '24|51|64': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '25|2|16': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '26|2|4': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|3|11': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|3|27': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|11|15': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하셨나니', on: 0 }],
    '26|11|17': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|12|28': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|20|49': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '26|21|7': [{ k: 'nest', a: '묻기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|22|24': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|28|22': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|30|2': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '26|33|8': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '26|33|10': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '26|33|13': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '26|33|14': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '26|33|17': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '26|33|20': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하시니라', on: 0 }],
    '26|36|2': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '26|44|6': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '27|2|25': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '27|6|12': [{ k: 'nest', a: '아뢰되', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '28|2|23': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하시니라', on: 0 }],
    '28|13|10': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '30|3|9': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '30|4|1': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '30|6|10': [{ k: 'nest', a: '묻기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '31|1|3': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '36|3|7': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '37|1|2': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하였다', on: 0 }],
    '38|1|4': [{ k: 'nest', a: '말씀하시기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '38|1|6': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '38|1|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '38|2|4': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '38|8|23': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하시니라', on: 0 }],
    '38|13|3': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '40|7|4': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '40|11|19': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '40|21|5': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '40|22|4': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '40|28|13': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '41|16|7': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '42|4|23': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '42|6|42': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '42|10|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '42|12|55': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '42|19|31': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '43|1|15': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '43|2|18': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '43|6|36': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하였느니라', on: 0 }],
    '43|6|65': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하시니라', on: 0 }],
    '43|8|22': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '44|11|13': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '44|26|1': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '46|14|5': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '51|4|17': [{ k: 'nest', a: '이르기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '66|7|14': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '66|9|14': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하매', on: 0 }],
    '66|18|7': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하니', on: 0 }],
    '66|19|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하기로', on: 0 }],
    '66|19|10': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
    '66|22|9': [{ k: 'nest', a: '말하기를', on: 1 }, { k: 'nest', a: '하라', on: 0 }],
  };
  function dqFixOf(bookId, ch, v) {
    return DQ_FIX[String(bookId || '') + '|' + Number(ch) + '|' + Number(v)] || null;
  }
  const fixHas = (fix, k) => !!(fix && fix.some(o => o.k === k));

  /* 표에 적은 자리대로 런을 자릅니다 — close 는 대화를 닫고, nest 는 안쪽 수직선,
     cut 은 같은 문단 안의 빈 줄(문단 나눔)입니다. */
  function applyFix(runs, fix, st, cutsOnly) {
    if (!fix || !runs || !runs.length) return runs;
    const ops = fix.filter(o => o.a && (cutsOnly ? o.k === 'cut' : o.k !== 'cut'));
    const cutOps = fix.filter(o => o.a && o.k === 'cut');
    const all = cutsOnly ? cutOps : fix.filter(o => o.a);
    if (!all.length) return runs;
    const out = [];
    for (const r0 of runs) {
      let r = r0;
      if (r.type === '/' || r.type === '¶') { out.push(r); continue; }
      let guard = 0, advanced = false;   // 이 런에서 이미 한 번 잘랐는가
      while (guard++ < 16) {
        const text = r.text || '';
        let best = null;
        for (const o of all) {
          const k = text.indexOf(o.a);
          if (k < 0) continue;
          /* 앞에서 «이 낱말 앞»을 잘라 냈으면, 남은 토막 머리에 같은 낱말이 다시 보입니다 — 건너뜁니다 */
          if (advanced && k === 0 && (o.after === 0 || o.after === false || (o.k === 'nest' && !o.on))) continue;
          if (!best || k < best.k) best = { o: o, k: k };
        }
        if (!best) { out.push(r); break; }
        const { o, k } = best;
        /* 같은 낱말에 적힌 표 두어 개(대화 닫기 + 문단 나누기)를 한 자리에서 함께 처리합니다.
           창 25:22 「어찌할꼬 / 하고 가서」처럼 대화를 닫는 자리가 곧 문단 나누는 자리입니다. */
        const group = all.filter(x => x.a === o.a);
        const cutOf = (x) => {
          /* nest on — 기본은 «낱말 뒤부터» 안쪽 인용, after:0 이면 «낱말 앞부터»
             nest off — 기본은 «낱말 앞에서» 안쪽 인용을 닫고, after:1 이면 «낱말까지» 안쪽 */
          if (x.k === 'nest') {
            if (x.on) return (x.after === 0 || x.after === false) ? k : k + x.a.length;
            return x.after ? k + x.a.length : k;
          }
          if (x.k === 'open') return (x.after === 0 || x.after === false) ? k : k + x.a.length;
          return (x.after === 0 || x.after === false) ? k : k + x.a.length;
        };
        let cutAt = cutOf(group[0]);
        for (const x of group) cutAt = Math.min(cutAt, cutOf(x));
        advanced = true;
        const head = text.slice(0, cutAt), tail = text.slice(cutAt);
        const isDq = (t) => t === 'a' || t === 'a2';
        const kinds = group.map(x => x.k);
        const pushHead = (keepType) => {
          if (!head) return;
          if (!keepType) {
            /* 대화 밖 서사 런의 글자를 대화 안으로 당겨 오는 자리 (창 3:3 「하셨느니라」).
               자동 분리가 바로 앞에서 대화를 닫아 둔 「/」는 함께 걷어 냅니다.
               v1.11.29 — 앞에 «겹인용을 닫는「/」»가 또 있으면(창 3:3 하나님 말씀 .dq2) 그것은
               그대로 두고 «대화를 닫은「/」»만 걷어 내, 하셨느니라가 바깥 대화(.dq)로 이어집니다. */
            const n = out.length;
            if (n >= 2 && out[n - 1].type === '/' && out[n - 2].type === '/') {
              out.pop();
              out.push({ type: 'a2', lvl: 1, text: head });
              return;
            }
            const last = out[out.length - 1];
            const prev = (last && last.type === '/') ? out[out.length - 2] : last;
            if (prev && isDq(prev.type)) {
              if (last && last.type === '/') out.pop();
              prev.text = (prev.text || '') + head;
              return;
            }
            out.push({ type: 'a2', lvl: r.lvl || 0, text: head });
            return;
          }
          out.push(Object.assign({}, r, { text: head }));
        };
        /* kinds 는 pushHead 보다 위에서 필요합니다 — 선언 순서를 옮겼습니다 (v1.11.35) */
        const doOpen = kinds.indexOf('open') >= 0 && !cutsOnly;
        const doClose = kinds.indexOf('close') >= 0 && !cutsOnly;
        const doCut = kinds.indexOf('cut') >= 0;
        const nestOff = kinds.indexOf('nest') >= 0 && !cutsOnly && !group.find(x => x.k === 'nest').on;
        const nestOn = kinds.indexOf('nest') >= 0 && !cutsOnly && !!(group.find(x => x.k === 'nest') || {}).on;
        pushHead(!doClose || isDq(r.type));
        if (doOpen) {
          /* 표에 적은 도입어 자리에서 대화를 엽니다 (창 26:7 「그가 말하기를」).
             표에 적은 자리는 사람이 사람의 말을 옮기는 곳이라 화자를 '사람'으로 둡니다. */
          const spk = (group.find(x => x.k === 'open') || {}).spk || 'other';
          if (st) { st.speaker = spk; st.adq = true; st.adqSpan = true; st.honorOpen = false; }
          r = { type: 'a', lvl: 1, open: true, spk: spk, text: tail };
          if (!tail) break;
          /* 연 뒤의 나머지(인용이 끝나는 자리)는 다음 차례에 close/nest 로 자릅니다 */
          continue;
        }
        if (nestOff) {
          out.push({ type: '/' });            /* 안쪽 인용을 닫고 */
          if (st) st.nest = 0;
        }
        if (doClose) {
          out.push({ type: '/' });
          if (st) { st.adq = false; st.adqSpan = false; st.honorOpen = false; st.nest = 0; }
        }
        if (doCut) out.push({ type: '¶' });
        if (nestOn) {
          /* 안쪽 인용: 바깥 대화는 그대로 열린 채 안에 한 줄 더 (.dq2).
             안쪽 인용 안에서 또 자를 자리(닫기)가 있으므로 같은 토막으로 이어 봅니다.
             v1.11.29 — 표에 spk 가 적혀 있으면 그 화자의 색(divine → .dw)을 안쪽 인용에 답니다. */
          const nop = group.find(x => x.k === 'nest') || {};
          const ispk = nop.spk || r.spk;
          const spkSet = nop.spk ? 1 : 0;
          /* v1.11.45 — 표에 lvl: 3 을 적으면 3겹 인용(.dq3)입니다 (창 50:16~17). */
          const nlvl = nop.lvl || 2;
          if (st) { st.nest = 1; st.adq = true; st.adqSpan = true; }
          if (!tail) { out.push({ type: 'an', lvl: nlvl, spk: ispk, spkSet: spkSet }); break; }   // 다음 글자부터 안쪽
          r = { type: 'a', lvl: nlvl, open: true, spk: ispk, spkSet: spkSet, text: tail };
          continue;
        }
        /* 닫은 뒤 남은 글자 — 대화가 닫혔으면 서사(자동 분리)로, 안쪽 인용이면 이어짐으로 */
        if (doClose) r = Object.assign({}, r, { type: 'n', lvl: 0, open: false, text: tail });
        else if (nestOff) r = { type: 'a2', lvl: 1, open: false, spk: r.spk, text: tail };
        else r = Object.assign({}, r, { text: tail, open: false });
        if (!tail) break;
        continue;
      }
    }
    return out;
  }

  /* 지금 화자가 높임말을 쓰는 이인가 (예수님·하나님) */
  function honorSpeaker(st) {
    return !!(st && (st.speaker === 'jesus' || st.speaker === 'divine'));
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
    /* '내가 … 이르기를' · '너희가 … 이르되'처럼 1·2인칭 주어는 화자 자신의 말 안입니다 (v1.11.11) */
    if (ms && ms.index <= i + 12 && !AUTO_SPEECH_SUBJ.test(ms[1] + ms[2])) {
      /* 도입어가 이 절 안쪽에 있고 그 앞에 «긴 말»이 이어지면, 새 서사가 아니라
         앞 화자의 말이 계속되다 화자가 바뀌는 자리입니다 (v1.11.23 창 18:28 —
         아브라함의 「…멸하시리이까」 뒤에 「이르시되」로 여호와께서 답하십니다).
         그때는 여기서 절 머리를 닫지 않고 아래 화자 전환 계산에 맡깁니다. */
      const op0 = autoOpener(mask, i);
      if (op0 && op0.start > i + 20) {
        /* 앞 글귀가 «묻는 말»(…이까·…느냐)로 끝나고 인용 종결구가 없을 때만 이어지는 말로 봅니다.
           서사(…하시매·…하거늘)가 앞서면 그대로 새 서사로 닫습니다 (마 9:28 같은 자리). */
        const pre = mask.slice(i, op0.start).trim();
        if (/(까|냐)$/.test(pre)) {
          const stop0 = autoClose(mask, mask, i, false);
          if (!(stop0.closed && stop0.at < op0.start)) return false;
        }
      }
      return true;
    }
    if (AUTO_NEW.test(mask.slice(i))) return true;
    if (AUTO_LIST.test(mask.slice(i))) return true;      // …명이요 / …의 아들이요 같은 명단
    if (AUTO_DISC_END2.test(mask.slice(i, i + 70))) return true;   // 말씀을 마치시고 가시니 (창 18:33)
    // 앞 절이 문장을 맺었고(…하시니라 · …하더라) 이 절이 인물 주어로 시작하면서
    // 듣는 이에게 말하는 꼴(너희·내가)이 없으면 새 서사로 봅니다.
    // 첫 낱말만 보면 '이스라엘 자손의 온 회중이 …'(민 25:6) 같은 서사를 놓쳐
    // 하나님 말씀이 서사 위로 번집니다 — 첫 마디(8낱말)까지 봅니다 (v1.11.14)
    if (prevEnd && !AUTO_CONN.test(prevEnd) && !AUTO_ADDR.test(mask)) {
      let k = i, n = 0, subj = false;
      while (k < mask.length && n < 8) {
        while (k < mask.length && mask[k] === ' ') k++;
        if (k >= mask.length) break;
        let j = k;
        while (j < mask.length && mask[j] !== ' ') j++;
        const w = mask.slice(k, j).replace(/\u0003+$/, '').replace(/[.,?!;:'\"’”)\]}]+$/, '');
        k = j; n++;
        if (!w) continue;
        const mm = /^(.+?)(이|가|께서|은|는)$/.exec(w);
        if (mm && !AUTO_CONT.test(mm[1]) && !AUTO_CONT.test(w)) {
          if (mm[1].length >= 2) subj = true;
          else {
            /* 한 글자 주어 — 이름표에 있는 이름(롯·셈·함·욥·옷·눈)이거나,
               다음 낱말이 서술 꼴('롯이 간청하매')일 때만 서사로 봅니다 (v1.11.23) */
            let p = k;
            while (p < mask.length && mask[p] === ' ') p++;
            let q = p;
            while (q < mask.length && mask[q] !== ' ') q++;
            const nx = mask.slice(p, q).replace(/\u0003/g, '');
            if (AUTO_NARR_PRED.test(nx) ||
                (window.FLColor && FLColor.isName && FLColor.isName(mm[1]))) subj = true;
          }
        }
        /* '예수께서 … 들어가시니'처럼 높임 서술(…시니·…시고·…시매·…셨다)로 맺으면
           주어가 가려져도 새 서사입니다 (마 15:21 — 말씀이 두로로 가신 서사에 덮이던 자리) */
        if (/-*(다|요|까|라|냐|지|고|며|니|서|면)$/.test(w)) break;   // 첫 마디 끝
      }
      /* '예수께서 … 들어가시니' — 첫 마디가 짧게 끊겨도 예수님이 서사 주어이고
         60자 안에 높임 서술이 있으면 새 서사입니다 (마 15:21) */
      if (!subj && /^예수(까서|께서|님|가|는)/.test(mask.slice(i, i + 8)) &&
          AUTO_NARR_VERB.test(mask.slice(i, i + 60))) subj = true;
      if (subj) return true;
    }
    return false;
  }

  /* ---------- 새 화자 차례 — 도입어가 '서술'로 시작하는 자리 (v1.11.11) ----------
     앞 절에서 열린 대화는 '…하시니라' 같은 인용 종결구를 만나야 닫힙니다. 그런데
     따옴표 없는 역본(개역개정·개역한글·국한문·난외주·원어)은 종결구 없이 곧바로
     새 도입어('대답하여 이르시되')로 넘어가는 자리가 많습니다. 그 도입어를 앞 대화
     안에 넣으면 도입 서술과 새 화자의 발화가 이전 화자 블록에 갇히고(마 13:11의
     '대답하여 이르시되'가 제자들 블록 안), 그 뒤 화자의 말씀이 블록 밖으로 밀립니다.
     그래서 도입어 앞의 «서술 한 마디»를 찾아 그 자리에서 앞 대화를 닫고, 서술은
     대화 밖에 둔 뒤 새 화자의 대화를 엽니다. 대화 내용 속의 '이르되'(인용 속 인용)를
     잘못 끊지 않도록, 그 한 마디가 서술 꼴일 때만 자르고 주어가 1·2인칭이면 둡니다. */
  const AUTO_CLAUSE_END = /((까|냐|라|랴|요|죠|지|자|세|오|소서|도다|로다|구나)|(하니|하매|하거늘|한즉))$/;
  /* '다'로 끝나도 '유다'처럼 받침 없는 두 글자 이름은 문장 끝이 아닙니다
     ('너는 가서 유다 사람들에게 이르기를'에서 '유다' 뒤를 끊던 자리).
     '하였나이다'·'이니이다'처럼 긴 꼴은 그대로 문장 끝으로 봅니다. */
  function clauseEnd(w) {
    if (AUTO_CLAUSE_END.test(w)) return true;
    if (!/다$/.test(w)) return false;
    if (w.length >= 3) return true;
    const c = w.charCodeAt(0) - 0xAC00;
    return c >= 0 && c < 11172 && c % 28 !== 0;
  }
  const AUTO_NARR_ADV = /^(또|이에|그 때에|그때|그러자|그러나|그런데|그제서야|다시|즉시|곧|이윽고|마침|이튿날|그 날|그 날에|그 후|그 후에|이 후에|그 무렵|저녁에|아침에|그 밤에|그 때부터)$/;
  const AUTO_NARR_LEAD = /(대답하여|대답하|응답하여|나아와|나아가|이르러|이르매|와서|가서|서서|하여|하여금|불러|보내어|대하여|말하여|외쳐|부르짖어|여쭈어|여짜와|깨달아|명하여|가르쳐|전하여|증언하여|고하여|인도하여|데려|취하여|잡고|열어)/;
  /* 주어 꼴 — '그가' · '여자가' · '예수께서' … (낱말 하나가 주어로 끝남) */
  const AUTO_SUBJ_TAIL = /(이|가|께서|은|는)$/;
  /* 대화 속의 1·2인칭 주어 — 서술이 아니라 화자의 말로 봅니다 */
  const AUTO_SPEECH_SUBJ = /^(내|나|너|너희|우리|저|제|당신|네|자네|그대)(가|는|를|에게|게|의|도|와|과)?$/;

  /* opStart 앞에서 가장 가까운 문장 끝 뒤 — 새 도입어를 여는 서술 한 마디의 시작.
     서술 꼴이 아니면 -1 (대화 내용으로 봅니다). */
  function narrStartOf(mask, from, opStart) {
    let at = from;
    let i = from;
    while (i < opStart) {
      let j = i;
      while (j < opStart && mask[j] !== ' ') j++;
      const w = mask.slice(i, j).replace(/[.,?!;:'"’”)\]}」』】]+$/, '');
      if (w && clauseEnd(w)) at = Math.min(j + 1, opStart);
      i = j + 1;
    }
    const seg = mask.slice(at, opStart).replace(/\s+/g, ' ').trim();
    if (!seg) return at;                       // '…하니라 이르되'처럼 도입어만 남은 자리
    if (seg.length > 26) return -1;            // 서술로 보기엔 깁니다
    if (/[,.?!;:]/.test(seg)) return -1;       // 문장부호가 끼면 한 마디가 아닙니다
    const words = seg.split(' ');
    const head = words[0], last = words[words.length - 1];
    /* 화자 자신의 말 안 — 1·2인칭 주어(내가·너희가)로 시작하거나 끝나면 서술이 아닙니다 */
    if (AUTO_SPEECH_SUBJ.test(head) || AUTO_SPEECH_SUBJ.test(last)) return -1;
    if (AUTO_NARR_ADV.test(head)) return at;   // '또 그에게' · '이에 그들이'
    if (AUTO_NARR_LEAD.test(seg)) return at;
    /* 이어진 마디 — '이 말씀을 하시고 베드로에게' · '엎드려 절하고 그에게' */
    if (words.some(w => /(고|며|와|서|여|러|려)$/.test(w) && w.length >= 2)) return at;
    if (AUTO_SUBJ_TAIL.test(last) && last.length >= 2) return at;
    /* 낱말 몇 개짜리 짧은 마디에 주어('안드레가' · '그들이')가 들었으면 서술입니다 */
    if (words.length <= 6 && words.some(w => w.length >= 2 && AUTO_SUBJ_TAIL.test(w))) return at;
    if (words.length <= 3) return at;          // '롯을 부르고 그에게' 같은 짧은 서술 마디
    return -1;
  }

  /* from 뒤 첫 «새 화자 차례»의 시작 자리 (없으면 -1)
     높임말 화자(예수님·하나님)가 말하는 중에 낮춤 도입어가 나오면, 그 화자가
     이야기 속 인물의 말을 옮기는 자리입니다(비유·인용). 그때는 끊지 않습니다 —
     '이르되'마다 끊으면 예수님이 들려주신 비유의 서술이 빨간 블록 밖으로 나갑니다. */
  function autoTurnSplit(mask, from, st) {
    const op = autoOpener(mask, from);
    if (!op) return -1;
    if (op.start <= from) return -1;            // 절 머리 도입어는 autoNewTurn 이 봅니다
    if (st && st.honorOpen && !AUTO_HONOR.test(op.word) && /기를$/.test(op.word)) return -1;
    return narrStartOf(mask, from, op.start);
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
    const fix = dqFixOf(ctx.bookId, ctx.chap, ctx.curVerse);
    if (hasQuotes(rawText)) {                    // 따옴표가 섞인 절은 기존 흐름 그대로
      const runs = [];
      if (st.adq) { runs.push({ type: '/' }); st.adq = false; st.adqSpan = false; st.honorOpen = false; st.nest = 0; }
      const pr = parseRuns(rawText, st, ctx.qplan);
      updateSpeaker(pr.filter(r => r.type === 'n').map(r => r.text).join(' '), st, ctx.bookId);
      /* 표에 적힌 «문단 나눔» 자리는 따옴표 역본에도 그대로 적용합니다 */
      return applyFix(runs.concat(pr), fix, null, true);
    }
    const cm = cleanWithMap(rawText);
    const text = cm.s;
    const at = (i) => (!cm.map ? i : (i < cm.map.length ? cm.map[i] : rawText.length));
    const mask = text;                           // 토큰을 걷어 냈으니 그대로 찾습니다
    const keepFix = fixHas(fix, 'keep');
    const holdFix = fixHas(fix, 'hold');   // v1.11.41 — 이 절 안에서 열린 대화를 절 끝까지(표대로만) 둡니다
    const pieces = [];
    const runs = [];
    const seen = { c: 1 };
    let i = 0;

    if (st.adq) {
      let cont = true;
      if (st.emptyOpen) st.emptyOpen = false;             // 도입어만 있고 대화는 이 절부터
      else if (!keepFix && autoNewTurn(mask, st.prevEnd)) {   // 새 서사 — 직전 절 끝에서 닫음
        pieces.push(seen); st.adq = false; st.adqSpan = false; cont = false;
      }
      if (cont && keepFix) {
        /* v1.11.28 — 탈님이 «이어지는 말»로 짚은 절(창 12:12 · 14:24 · 24:8·14·37…).
           이 절은 표(DQ_FIX)가 정한 대로만 자릅니다 — 이 절 전체를 대화 안에 두고,
           닫기·겹인용·문단 나눔은 applyFix 가 낱말 자리에서 합니다. */
        pieces.push({ k: 'a', s: 0, e: text.length, open: !st.adqSpan,
                      spk: st.speaker, hon: !!st.honorOpen });
        st.adqSpan = true;
        i = text.length;
      } else if (cont) {
        const stop = autoClose(text, mask, 0, honorSpeaker(st));
        const disc = autoDiscourseEnd(mask);          // '이 말씀을 마치시매' (v1.11.14)
        const discCut = (disc >= 0 && disc < stop.at) ? disc : -1;
        const closed = stop.closed || discCut >= 0;
        const closeAt = discCut >= 0 ? discCut : stop.at;
        const turn = autoTurnSplit(mask, 0, st);      // 이 절에서 새 화자가 시작하는 자리
        const spl = (turn >= 0 && turn < closeAt) ? turn : -1;
        const cut = spl >= 0 ? spl : closeAt;
        if (cut > 0) {
          /* 앞 절에서 이어 온 대화 — 앞 절이 「이르시되」 같은 높임말 도입어로 끝났으면
             (st.honorOpen) 이 토막도 그 높임말 화자의 말입니다 (렘 2:2 · 겔 30:2 · 학 2:2). */
          pieces.push({ k: 'a', s: 0, e: cut, open: !st.adqSpan, spk: st.speaker, hon: !!st.honorOpen });
          st.adqSpan = true;
        }
        if (spl >= 0) { pieces.push(seen); st.adq = false; st.adqSpan = false; st.honorOpen = false; i = spl; }
        else if (closed) { pieces.push(seen); st.adq = false; st.adqSpan = false; st.honorOpen = false; i = cut; }
        else i = text.length;
      }
    }

    while (i < text.length) {
      const op = autoOpener(mask, i);
      if (!op) { pieces.push({ k: 'n', s: i, e: text.length }); break; }
      /* v1.11.28 — «이어지는 말»로 짚은 절: 도입어 앞 서사도 대화 안에 두고
         (창 12:12 「애굽 사람이 그대를 볼 때에 이르기를」) 대화를 닫지 않습니다. */
      if (keepFix && st.adq) {
        pieces.push({ k: 'a2c', s: i, e: op.sp });
        const stopIn = autoClose(text, mask, op.sp, honorSpeaker(st));
        const cutIn = stopIn.closed ? stopIn.at : text.length;
        if (cutIn > op.sp) pieces.push({ k: 'a2c', s: op.sp, e: cutIn });
        if (stopIn.closed) {
          pieces.push(seen); st.adq = false; st.adqSpan = false; st.honorOpen = false;
          i = stopIn.at;
          continue;
        }
        i = text.length;
        break;
      }
      const narr = text.slice(i, op.sp);
      // 화자: 도입 문장의 주어 → 없으면 도입어의 높임말
      if (!updateSpeaker(narr, st, ctx.bookId)) {
        if (AUTO_HONOR.test(op.word)) st.speaker = isNT(ctx.bookId) ? 'jesus' : 'divine';
        else st.speaker = 'other';
      }
      st.honorOpen = AUTO_HONOR.test(op.word) || honorSpeaker(st);
      /* v1.11.41 — hold 표가 붙은 절(창 43:3)은 이 절 안에서 열린 대화를 자동 종결구로 닫지
         않고 절 끝까지 두어, 닫기·겹인용은 표(applyFix)가 정합니다. (앞 절 대화는 keep 과 달리
         그대로 닫혀 새 차례가 열립니다) */
      const stop = holdFix ? { at: text.length, closed: false }
        : autoClose(text, mask, op.sp, honorSpeaker(st));
      const turn = holdFix ? -1 : autoTurnSplit(mask, op.sp, st);  // 이 대화 안에서 새 화자가 시작하는 자리
      const spl = (turn >= op.sp && turn < stop.at) ? turn : -1;
      const cut = spl > 0 ? spl : stop.at;
      pieces.push({ k: 'n', s: i, e: op.sp });
      if (cut > op.sp) {
        /* dh — 서술에 하늘·성령·음성이 있으면 사람의 말로 보지 않습니다 (계 14:13).
           nm — 서술에 «사람 이름 + 이/가/께서»가 드러난 토막인가 (창 18:29 「아브라함이 또
           아뢰어 이르되」). 이름이 드러난 사람의 말과 높임말 화자의 말이 한 절에 섞였을 때만
           토막별 화자를 따지도록, 범위를 좁게 잡는 표지입니다. */
        pieces.push({ k: 'a', s: op.sp, e: cut, open: true, spk: st.speaker,
                      hon: AUTO_HONOR.test(op.word), dh: /하늘|성령|음성/.test(narr),
                      nm: (() => {
                        const mm = /([가-힣]{2,6})(이|가|께서)\s/.exec(narr || '');
                        return !!(mm && window.FLColor && FLColor.isName && FLColor.isName(mm[1]));
                      })() });
        st.adqSpan = true;
      }
      if (spl >= 0) { pieces.push(seen); st.adqSpan = false; st.honorOpen = false; i = spl; }
      else if (stop.closed) { pieces.push(seen); i = stop.at; st.adqSpan = false; st.honorOpen = false; }
      else {
        st.adq = true;
        st.emptyOpen = !(cut > op.sp);          // '입을 열어 … 이르시되'처럼 도입어로 끝난 절
        i = text.length; break;
      }
    }

    /* 한 절 안에서 «사람의 말»과 «높임말 화자(하나님·예수님·천사)의 말»이 번갈아 나오는가
       (아브라함과 여호와가 문답하는 창 18:29~32). 그럴 때만 사람이 한 토막에서 보라·빨강을
       걷어 냅니다 — 절 끝 화자 하나로 모든 토막을 칠하면 아브라함의 말까지 보라(.dq.dw)로
       들어갑니다. 높임말 화자의 토막은 지금까지처럼 절 끝 화자를 따르고(예언자가 전하는
       「여호와께서 이같이 말씀하시되」가 보라로 남도록), 화자가 하나뿐인 절은 건드리지
       않습니다 (v1.11.24). */
    const isHumanSpk = (v) => !!v && v !== 'divine' && v !== 'jesus' && v !== 'angel';
    let hon = false, human = false;
    for (const p of pieces) {
      if (p.k === 'n') continue;
      if (p.hon) hon = true;
      /* 사람 이름이 드러난 사람의 토막이 있어야 «섞였다»고 봅니다 — 이름 없이 「이르되」만
         있는 토막은 화자를 잘못 잡을 수 있어 건드리지 않습니다. */
      if (p.nm) human = true;
    }
    const mixed = hon && human;
    /* 높임말 도입어(이르시되·말씀하시되)로 열린 토막은 그 높임말의 화자 색을 그대로 —
       『예수께서 … 이르시되』처럼 서술에 주어가 섞여 엉뚱한 주어(그들이)가 잡혀도
       예수님 말씀의 빨강이 풀리지 않게 합니다. */
    const honCls = isNT(ctx.bookId) ? 'jesus' : 'divine';
    const spkOf = (p) => p.hon ? honCls : (p.nm ? 'other' : null);
    for (const p of pieces) {
      if (p.c) { runs.push({ type: '/' }); continue; }
      const body = toTokenText(rawText.slice(at(p.s), at(p.e)));
      if (!body) continue;
      if (p.k === 'n') runs.push({ type: 'n', text: body });
      else if (mixed) {
        const sp = spkOf(p);
        runs.push(sp === null
          ? { type: p.open ? 'a' : 'a2', text: body, open: !!p.open }
          : { type: p.open ? 'a' : 'a2', text: body, open: !!p.open, spk: sp });
      }
      else runs.push({ type: p.open ? 'a' : 'a2', text: body, open: !!p.open });
    }
    const tail = mask.replace(/\s+$/, '');
    const cut = tail.lastIndexOf(' ');
    st.prevEnd = tail.slice(cut + 1).replace(/\u0003/g, '');
    /* 이 절 끝에서 대화를 닫으라는 자리 (창 27:13 → 14절은 서사) */
    if (fixHas(fix, 'closeEnd') && st.adq) {
      runs.push({ type: '/' });
      st.adq = false; st.adqSpan = false; st.honorOpen = false; st.nest = 0;
    }
    /* 표에 적힌 자리대로 마무리 — 대화 닫기 · 겹인용 · 문단 나눔 */
    return applyFix(runs, fix, st);
  }

  /* ---------- 인용부호 짝 판단 (v1.11.9) ----------
     v1.11.8 까지는 따옴표를 만날 때마다 여는지 닫는지 가리지 않고 상태를 뒤집었습니다.
     그래서 원문의 인용부호 짝이 한 번 어긋나면(현대어성경·현대인의성경처럼 ' … " 를
     섞어 쓰거나 닫는 부호를 빠뜨린 역본) 그 장 끝까지 대화와 서술이 한 칸씩 밀렸고,
     글자 없는 대화 블록에 회색 실까지 그려졌습니다.

     이제 부호마다 «여는 모양 / 닫는 모양»을 먼저 가립니다.
       · 글 첫머리·앞이 빈칸·문장부호·괄호  → 여는 부호
       · 앞 글자에 붙어 있음(…갔다' · …아니오?")  → 닫는 부호
       · 바로 앞이 다른 인용부호("')            → 겹인용을 여는 부호
     닫는 모양인데 열린 인용이 없으면(홀로 남은 부호) 글자만 두고 대화 블록을 만들지 않고,
     여는 모양이 두 번 이어지면(닫는 부호를 잃은 인용) 앞의 것은 글자만 남깁니다.
     짝은 장 전체를 한 번 훑어 정합니다(buildQuotePlan) — 절을 넘어 이어지는 인용도
     제 짝을 찾고, 끝내 짝이 없는 인용은 대화 블록을 열지 않습니다. */
  const QUOTE_CH = /["'\u201c\u201d\u2018\u2019]/;
  const QUOTE_OPEN_CTX = /[(\[{<\u300c\u300e\u3010\u201c\u2018]/;

  /* 인용부호 자리 모으기 — 원어·난외주 토큰 안, '' 자국, 영어 축약형은 뺍니다 */
  function quoteMarks(text) {
    const out = [];
    if (!text) return out;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ch === '⟦') { const j = text.indexOf('⟧', i); if (j > i) { i = j; continue; } }
      if (ch === '\u0001' || ch === '\u0005') {          // 원어·난외주 자리표
        const j = text.indexOf(ch === '\u0001' ? '\u0002' : '\u0006', i);
        if (j > i) { i = j; continue; }
      }
      if (ch === '"' || ch === '\u201c' || ch === '\u201d') { out.push({ i: i, t: 'q' }); continue; }
      if (ch === "'" || ch === '\u2018' || ch === '\u2019') {
        if (text[i + 1] === "'" || text[i - 1] === "'") continue;   // '' 자국(원어 변환)
        const p = text[i - 1] || '', n = text[i + 1] || '';
        if (/[A-Za-z]/.test(p) && /[A-Za-z]/.test(n)) continue;     // don't · brother's
        out.push({ i: i, t: 's' });
      }
    }
    return out;
  }

  /* 부호 하나씩 여닫힘을 정합니다. stack 은 장을 넘어 이어집니다. */
  const QUOTE_CLITIC = /^(고|는|라고|라는|란|이라|이란|이요|이니|이며|이고|이라도|라도|라니|라서|이라고|에서는|에서|에게|께서|께|부터|까지|처럼|보다|으로|에|의|을|를|이|가|은|로|도|만|와|과|나)/;

  function quoteActs(marks, text, stack) {
    const out = [];
    for (let k = 0; k < marks.length; k++) {
      const mk = marks[k];
      const prev = mk.i > 0 ? text[mk.i - 1] : '';
      const next = text[mk.i + 1] || '';
      const blank = mk.i === 0 || /\s/.test(prev) || QUOTE_OPEN_CTX.test(prev);
      const afterQ = !!prev && QUOTE_CH.test(prev);
      /* 문장이 끝난 바로 뒤에 붙은 인용부호(…강요합니까?"g — 각주 글자)는 닫는 부호입니다 (v1.11.14).
         이 자리를 여는 부호로 보면 그 인용이 책 끝까지 닫히지 않아, 그 뒤 모든 장이 대화로 덮입니다. */
      const punctClose = /[.?!…]/.test(prev) && /[A-Za-z\d]/.test(next);
      const atEnd = !text.slice(mk.i + 1).replace(/^\s+/, '');   // 뒤에 아무 글자도 없음
      /* 붙어 있는 부호라도 뒤에 조사가 오면 닫는 부호, 낱말이 오면 여는 부호입니다
         (…훔쳐갔다'고 · …아니오?' 하고  ↔  …말하였다.'주께서 · …보여주며 '먼 궁')
         글 끝에 홀로 놓인 부호(…부를 것이다. ")는 닫는 부호입니다. */
      let opener = atEnd ? false
        : (!punctClose && (blank || afterQ ||
           (!QUOTE_CLITIC.test(text.slice(mk.i + 1, mk.i + 4)) && /[가-힣A-Za-z]/.test(next))));
      /* 겹인용을 닫는 자리 — 안쪽 부호 바로 뒤에 바깥과 «같은 종류»의 부호가 붙으면
         (…하리라.’” ) 여는 부호가 아니라 바깥 인용을 닫는 부호입니다 (v1.11.14).
         이 자리를 여는 부호로 보면 그 인용이 책 끝까지 닫히지 않습니다. */
      if (opener && afterQ && (!stack.length || stack[stack.length - 1].t === mk.t)) opener = false;
      /* 앞 절에서 이어 온 인용의 머리에 다시 붙은 여는 부호 — 새로 열지 않고 잇습니다 */
      if (stack.length && k === 0 && mk.i <= 1 && opener) {
        out.push({ i: mk.i, act: 'lit', t: mk.t });
        continue;
      }
      if (!opener) {
        if (stack.length) {
          stack.pop();
          out.push({ i: mk.i, act: 'close', t: mk.t });
        } else {
          out.push({ i: mk.i, act: 'lit', t: mk.t });   // 홀로 남은 닫는 부호
        }
        continue;
      }
      /* 여는 부호 — 앞에 닫히지 않은 «같은 종류»의 인용이 있으면 그 인용은 닫는
         부호를 잃은 것으로 보고 글자만 남깁니다. 다른 종류(“ 안의 ‘)는 겹인용입니다. */
      if (stack.length && !afterQ && stack[stack.length - 1].t === mk.t) {
        const top = stack.pop();
        if (top.act) top.act.act = 'lit';
      }
      const lvl = Math.min(2, stack.length + 1);
      const act = { i: mk.i, act: 'open', t: mk.t, lvl: lvl };
      stack.push({ t: mk.t, lvl: lvl, act: act });
      out.push(act);
    }
    return out;
  }

  /* 지금 열려 있는 상태를 스택 꼴로 (한 절만 볼 때의 기본값) */
  function stateStack(st) {
    if (!st) return [];
    if (st.dq) return [{ t: 'q', lvl: st.lvl || 1 }];
    if (st.sq) return [{ t: 's', lvl: st.lvl || 1 }];
    return [];
  }

  /** 장 전체의 인용부호 짝 → { map: { 절 글자: [{i, act, t, lvl}] }, stack: 장 끝에 열린 인용 }
      시 블록은 줄 단위로 그리므로 줄마다 따로 적습니다.
      stackIn 을 넘기면 앞 장에서 이어 온 인용을 짝으로 봅니다 (v1.11.14). */
  function buildQuotePlan(chObj, stackIn) {
    const items = [];
    for (const blk of (chObj && chObj.b) || []) {
      if (blk.k === 'po') {
        for (const v of blk.vs || []) for (const ln of (v.l || [])) items.push(ln);
      } else {
        for (const v of blk.vs || []) items.push(verseText(v));
      }
    }
    const map = Object.create(null);
    const stack = stackIn ? stackIn.map(q => ({ t: q.t, lvl: q.lvl })) : [];
    for (const text of items) {
      if (typeof text !== 'string' || !text) continue;
      const acts = quoteActs(quoteMarks(text), text, stack);
      if (acts.length && !(text in map)) map[text] = acts;
    }
    return { map: map, stack: stack };
  }

  /* ---------- 장을 넘어 이어지는 대화 상태 (v1.11.14) ----------
     산상수훈(마 5:3~7:27)처럼 담화가 장 경계를 넘어 계속되는 구간은, 6장·7장을
     목차에서 바로 열어도 앞 장 끝의 화자·열린 인용을 이어받아야 빨강(.jw)과
     왼쪽 수직선(.dq)이 제대로 그려집니다. 그래서 책 하나를 1장부터 차례로 훑어
     각 장 첫머리의 상태(화자·인용부호 스택·자동 대화 상태)를 책당 한 번만 계산해
     두고, makeCtx 가 그 장의 상태로 시작합니다. 화면에 그리는 것과 같은 함수
     (autoRuns·parseRuns·updateSpeaker)를 쓰므로 이어 읽기와 결과가 같습니다. */
  const BOOK_ENTRY = (typeof WeakMap === 'function') ? new WeakMap() : null;

  function entryState() { return { dq: false, sq: false, lvl: 0, nest: 0, speaker: null }; }

  /* 한 장의 상태만 훑기 — HTML 은 만들지 않습니다 */
  function walkChapter(book, chObjIn, st, stackIn) {
    const chObj = (global.FLStruct && global.FLStruct.ready())
      ? global.FLStruct.apply(book, chObjIn, { mode: 'all' }) : chObjIn;
    const auto = bookQuoteProfile(book).less || !chapterHasQuotes(chObj);
    const plan = auto ? null : buildQuotePlan(chObj, stackIn);
    const ctx = { state: st, bookId: book.id, autoDq: auto, qplan: plan ? plan.map : null };
    let lastText = '';
    for (const blk of chObj.b || []) {
      if (blk.k === 'h') continue;
      const inline = blk.k === 'lt';
      const poem = blk.k === 'po';
      for (const v of blk.vs || []) {
        if (auto && !inline) closeAutoForList(ctx, book.id, chObj.n, v);
        const items = poem ? (v.l || []) : [verseText(v)];
        for (const text of items) {
          if (!text) continue;
          lastText = text;
          if (auto && !inline) { autoRuns(text, ctx); continue; }
          const inQuote = (ctx.state.dq || ctx.state.sq);
          const runs = parseRuns(text, ctx.state, ctx.qplan);
          updateSpeaker(runs.filter(r => r.type === 'n').map(r => r.text).join(' '),
            ctx.state, ctx.bookId, inQuote);
        }
      }
      if (auto && !inline) ctx.state.adqSpan = false;   // 블록 경계에서 span 은 닫힙니다
    }
    /* 마지막 글의 마지막 인용 동작 — 'open' 이면 다음 장으로 이어지는 인용입니다.
       'close'·'lit' 인데 상태만 열려 있으면 앞쪽 짝 어긋남이 남긴 것이므로 넘기지 않습니다. */
    let lastAct = '';
    if (plan && lastText) {
      const acts = plan.map[lastText];
      if (acts && acts.length) lastAct = acts[acts.length - 1].act;
    }
    return { state: ctx.state, stack: plan ? plan.stack : (stackIn || []), lastAct: lastAct };
  }

  /* 책 하나의 장별 첫머리 상태 — 처음 필요할 때 한 번만 계산합니다 */
  function bookEntries(book) {
    if (!book || !book.ch) return null;
    if (BOOK_ENTRY && BOOK_ENTRY.has(book)) return BOOK_ENTRY.get(book);
    const out = [];
    let st = entryState();
    let stack = [];
    for (const chObj of book.ch) {
      out.push({ state: Object.assign({}, st), stack: stack.map(q => ({ t: q.t, lvl: q.lvl })) });
      if (!chObj) continue;
      const r = walkChapter(book, chObj, st, stack);
      st = r.state;
      stack = r.stack;
      if ((st.dq || st.sq) && r.lastAct !== 'open') {
        st.dq = false; st.sq = false; st.lvl = 0;
        stack = [];
      }
    }
    if (BOOK_ENTRY) BOOK_ENTRY.set(book, out);
    return out;
  }

  function chapterEntry(book, ch) {
    const n = Number(ch);
    if (!book || !(n > 1)) return null;
    const list = bookEntries(book);
    return (list && list[n - 1]) || null;
  }

  /* 이어 온 인용을 여는 span 의 클래스 */
  function contCls(st, inline) {
    const lvl = (st && st.lvl) || 1;
    const small = !(st && st.dq);
    let cls = (lvl >= 3 ? 'dq dq3' : lvl >= 2 ? 'dq dq2' : 'dq') + (small ? ' sq' : '') +
      (lvl >= 2 ? '' : speakerCls(st));
    if (inline) cls += ' inl';
    return cls;
  }

  /* ---------- 텍스트 → 런(따옴표 상태 유지) ----------
     run.type: 'n'(서사) 'q'(큰따옴표) 's'(작은따옴표) '/'(닫힘)
     plan 은 장 전체 인용부호 계획(있으면)이고, 없으면 이 글자만 보고 정합니다. */
  function parseRuns(text, st, plan) {
    const runs = [];
    const src = toTokenText(text || '');
    const acts = (plan && typeof plan === 'object' && plan[text]) ||
      quoteActs(quoteMarks(src), src, stateStack(st));
    const typeOf = () => (st.dq ? 'q' : (st.sq ? 's' : 'n'));
    const lvlOf = () => (st.dq ? (st.sq ? 2 : 1) : (st.sq ? 1 : 0));
    let cur = { type: typeOf(), lvl: lvlOf(), text: '' };
    const flush = () => { if (cur.text) runs.push(cur); };
    /* 겹인용 안쪽이 닫히면 바깥 인용 상태로 돌아갑니다 (v1.11.14) —
       '"나더러 '주님, 주님' 하는 사람이라고 …"'(마 7:21)처럼 안쪽 작은따옴표가 닫힐 때
       장 전체를 닫아 버려, 다음 절부터 예수님 말씀의 빨강이 풀리던 자리입니다. */
    const stack = [];
    let pos = 0;
    for (const a of acts) {
      if (a.i > pos) cur.text += src.slice(pos, a.i);
      pos = a.i + 1;
      if (a.act === 'lit') { cur.text += src.charAt(a.i); continue; }   // 글자만 남김
      if (a.act === 'close') {
        flush();
        runs.push({ type: '/', lvl: st.lvl });
        const prev = stack.pop();
        st.dq = prev ? prev.dq : false;
        st.sq = prev ? prev.sq : false;
        st.lvl = prev ? prev.lvl : 0;
        cur = { type: typeOf(), lvl: st.lvl, text: '' };
        continue;
      }
      flush();
      stack.push({ dq: st.dq, sq: st.sq, lvl: st.lvl });
      st.dq = a.t === 'q'; st.sq = a.t === 's'; st.lvl = a.lvl || 1;
      cur = { type: a.t, lvl: st.lvl, text: '', open: true };
    }
    if (pos < src.length) cur.text += src.slice(pos);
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

  /* 대화 속의 1·2인칭 주어 — '내가 그들에게 말할 것이다'는 화자 자신의 말이지
     새 화자가 아닙니다 (v1.11.14). 따옴표 역본에서 이 자리를 새 화자로 보면
     예수님 말씀의 빨강이 거기서 끊깝니다(마 7:23). */
  const PRONOUN_SUBJ = /^(내|나|너|너희|우리|저|제|당신|네|자네|그대|이|그|저들|여러분)(가|는|를|에게|게|의|도|와|과|께서)?$/;

  function updateSpeaker(narration, st, bookId, inQuote) {
    if (!narration) return false;
    /* 인용 안쪽의 서술은 화자 자신의 말입니다 — '그 날에 많은 사람이 나에게 말하기를'(마 7:22)
       같은 자리에서 화자를 바꾸면 그 뒤 예수님 말씀의 빨강이 풀립니다 (v1.11.14). */
    if (inQuote) return false;
    narration = speechText(narration);
    if (!narration) return false;
    SPEECH_RE.lastIndex = 0;
    let m, last = null;
    while ((m = SPEECH_RE.exec(narration))) last = m;
    if (last) {
      const subj = last[1];
      if (!PRONOUN_SUBJ.test(subj)) {
        st.speaker = speakerKind(subj, narration.slice(Math.max(0, last.index - 12), last.index), bookId) || 'other';
        return true;
      }
      return false;
    }
    /* '천사는 … 말하였다' — 주제 조사(은/는)를 쓴 화자 */
    SPEECH_TOPIC_RE.lastIndex = 0;
    let t2 = null;
    while ((m = SPEECH_TOPIC_RE.exec(narration))) {
      if (TOPIC_STOP.test(m[1]) || TOPIC_OBJ.test(m[1])) continue;
      if (topicIsVerb(m[1])) continue;          // '말하는 사람은' 같은 동사 꼴 (v1.11.14)
      t2 = m;
    }
    if (t2) {
      if (PRONOUN_SUBJ.test(t2[1])) return false;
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
    /* 그 절의 자리(책·장·절)를 함께 넘깁니다 — 사전에 장·절로 정한 단어가
       이 자리에서만 규칙보다 세게 칠해지도록 (v1.11.15) */
    let html = colorize(src, Object.assign({}, ctx.opts,
      { scope: { b: ctx.bookId, ch: ctx.chap, v: ctx.curVerse } },
      /* 그 절 전체 글 — 긴 말씀 줄을 다른 역본에서도 같은 색으로 칠할 때 씁니다 (v1.11.27) */
      ctx.curVerseText ? { vt: ctx.curVerseText } : null,
      /* 「이 단어만」— 같은 절의 앞 토막이 센 등장 수를 넘겨 이어 셉니다 (v1.11.24) */
      ctx.occBase ? { occBase: ctx.occBase } : null,
      toks.length ? { tokens: toks } : null));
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

  /* ---------- 절 흐름 → HTML (따옴표 블록은 담화 전체를 감싼다) ----------
     대화 span 은 «글자가 나올 때» 엽니다 (v1.11.9). 원문이 따옴표 하나로 끝나는 절
     (NASB 창 3:4 … 「"」)이나 닫는 부호를 잃은 인용에서 글자 없는 span 이 생겨
     회색 실만 그려지던 자리가 없어집니다. */
  function renderStream(vs, ctx, opts) {
    opts = opts || {};
    const inline = !!opts.inline;       // 시 · 편지 박스 안에서는 한 줄 흐름
    const headless = !!opts.headless;   // <p> 태그 없이
    const noVn = !!opts.noVn;           // 족보 칸 나누기 — 둘째 칸부터는 절 번호를 붙이지 않음
    let html = '';
    let prevN = ctx.prevVerse || 0;
    let first = true;
    /* v1.11.43 — 문단 나눔 표식(¶)이 블록 «첫머리»에서 나오면 글자 없는 <p class="v"> 가 생겨
       그 자리에 빈 줄(줄간격)이 남습니다. 마지막 문단을 연 뒤 글자가 하나도 없으면 ¶를 건너뜁니다. */
    let paraAt = 0;

    // 앞 블록에서 열린 담화는 이 블록에서 다시 열어 이어 준다
    const auto = !!ctx.autoDq && !inline;      // 따옴표 없는 한국어 본문
    if (!ctx.qstack) ctx.qstack = [];
    const stack = ctx.qstack;                  // [{cls, qm, open}]
    const plan = ctx.qplan || null;

    /* 앞 장에서 이어 온 인용 — 이 장 첫머리에서 대화 span 을 다시 엽니다 (v1.11.14)
       (6장으로 바로 들어와도 그 첫 절부터 빨강·수직선이 이어집니다) */
    if (ctx.contOpen) {
      ctx.contOpen = false;
      if (!stack.length) stack.push({ cls: contCls(ctx.state, inline), qm: '', open: false });
    }

    /* pre — 처음 열리는 대화 span 안쪽 맨 앞에 넣을 글자(절 번호)
       v1.11.45 — 겹인용(.dq2)·3겹 인용(.dq3)이 한 줄을 차지하므로, 절 번호는 «가장 안쪽»
       대화 줄 안에 넣습니다. 그래야 다음 절이 안쪽 인용으로 시작해도 「17 너희는 …」처럼
       번호와 본문이 한 줄에 놓입니다 (창 50:16~17). */
    const openAll = (pre) => {
      const pending = stack.filter(e => !e.open);
      if (!pending.length) return false;
      for (let i = 0; i < pending.length; i++) {
        const e = pending[i];
        /* v1.11.40 — 앞 줄·앞 문단에서 이어진 대화 조각에는 cont 를 답니다.
           CSS 가 이 조각의 위 여백을 없애 왼쪽 실이 한 줄로 이어집니다 (창 42:30~34). */
        html += '<span class="' + e.cls + (e.carry ? ' cont' : '') + '">';
        if (pre && i === pending.length - 1) html += pre;
        if (e.qm && !e.qmDone) html += '<i class="qm">' + e.qm + '</i>';
        e.open = true; e.qmDone = true;
      }
      return true;
    };
    const closeTop = () => {
      const top = stack.pop();
      if (top && top.open) html += '</span>';
    };
    // 열리지 않은 빈 대화는 서술을 가두지 않도록 버립니다
    const dropPending = () => {
      for (let i = stack.length - 1; i >= 0; i--) if (!stack[i].open) stack.splice(i, 1);
    };

    for (const v of vs) {
      ctx.curVerse = v.n;
      ctx.curVerseText = v.t || '';
      if (ctx.occVerse !== v.n) { ctx.occVerse = v.n; ctx.occBase = Object.create(null); }
      const inQuote = !auto && (ctx.state.dq || ctx.state.sq);
      const runs = auto ? autoRuns(v.t || '', ctx) : parseRuns(v.t || '', ctx.state, plan);
      if (!auto) {
        const narration = runs.filter(r => r.type === 'n').map(r => r.text).join(' ');
        updateSpeaker(narration, ctx.state, ctx.bookId, inQuote);
      }

      let pendingVn = (v.n !== prevN) ? '<sup class="vn" data-v="' + v.n + '">' + v.n + '</sup>' +
        xrFor(v.n, ctx) + noteBadge(v.n, ctx) : null;
      if (noVn) pendingVn = null;
      if (!pendingVn && !first) html += ' ';
      if (pendingVn && !first && !inline) html += ' ';

      for (const r of runs) {
        if (r.type === '/') { closeTop(); continue; }
        /* v1.11.28 — 같은 절 안에서 문단을 나누는 자리(「어찌할꼬 / 하고 가서」).
           열린 span 을 닫고 새 <p> 를 열면, 다음 글에서 같은 span 이 다시 열립니다. */
        if (r.type === '¶') {
          if (html.length === paraAt) continue;      // v1.11.43 — 글자 없는 빈 문단은 만들지 않습니다
          for (const e of stack) if (e.open) { html += '</span>'; e.open = false; e.carry = true; }
          /* 대화가 문단 나눔을 건너 이어지면 새 줄의 위 여백도 없애 실을 잇습니다 (v1.11.40) */
          const carryOn = stack.length > 0;
          html += (inline || headless) ? ' ' : '</p><p class="v pb' + (carryOn ? ' dqcont' : '') + '">';
          paraAt = html.length;
          continue;
        }
        /* v1.11.28 — 글자 없이 «안쪽 대화»만 여는 표지(창 27:6 끝 「이르시기를」).
           다음 글자부터 .dq2 가 열리도록 자리만 잡아 둡니다.
           v1.11.29 — 표가 화자를 정했으면 그 색을 함께 답니다.
           v1.11.45 — lvl 3 은 3겹 인용(.dq3, 창 50:16~17). */
        if (r.type === 'an') {
          stack.push({ cls: (r.lvl >= 3 ? 'dq dq3' : 'dq dq2') + (r.spkSet ? speakerCls({ speaker: r.spk }) : ''), qm: '', open: false });
          continue;
        }
        /* 인용부호만 남은 대화(…「' 」)는 블록을 만들지 않습니다 */
        const plain = (r.text || '').replace(/[\s'"\u201c\u201d\u2018\u2019]/g, '');
        if (r.type !== 'n' && r.open && plain) {
          let cls, qm = '';
          if (r.type === 'a') {
            /* v1.11.28 — 겹인용(안쪽 수직선, .dq2)
               v1.11.29 — 표가 화자를 정한 안쪽 인용은 그 색까지(창 3:3 하나님 말씀 .dw)
               v1.11.45 — lvl 3 은 3겹 인용(.dq3, 창 50:16~17) */
            cls = (r.lvl >= 3 ? 'dq dq3' + (r.spkSet ? speakerCls({ speaker: r.spk }) : '')
                 : r.lvl >= 2 ? 'dq dq2' + (r.spkSet ? speakerCls({ speaker: r.spk }) : '')
                 : 'dq' + runSpkCls(r, ctx));
          } else if (r.type === 'q') {
            cls = (r.lvl >= 3 ? 'dq dq3' : r.lvl >= 2 ? 'dq dq2' : 'dq') + (r.lvl >= 2 ? '' : runSpkCls(r, ctx));
            qm = '"';
          } else {
            const long = (r.text || '').replace(/\u0001\d+\u0002/g, '').length >= 30;
            cls = (r.lvl >= 3 ? 'dq dq3 sq' : r.lvl >= 2 ? 'dq dq2 sq' : 'dq sq') + (long ? ' sqbox' : '') +
              (r.lvl >= 2 ? '' : runSpkCls(r, ctx));
            qm = "'";
          }
          if (inline) cls += ' inl';
          /* v1.11.35 — 이미 같은 대화 span 이 열려 있으면(또는 문단을 나눈 뒤 그 span 이
             닫힌 채 기다리고 있으면) 새 span 을 포갤지 않습니다. 12-16 창 22:20·32:12 에서
             문단을 나누는 자리마다 회색 실이 두세 겹으로 겹쳤습니다. */
          const top = stack[stack.length - 1];
          if (!(top && top.cls === cls)) stack.push({ cls: cls, qm: qm, open: false });
        }
        const body = inner(r, ctx);
        if (!body) continue;                       // 글자 없는 대화 — span 을 만들지 않습니다
        if (r.type === 'n') dropPending();
        const put = openAll(pendingVn || '');
        if (pendingVn && !put) html += pendingVn;
        pendingVn = null;
        html += body;
      }
      if (pendingVn) html += pendingVn;
      prevN = v.n;
      first = false;
    }
    // 이 블록에서 연 span 은 닫고, 이어지는 대화는 다음 블록에서 다시 엽니다
    for (const e of stack) if (e.open) { html += '</span>'; e.open = false; e.carry = true; }
    // 문단 경계에서 대화를 닫습니다. 다만 인쇄처럼 절 하나씩(headless) 그릴 때는
    // 따옴표 블록과 같이 다음 절로 이어 줍니다.
    // 도입어로 끝난 절(… 이르시되)은 다음 절·시 블록에서 대화가 열리므로 열어 둡니다 (v1.11.6)
    if (auto && !headless) {
      /* 문단이 바뀌어도 대화는 이어집니다 (v1.11.14) — 새 서사인지는 다음 문단 첫
         절에서 autoNewTurn 이 가리고, 말씀이 끝나는 자리는 종결구와 '마치시매'가
         닫습니다. 이 블록에서 연 span 은 닫히므로 adqSpan 만 되돌립니다. */
      ctx.state.adqSpan = false;
      stack.length = 0;
    }
    ctx.prevVerse = prevN;
    return headless ? html : '<p class="v">' + html + '</p>';
  }

  /* ---------- 시 ----------
     따옴표 없는 역본도 시 블록에서 대화를 나눕니다(v1.11.6, 눅 1:68 사가랴의
     예언 등). 대화 span 은 줄마다 닫고, 다음 줄에서 다시 열어 이어 줍니다
     — 줄(<span class="ln">)을 넘어 span 이 열린 채로 남지 않게 합니다.
     글자가 없는 대화는 span 을 만들지 않습니다 (v1.11.9). */
  function speakerCls(st) {
    const sp = st && st.speaker;
    return sp === 'jesus' ? ' jw' : sp === 'divine' ? ' dw' : sp === 'angel' ? ' aw' : '';
  }
  /* 대화 토막의 화자 색 — 토막에 적어 둔 화자(r.spk)가 있으면 그것을, 없으면(따옴표 역본)
     지금 상태의 화자를 씁니다 (v1.11.24). */
  function runSpkCls(r, ctx) {
    if (r && r.spk !== undefined) return speakerCls({ speaker: r.spk });
    return speakerCls(ctx.state);
  }

  function renderPoemVerses(vs, ctx) {
    let html = '', prevN = ctx.prevVerse || 0;
    if (!ctx.qstack) ctx.qstack = [];
    const auto = !!ctx.autoDq;
    const stack = ctx.qstack;
    const plan = ctx.qplan || null;
    /* 앞 장에서 이어 온 인용 — 시 장 첫줄에서도 대화 span 을 다시 엽니다 (v1.11.14) */
    if (ctx.contOpen) {
      ctx.contOpen = false;
      if (!stack.length) stack.push({ cls: contCls(ctx.state, false), qm: '', open: false });
    }
    for (const v of vs) {
      ctx.curVerse = v.n;
      ctx.curVerseText = v.t || '';
      if (ctx.occVerse !== v.n) { ctx.occVerse = v.n; ctx.occBase = Object.create(null); }
      const lines = v.l || [];
      const stanza = (v.sb && prevN && v.n !== prevN) ? ' stanza' : '';
      let linesHtml = '';
      lines.forEach((ln) => {
        const inQuote = !auto && (ctx.state.dq || ctx.state.sq);
        const runs = auto ? autoRuns(ln, ctx) : parseRuns(ln, ctx.state, plan);
        if (!auto) {
          const narration = runs.filter(r => r.type === 'n').map(r => r.text).join(' ');
          updateSpeaker(narration, ctx.state, ctx.bookId, inQuote);
        }
        let lh = '';
        const openAll = () => {
          for (let i = 0; i < stack.length; i++) {
            const e = stack[i];
            if (e.open) continue;
            lh += '<span class="' + e.cls + '">' + (e.qm && !e.qmDone ? '<i class="qm">' + e.qm + '</i>' : '');
            e.open = true; e.qmDone = true;
          }
        };
        const closeTop = () => {
          const top = stack.pop();
          if (top && top.open) lh += '</span>';
        };
        for (const r of runs) {
          if (r.type === '/') { closeTop(); continue; }
          const plain = (r.text || '').replace(/[\s'"\u201c\u201d\u2018\u2019]/g, '');
          if (r.type !== 'n' && r.open && plain) {
            const spk = (r.lvl >= 2) ? (r.spkSet ? speakerCls({ speaker: r.spk }) : '') : runSpkCls(r, ctx);
            const cls = r.type === 'a'
              ? ('dq inl' + (r.lvl >= 3 ? ' dq3' : '') + spk)
              : ('dq inl' + (r.lvl >= 3 ? ' dq3' : r.lvl >= 2 ? ' dq2' : '') + (r.type === 's' ? ' sq' : '') + spk);
            stack.push({ cls: cls, qm: r.type === 'a' ? '' : (r.type === 'q' ? '"' : "'"), open: false });
          }
          const body = inner(r, ctx);
          if (!body) continue;
          openAll();
          lh += body;
        }
        for (let i = stack.length - 1; i >= 0; i--) {
          if (stack[i].open) { lh += '</span>'; stack[i].open = false; }
        }
        linesHtml += '<span class="ln">' + lh + '</span>';
      });
      const g = (v.n !== prevN) ? v.n + xrFor(v.n, ctx) : '';
      html += '<div class="st' + stanza + '"><span class="gutter" data-v="' + v.n + '">' + g + '</span>' +
        '<div class="lines">' + linesHtml + noteBadge(v.n, ctx) + '</div></div>';
      prevN = v.n;
    }
    stack.length = 0;
    if (auto) {
      /* 문단이 바뀌어도 대화는 이어집니다 (v1.11.14) — span 은 줄마다 닫히므로 adqSpan 만 되돌립니다 */
      ctx.state.adqSpan = false;
    }
    ctx.prevVerse = prevN;
    return html;
  }

  /* ---------- 렌더 문맥 ----------
     장 하나를 이어서 그릴 때 쓰는 상태(따옴표·화자·각주표)입니다.
     출력 조판처럼 블록을 잘라 다시 그릴 때도 같은 문맥을 넘겨 씁니다. */
  function makeCtx(book, chObj, opts) {
    opts = opts || { mode: 'all' };
    /* 앞 장에서 이어 온 화자·열린 인용 (v1.11.14) — 목차에서 6장을 바로 열어도
       마 5:3 에서 시작한 예수님 말씀이 이어지도록 그 상태로 시작합니다. */
    const entry = chapterEntry(book, chObj && chObj.n);
    const plan = buildQuotePlan(chObj, entry ? entry.stack : null);
    const ctx = {
      bookId: book.id, chap: chObj && chObj.n, opts, fnTable: (chObj && chObj.fn) || [],
      state: entry ? Object.assign(entryState(), entry.state) : entryState(),
      prevVerse: 0, qstack: [],
      contOpen: !!(entry && (entry.state.dq || entry.state.sq)),
      xmap: null, showXref: opts.showXref !== false,
      strongMode: opts.strongMode || 'dot',
      showNotes: opts.showNotes !== false,
      noteMap: collectNotes(chObj),
      // 대화 따옴표가 없는 한국어 본문(개역개정·개역한글·국한문·난외주·원어)은
      // 발화 도입어와 인용 종결구로 대화를 자동 분리합니다.
      // 장 하나에 남은 따옴표 자국 하나로 장이 뒤집히지 않도록, 그 책(역본)이
      // 따옴표를 거의 쓰지 않는 책이면 장과 상관없이 자동 분리를 켭니다 (v1.11.6)
      autoDq: opts.autoDq !== false && (bookQuoteProfile(book).less || !chapterHasQuotes(chObj)),
      // 인용부호 짝 — 장 하나를 통째로 훑어 정해 둡니다 (v1.11.9).
      // 앞 장에서 열린 인용은 그 스택을 이어받아 짝을 맞춥니다 (v1.11.14)
      qplan: plan.map,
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

  /* 족보·명단은 말씀이 아닙니다 — 열려 있던 자동 대화를 여기서 닫습니다 (v1.11.14).
     민 26장의 인구 조사처럼 '이르시되' 뒤에 명단이 길게 이어지는 곳에서
     대화가 장 끝까지 번지던 자리를 막습니다. */
  function closeAutoForList(ctx, bookId, ch, v) {
    if (!ctx.autoDq || !hasGenealogy() || !bookId || !ch || !v) return;
    if (!global.FLGenealogy.at(bookId, ch, v.n)) return;
    ctx.state.adq = false;
    ctx.state.adqSpan = false;
    ctx.state.emptyOpen = false;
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

  /* 한 줄 — 절 번호는 그 절이 처음 나오는 줄에만 붙습니다(renderStream 이 판단)
     v1.11.13 — 족보 줄은 정렬 기준 자리에서 칸으로 나눠 놓습니다(genLineHtml). */
  function genLineHtml(line, ctx) {
    const lv = line.lv ? ' lv1' : '';
    const fs = line.fs;
    if (!fs || fs.length < 2) {
      return '<span class="gen-l' + lv + '">' +
        renderStream([{ n: line.n, t: line.t }], ctx, { headless: true }) + '</span>';
    }
    const vars = line.lay === 'a'
      ? ' style="--w1:' + line.w1 + 'em;--w2:' + line.w2 + 'em"'
      : (line.lay === 'l' || line.lay === 'p' || line.lay === 'e'
        ? ' style="--w1:' + line.w1 + 'em"' : '');
    let body = '';
    for (let i = 0; i < fs.length; i++) {
      if (i) body += ' ';
      body += '<span class="gf gf-' + fs[i].r + '">' +
        renderStream([{ n: line.n, t: fs[i].t }], ctx, { headless: true, noVn: i > 0 }) +
        '</span>';
    }
    return '<span class="gen-l' + lv + '" data-lay="' + line.lay + '"' + vars + '>' + body + '</span>';
  }

  /* 한 묶음(세대·가문·한 절) = 얼룩말 줄무늬 한 칸 */
  function genUnitHtml(unit, ctx) {
    if (unit.plain) {
      /* v1.11.28 — 족보 표 앞뒤의 보통 문단은 «한 문단»으로 이어 놓습니다.
         전에는 절마다 div.gen-p 을 따로 만들어 창 5:1 과 5:2 가 두 문단으로 갈렸습니다. */
      const list = (unit.lines || []).map(l => ({ n: l.n, t: l.t }));
      return '<div class="gen-p"><p class="v">' +
        renderStream(list, ctx, { headless: true }) + '</p></div>';
    }
    let html = '<div class="gen-u">';
    for (const line of unit.lines) html += genLineHtml(line, ctx);
    return html + '</div>';
  }

  /* 족보 구간 하나 → 묶음 목록 */
  function genUnits(vs, ctx, cfg) {
    const P = global.FLGenealogy.plan(vs.map(v => ({ n: v.n, t: verseText(v), v: v })), cfg, ctx.bookId, ctx.chap);
    const out = [];
    if (P.plain && P.plain.length) {
      const unit = { plain: true, lines: P.plain.map(v => ({ n: v.n, t: v.t })) };
      unit.html = genUnitHtml(unit, ctx);
      out.push(unit);
    }
    for (const u of P.units) out.push({ plain: !!u.plain, html: genUnitHtml(u, ctx) });
    return out;
  }

  function genHtml(vs, ctx, cfg) {
    if (vs && vs.length) closeAutoForList(ctx, ctx.bookId, ctx.chap, vs[0]);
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
