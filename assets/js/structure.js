/* =========================================================
   structure.js — 프레시룩 구조 겹쳐 그리기 (v1.11.0)

   data/freshlook-structure.json (66권 1,831소제목 · 단락 · 시가 연 · 박스 58)을
   읽어, 어떤 번역본을 그리든 그 번역본의 옛 소제목·문단·박스를 걷어내고
   프레시룩의 소제목(1·2·3단계, 27색)·단락·시가 연·박스로 다시 세운 장 객체를
   돌려줍니다. 절 번호만으로 맞추므로 내장 표준새번역과 불러온 모든 번역본
   (개역개정·개역한글·국한문·새한글·쉬운말·공동번역·개역난외주·KJV …)에 똑같이 적용됩니다.

   원본 장 객체(book.ch[i])는 건드리지 않고 새 객체를 만들어 씁니다.
   ========================================================= */
(function (global) {
  'use strict';

  let DATA = null;

  function set(d) {
    if (!d || !d.books) return false;
    DATA = d;
    return true;
  }
  function ready() { return !!DATA; }
  function meta() { return DATA ? DATA.meta : null; }
  function bookData(bid) { return DATA && DATA.books ? DATA.books[bid] : null; }

  /* 색 → [기본, 어두운 화면용, 밝은 화면용] */
  function colorOf(hex) {
    const p = DATA && DATA.pal && DATA.pal[hex];
    if (p) return p;
    return [hex, hex, hex];
  }

  /* 장에 걸쳐 있는지 — 단락이 이 장에 걸쳐 있는가 */
  function active(s, ch) {
    const c = s[1], c1 = s[3];
    if (c === ch) return 1;                 // 이 장에서 시작
    if (c < ch && c1 >= ch) return 2;       // 앞 장에서 시작해 이어짐
    return 0;
  }

  /* 이 장에 보이는 소제목 수 (1단계, 이어지는 것 제외) */
  function headCount(bid, ch) {
    const B = bookData(bid);
    if (!B) return 0;
    let n = 0;
    for (const s of B.s) if (s[0] === 1 && s[1] === ch) n++;
    return n;
  }

  /* 책 전체 소제목 목록 — 1·2단계만 (개요 시트·PC 인스펙터가 씁니다) */
  function outlineOf(bid) {
    const B = bookData(bid);
    if (!B) return null;
    const out = [];
    for (const s of B.s) {
      if (s[0] > 2) continue;
      out.push({ c: s[1], v: s[2], t: s[6], l: s[0], col: s[5] });
    }
    return out;
  }
  function outlineCount(bid) {
    const o = outlineOf(bid);
    return o ? o.length : 0;
  }

  function firstVerseAt(seq, v) {
    /* 번역본에 그 절이 없으면 그 뒤 첫 절에 붙입니다 */
    for (let i = 0; i < seq.length; i++) if (seq[i].n >= v) return seq[i].n;
    return null;
  }

  function apply(book, chObj, opts) {
    const B = bookData(book && book.id);
    if (!B || !chObj) return chObj;
    const ch = chObj.n;

    /* 1) 이 장의 절을 순서대로 모읍니다 (기존 소제목·상자 블록은 버립니다) */
    const seq = [];
    for (const blk of chObj.b || []) {
      /* v1.12.8 — 본문 안에 원래 있던 상자(lt)의 절도 빠뜨리지 않고 거둡니다.
         여기서 건너뛰면 에스라 1:2~4·4:17~22·5:7~17·7:12~26, 느헤미야 7:6~73 처럼
         상자 안에만 있는 절이 구조를 씌울 때 통째로 사라졌습니다. 상자 틀은 아래에서
         freshlook-structure.json 의 b 목록으로 다시 만들므로 절 내용만 거두면 됩니다. */
      if (blk.k === 'h') continue;
      const poem = blk.k === 'po';
      for (const v of blk.vs || []) seq.push({ n: v.n, v: v, poem: poem });
    }
    if (!seq.length) return chObj;

    /* 2) 소제목 — 이 장에서 시작하는 것과, 앞 장에서 이어지는 것 */
    const starts = [], conts = [];
    for (const s of B.s) {
      const st = active(s, ch);
      if (st === 1) starts.push(s);
      else if (st === 2 && s[0] <= 2) conts.push(s);   // 3단계는 이어지는 표시가 없습니다
    }
    conts.sort((a, b) => a[0] - b[0]);
    const headAt = {};
    for (const s of starts) {
      const vn = firstVerseAt(seq, s[2]);
      if (vn === null) continue;
      (headAt[vn] = headAt[vn] || []).push(s);
    }
    for (const k in headAt) headAt[k].sort((a, b) => a[0] - b[0]);

    /* 3) 단락 · 시가 연 */
    const paraList = (B.p && B.p[ch - 1]) || [];
    const paras = {};
    for (const v of paraList) paras[v] = 1;
    const stanzaList = (B.st && B.st[ch - 1]) || [];
    const stanzas = {};
    for (const v of stanzaList) stanzas[v] = 1;

    /* 4) 상자 — 이 장에서 시작하는 것 */
    const boxes = [];
    const seenBox = {};
    for (const b of B.b || []) {
      if (b[0] !== ch) continue;
      const v0 = firstVerseAt(seq, b[1]);
      if (v0 === null) continue;
      const key = v0 + '-' + b[3];
      if (seenBox[key]) continue;
      seenBox[key] = 1;
      boxes.push({ v0: v0, v1: b[3], t: b[4], l: b[5], d: b[6] || 1, used: false });
    }
    boxes.sort((a, b) => a.v0 - b.v0 || a.v1 - b.v1);

    /* 5) 새 블록 만들기 */
    const out = [];
    let cur = null;          // {k:'p'|'po', vs:[]}
    let box = null;          // {blk:{k:'lt',…}, v1}

    const flush = () => { if (cur && cur.vs.length) out.push(cur); cur = null; };
    const headBlock = (s, isCont) => ({
      k: 'h', l: s[0], t: s[6], col: s[5], v: s[2], ct: isCont ? 1 : 0,
      e1: s[3], e2: s[4]
    });

    for (const s of conts) out.push(headBlock(s, 1));

    let bi = 0;
    const seenHead = {};    // 같은 절 번호가 두 번 나오는 본문(창 2:4 등)에서 제목은 한 번만
    for (let i = 0; i < seq.length; i++) {
      const it = seq[i], vn = it.n;

      /* 상자 닫기 */
      if (box && vn > box.v1) { out.push(box.blk); box = null; }

      /* 이 절에서 시작하는 상자 */
      let b0 = null;
      if (!box) {
        for (const b of boxes) {
          if (!b.used && b.v0 === vn) { b0 = b; break; }
        }
      }

      if (!box && b0) {
        flush();
        for (const s of (headAt[vn] || [])) out.push(headBlock(s, 0));
        b0.used = true;
        box = { blk: { k: 'lt', ttl: b0.l, bt: b0.t, vs: [], d: b0.d }, v1: b0.v1 };
        box.blk.vs.push(verseOf(it, stanzas, it.poem));
        continue;
      }

      if (!box) {
        if (headAt[vn] && !seenHead[vn]) {
          flush();
          for (const s of headAt[vn]) out.push(headBlock(s, 0));
        }
        if (!it.poem && paras[vn]) flush();
      }
      seenHead[vn] = 1;

      const v = verseOf(it, stanzas, it.poem && !box);
      if (box) {
        box.blk.vs.push(v);
        continue;
      }
      const kind = it.poem ? 'po' : 'p';
      if (!cur || cur.k !== kind) { flush(); cur = { k: kind, vs: [] }; }
      cur.vs.push(v);
    }
    if (box && box.blk.vs.length) out.push(box.blk);
    flush();

    /* 6) 새 장 객체 */
    const out2 = {};
    for (const k in chObj) out2[k] = chObj[k];
    out2.b = out;
    return out2;
  }

  /* 시가 연 표시 — 시 블록의 절에만 sb 를 새로 정합니다 */
  function verseOf(it, stanzas, asPoem) {
    const v = it.v;
    if (!asPoem) {
      if (v.sb) { const c = {}; for (const k in v) c[k] = v[k]; delete c.sb; return c; }
      return v;
    }
    const want = !!stanzas[it.n];
    if (!!v.sb === want) return v;
    const c = {};
    for (const k in v) c[k] = v[k];
    if (want) c.sb = 1; else delete c.sb;
    return c;
  }

  global.FLStruct = { set: set, ready: ready, apply: apply, meta: meta,
    headCount: headCount, outlineOf: outlineOf, outlineCount: outlineCount,
    colorOf: colorOf, bookData: bookData, data: function () { return DATA; } };
})(window);
