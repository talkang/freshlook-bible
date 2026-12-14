/* =========================================================
   kings.js — 왕 정보 각주 (v1.11.10)

   통일 왕국 3명 · 남유다 20대 · 북이스라엘 19대, 모두 42명의 왕을
   본문의 이름 뒤에 작은 ‘왕’ 배지로 붙입니다. 배지를 누르면
    ① 어느 나라 몇 대 왕인지
    ② 등장하는 책·장·절 (누르면 그 자리로 이동)
    ③ 표에 적힌 참고 메모
   를 하단 시트로 보여 줍니다.

   · 배지는 표에 적힌 책·장·절 범위 안에서만 붙입니다. 그래서 사도행전의
     사울, 창세기의 유다·요셉, 선지자 스가랴, 제사장 아사랴처럼 같은 이름의
     다른 사람에게는 붙지 않습니다.
   · 한 절에 같은 왕이 여러 번 나오면 첫 자리에만 붙입니다.
   · 표준새번역은 북이스라엘 왕을 ‘요람·여호아스’, 남유다 왕을
     ‘여호람·요아스’로 적어 구별합니다. 같은 이름이 겹치는 구절은 두 왕을
     함께 보여 주고, 문맥(유다 왕 / 이스라엘 왕)을 함께 적습니다.
   · 배지는 화면에 그린 뒤(#chapter)에 붙입니다 — 인쇄 조판에는 들어가지 않습니다.
   ========================================================= */
