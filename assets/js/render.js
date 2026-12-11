/* =========================================================
   render.js — 레마 바이블 조판 렌더러
   · 대화: 담화 전체를 하나의 들여쓴 블록으로(여러 절에 걸쳐도 이어짐)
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

  const SPEECH_RE = /([가-힣]{1,10})(이|가|께서)\s+([^"'.!?]{0,45}?)(말하였|말했|말하|물었|물어|대답하|대답했|이르되|이르시|외치|부르짖|여쭈|명하|명령하|일렀|전하|가르치|대답|말씀하)/g;
  const DIVINE_SUBJ = /하나님|하느님|주님|여호와|예수|그리스도|성령|주 하나님/;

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
  function notesOf(bookId, chap, vn) {
    const map = NOTE_STORE[String(bookId) + '|' + String(chap)];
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

  /* ---------- 텍스트 → 런(따옴표 상태 유지) ----------
     run.type: 'n'(서사) 'q'(큰따옴표) 's'(작은따옴표) '/'(닫힘)          */
  function parseRuns(text, st) {
    const runs = [];
    let cur = { type: st.dq ? 'q' : (st.sq ? 's' : 'n'), lvl: st.dq ? (st.sq ? 2 : 1) : (st.sq ? 1 : 0), text: '' };
    const flush = () => { if (cur.text) runs.push(cur); };

    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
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

  /* ---------- 화자 추적 ---------- */
  function updateSpeaker(narration, st, bookId) {
    if (!narration) return;
    SPEECH_RE.lastIndex = 0;
    let m, last = null;
    while ((m = SPEECH_RE.exec(narration))) last = m;
    if (!last) return;
    const subj = last[1];
    if (/예수|그리스도|메시아|인자/.test(subj)) { st.speaker = 'jesus'; return; }
    if (DIVINE_SUBJ.test(subj)) {
      st.speaker = (isNT(bookId) && /주님/.test(subj) && !/하나님/.test(subj)) ? 'jesus' : 'divine';
      return;
    }
    st.speaker = 'other';
  }

  function headingHtml(text, ctx) {
    return esc(String(text).replace(/⟦N\|[^⟧]*⟧/g, '').replace(/⟦[HG]\d{1,4}[ab]?⟧/g, ''))
      .replace(/⟦(\d+)⟧/g, (_, id) => chip(id, ctx.fnTable));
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
      // 난외주 자리표(\u0005n\u0006)·남은 토큰은 낱말로 치지 않습니다
      const clean = segs[textSeg].s.replace(/(\u0005\d+\u0006|\u0001[^\u0001\u0002]*\u0002)+$/, '');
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
    let html = colorize(src, ctx.opts);
    html = html.replace(/\u0001(\d+)\u0002/g, (_, id) => chip(id, ctx.fnTable));
    const mode = ctx.strongMode || 'dot';
    if (mode === 'off') html = html.replace(ST_TOKEN, '');
    else html = wrapStrong(html, mode, ctx.curVerse);
    if (slots.length) {
      html = html.replace(/\u0005(\d+)\u0006/g, (_, k) => noteBtn(slots[Number(k)], ctx.curVerse, ctx));
    }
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
    if (!ctx.qstack) ctx.qstack = [];
    let emitted = ctx.qstack.length;
    for (const cls of ctx.qstack) html += '<span class="' + cls + '">';

    for (const v of vs) {
      ctx.curVerse = v.n;
      const runs = parseRuns(v.t || '', ctx.state);
      const narration = runs.filter(r => r.type === 'n').map(r => r.text).join(' ');
      updateSpeaker(narration, ctx.state, ctx.bookId);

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
          if (r.type === 'q') {
            cls = (r.lvl >= 2 ? 'dq dq2' : 'dq') +
              (ctx.state.speaker === 'jesus' ? ' jw' : ctx.state.speaker === 'divine' ? ' dw' : '');
          } else {
            const long = (r.text || '').replace(/\u0001\d+\u0002/g, '').length >= 30;
            cls = (r.lvl >= 2 ? 'dq dq2 sq' : 'dq sq') + (long ? ' sqbox' : '');
          }
          if (inline) cls += ' inl';
          ctx.qstack.push(cls); emitted++;
          html += '<span class="' + cls + '">';
          if (pendingVn && !inline) { html += pendingVn; pendingVn = null; }
          html += '<i class="qm">' + (r.type === 'q' ? '"' : "'") + '</i>';
        }
        if (pendingVn) { html += pendingVn; pendingVn = null; }
        html += inner(r, ctx);
      }
      if (pendingVn) html += pendingVn;
      prevN = v.n;
      first = false;
    }
    while (emitted-- > 0) html += '</span>';
    ctx.prevVerse = prevN;
    return headless ? html : '<p class="v">' + html + '</p>';
  }

  /* ---------- 시 ---------- */
  function renderPoemVerses(vs, ctx) {
    let html = '', prevN = ctx.prevVerse || 0;
    if (!ctx.qstack) ctx.qstack = [];
    let emitted = 0;
    for (const v of vs) {
      ctx.curVerse = v.n;
      const lines = v.l || [];
      const stanza = (v.sb && prevN && v.n !== prevN) ? ' stanza' : '';
      let linesHtml = '';
      lines.forEach((ln) => {
        const runs = parseRuns(ln, ctx.state);
        const narration = runs.filter(r => r.type === 'n').map(r => r.text).join(' ');
        updateSpeaker(narration, ctx.state, ctx.bookId);
        let lh = '';
        for (const r of runs) {
          if (r.type === '/') {
            if (emitted > 0) { lh += '</span>'; emitted--; if (ctx.qstack.length) ctx.qstack.pop(); }
            continue;
          }
          if (r.type === 'n') { lh += inner(r, ctx); continue; }
          if (r.open) {
            const cls = 'dq inl' + (r.lvl >= 2 ? ' dq2' : '') + (r.type === 's' ? ' sq' : '');
            ctx.qstack.push(cls); emitted++;
            lh += '<span class="' + cls + '"><i class="qm">' + (r.type === 'q' ? '"' : "'") + '</i>';
          }
          lh += inner(r, ctx);
        }
        linesHtml += '<span class="ln">' + lh + '</span>';
      });
      const g = (v.n !== prevN) ? v.n + xrFor(v.n, ctx) : '';
      html += '<div class="st' + stanza + '"><span class="gutter" data-v="' + v.n + '">' + g + '</span>' +
        '<div class="lines">' + linesHtml + noteBadge(v.n, ctx) + '</div></div>';
      prevN = v.n;
    }
    while (emitted-- > 0) html += '</span>';
    ctx.prevVerse = prevN;
    return html;
  }

  /* ---------- 렌더 문맥 ----------
     장 하나를 이어서 그릴 때 쓰는 상태(따옴표·화자·각주표)입니다.
     출력 조판처럼 블록을 잘라 다시 그릴 때도 같은 문맥을 넘겨 씁니다. */
  function makeCtx(book, chObj, opts) {
    opts = opts || { mode: 'all' };
    const ctx = {
      bookId: book.id, opts, fnTable: (chObj && chObj.fn) || [],
      state: { dq: false, sq: false, lvl: 0, speaker: null }, prevVerse: 0, qstack: [],
      xmap: null, showXref: opts.showXref !== false,
      strongMode: opts.strongMode || 'dot',
      showNotes: opts.showNotes !== false,
      noteMap: collectNotes(chObj)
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

  /* ---------- 장 ---------- */
  /* 한 블록 안에 토라포션 시작 절이 있으면 그 절 앞에서 블록을 끊고 배너를 넣습니다. */
  function blockHtml(blk, ctx, banners) {
    const poem = blk.k === 'po';
    const wrap = (vs) => poem
      ? '<div class="po">' + renderPoemVerses(vs, ctx) + '</div>'
      : '<div class="p">' + renderStream(vs, ctx) + '</div>';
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

  function renderChapter(book, chObj, opts) {
    const ctx = makeCtx(book, chObj, opts);
    // 시트(난외주)가 이 장의 표시를 다시 읽을 수 있게 남겨 둡니다
    NOTE_STORE[String(book.id) + '|' + String(chObj.n)] = ctx.noteMap;
    const blocks = chObj.b || [];
    let banners = opts.torahBanners || null;
    let html = '';
    let sec = null;
    let secIdx = -1;

    // 1절에서 시작하는 포션은 소제목보다 위(장 머리)에 배너를 둡니다
    if (banners && banners[1]) {
      html += banners[1].html;
      banners = Object.assign({}, banners);
      delete banners[1];
      if (!Object.keys(banners).length) banners = null;
    }

    const openSec = (title) => {
      if (sec !== null) html += '</div></section>';
      secIdx++;
      sec = title;
      const color = RAIL_COLORS[secIdx % RAIL_COLORS.length];
      html += '<section class="sec' + (title ? '' : ' sec-norail') + '" style="--oc:' + color + '">' +
        (title ? '<div class="rail" aria-hidden="true"><span>' + esc(String(title).replace(/⟦\d+⟧/g, '')) + '</span></div>' : '') +
        '<div class="sec-body">';
    };
    openSec('');

    for (const blk of blocks) {
      if (blk.k === 'h') {
        if (blk.l === 2) {
          html += '<p class="h2">' + headingHtml(blk.t, ctx) + '</p>';
        } else {
          openSec(blk.t);
          html += '<h2 class="h1">' + headingHtml(blk.t, ctx) + '</h2>';
        }
        continue;
      }
      if (blk.k === 'p' || blk.k === 'po') {
        html += blockHtml(blk, ctx, banners);
      } else if (blk.k === 'lt') {
        if (banners) {
          for (const v of blk.vs || []) if (banners[v.n]) html += banners[v.n].html;
        }
        html += '<div class="box"><div class="box-ttl">' + esc(blk.ttl || '문서') + '</div>' +
          renderStream(blk.vs, ctx, { inline: true }) + '</div>';
      }
    }
    if (sec !== null) html += '</div></section>';
    return html;
  }

  global.FLRender = { renderChapter, makeCtx, renderStream, renderPoemVerses, RAIL_COLORS,
    xrefChapterHtml, xrefVerseHtml, XR_LEVEL, wrapStrong, ST_TOKEN,
    notesOf, noteList, noteBadge };
})(window);
