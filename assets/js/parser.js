/* =========================================================
   parser.js — 사용자가 불러온 성경 TXT 파서 (브라우저)
   tools/parse_bible.py 와 같은 규칙

   두 가지 파일 형식을 자동으로 알아봅니다.
   1) 책 머리말 형식 (내장 새번역과 같은 원본)
        01 0:0 창세기,창,50
        01 1:1 태초에 하나님이 …
   2) 장절 형식 (흔한 번역본 TXT)
        창1:1 태초에 하나님이 천지를 창조하시니라
        창 1:1 …            (책약어와 장 사이 공백)
        Gen 1:1 In the beginning …   (영문 약어)
        01창 1:1 태초에 …    (앞에 두 자리 책 번호 01~66 이 붙은 형식)
   파일 인코딩은 UTF-8 → (실패하면) EUC-KR/CP949 순서로 풀어냅니다.
   ========================================================= */
(function (global) {
  'use strict';

  const VERSE_RE = /^(\d\d) (\d+):(\d+)(?: (.*))?$/;
  const BOOK_RE = /^(\d\d) 0:0 ([^,]+),([^,]+),(\d+)\s*$/;
  const TITLE_RE = /0:0 ([^,]+),([^,]+),(\d+)/;

  /* ---------- 66권 표 ----------
     id, 한글 이름, 대표 약어, 한글 별칭, 영문 별칭(소문자·공백/점 제거) */
  const BOOK_TABLE = [
    ['01', '창세기', '창', ['창', '창세', '창세기'], ['gen', 'ge', 'gn', 'genesis']],
    ['02', '출애굽기', '출', ['출', '출애굽', '출애굽기', '탈출'], ['ex', 'exo', 'exod', 'exodus']],
    ['03', '레위기', '레', ['레', '레위', '레위기'], ['lev', 'le', 'lv', 'leviticus']],
    ['04', '민수기', '민', ['민', '민수', '민수기'], ['num', 'nu', 'nm', 'numbers']],
    ['05', '신명기', '신', ['신', '신명', '신명기'], ['deu', 'deut', 'dt', 'deuteronomy']],
    ['06', '여호수아', '수', ['수', '여호수아'], ['jos', 'josh', 'joshua']],
    ['07', '사사기', '삿', ['삿', '사사', '사사기'], ['jdg', 'judg', 'jg', 'judges']],
    ['08', '룻기', '룻', ['룻', '룻기'], ['rut', 'ruth', 'ru']],
    ['09', '사무엘상', '삼상', ['삼상', '사무엘상'], ['1sa', '1sam', '1samuel', '1s']],
    ['10', '사무엘하', '삼하', ['삼하', '사무엘하'], ['2sa', '2sam', '2samuel', '2s']],
    ['11', '열왕기상', '왕상', ['왕상', '열왕기상'], ['1ki', '1kgs', '1king', '1kings']],
    ['12', '열왕기하', '왕하', ['왕하', '열왕기하'], ['2ki', '2kgs', '2king', '2kings']],
    ['13', '역대상', '대상', ['대상', '역대상'], ['1ch', '1chr', '1chronicles']],
    ['14', '역대하', '대하', ['대하', '역대하'], ['2ch', '2chr', '2chronicles']],
    ['15', '에스라', '스', ['스', '라', '에스라'], ['ezr', 'ezra']],
    ['16', '느헤미야', '느', ['느', '느헤미야'], ['neh', 'nehemiah']],
    ['17', '에스더', '에', ['에', '더', '에스더'], ['est', 'esth', 'esther']],
    ['18', '욥기', '욥', ['욥', '욥기'], ['job', 'jb']],
    ['19', '시편', '시', ['시', '시편'], ['psa', 'ps', 'psalm', 'psalms']],
    ['20', '잠언', '잠', ['잠', '잠언'], ['pro', 'prov', 'pr', 'proverbs']],
    ['21', '전도서', '전', ['전', '전도', '전도서'], ['ecc', 'eccl', 'eccles', 'ecclesiastes', 'qoh']],
    ['22', '아가', '아', ['아', '아가'], ['sng', 'song', 'sos', 'songofsongs', 'songofsolomon']],
    ['23', '이사야', '사', ['사', '이사야'], ['isa', 'is', 'isaiah']],
    ['24', '예레미야', '렘', ['렘', '예레미야'], ['jer', 'je', 'jeremiah']],
    ['25', '예레미야애가', '애', ['애', '애가', '예레미야애가'], ['lam', 'la', 'lamentations']],
    ['26', '에스겔', '겔', ['겔', '에스겔'], ['eze', 'ezek', 'ezk', 'ezekiel']],
    ['27', '다니엘', '단', ['단', '다니엘'], ['dan', 'da', 'dn', 'daniel']],
    ['28', '호세아', '호', ['호', '호세아'], ['hos', 'ho', 'hosea']],
    ['29', '요엘', '욜', ['욜', '요엘'], ['joe', 'joel', 'jl']],
    ['30', '아모스', '암', ['암', '아모스'], ['amo', 'am', 'amos']],
    ['31', '오바댜', '옵', ['옵', '오바댜', '오바디야'], ['oba', 'ob', 'obad', 'obadiah']],
    ['32', '요나', '욘', ['욘', '요나'], ['jon', 'jonah']],
    ['33', '미가', '미', ['미', '미가'], ['mic', 'mi', 'micah']],
    ['34', '나훔', '나', ['나', '나훔'], ['nah', 'na', 'nahum']],
    ['35', '하박국', '합', ['합', '하박국'], ['hab', 'hb', 'habakkuk']],
    ['36', '스바냐', '습', ['습', '스바냐'], ['zep', 'zeph', 'zp', 'zephaniah']],
    ['37', '학개', '학', ['학', '학개'], ['hag', 'hg', 'haggai']],
    ['38', '스가랴', '슥', ['슥', '스가랴', '즈가리야'], ['zec', 'zech', 'zc', 'zechariah']],
    ['39', '말라기', '말', ['말', '말라기'], ['mal', 'ml', 'malachi']],
    ['40', '마태복음', '마', ['마', '마태', '마태복음'], ['mat', 'matt', 'mt', 'matthew']],
    ['41', '마가복음', '막', ['막', '마가', '마가복음'], ['mar', 'mark', 'mk', 'mr']],
    ['42', '누가복음', '눅', ['눅', '누가', '누가복음'], ['luk', 'luke', 'lk']],
    ['43', '요한복음', '요', ['요', '요한', '요한복음'], ['joh', 'john', 'jn']],
    ['44', '사도행전', '행', ['행', '사도행전'], ['act', 'acts', 'ac']],
    ['45', '로마서', '롬', ['롬', '로마', '로마서'], ['rom', 'ro', 'rm', 'romans']],
    ['46', '고린도전서', '고전', ['고전', '고린도전서'], ['1co', '1cor', '1corinthians']],
    ['47', '고린도후서', '고후', ['고후', '고린도후서'], ['2co', '2cor', '2corinthians']],
    ['48', '갈라디아서', '갈', ['갈', '갈라디아', '갈라디아서'], ['gal', 'ga', 'galatians']],
    ['49', '에베소서', '엡', ['엡', '에베소', '에베소서'], ['eph', 'ep', 'ephesians']],
    ['50', '빌립보서', '빌', ['빌', '빌립보', '빌립보서'], ['php', 'phil', 'philippians']],
    ['51', '골로새서', '골', ['골', '골로새', '골로새서'], ['col', 'co', 'colossians']],
    ['52', '데살로니가전서', '살전', ['살전', '데살로니가전서'], ['1th', '1thess', '1thessalonians']],
    ['53', '데살로니가후서', '살후', ['살후', '데살로니가후서'], ['2th', '2thess', '2thessalonians']],
    ['54', '디모데전서', '딤전', ['딤전', '디모데전서'], ['1ti', '1tim', '1timothy']],
    ['55', '디모데후서', '딤후', ['딤후', '디모데후서'], ['2ti', '2tim', '2timothy']],
    ['56', '디도서', '딛', ['딛', '디도', '디도서'], ['tit', 'ti', 'titus']],
    ['57', '빌레몬서', '몬', ['몬', '빌레몬', '빌레몬서'], ['phm', 'philem', 'philemon']],
    ['58', '히브리서', '히', ['히', '히브리', '히브리서'], ['heb', 'he', 'hebrews']],
    ['59', '야고보서', '약', ['약', '야고보', '야고보서'], ['jas', 'jam', 'ja', 'james']],
    ['60', '베드로전서', '벧전', ['벧전', '베드로전서'], ['1pe', '1pet', '1peter']],
    ['61', '베드로후서', '벧후', ['벧후', '베드로후서'], ['2pe', '2pet', '2peter']],
    ['62', '요한일서', '요일', ['요일', '요한일서', '요한1서'], ['1jn', '1john']],
    ['63', '요한이서', '요이', ['요이', '요한이서', '요한2서'], ['2jn', '2john']],
    ['64', '요한삼서', '요삼', ['요삼', '요한삼서', '요한3서'], ['3jn', '3john']],
    ['65', '유다서', '유', ['유', '유다', '유다서'], ['jud', 'jude']],
    ['66', '요한계시록', '계', ['계', '요한계시록', '계시록', '묵시록'], ['rev', 're', 'revelation', 'revelations', 'apocalypse']]
  ];

  const KO_MAP = new Map();
  const EN_MAP = new Map();
  const BOOK_INFO = {};
  for (const [id, name, abbr, ko, en] of BOOK_TABLE) {
    BOOK_INFO[id] = { id: id, name: name, abbr: abbr };
    for (const a of ko) KO_MAP.set(a, id);
    for (const a of en) EN_MAP.set(a, id);
  }

  /* 장절 형식 — 한글 약어(공백 허용) / 영문 약어
     한글 약어 앞의 두 자리 책 번호(01~66)는 있어도 없어도 됩니다 (01창 1:1 / 창 1:1).
     숫자로 시작하는 한글 책 약어는 없으므로 안전합니다. 영문 약어(1sa·2co)는 그대로 둡니다. */
  const KO_SIMPLE_RE = /^(?:\d{2}\s*)?([\uac00-\ud7a3]{1,6})\s*(\d{1,3}):(\d{1,3})(?:\s*[-–—~]\s*\d{1,3})?\s+(.+)$/;
  const EN_SIMPLE_RE = /^([0-9]?\s*[A-Za-z][A-Za-z.'’]*(?:\s+(?:of\s+)?[A-Za-z][A-Za-z.'’]*){0,2})\s+(\d{1,3}):(\d{1,3})(?:\s*[-–—~]\s*\d{1,3})?\s+(.+)$/;

  function enKey(s) {
    return s.toLowerCase().replace(/\./g, '').replace(/[\s'’]+/g, '');
  }

  /* ---------- 파일 인코딩 ---------- */
  function decode(buffer) {
    const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    if (u8.length > 1 && u8[0] === 0xFF && u8[1] === 0xFE) {
      try { return new TextDecoder('utf-16le').decode(u8.subarray(2)); } catch (e) {}
    }
    if (u8.length > 1 && u8[0] === 0xFE && u8[1] === 0xFF) {
      try { return new TextDecoder('utf-16be').decode(u8.subarray(2)); } catch (e) {}
    }
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(u8);
    } catch (e) {
      // UTF-8 이 아니면 EUC-KR(CP949) 로 다시 풉니다
      try { return new TextDecoder('euc-kr').decode(u8); } catch (e2) {}
      try { return new TextDecoder('cp949').decode(u8); } catch (e3) {}
      return new TextDecoder('utf-8').decode(u8);
    }
  }

  const POETRY_CHAPTERS = {
    '18': [3, 41], '19': [1, 150], '20': [1, 31], '21': [1, 12],
    '22': [1, 8], '25': [1, 5], '23': [40, 66]
  };
  const POETRY_RANGES = {
    '02': [[15, 1, 19]], '04': [[23, 1, 30], [24, 1, 25]],
    '05': [[32, 1, 52], [33, 1, 29]], '07': [[5, 1, 31]],
    '09': [[2, 1, 10]], '10': [[22, 1, 51]], '35': [[3, 1, 19]],
    '42': [[1, 46, 55], [1, 68, 79]]
  };
  const EPISTLES = {};
  for (let i = 45; i <= 66; i++) EPISTLES[String(i).padStart(2, '0')] = 1;

  const DOC_NOUN = '(편지|칙령|조서|회신|글|금령|증서|비문|문서|상소문)';
  const DOC_INTRO = new RegExp(DOC_NOUN + '[^."]{0,24}?(썼|써서|쓰고|써|보냈|보낸|보내|내렸|내린|내리|전했|전하|씁니|기록|적혀|적어|적은|반포|올렸|올리)');
  const DOC_FOLLOW = new RegExp(DOC_NOUN + '[^.]{0,20}?다음과 같');
  // 왕에게 사신을 보내어 전하는 말 — 서신(편지)과 같은 꼴로 묶는다
  const DOC_ENVOY = /(?:전령|전갈|사신)을?\s*보내[어여]?,?\s*(?:이렇게\s*)?말하였/;
  const CITE_FRAME = /(?:율법책|서판|성경|글|책)[^.]{0,4}?(?:기록|쓰여|적혀)/;
  // 짧은 인용 뒤에 붙는 서술(…"하고 말하였다.) — 한 문장짜리 인용은 박스로 만들지 않는다
  const BOX_TRAIL_TAG = /^["']?\s*(?:고|라고|하고|하며|면서)?\s*[^.]{0,14}?(?:하였다|말하였다|선포하였다|외쳤다|전하였다|일렀다|명령하였다|썼다|보냈다)\.?$/;
  const DOC_TITLE = [
    [/칙령/, '칙령'], [/조서/, '조서'], [/회신|회답/, '회신'], [/금령/, '금령'],
    [/증서|계약서/, '문서'], [/전령|전갈|사신/, '전령'],
    [/편지|글|문서|비문|상소문|서신/, '편지']
  ];
  const HEAD_RE = /<([^<>]{1,120})>/g;

  /* 절 본문 맨 앞의 [소제목] — 개역개정 국한문처럼 표준새번역 계열 파일이 쓰는 꼴.
     본문이 '['로 시작해 60자 안에 닫히고 뒤에 본문이 이어지면 소제목으로 보고
     기존 <...> 소제목 파이프라인(HEAD_RE)을 그대로 태웁니다.
     절 중간의 [ ] 는 개역개정 사본 교정(예: 눅 24:51 [하늘로 올려지시니])이라 건드리지 않습니다. */
  const LEAD_HEAD_RE = /^\[([^\[\]\n]{1,60})\]\s+(\S.*)$/;
  function leadHeading(text) {
    const m = LEAD_HEAD_RE.exec(text);
    if (!m) return null;
    const head = m[1].trim();
    if (!head || /[<>]/.test(head)) return null;
    return '<' + head + '> ' + m[2];
  }
  const SENT_END = ['.', '?', '!', '다', '요', '니', '오', '까', '죠', '"', "'", ')', ':'];

  /* v1.11.30 — 본문 원자료에 «?»로 깨져 들어온 글자
     개역개정 TXT의 창 46:21 「뭅빔과 ?빔」 → 「뭅빔과 훕빔」.
     탈님이 2026-12-15 16:14 화면(46:15~20 족보 표)에서 짚어 주셨습니다.
     v1.11.31 — 창 10:26(대상 1:20에도 같은 줄) 「하살마?과」 → 「하살마웻과」.
     탈님이 2026-12-15 18:35에 짚어 주신 자리입니다.
     v1.11.34 — 탈님이 2026-12-15 19:03에 표기를 직접 확인해 확정해 주신 3종(11곳):
       「아스마?」 → 「아스마웻」 (삼하 23:31, 대상 8:36·9:42·11:33·12:3·27:25, 스 2:24, 느 7:28 「벧아스마웻」, 느 12:29 — 9곳)
       「?바요」 → 「훕바요」 (대상 24:13)
       「?라라」 → 「쁄라라」 (사 62:4) */
  const BROKEN = [['?빔', '훕빔'], ['?빕', '훕빔'], ['하살마?', '하살마웻'],
                  ['아스마?', '아스마웻'], ['?바요', '훕바요'], ['?라라', '쁄라라']];
  function repairBroken(t) {
    let s = String(t);
    for (const [a, b] of BROKEN) if (s.indexOf(a) >= 0) s = s.split(a).join(b);
    return s;
  }

  function norm(s) {
    return repairBroken(s
      .replace(/[\u201c\u201d\u2033]/g, '"')
      .replace(/[\u2018\u2019\u2032]/g, "'")
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]{2,}/g, ' '))
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }

  function splitTrailingParen(text) {
    const t = text.replace(/\s+$/, '');
    if (!t.endsWith(')')) return [t, ''];
    let depth = 0;
    for (let i = t.length - 1; i >= 0; i--) {
      const c = t[i];
      if (c === ')') depth++;
      else if (c === '(') {
        depth--;
        if (depth === 0) return [t.slice(0, i).trim(), t.slice(i)];
      }
    }
    return [t, ''];
  }

  function parseFootnotes(block) {
    const inner = block.slice(1, -1);
    const parts = inner.split(/(?:^|(?<=\s))([a-z])(?=\s)/);
    if (!parts || parts[0].trim() !== '' || parts.length < 3) return null;
    const fns = [];
    for (let i = 1; i < parts.length; i += 2) {
      const letter = parts[i];
      const body = (parts[i + 1] || '').trim();
      if (body) fns.push([letter, body]);
    }
    const letters = fns.map(f => f[0]);
    if (new Set(letters).size !== letters.length) return null;
    return fns.length ? fns : null;
  }

  function stripMarkers(text, letters) {
    if (!letters.size) return text;
    let out = '';
    let inMark = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      // ⟦…⟧ 안(원어 코드·난외주)은 토큰이라 각주 글자로 보지 않습니다
      if (ch === '⟦') { inMark = true; out += ch; continue; }
      if (ch === '⟧') { inMark = false; out += ch; continue; }
      if (!inMark && letters.has(ch)) {
        const prev = i > 0 ? text[i - 1] : '';
        const nxt = i + 1 < text.length ? text[i + 1] : '';
        const prevOk = i === 0 || ' ○<>"\'([{·•.”’'.includes(prev) || /\s/.test(prev);
        const nxtOk = !!nxt && (!/[\x00-\x7F]/.test(nxt) || '"\'<“‘'.includes(nxt));
        if (prevOk && nxtOk) { out += '⟦' + ch + '⟧'; continue; }
      }
      out += ch;
    }
    return out;
  }

  function segmentVerse(text) {
    const segs = [];
    let pos = 0;
    HEAD_RE.lastIndex = 0;
    let m;
    while ((m = HEAD_RE.exec(text))) {
      const before = text.slice(pos, m.index);
      const heading = m[1].trim();
      const b = before.replace(/\s+$/, '');
      const isBlock = !b || SENT_END.includes(b.slice(-1)) || b.endsWith('○') || !b.replace(/[ ○]/g, '');
      if (isBlock) {
        if (before.replace(/[ ○]/g, '')) segs.push(['t', before]);
        else if (before.includes('○')) segs.push(['para', '']);
        segs.push(['h', heading]);
      } else {
        segs.push(['t', before + heading]);
      }
      pos = m.index + m[0].length;
    }
    if (pos < text.length) segs.push(['t', text.slice(pos)]);
    return segs;
  }

  function splitParagraphs(segs) {
    const out = [];
    for (const [kind, text] of segs) {
      if (kind !== 't') { out.push([kind, text]); continue; }
      const pieces = text.split('○');
      pieces.forEach((piece, i) => {
        if (i > 0) out.push(['para', '']);
        const p = norm(piece).replace(/</g, '').replace(/>/g, '');
        if (p) out.push(['t', p]);
      });
    }
    return out;
  }

  function splitLines(text, minLen) {
    minLen = minLen || 10;
    const lines = [];
    let buf = '', inQ = false, inMark = false, i = 0;
    while (i < text.length) {
      const ch = text[i];
      buf += ch;
      // ⟦…⟧ 안(원어 코드·난외주 표시)은 글자 그대로 두고 줄을 가르지 않습니다
      if (ch === '⟦') inMark = true;
      else if (ch === '⟧') inMark = false;
      if (ch === '"') inQ = !inQ;
      if (!inQ && !inMark && ',.;?!'.includes(ch) && text[i + 1] === ' ') {
        if (buf.trim().length >= minLen && text.slice(i + 2).trim()) {
          lines.push(buf.trim()); buf = ''; i += 2; continue;
        }
      }
      i++;
    }
    if (buf.trim()) lines.push(buf.trim());
    if (lines.length > 1 && lines[lines.length - 1].length < 6) {
      lines[lines.length - 2] += ' ' + lines.pop();
    }
    return lines;
  }

  function isPoetry(bid, ch, v) {
    let r = POETRY_CHAPTERS[bid];
    if (r && ch >= r[0] && ch <= r[1]) return true;
    const rs = POETRY_RANGES[bid] || [];
    for (const [c, v1, v2] of rs) if (c === ch && v >= v1 && v <= v2) return true;
    return false;
  }

  const isHangul = (ch) => !!ch && ch >= '\uac00' && ch <= '\ud7a3';

  /* 문서 도입 표지. 이름 속의 글자(예: 디글랏빌레셀의 '글')는 걸러 낸다. */
  function docMarker(head) {
    let best = null;
    for (const rx of [DOC_INTRO, DOC_FOLLOW, DOC_ENVOY]) {
      const g = new RegExp(rx.source, 'g');
      let m;
      while ((m = g.exec(head))) {
        const prev = m.index > 0 ? head[m.index - 1] : '';
        if (isHangul(prev) && prev !== '의') continue;
        if (CITE_FRAME.test(head.slice(m.index, m.index + m[0].length + 8))) continue;
        if (!best || m.index < best.index) best = m;
        break;
      }
    }
    return best;
  }

  function docTitle(head, mo) {
    const phrase = mo ? head.slice(mo.index, mo.index + mo[0].length) : '';
    for (const [rx, name] of DOC_TITLE) if (rx.test(phrase)) return name;
    for (const [rx, name] of DOC_TITLE) if (rx.test(head)) return name;
    return '문서';
  }

  /* 본문에 인용된 문서(편지·칙령·조서…)를 찾는다.
     돌려주는 값: {시작 절: {ttl, body{절인덱스:본문}, lead, tail, start, end, intro}}
     박스 안에는 인용된 문서 본문만 담고, 도입 문장과 마무리 서사는 밖에 남긴다. */
  function findDocuments(verses) {
    const docs = {};
    const N = verses.length;
    let i = 0;
    while (i < N) {
      const text = verses[i][1];
      const head = text.replace(/^[○\s]+/, '');
      const off = text.length - head.length;
      const mo = docMarker(head);
      if (!mo) { i++; continue; }
      const qpos = head.indexOf('"');
      let si, qAt;
      if (qpos >= 0 && qpos > mo.index) {
        si = i; qAt = off + qpos;
        if ((text.slice(0, qAt).match(/"/g) || []).length % 2) { i++; continue; }
      } else if (qpos < 0 && i + 1 < N &&
                 verses[i + 1][1].replace(/^[○\s]+/, '').startsWith('"')) {
        si = i + 1; qAt = verses[i + 1][1].indexOf('"');
      } else { i++; continue; }

      const body = {}; let closed = false, tail = '';
      let j = si, p = qAt + 1;
      while (j < N && j - si < 30) {
        const txt = verses[j][1];
        if (j !== si) p = 0;
        const k = txt.indexOf('"', p);
        if (k < 0) { body[j] = txt.slice(p); j++; continue; }
        const pre = txt.slice(0, k).replace(/\s+$/, '');
        body[j] = txt.slice(p, k);
        if (pre.replace(/[○\s]/g, '') && !pre.endsWith('○')) {
          closed = true; tail = txt.slice(k + 1).trim();
        } else {
          tail = txt.slice(k).trim();     // '○"' 처럼 새 인용이 시작되면 문서 끝
        }
        break;
      }
      for (const k of Object.keys(body)) if (!body[k].trim()) delete body[k];
      const blen = Object.values(body).reduce((a, s) => a + norm(s).length, 0);
      const minLen = DOC_ENVOY.test(head) ? 35 : 50;
      if (!blen || blen < minLen || !(body[si] || '').trim()) { i++; continue; }
      if (!closed && j - si >= 30) { i++; continue; }
      if (closed && tail && tail.length <= 22 && BOX_TRAIL_TAG.test(tail)) { i++; continue; }
      const lead = si === i ? verses[i][1].slice(0, qAt) : verses[i][1];
      const end = Math.max.apply(null, Object.keys(body).map(Number));
      docs[verses[si][0]] = { ttl: docTitle(head, mo), body: body, lead: lead,
                              tail: tail, start: si, end: end, intro: i };
      i = end + 1;
    }
    return docs;
  }

  /* 절마다 조각 목록: ['n', 서사] / ['d', 문서번호, 본문] */
  function docParts(cleaned, docs) {
    const parts = cleaned.map((r) => [['n', r[1]]]);
    for (const key of Object.keys(docs)) {
      const doc = docs[key];
      const s = doc.start, e = doc.end;
      for (let idx = s; idx <= e; idx++) {
        const b = doc.body[idx] || '';
        if (!b.trim()) continue;
        const piece = ['d', key, b];
        if (idx === s) {
          const lead = (s === doc.intro && doc.lead.trim()) ? [['n', doc.lead]] : [];
          parts[s] = lead.concat([piece]);
        } else {
          parts[idx] = [piece];
        }
      }
      if (doc.tail.trim()) parts[e] = parts[e].concat([['n', doc.tail]]);
    }
    return parts;
  }

  function epistleSections(cleaned) {
    let head = [], close = [];
    let startIdx = null;
    cleaned.forEach((rec, i) => {
      HEAD_RE.lastIndex = 0;
      let m; const hs = [];
      while ((m = HEAD_RE.exec(rec[1]))) hs.push(m[1]);
      if (startIdx === null && hs.some(h => /인사|인사말|서론/.test(h))) startIdx = i;
    });
    if (startIdx !== null) {
      let endIdx = cleaned.length;
      for (let j = startIdx + 1; j < cleaned.length; j++) {
        HEAD_RE.lastIndex = 0;
        let m; const hs = [];
        while ((m = HEAD_RE.exec(cleaned[j][1]))) hs.push(m[1]);
        if (hs.some(h => !/인사|인사말/.test(h) && !h.startsWith('인사'))) { endIdx = j; break; }
      }
      head = cleaned.slice(startIdx, endIdx).map(r => r[0]);
    }
    for (const rec of cleaned) {
      HEAD_RE.lastIndex = 0;
      let m;
      while ((m = HEAD_RE.exec(rec[1]))) {
        if (/맺음|마지막 인사|끝인사|작별|축도|마지막 당부/.test(m[1])) close.push(rec[0]);
      }
    }
    return [head, close];
  }

  function boxText(text) {
    const parts = [];
    for (const [kind, seg] of splitParagraphs(segmentVerse(text))) {
      if (kind === 't') parts.push(seg);
      else if (kind === 'para' && parts.length) parts.push('');
    }
    let out = '';
    for (const p of parts) {
      if (p === '') out = out.replace(/\s+$/, '') + '\n';
      else if (!out || out.endsWith('\n')) out += p;
      else if (',.;:!?)]}'.includes(p[0])) out = out.replace(/\s+$/, '') + p;
      else out += ' ' + p;
    }
    return out.trim();
  }

  function addText(verse, seg) {
    if (seg && ',.;:!?)]}'.includes(seg[0])) verse.t = verse.t.replace(/\s+$/, '') + seg;
    else verse.t = verse.t.replace(/\s+$/, '') + ' ' + seg;
  }

  /* ---------- 한 책의 장·절 → 조판 블록 ---------- */
  function buildBook(b) {
    const bid = b.id;
    const outChapters = [], outline = [];
    let totalV = 0;
    const chapNums = Object.keys(b.ch).map(Number).sort((a, z) => a - z);
    for (const c of chapNums) {
      const vsRaw = b.ch[c];
      totalV += vsRaw.length;

      // 각주 분리
      const rawVerses = vsRaw.map(([v, text]) => {
        const t = norm(text);
        const [body, paren] = splitTrailingParen(t);
        const fns = paren ? parseFootnotes(paren) : null;
        // 괄호가 각주 꼴이 아니면 본문 괄호입니다 — 걷어 내지 말고 원문 그대로 둡니다.
        // (영문 KJV 처럼 절 전체가 괄호인 경우 body 가 비어 절이 통째로 사라지던 문제)
        return [v, fns ? body : t, fns || []];
      });
      const fnTable = [];
      const defs = {};
      for (const [v, , fns] of rawVerses) {
        for (const [letter, t] of fns) {
          fnTable.push([letter, t]);
          (defs[letter] = defs[letter] || []).push([v, fnTable.length - 1]);
        }
      }
      const letters = new Set(Object.keys(defs));
      const cleaned = rawVerses.map(([v, body, fns]) => {
        body = stripMarkers(body, letters).replace(/⟦([a-z])⟧/g, (mm, letter) => {
          const cands = defs[letter];
          if (!cands) return '';
          let best = null;
          for (const [dv, idx] of cands) { if (dv <= v) best = idx; else break; }
          if (best === null) best = cands[0][1];
          return '⟦' + best + '⟧';
        });
        return [v, body, fns];
      });

      // 이 장 본문에 대화 따옴표가 있는지 (원어 표기본의 "⟦G1437⟧ 자리표는 빼고) —
      // 편지·조서를 인용 박스로 빼 가기 전에 셉니다
      const hasQuote = cleaned.some(([, t]) => {
        for (let i = 0; i < t.length; i++) {
          const ch = t[i];
          if (ch !== '"' && ch !== '\u201c' && ch !== '\u201d') continue;
          let p0 = i - 1, n0 = i + 1;
          while (p0 >= 0 && t[p0] === ' ') p0--;
          while (n0 < t.length && t[n0] === ' ') n0++;
          if (t[p0] === '⟧' || t[n0] === '⟦') continue;
          return true;
        }
        return false;
      });

      const plain = cleaned.map(r => [r[0], r[1]]);
      const docs = EPISTLES[bid] ? {} : findDocuments(plain);
      const pieces = docParts(cleaned, docs);
      let epiHead = [], epiClose = [];
      if (EPISTLES[bid]) {
        [epiHead, epiClose] = epistleSections(cleaned);
        if (c !== 1) epiHead = [];
      }

      const blocks = [];
      let curBlock = null, curVerse = null;
      let firstHeadingDone = false, pendingStanza = false;

      const newBlock = (kind, kw) => {
        curBlock = Object.assign({ k: kind }, kw || {}, { vs: [] });
        blocks.push(curBlock); curVerse = null; return curBlock;
      };

      cleaned.forEach(([v, text, fns], idx) => {
        if ((epiHead.length && epiHead.indexOf(v) >= 0) || (epiClose.length && epiClose.indexOf(v) >= 0)) {
          // 서신 인사·맺음 박스 — 소제목은 박스 밖에 남겨 개요에 살린다
          for (const [kind, seg] of segmentVerse(text)) {
            if (kind !== 'h') continue;
            blocks.push({ k: 'h', l: 1, t: seg, v });
            outline.push({ c, v, t: seg });
            curBlock = null; curVerse = null;
          }
          if (epiHead.length && v === epiHead[0]) newBlock('lt', { ttl: '서신 · 인사' });
          else if (epiClose.length && v === epiClose[0]) newBlock('lt', { ttl: '서신 · 맺음' });
          if (!curBlock || curBlock.k !== 'lt') newBlock('lt', { ttl: '서신' });
          const bt = boxText(text);
          const last = curBlock.vs[curBlock.vs.length - 1];
          if (last && last.n === v) last.t += ' ' + bt;
          else curBlock.vs.push({ n: v, t: bt });
          return;
        }

        for (const piece of pieces[idx]) {
          // 문서 박스: 인용된 본문만
          if (piece[0] === 'd') {
            const did = piece[1], body = piece[2];
            if (!curBlock || curBlock.lid !== did) newBlock('lt', { ttl: docs[did].ttl, lid: did });
            const bt = boxText(body);
            if (!bt) continue;
            const last = curBlock.vs[curBlock.vs.length - 1];
            if (last && last.n === v) last.t += '\n' + bt;
            else curBlock.vs.push({ n: v, t: bt });
            continue;
          }

          for (const [kind, seg] of splitParagraphs(segmentVerse(piece[1]))) {
            if (kind === 'h') {
              let lvl = 1;
              if (!firstHeadingDone && isPoetry(bid, c, v) && !/^제\d권/.test(seg)) lvl = 2;
              firstHeadingDone = true;
              blocks.push({ k: 'h', l: lvl, t: seg, v });
              outline.push({ c, v, t: seg });
              curBlock = null; curVerse = null; pendingStanza = true;
              continue;
            }
            if (kind === 'para') { curBlock = null; curVerse = null; pendingStanza = true; continue; }
            if (!seg) continue;
            if (isPoetry(bid, c, v)) {
              if (!curBlock || curBlock.k !== 'po') { newBlock('po'); pendingStanza = true; }
              const verse = { n: v, l: splitLines(seg) };
              if (pendingStanza) { verse.sb = 1; pendingStanza = false; }
              curBlock.vs.push(verse); curVerse = verse;
            } else {
              if (!curBlock || curBlock.k !== 'p') newBlock('p');
              if (curVerse && curVerse.n === v) addText(curVerse, seg);
              else { curVerse = { n: v, t: seg }; curBlock.vs.push(curVerse); }
            }
          }
        }
      });

      for (const bl of blocks) delete bl.lid;
      outChapters.push({ n: c, b: blocks.filter(bl => (bl.vs && bl.vs.length) || bl.k === 'h'), fn: fnTable, q: hasQuote ? 1 : 0 });
    }
    return {
      out: { id: bid, name: b.name, abbr: b.abbr, nc: b.nc, outline: outline, ch: outChapters },
      totalV: totalV
    };
  }

  /* ---------- 책 목록 만들기 ----------
     meta(내장 index.json 의 books)가 있으면 장르·소개글·한글 이름을 함께 붙입니다. */
  function makeIndex(bookEntries, opts) {
    const meta = opts.meta || {};
    const books = bookEntries.map((b) => {
      const m = meta[b.id] || {};
      return {
        id: b.id, name: b.name || m.name || b.id, abbr: b.abbr || m.abbr || '',
        nc: b.nc, vs: b.totalV,
        g: m.g || '', ov: m.ov || ''
      };
    });
    return { version: 1, translation: opts.name || '사용자 본문', books: books };
  }

  /* ---------- 1) 책 머리말 형식 ---------- */
  function parseLegacy(lines, opts) {
    const books = [];
    let cur = null;
    for (const ln of lines) {
      if (!ln.trim()) continue;
      let m = BOOK_RE.exec(ln);
      if (m) {
        cur = { id: m[1], abbr: m[2], name: m[3], nc: +m[4], ch: {} };
        books.push(cur); continue;
      }
      if (/^\s*'/.test(ln) && /0:0 /.test(ln) && !BOOK_RE.test(ln)) {
        const t = TITLE_RE.exec(ln);
        if (t) {
          cur = { id: '01', abbr: t[1], name: t[2], nc: +t[3], ch: {} };
          books.push(cur); continue;
        }
      }
      m = VERSE_RE.exec(ln);
      if (m && cur) {
        const c = +m[2], v = +m[3];
        if (v === 0) continue;
        (cur.ch[c] = cur.ch[c] || []).push([v, leadHeading(m[4] || '') || (m[4] || '')]);
      }
    }
    return finish(books, opts, 'book-header');
  }

  /* ---------- 2) 장절 형식 (창1:1 / Gen 1:1) ---------- */
  function parseSimple(lines, opts) {
    const map = {};               // id → {id,name,abbr,nc,ch:{},seen:{}}
    let skipped = 0;
    const samples = [];
    for (const rawLn of lines) {
      const ln = rawLn.trim();
      if (!ln) continue;
      let m = KO_SIMPLE_RE.exec(ln);
      let bid = null;
      let abbr = '';
      if (m) {
        abbr = m[1];
        bid = KO_MAP.get(abbr) || null;
      } else {
        m = EN_SIMPLE_RE.exec(ln);
        if (m) {
          abbr = m[1].replace(/\s+/g, ' ').trim();
          bid = EN_MAP.get(enKey(abbr)) || null;
        }
      }
      if (!m || !bid) {
        skipped++;
        if (samples.length < 30) samples.push(ln.slice(0, 90));
        continue;
      }
      const c = +m[2], v = +m[3];
      if (!c || !v) { skipped++; continue; }
      let bk = map[bid];
      if (!bk) {
        bk = map[bid] = { id: bid, name: BOOK_INFO[bid].name, abbr: BOOK_INFO[bid].abbr,
                          short: abbr, nc: 0, ch: {}, seen: {} };
      }
      const key = c + ':' + v;
      if (bk.seen[key]) continue;             // 같은 절이 두 번 나오면 처음 것만
      bk.seen[key] = 1;
      (bk.ch[c] = bk.ch[c] || []).push([v, leadHeading(m[4] || '') || (m[4] || '')]);
      if (c > bk.nc) bk.nc = c;
    }
    const books = Object.keys(map)
      .sort((a, z) => Number(a) - Number(z))
      .map((id) => {
        const bk = map[id];
        delete bk.seen;
        bk.name = BOOK_INFO[id].name;
        bk.abbr = BOOK_INFO[id].abbr;
        return bk;
      });
    const res = finish(books, opts, 'chapter-verse');
    res.stats.skipped = skipped;
    res.stats.samples = samples;
    return res;
  }

  function finish(books, opts, format) {
    const entries = [];
    const outBooks = {};
    let verses = 0;
    for (const b of books) {
      const { out, totalV } = buildBook(b);
      verses += totalV;
      entries.push({ id: b.id, name: b.name, abbr: b.abbr, nc: b.nc, totalV: totalV });
      outBooks[b.id] = out;
    }
    const index = makeIndex(entries, opts);
    index.stats = { format: format, books: entries.length, verses: verses, chapters:
      entries.reduce((a, e) => a + e.nc, 0) };
    return { index: index, books: outBooks, stats: index.stats };
  }

  /* ---------- 메인 ---------- */
  function parse(raw, opts) {
    opts = opts || {};
    const text = String(raw == null ? '' : raw).replace(/^\uFEFF/, '');
    const lines = text.split(/\r\n|\r|\n/);

    // 어떤 형식인지 먼저 알아봅니다
    let headers = 0, simple = 0;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (!ln.trim()) continue;
      if (BOOK_RE.test(ln)) { headers++; continue; }
      if (simple < 50) {
        const t = ln.trim();
        if (KO_SIMPLE_RE.test(t) || EN_SIMPLE_RE.test(t)) simple++;
      }
    }
    const legacy = headers >= 20 || (headers > 0 && simple < 20);
    return legacy ? parseLegacy(lines, opts) : parseSimple(lines, opts);
  }

  global.FLParse = { parse, decode, BOOKS: BOOK_INFO, BOOK_TABLE: BOOK_TABLE };
})(window);