(function (global) {
  'use strict';

  /* ---------- 42왕 표 (책번호, 시작 장·절, 끝 장·절, 갈래) ----------
     갈래 — h: 사무엘·열왕기 / c: 역대기 / p: 선지서
     끝 절이 0 이면 그 장의 끝까지, 시작 절이 0 이면 그 장의 처음부터입니다. */
  const DATA = /*KINGS-DATA*/{"books":{"09":{"name":"사무엘상","abbr":"삼상"},"10":{"name":"사무엘하","abbr":"삼하"},"11":{"name":"열왕기상","abbr":"왕상"},"12":{"name":"열왕기하","abbr":"왕하"},"13":{"name":"역대상","abbr":"대상"},"14":{"name":"역대하","abbr":"대하"},"23":{"name":"이사야","abbr":"사"},"24":{"name":"예레미야","abbr":"렘"},"26":{"name":"에스겔","abbr":"겔"},"27":{"name":"다니엘","abbr":"단"}},"kings":[{"id":"saul","nm":"사울","alt":[],"kd":"united","ord":1,"note":"이스라엘의 첫 왕. 다윗에게 쫓기다 길보아 산에서 죽었습니다.","r":[["09",9,1,31,0,"h"],["13",10,1,10,14,"c"]]},{"id":"david","nm":"다윗","alt":[],"kd":"united","ord":2,"note":"메시아 예언에서 “다윗의 자손”으로 다시 언급되는 왕입니다.","r":[["09",16,1,31,0,"h"],["10",1,1,24,0,"h"],["11",1,1,2,11,"h"],["13",11,1,29,30,"c"],["23",9,7,9,7,"p"],["23",37,35,37,35,"p"],["24",23,5,23,5,"p"],["24",33,15,33,15,"p"]]},{"id":"solomon","nm":"솔로몬","alt":[],"kd":"united","ord":3,"note":"성전을 지은 왕. 렘 52:20은 그가 만든 성전 기구를 되짚어 말합니다.","r":[["11",1,10,11,43,"h"],["13",23,1,23,1,"c"],["13",28,1,29,30,"c"],["14",1,1,9,31,"c"],["24",52,20,52,20,"p"]]},{"id":"rehoboam","nm":"르호보암","alt":[],"kd":"judah","ord":1,"note":"솔로몬의 아들. 그의 때에 나라가 남유다와 북이스라엘로 갈라졌습니다.","r":[["11",11,43,14,31,"h"],["14",9,31,12,16,"c"]]},{"id":"abijah","nm":"아비얌","alt":["아비야"],"kd":"judah","ord":2,"note":"열왕기에서는 ‘아비얌’, 역대기에서는 ‘아비야’로 적힙니다.","r":[["11",14,31,15,8,"h"],["14",13,1,13,22,"c"]]},{"id":"asa","nm":"아사","alt":[],"kd":"judah","ord":3,"note":"렘 41:9는 바아사를 두려워해 아사가 쌓은 물웅덩이를 되짚어 말합니다.","r":[["11",15,8,15,24,"h"],["14",14,1,16,14,"c"],["24",41,9,41,9,"p"]]},{"id":"jehoshaphat","nm":"여호사밧","alt":[],"kd":"judah","ord":4,"note":"유다에 주님의 율법을 가르치는 일을 힘쓴 왕입니다.","r":[["11",15,24,15,24,"h"],["11",22,1,22,50,"h"],["12",3,1,3,27,"h"],["14",17,1,21,1,"c"]]},{"id":"jehoram_j","nm":"여호람","alt":[],"kd":"judah","ord":5,"note":"여호사밧의 아들. 북이스라엘의 여호람은 ‘요람’으로 적혀 구별됩니다.","r":[["12",8,16,8,24,"h"],["14",21,1,21,20,"c"]]},{"id":"ahaziah_j","nm":"아하시야","alt":[],"kd":"judah","ord":6,"note":"북이스라엘에도 같은 이름의 왕(8대)이 있습니다 — 이 표는 유다의 아하시야입니다.","r":[["12",8,24,9,29,"h"],["14",22,1,22,9,"c"]]},{"id":"athaliah","nm":"아달랴","alt":[],"kd":"judah","ord":7,"note":"유다에서 다스린 유일한 여왕입니다.","r":[["12",11,1,11,20,"h"],["14",22,10,23,21,"c"]]},{"id":"joash_j","nm":"요아스","alt":["여호아스"],"kd":"judah","ord":8,"note":"북이스라엘의 같은 이름 왕은 ‘여호아스’로 적혀 구별됩니다.","r":[["12",11,21,12,21,"h"],["14",24,1,24,27,"c"]]},{"id":"amaziah","nm":"아마샤","alt":[],"kd":"judah","ord":9,"note":"요아스의 아들. 에돔과 싸우고, 북이스라엘과 겨루다가 패했습니다.","r":[["12",14,1,14,20,"h"],["14",25,1,25,28,"c"]]},{"id":"azariah","nm":"아사랴","alt":["웃시야"],"kd":"judah","ord":10,"note":"열왕기에서는 ‘아사랴’, 역대기·이사야에서는 ‘웃시야’로 적힙니다. 웃시야가 죽은 해에 이사야가 소명을 받았습니다(사 6:1).","r":[["12",14,21,14,22,"h"],["12",15,1,15,7,"h"],["14",26,1,26,23,"c"],["23",1,1,1,1,"p"],["23",6,1,6,1,"p"],["23",7,1,7,1,"p"]]},{"id":"jotham","nm":"요담","alt":[],"kd":"judah","ord":11,"note":"웃시야의 아들. 성전 윗문을 지은 왕입니다.","r":[["12",15,32,15,38,"h"],["14",27,1,27,9,"c"],["23",1,1,1,1,"p"],["23",7,1,7,1,"p"]]},{"id":"ahaz","nm":"아하스","alt":[],"kd":"judah","ord":12,"note":"사 7장에서 임마누엘 징조를 주신 상대가 이 왕입니다. 사 38:8은 그가 만든 해시계를 말합니다.","r":[["12",16,1,16,20,"h"],["14",28,1,28,27,"c"],["23",1,1,1,1,"p"],["23",7,1,7,12,"p"],["23",14,28,14,28,"p"],["23",38,8,38,8,"p"]]},{"id":"hezekiah","nm":"히스기야","alt":[],"kd":"judah","ord":13,"note":"산헤립의 침공과 병 고침이 이 왕 때 있었습니다(왕하 18~20장 · 사 36~39장).","r":[["12",18,1,20,21,"h"],["14",29,1,32,33,"c"],["23",1,1,1,1,"p"],["23",36,1,39,8,"p"],["24",15,4,15,4,"p"],["24",26,18,26,19,"p"]]},{"id":"manasseh","nm":"므낫세","alt":[],"kd":"judah","ord":14,"note":"렘 15:4는 유다가 망한 까닭을 이 왕의 죄에서 찾습니다.","r":[["12",21,1,21,18,"h"],["14",33,1,33,20,"c"],["24",15,4,15,4,"p"]]},{"id":"amon","nm":"아몬","alt":[],"kd":"judah","ord":15,"note":"요시야의 아버지. 신하들의 모반으로 죽었습니다.","r":[["12",21,18,21,26,"h"],["14",33,20,33,25,"c"],["24",1,2,1,2,"p"],["24",25,3,25,3,"p"]]},{"id":"josiah","nm":"요시야","alt":[],"kd":"judah","ord":16,"note":"성전에서 율법책을 찾아 종교 개혁을 한 왕입니다(왕하 22~23장).","r":[["12",22,1,23,30,"h"],["14",34,1,35,27,"c"],["24",1,2,1,3,"p"],["24",3,6,3,6,"p"],["24",22,11,22,11,"p"],["24",25,1,25,3,"p"],["24",36,2,36,2,"p"]]},{"id":"jehoahaz_j","nm":"여호아하스","alt":["살룸"],"kd":"judah","ord":17,"note":"렘 22:11-12는 그의 본명 ‘살룸’으로 부릅니다.","r":[["12",23,30,23,34,"h"],["14",36,1,36,4,"c"],["24",22,11,22,12,"p"]]},{"id":"jehoiakim","nm":"여호야김","alt":[],"kd":"judah","ord":18,"note":"렘 36장은 그가 예레미야의 두루마리를 칼로 베어 불사른 사건을 전합니다.","r":[["12",23,34,24,6,"h"],["14",36,5,36,8,"c"],["24",1,3,1,3,"p"],["24",22,18,22,18,"p"],["24",25,1,25,1,"p"],["24",26,1,26,1,"p"],["24",27,1,27,1,"p"],["24",35,1,35,1,"p"],["24",36,1,36,32,"p"],["24",45,1,45,1,"p"],["27",1,1,1,2,"p"]]},{"id":"jehoiachin","nm":"여호야긴","alt":["고니야","여고냐"],"kd":"judah","ord":19,"note":"바빌론에 사로잡혀 갔다가 왕하 25:27-30에서 풀려났습니다. 렘 22:24-28은 ‘고니야’로 부릅니다. 겔 1:2는 그가 사로잡힌 해를 연대 기준으로 삼습니다.","r":[["12",24,6,24,17,"h"],["12",25,27,25,30,"h"],["14",36,8,36,10,"c"],["24",22,24,22,28,"p"],["24",24,1,24,1,"p"],["24",27,20,27,20,"p"],["24",28,4,28,4,"p"],["24",29,2,29,2,"p"],["24",52,31,52,34,"p"],["26",1,2,1,2,"p"]]},{"id":"zedekiah","nm":"시드기야","alt":[],"kd":"judah","ord":20,"note":"유다의 마지막 왕. 겔 12장·17장은 그를 비유로 언급합니다.","r":[["12",24,17,25,7,"h"],["14",36,10,36,21,"c"],["24",1,3,1,3,"p"],["24",21,1,21,7,"p"],["24",24,8,24,8,"p"],["24",27,3,27,3,"p"],["24",28,1,28,1,"p"],["24",29,3,29,3,"p"],["24",32,1,32,5,"p"],["24",34,1,34,22,"p"],["24",37,1,39,7,"p"],["24",52,1,52,11,"p"],["26",12,10,12,13,"p"],["26",17,12,17,21,"p"]]},{"id":"jeroboam1","nm":"여로보암","alt":[],"kd":"israel","ord":1,"note":"갈라진 뒤 북이스라엘의 첫 왕. 금송아지 숭배를 세웠습니다(왕상 12:28-30).","r":[["11",11,26,14,20,"h"],["14",10,2,13,20,"c"]]},{"id":"nadab","nm":"나답","alt":[],"kd":"israel","ord":2,"note":"여로보암의 아들. 바아사의 반역으로 죽었습니다.","r":[["11",15,25,15,31,"h"]]},{"id":"baasha","nm":"바아사","alt":[],"kd":"israel","ord":3,"note":"렘 41:9는 아사 왕이 바아사를 두려워한 일을 되짚어 말합니다.","r":[["11",15,16,16,7,"h"],["14",16,1,16,6,"c"],["24",41,9,41,9,"p"]]},{"id":"elah","nm":"엘라","alt":[],"kd":"israel","ord":4,"note":"바아사의 아들. 시므리의 반역으로 죽었습니다.","r":[["11",16,8,16,14,"h"]]},{"id":"zimri","nm":"시므리","alt":[],"kd":"israel","ord":5,"note":"왕이 된 지 이레 만에 스스로 목숨을 끊었습니다.","r":[["11",16,9,16,20,"h"]]},{"id":"omri","nm":"오므리","alt":[],"kd":"israel","ord":6,"note":"사마리아를 세운 왕. 아합의 아버지입니다.","r":[["11",16,16,16,28,"h"]]},{"id":"ahab","nm":"아합","alt":[],"kd":"israel","ord":7,"note":"엘리야와 맞섰던 왕. 렘 29:22의 ‘아합’은 거짓 선지자로, 같은 이름의 다른 사람입니다 — 이 구절에는 배지를 붙이지 않습니다.","r":[["11",16,28,22,40,"h"],["14",18,1,18,34,"c"],["24",29,22,29,22,"p"]],"skip":[["24",29,22,29,22]]},{"id":"ahaziah_i","nm":"아하시야","alt":[],"kd":"israel","ord":8,"note":"남유다에도 같은 이름의 왕(6대)이 있습니다 — 이 표는 북이스라엘의 아하시야입니다.","r":[["11",22,40,22,40,"h"],["11",22,51,22,53,"h"],["12",1,1,1,18,"h"],["14",20,35,20,37,"c"]]},{"id":"jehoram_i","nm":"요람","alt":["여호람"],"kd":"israel","ord":9,"note":"표준새번역은 북이스라엘 왕을 ‘요람’, 남유다 왕을 ‘여호람’으로 적어 구별합니다.","r":[["12",3,1,9,26,"h"],["14",22,5,22,7,"c"]]},{"id":"jehu","nm":"예후","alt":[],"kd":"israel","ord":10,"note":"아합 가문을 쓸어버린 왕. 그의 뒤로 예후 왕조가 이어졌습니다.","r":[["12",9,1,10,36,"h"],["14",22,7,22,9,"c"]]},{"id":"jehoahaz_i","nm":"여호아하스","alt":[],"kd":"israel","ord":11,"note":"남유다에도 같은 이름의 왕(17대)이 있습니다 — 이 표는 북이스라엘의 여호아하스입니다.","r":[["12",13,1,13,9,"h"]]},{"id":"jehoash_i","nm":"여호아스","alt":["요아스"],"kd":"israel","ord":12,"note":"표준새번역은 북이스라엘 왕을 ‘여호아스’, 남유다 왕을 ‘요아스’로 적어 구별합니다.","r":[["12",13,10,13,25,"h"],["12",14,8,14,16,"h"],["14",25,17,25,25,"c"]]},{"id":"jeroboam2","nm":"여로보암","alt":[],"kd":"israel","ord":13,"note":"대상 5:17은 그 때에 호구조사를 하였다고 전합니다.","r":[["12",14,23,14,29,"h"],["13",5,17,5,17,"c"]]},{"id":"Zechariah","nm":"스가랴","alt":[],"kd":"israel","ord":14,"note":"선지자 스가랴와는 같은 이름의 다른 사람입니다 — 이 표는 북이스라엘의 왕입니다.","r":[["12",15,8,15,12,"h"]]},{"id":"shallum_i","nm":"살룸","alt":[],"kd":"israel","ord":15,"note":"남유다 여호아하스의 본명과 같은 이름입니다 — 이 표는 북이스라엘의 왕입니다.","r":[["12",15,13,15,15,"h"]]},{"id":"menahem","nm":"므나헴","alt":[],"kd":"israel","ord":16,"note":"앗시리아 왕에게 조공을 바친 왕입니다(왕하 15:19-20).","r":[["12",15,14,15,22,"h"]]},{"id":"pekiah","nm":"브가히야","alt":[],"kd":"israel","ord":17,"note":"므나헴의 아들. 베가의 반역으로 죽었습니다.","r":[["12",15,23,15,26,"h"]]},{"id":"pekah","nm":"베가","alt":[],"kd":"israel","ord":18,"note":"아람 왕 르신과 함께 유다를 쳤습니다(왕하 16:5 · 사 7:1).","r":[["12",15,25,15,31,"h"],["12",16,5,16,5,"h"],["14",28,6,28,6,"c"],["23",7,1,7,9,"p"]]},{"id":"hoshea","nm":"호세아","alt":[],"kd":"israel","ord":19,"note":"북이스라엘의 마지막 왕. 그의 때에 앗시리아가 사마리아를 함락했습니다.","r":[["12",15,30,15,30,"h"],["12",17,1,17,6,"h"],["12",18,1,18,1,"h"],["12",18,9,18,10,"h"]]}]}/*/KINGS-DATA*/;

  const KD = { united: '통일 왕국', judah: '남유다', israel: '북이스라엘' };
  const GRP = { h: '사무엘 · 열왕기', c: '역대기', p: '선지서' };
  const ORDER = ['h', 'c', 'p'];

  const KINGS = (DATA.kings || []).map(function (k) {
    return {
      id: k.id, nm: k.nm, alt: k.alt || [], kd: k.kd, ord: k.ord, note: k.note || '',
      r: (k.r || []).map(function (x) {
        return { b: x[0], c1: x[1], v1: x[2], c2: x[3], v2: x[4], g: x[5] || 'h' };
      }),
      skip: (k.skip || []).map(function (x) {
        return { b: x[0], c1: x[1], v1: x[2], c2: x[3], v2: x[4] };
      })
    };
  });

  const BYID = {};
  KINGS.forEach(function (k) { BYID[k.id] = k; });

  const esc = function (s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  };

  function pad(b) { return String(b).padStart(2, '0'); }
  function bookName(b) { const m = DATA.books && DATA.books[pad(b)]; return m ? m.name : pad(b); }
  function bookAbbr(b) { const m = DATA.books && DATA.books[pad(b)]; return m ? m.abbr : pad(b); }

  /* ---------- 범위 판정 ---------- */
  function inRef(r, b, ch, vn) {
    if (r.b !== pad(b)) return false;
    if (ch < r.c1 || ch > r.c2) return false;
    if (ch === r.c1 && r.v1 && vn < r.v1) return false;
    if (ch === r.c2 && r.v2 && vn > r.v2) return false;
    return true;
  }
  function inKing(k, b, ch, vn) {
    for (let i = 0; i < k.skip.length; i++) if (inRef(k.skip[i], b, ch, vn)) return false;
    for (let i = 0; i < k.r.length; i++) if (inRef(k.r[i], b, ch, vn)) return true;
    return false;
  }

  /* ---------- 이 책에 나오는 왕 (배지 후보) ---------- */
  const CANDS = {};
  function candsFor(b) {
    b = pad(b);
    if (CANDS[b]) return CANDS[b];
    const list = KINGS.filter(function (k) {
      return k.r.some(function (r) { return r.b === b; });
    });
    const names = [];
    list.forEach(function (k) {
      [k.nm].concat(k.alt).forEach(function (n) {
        if (names.indexOf(n) < 0) names.push(n);
      });
    });
    names.sort(function (x, y) { return y.length - x.length; });
    CANDS[b] = { kings: list, names: names, re: names.length
      ? new RegExp('(?<![가-힣])(' + names.join('|') + ')', 'g') : null };
    return CANDS[b];
  }

  /* ---------- 이름 하나로 그 자리의 왕을 가립니다 ---------- */
  function kingsOfName(name, b, ch, vn) {
    const out = [];
    for (const k of KINGS) {
      if (k.nm !== name && k.alt.indexOf(name) < 0) continue;
      if (inKing(k, b, ch, vn)) out.push(k);
    }
    return out;
  }

  /* 같은 글자지만 그 자리에서는 왕이 아닌 꼴 — 이 말 뒤(앞)에 오면 건너뜁니다 */
  const NAMESKIP = {
    '아사랴': { next: /^\s*(대)?제사장/ }        // 대하 26:17·20의 제사장 아사랴
  };
  function skipName(name, after) {
    const r = NAMESKIP[name];
    return !!(r && r.next && r.next.test(after));
  }

  /* ---------- 책·장·절 표기 ---------- */
  function refLabel(r) {
    const A = bookAbbr(r.b);
    if (!r.v1 && !r.v2) {
      return r.c1 === r.c2 ? (A + ' ' + r.c1 + '장') : (A + ' ' + r.c1 + '–' + r.c2 + '장');
    }
    if (!r.v2) return A + ' ' + r.c1 + ':' + (r.v1 || 1) + '–' + r.c2 + '장';
    if (r.c1 === r.c2) {
      return r.v1 === r.v2 ? (A + ' ' + r.c1 + ':' + r.v1) : (A + ' ' + r.c1 + ':' + r.v1 + '–' + r.v2);
    }
    return A + ' ' + r.c1 + ':' + (r.v1 || 1) + '–' + r.c2 + ':' + r.v2;
  }

  /* ---------- 절 본문 캐시 (배지를 붙일 때 모아 둡니다) ---------- */
  const TXT = {};
  function verseText(b, ch, vn) { return TXT[pad(b) + '|' + ch + '|' + vn] || ''; }

  /* ---------- 배지 붙이기 ----------
     화면에 그려진 장(#chapter · 이어 읽기의 장 · 비교 칸) 안에서, 절 번호를
     따라가며 그 절의 왕 이름 첫 자리에 배지를 놓습니다. */
  const SKIP_CLS = /^(xr-chap|tp-ban|tp-banner|cont-head|chap-sep)$/;

  function decorate(root, bookId, chap) {
    if (!root || !root.firstChild) return 0;
    const b = pad(bookId);
    const ch = Number(chap) || 0;
    const C = candsFor(b);
    if (!ch || !C.re) return 0;

    /* 1) 글자 마디를 모읍니다 — 어느 절의 글자인지 함께 적습니다 */
    const nodes = [];
    const texts = {};
    let vn = 0;
    (function walk(node) {
      for (let n = node.firstChild; n; n = n.nextSibling) {
        if (n.nodeType === 3) {
          const t = n.nodeValue;
          if (!t) continue;
          nodes.push({ n: n, v: vn });
          if (vn) texts[vn] = (texts[vn] || '') + t;
          continue;
        }
        if (n.nodeType !== 1) continue;
        const el = n;
        if (SKIP_CLS.test(el.className || '')) continue;
        const tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'BUTTON' || tag === 'H1' ||
            tag === 'H2' || tag === 'H3' || tag === 'H4') continue;
        const dv = el.getAttribute('data-v');
        if (dv && (el.classList.contains('vn') || el.classList.contains('gutter'))) {
          vn = Number(dv) || vn;
          continue;                    // 절 번호 글자 자체는 본문으로 세지 않습니다
        }
        walk(el);
      }
    })(root);

    Object.keys(texts).forEach(function (k) { TXT[b + '|' + ch + '|' + k] = texts[k].replace(/\s+/g, ' ').trim(); });

    /* 2) 절마다 첫 자리에만 배지를 모읍니다 (아직 DOM 은 건드리지 않습니다) */
    const done = {};           // '절|왕id' → 이미 잡았는가
    const at = new Map();      // 글자 마디 → 차례
    nodes.forEach(function (it, i) { at.set(it.n, i); });
    const hits = [];
    for (const item of nodes) {
      const v = item.v;
      if (!v) continue;
      const text = item.n.nodeValue;
      if (text.length < 1) continue;
      C.re.lastIndex = 0;
      let m;
      while ((m = C.re.exec(text))) {
        const name = m[1];
        const idx = m.index;
        if (idx > 0 && /[가-힣]/.test(text.charAt(idx - 1))) continue;    // 낱말 안쪽
        if (idx === 0 && prevHangul(item.n)) continue;                    // 앞 마디에서 이어진 낱말
        const end = idx + name.length;
        if (skipName(name, text.slice(end) + nextText(item.n, 16))) continue;   // 제사장 아사랴 같은 다른 사람
        const ks = kingsOfName(name, b, ch, v);
        if (!ks.length) continue;
        const fresh = ks.filter(function (k) { return !done[v + '|' + k.id]; });
        if (!fresh.length) continue;
        fresh.forEach(function (k) { done[v + '|' + k.id] = 1; });
        hits.push({ i: at.get(item.n), end: end, name: name, kings: fresh, v: v, node: item.n });
      }
    }
    if (!hits.length) return 0;

    /* 3) 뒤에서부터 배지를 끼워 넣습니다 — 앞쪽 자리표가 흔들리지 않게 */
    hits.sort(function (x, y) { return (y.i - x.i) || (y.end - x.end); });
    let count = 0;
    for (const h of hits) {
      const btn = badge(h, h.kings, b, ch, h.v);
      const p = afterJosa(h.node, h.end, at);
      if (p) insertText(btn, p.node, p.off);      // 이름 뒤 조사까지 지나서 붙입니다 (아비야가왕)
      else place(h.node, h.end - h.name.length, h.name.length, h.name, btn);
      count++;
    }
    return count;
  }

  /* 이름 뒤에 바로 붙은 조사를 지나친 자리 — '아비야가'면 '가' 뒤 */
  const JOSA = '에게서|으로서|으로써|에게|에서|부터|까지|께서|이나|이며|이요|이니|이었|이고|이라|이란|' +
    '이여|이오|처럼|보다|으로|은|는|이|가|을|를|의|에|께|와|과|도|만|로|야|아';
  const JOSA_RE = new RegExp('^(?:' + JOSA + ')(?![가-힣])');
  function afterJosa(node, end, at) {
    const tail = node.nodeValue.slice(end);
    if (tail) {
      const m = JOSA_RE.exec(tail);
      return m ? { node: node, off: end + m[0].length } : null;
    }
    /* 이름이 색 span 하나로 끝났으면 span 바깥의 첫 글자 마디를 봅니다 */
    let n = node, up = 0;
    while (n && up < 6) {
      let p = n.nextSibling;
      while (p) {
        if (p.nodeType === 3) {
          const m = JOSA_RE.exec(p.nodeValue);
          if (m && at.has(p)) return { node: p, off: m[0].length };
          return null;
        }
        if (p.nodeType === 1 && p.tagName !== 'BUTTON') return null;
        p = p.nextSibling;
      }
      n = climb(n); up++;
    }
    return null;
  }

  /* 글자 마디 가운데 off 자리에 값을 끼워 넣습니다 (마디를 자동으로 나눕니다) */
  function insertText(btn, node, off) {
    const r = document.createRange();
    r.setStart(node, off);
    r.collapse(true);
    r.insertNode(btn);
  }

  /* 앞 마디가 한글로 끝나면 이 낱말은 그 낱말의 꼬리입니다 */
  /* 글자 마디가 span 같은 인라인 안에 있으면 그 바깥까지 봅니다 (문단·소제목 경계는 넘지 않음) */
  const INLINE = /^(SPAN|I|B|EM|STRONG|A|Q|SMALL|SUB|SUP|FONT|U|MARK)$/;
  function climb(n) {
    const p = n.parentNode;
    return (p && p.nodeType === 1 && INLINE.test(p.tagName)) ? p : null;
  }

  function prevHangul(node) {
    let n = node, up = 0;
    while (n && up < 6) {
      let p = n.previousSibling;
      while (p) {
        const t = p.nodeType === 3 ? p.nodeValue : (p.textContent || '');
        if (t) return /[가-힣]$/.test(t);
        p = p.previousSibling;
      }
      n = climb(n); up++;
    }
    return false;
  }

  /* 이 마디 뒤로 이어지는 글자 (색 span 을 건너뛰고) */
  function nextText(node, max) {
    let out = '';
    let n = node, up = 0;
    while (n && out.length < max && up < 6) {
      let p = n.nextSibling;
      while (p && out.length < max) {
        if (p.nodeType === 3) out += p.nodeValue;
        else if (p.nodeType === 1 && p.tagName !== 'BUTTON') out += p.textContent || '';
        p = p.nextSibling;
      }
      n = climb(n); up++;
    }
    return out.slice(0, max);
  }

  /* 이름 글자 뒤(조사 앞)에 배지를 끼어 넣습니다. 이름이 색 span 하나로
     감싸여 있으면 span 바깥에 놓아 글자 색·굵기를 물려받지 않게 합니다. */
  function place(node, idx, len, name, btn) {
    let target = node;
    if (idx > 0) target = node.splitText(idx);
    const par = target.parentNode;
    const whole = (par && par.nodeType === 1 && par !== document.documentElement &&
      (par.textContent || '').trim() === name && target === par.lastChild);
    if (whole) {
      par.parentNode.insertBefore(btn, par.nextSibling);
      return;
    }
    const rest = target.splitText(len);
    target.parentNode.insertBefore(btn, rest);
  }

  function badge(h, kings, b, ch, v) {
    const k = kings[0];
    const label = kings.length > 1
      ? kings.map(function (x) { return KD[x.kd] + ' 제' + x.ord + '대 ' + x.nm; }).join(' · ')
      : KD[k.kd] + ' 제' + k.ord + '대 ' + k.nm;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'kb';
    el.setAttribute('data-kb', kings.map(function (x) { return x.id; }).join('|'));
    el.setAttribute('data-kb-names', kings.map(function (x) { return h.name; }).join('|'));
    el.setAttribute('data-bk', b);
    el.setAttribute('data-ch', String(ch));
    el.setAttribute('data-v', String(v));
    el.setAttribute('title', label);
    el.setAttribute('aria-label', label + ' 정보 열기');
    el.textContent = '왕';
    return el;
  }

  /* ---------- 시트 ---------- */
  function titleHtml(hit) {
    const k = BYID[hit.id];
    if (!k) return '';
    return esc(k.nm) + ' <span class="sub">' + KD[k.kd] + ' 제' + k.ord + '대 왕</span>';
  }
  function subtitleHtml(hit, b, ch, v) {
    const k = BYID[hit.id];
    if (!k) return '';
    return KD[k.kd] + ' 제' + k.ord + '대 왕 · ' + bookAbbr(b) + ' ' + ch + ':' + v;
  }

  function cardHtml(k, b, ch, vn) {
    let html = '<article class="kb-card">' +
      '<header class="kb-head">' +
        '<span class="kb-kd kd-' + k.kd + '">' + KD[k.kd] + '</span>' +
        '<span class="kb-nm">' + esc(k.nm) + '</span>' +
        '<span class="kb-ord">제 ' + k.ord + '대</span>' +
      '</header>';
    if (k.alt.length) html += '<p class="kb-alt">다른 이름 · ' + k.alt.map(esc).join(' · ') + '</p>';

    const by = {};
    k.r.forEach(function (r) { (by[r.g] = by[r.g] || []).push(r); });
    html += '<div class="kb-h">등장하는 곳 <span class="kb-hs">누르면 그 자리로 갑니다</span></div>';
    ORDER.forEach(function (g) {
      const list = by[g];
      if (!list) return;
      list.sort(function (x, y) {
        return String(x.b).localeCompare(String(y.b)) || (x.c1 - y.c1) || ((x.v1 || 1) - (y.v1 || 1));
      });
      html += '<div class="kb-grp"><span class="kb-g">' + GRP[g] + '</span><div class="kb-refs">' +
        list.map(function (r) {
          const here = inRef(r, b, ch, vn) ? ' kb-here' : '';
          return '<button type="button" class="xr-ref kb-ref' + here + '" data-ot="' +
            r.b + '|' + r.c1 + '|' + (r.v1 || 1) + '" title="' + esc(refLabel(r)) + ' 로 이동">' +
            esc(refLabel(r)) + '</button>';
        }).join('') + '</div></div>';
    });
    if (k.note) html += '<p class="kb-note"><span class="kb-nl">참고</span>' + esc(k.note) + '</p>';
    return html + '</article>';
  }

  /* 같은 이름의 왕이 둘일 때 — 문맥으로 어느 쪽인지 짚어 줍니다 */
  function ambNote(hits, text) {
    if (hits.length < 2) return '';
    const names = hits.map(function (h) { return h.name; });
    if (names.filter(function (n) { return n === names[0]; }).length !== names.length) return '';
    const t = String(text || '');
    let hint = '';
    if (/유다\s*왕/.test(t)) hint = '이 구절은 ‘유다 왕’으로 적혀 있습니다.';
    else if (/이스라엘\s*왕|이스라엘의\s*왕/.test(t)) hint = '이 구절은 ‘이스라엘 왕’으로 적혀 있습니다.';
    return '<p class="kb-amb">같은 이름의 왕이 둘입니다 — ' +
      (hint ? hint + ' ' : '') + '두 왕의 정보를 함께 보여 줍니다.</p>';
  }

  /**
   * @param {{kings:string[], names?:string[], bookId:string, chap:number, vn:number, text?:string}} e
   */
  function sheetBody(e) {
    e = e || {};
    const ids = e.kings || [];
    const names = e.names || [];
    const hits = ids.map(function (id, i) { return { id: id, name: names[i] || '' }; })
      .filter(function (h) { return !!BYID[h.id]; });
    if (!hits.length) return '<div class="empty">왕 정보를 찾지 못했습니다</div>';
    const text = e.text || verseText(e.bookId, e.chap, e.vn);
    let html = '';
    if (text) {
      html += '<div class="kb-verse"><span class="kb-vl">' + esc(bookAbbr(e.bookId) + ' ' + e.chap + ':' + e.vn) +
        '</span>' + esc(text) + '</div>';
    }
    html += ambNote(hits, text);
    hits.forEach(function (h) { html += cardHtml(BYID[h.id], pad(e.bookId), Number(e.chap) || 0, Number(e.vn) || 0); });
    return html;
  }

  global.FLKings = {
    KINGS: KINGS,
    byId: function (id) { return BYID[id] || null; },
    kingsAt: function (b, ch, vn) {
      return KINGS.filter(function (k) { return inKing(k, b, ch, vn); });
    },
    candsFor: candsFor,
    refLabel: refLabel,
    verseText: verseText,
    decorate: decorate,
    sheetBody: sheetBody,
    titleHtml: titleHtml,
    subtitleHtml: subtitleHtml,
    ready: function () { return KINGS.length > 0; }
  };
})(window);
