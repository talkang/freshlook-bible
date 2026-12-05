/* =========================================================
   torah.js — 토라포션(54개 주간 단락) · 하프타라 · 신약 연결
   · data/torah/parashot.json 을 한 번만 받아 둡니다.
   · PWA(app.js)와 PC 판(pc.js)이 함께 씁니다.
   · 절 범위는 모두 표준새번역(한글 성경) 장·절 번호입니다.
   ========================================================= */
(function (global) {
  'use strict';

  var data = null;
  var loading = null;
  var byNum = {};
  var byId = {};

  function load(url) {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    loading = fetch(url || 'data/torah/parashot.json', { cache: 'no-cache' })
      .then(function (r) { if (!r.ok) throw new Error('torah ' + r.status); return r.json(); })
      .then(function (d) { set(d); return d; })
      .catch(function (e) { loading = null; throw e; });
    return loading;
  }

  function set(d) {
    data = d;
    byNum = {};
    byId = {};
    (d.books || []).forEach(function (b) { byId[b[0]] = { abbr: b[1], name: b[2] }; });
    (d.parashot || []).forEach(function (p) { byNum[p.n] = p; });
    return d;
  }

  function ready() { return !!data; }
  function all() { return (data && data.parashot) || []; }
  function portion(n) { return byNum[n] || null; }
  /* 히브리어 이름은 자음만 표시합니다(וַיֵּשֵׁב → וישב).
     니쿠드(점)는 작은 화면에서 글자를 덮어 읽기 어렵고, 자료(data)에는 점까지 그대로 남겨 둡니다. */
  function hePlain(he) {
    return String(he || '').replace(/[\u0591-\u05BD\u05BF-\u05C7]/g, '').replace(/\s+/g, ' ').trim();
  }

  function bookAbbr(bid) { return (byId[bid] || {}).abbr || ''; }
  function bookName(bid) { return (byId[bid] || {}).name || ''; }

  /* '01|37|1|40|23;…' → [{bid,c1,v1,c2,v2}, …] */
  function refs(str) {
    if (!str) return [];
    return String(str).split(';').filter(Boolean).map(function (s) {
      var a = s.split('|');
      return { bid: a[0], c1: +a[1], v1: +a[2], c2: +a[3], v2: +a[4] };
    });
  }

  function fmtRef(r) {
    var ab = bookAbbr(r.bid);
    if (r.c1 === r.c2 && r.v1 === r.v2) return ab + ' ' + r.c1 + ':' + r.v1;
    if (r.c1 === r.c2) return ab + ' ' + r.c1 + ':' + r.v1 + '\u2013' + r.v2;
    return ab + ' ' + r.c1 + ':' + r.v1 + '\u2013' + r.c2 + ':' + r.v2;
  }

  function label(str) {
    return refs(str).map(fmtRef).join(' · ');
  }

  /* 여러 범위를 칩 HTML 로 */
  function chips(str, kind, plain) {
    return refs(str).map(function (r) {
      return '<button type="button" class="tp-chip ' + (kind || '') + (plain ? ' plain' : '') + '" data-jump="' +
        r.bid + '|' + r.c1 + '|' + r.v1 + '" title="' + labelOf(r) + ' 로 이동">' +
        (plain ? '' : '<span class="tp-chip-k">' + kindLabel(kind) + '</span>') +
        '<span class="tp-chip-v">' + fmtRef(r) + '</span></button>';
    }).join('');
  }

  function labelOf(r) {
    return bookName(r.bid) + ' ' + fmtRef(r).replace(/^\S+\s/, '');
  }

  function kindLabel(kind) {
    return { torah: '토라', haft: '하프타라', nt: '신약' }[kind] || '';
  }

  /* ---------------- 주간 일정 ---------------- */
  function ymd(d) {
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  /* 오늘 기준: 이번 주 안식일(오늘이 토요일이면 오늘) 과 그다음 주 */
  function weekFor(today) {
    var weeks = (data && data.weeks) || [];
    if (!weeks.length) return null;
    var t = ymd(today);
    var isSat = today.getDay() === 6;
    var cur = null, next = null, prev = null;
    for (var i = 0; i < weeks.length; i++) {
      if (weeks[i].d < t) { prev = weeks[i]; continue; }
      if (weeks[i].d === t) { cur = weeks[i]; }
      break;
    }
    if (isSat) {
      cur = cur || prev;
      next = weeks[weeks.indexOf(cur) + 1] || null;
    } else {
      var idx = prev ? weeks.indexOf(prev) + 1 : 0;
      cur = weeks[idx] || null;
      next = weeks[idx + 1] || null;
    }
    return { cur: cur, next: next, prev: prev, today: t, isSat: isSat };
  }

  /* 그 주에 읽는 포션들 */
  function weekPortions(w) {
    if (!w || !w.p) return [];
    return w.p.map(portion).filter(Boolean);
  }

  function weekTitle(w) {
    var ps = weekPortions(w);
    if (!ps.length) return w && w.n ? w.n : '절기';
    return ps.map(function (p) { return p.ko; }).join(' · ');
  }

  function weekRange(w) {
    var ps = weekPortions(w);
    if (!ps.length) return '';
    var a = refs(ps[0].torah)[0], b = refs(ps[ps.length - 1].torah)[0];
    return fmtRef({ bid: a.bid, c1: a.c1, v1: a.v1, c2: b.c2, v2: b.v2 });
  }

  function dateLabel(iso) {
    var p = iso.split('-');
    return (+p[1]) + '월 ' + (+p[2]) + '일 (토)';
  }

  /* ---------------- 본문 배너 ---------------- */
  /* bookId·chap 에서 시작하는 포션 → { 절번호: 배너정보 } */
  function bannersFor(bookId, chap) {
    var out = {};
    all().forEach(function (p) {
      var r = refs(p.torah)[0];
      if (!r || r.bid !== bookId || r.c1 !== chap) return;
      out[r.v1] = {
        n: p.n, ko: p.ko, mean: p.mean, range: fmtRef(r),
        html: '<button type="button" class="tp-banner" data-tp="' + p.n + '" ' +
          'aria-label="포션 ' + p.n + ' ' + p.ko + ' 자세히 보기">' +
          '<span class="tp-b-icon" aria-hidden="true">\uD83D\uDCDC</span>' +
          '<span class="tp-b-n">포션 ' + p.n + '</span>' +
          '<span class="tp-b-name">' + p.ko + '</span>' +
          '<span class="tp-b-mean">' + p.mean + '</span>' +
          '<span class="tp-b-range">' + fmtRef(r) + '</span></button>'
      };
    });
    return out;
  }

  /* ---------------- 카드 · 목록 · 상세 ---------------- */
  function weekCardHtml(info) {
    if (!info || !info.cur) return '';
    var w = info.cur, ps = weekPortions(w);
    var h = '<section class="tp-week">';
    h += '<div class="tp-wk-eyebrow">' + (info.isSat ? '오늘 · ' : '이번 주 안식일 · ') +
      dateLabel(w.d) + '</div>';
    if (!ps.length) {
      h += '<div class="tp-wk-title">' + (w.n || '절기') + '</div>' +
        '<div class="tp-wk-mean">이번 안식일은 절기라 토라포션이 따로 없습니다</div>' +
        '<div class="tp-wk-note">아래 54개 목록에서 원하는 포션을 골라 읽을 수 있습니다.</div>';
    } else {
      h += '<div class="tp-wk-title"><span class="tp-wk-num">' + w.p.join('·') + '</span> ' +
        esc(weekTitle(w)) + '</div>';
      h += '<div class="tp-wk-he">' + ps.map(function (p) { return hePlain(p.he); }).join(' · ') + '</div>';
      h += '<div class="tp-wk-mean">' + esc(ps.map(function (p) { return p.mean; }).join(' · ')) + '</div>';
      h += '<div class="tp-wk-refs">' +
        '<button type="button" class="tp-chip torah" data-tp="' + ps[0].n + '">' +
          '<span class="tp-chip-k">토라</span><span class="tp-chip-v">' + weekRange(w) + '</span></button>' +
        chips(ps[0].haft, 'haft') + chips(ps[0].nt, 'nt') + '</div>';
      if (w.h) {
        h += '<div class="tp-wk-fest">' + esc(w.n || '절기') + '라 하프타라가 ' +
          '<button type="button" class="tp-inline-ref" data-jump="' +
            refs(w.h)[0].bid + '|' + refs(w.h)[0].c1 + '|' + refs(w.h)[0].v1 + '">' +
            label(w.h) + '</button>(으)로 바뀝니다</div>';
      }
    }
    if (info.next) {
      var np = weekPortions(info.next);
      h += '<div class="tp-wk-next">다음 주 · ' + dateLabel(info.next.d) + ' · ' +
        esc(np.length ? weekTitle(info.next) : (info.next.n || '절기')) + '</div>';
    }
    h += '</section>';
    return h;
  }

  function listHtml() {
    var h = '<div class="tp-list">';
    all().forEach(function (p) {
      var r = refs(p.torah)[0];
      h += '<article class="tp-row" id="tpRow' + p.n + '">' +
        '<div class="tp-rowmain">' +
          '<button type="button" class="tp-namelink" data-tp="' + p.n + '">' +
            '<span class="tp-num">' + p.n + '</span>' +
            '<span class="tp-names"><b>' + esc(p.ko) + '</b>' +
              '<i class="tp-he">' + hePlain(p.he) + '</i>' +
              '<em class="tp-mean">' + esc(p.mean) + '</em></span></button>' +
          '<button type="button" class="tp-range" data-jump="' + r.bid + '|' + r.c1 + '|' + r.v1 + '" ' +
            'title="' + esc(labelOf(r)) + ' 로 이동">' + fmtRef(r) + '</button>' +
        '</div>' +
        '<div class="tp-rowchips">' +
          chips(p.haft, 'haft') + chips(p.nt, 'nt') +
        '</div></article>';
    });
    return h + '</div>';
  }

  function detailHtml(n) {
    var p = portion(n);
    if (!p) return '<div class="empty">포션을 찾지 못했습니다</div>';
    var t = refs(p.torah)[0];
    var h = '<div class="tp-d">';
    h += '<div class="tp-d-he">' + hePlain(p.he) + '</div>';
    h += '<div class="tp-d-name">' + esc(p.ko) + ' <span class="tp-d-tr">' + esc(p.tr || p.en || '') + '</span></div>';
    h += '<div class="tp-d-mean">' + esc(p.mean) + '</div>';
    if (p.theme) h += '<p class="tp-d-theme">' + esc(p.theme) + '</p>';
    h += '<div class="tp-d-rows">';
    h += row('토라', chips(p.torah, 'torah', true), true);
    h += row('하프타라', chips(p.haft, 'haft', true), true);
    h += row('신약', chips(p.nt, 'nt', true), true);
    h += '</div>';
    h += '<button type="button" class="tp-go" data-jump="' + t.bid + '|' + t.c1 + '|' + t.v1 + '">' +
      '이 포션 처음(' + fmtRef(t) + ')으로 가기</button>';
    if (p.haftNote) h += '<p class="tp-d-note">하프타라 절 번호 · ' + esc(p.haftNote) + '</p>';
    h += '<p class="tp-d-note">절 범위는 표준새번역(한글 성경) 기준입니다. ' +
      '신약 연결은 대표적인 것 하나를 골랐으며 자료에 따라 다를 수 있습니다.</p>';
    return h + '</div>';
  }

  function row(k, body, _a) {
    return '<div class="tp-d-row"><span class="tp-d-k">' + k + '</span>' +
      '<span class="tp-d-v">' + body + '</span></div>';
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  global.FLTorah = {
    hePlain: hePlain,
    load: load, set: set, ready: ready, all: all, portion: portion,
    bookAbbr: bookAbbr, bookName: bookName, refs: refs, fmtRef: fmtRef, label: label,
    chips: chips, weekFor: weekFor, weekPortions: weekPortions, weekTitle: weekTitle,
    weekRange: weekRange, weekCardHtml: weekCardHtml, listHtml: listHtml, detailHtml: detailHtml,
    bannersFor: bannersFor, dateLabel: dateLabel, esc: esc
  };
})(typeof window !== 'undefined' ? window : this);
