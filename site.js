/* Shared by every page. */

/* Footer clocks: <time data-tz="..."> shows HH:MM in that time zone.
   Where present, .dow shows the weekday (Thursday). Updated every second;
   HH:MM is only rewritten when it changes. */
(function () {
  var els = document.querySelectorAll('time[data-tz]');
  if (!els.length || !window.Intl) return;
  function fmt(tz, o) { o.timeZone = tz; return new Intl.DateTimeFormat('en-US', o); }
  function tick() {
    var now = new Date();
    els.forEach(function (el) {
      var tz = el.getAttribute('data-tz');
      try {
        var t = fmt(tz, { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(now).split(':');
        var hm = el.querySelector('.hm'), key = t[0] + ':' + t[1];
        if (hm.getAttribute('data-v') !== key) {
          hm.setAttribute('data-v', key);
          hm.textContent = key;
        }
        var sec = el.querySelector('.sec');
        if (sec) sec.textContent = t[2];
        var dow = el.querySelector('.dow');
        if (dow) dow.textContent = fmt(tz, { weekday: 'long' }).format(now);   /* Thursday */
      } catch (e) {}
    });
    setTimeout(tick, 1000 - now.getMilliseconds() + 20);   /* on the second */
  }
  tick();
})();

/* Footer dial (.aclock): one face, one minute hand, an hour hand for Seoul (data-home "Zone=Name")
   and one per city in data-zones ("Zone=Name|..."), each named just outside the dial.
   The dial is drawn as large as it can be, beside the time and mail lines and down as far as the
   address (phones) or the copyright (wider screens), its right edge on the column's right edge. On wider screens the group's top
   (highest name, or the circle) sits on the top of the time's digits; on phones the circle's top does. Every name stays inside that area and
   the column, clear of all the words and boxes around it -- at every half hour of the day, so the
   dial keeps one size as the hands turn (only its sideways place may shift a little). */
(function () {
  var box = document.querySelector('.aclock');
  if (!box || !window.Intl) return;
  var host = box.parentNode, foot = box.closest('.site-foot') || document;
  var NS = 'http://www.w3.org/2000/svg', S = 88, C = S / 2, R = C - 0.5, GAP = 5;
  var hz = box.getAttribute('data-home').split('='), home = hz[0], homeName = hz[1] || '';
  var zones = box.getAttribute('data-zones').split('|').map(function (z) { z = z.split('='); return { tz: z[0], name: z[1] }; });
  function el(n, a) { var e = document.createElementNS(NS, n); for (var k in a) e.setAttribute(k, a[k]); return e; }
  var svg = el('svg', { viewBox: '0 0 ' + S + ' ' + S, 'aria-hidden': 'true' });
  svg.appendChild(el('circle', { 'class': 'face', cx: C, cy: C, r: R }));
  for (var i = 0; i < 12; i++) {
    var a = i * Math.PI / 6, l = 3;   /* every hour mark the same length */
    svg.appendChild(el('line', { 'class': 'tick',
      x1: C + Math.sin(a) * (R - l), y1: C - Math.cos(a) * (R - l), x2: C + Math.sin(a) * R, y2: C - Math.cos(a) * R }));
  }
  var cityHands = zones.map(function () { return svg.appendChild(el('line', { 'class': 'hand city' })); });
  var homeHand = svg.appendChild(el('line', { 'class': 'hand home' }));
  var minHand = svg.appendChild(el('line', { 'class': 'hand min' }));
  var pin = svg.appendChild(el('circle', { 'class': 'pin', cx: C, cy: C, r: 1.75 }));
  var fillDisc = document.createElement('span'); fillDisc.className = 'aclock-fill'; fillDisc.setAttribute('aria-hidden', 'true');
  box.appendChild(fillDisc);
  box.appendChild(svg);
  /* hover: one crimson arc from Seoul's hour hand round to its minute hand.
     Path: clockwise from the hour hand h to the minute hand m, one full turn plus the way between
       them -- D = 360 + (m - h, clockwise) -- so it passes over the whole face once.
     One eased progress p (0 -> 1) drives everything:
       centre  C = D * p                      (slides from the hour hand to the minute hand)
       length  L = Lmax * sin(pi * p)         (0 at the start, largest midway, 0 at the end)
       head = C + L/2, tail = C - L/2
     so the arc is born as a point on the hour hand and closes to a point on the minute hand, filling
     and clearing at mirrored speeds. Lmax = min(360, 2D/pi) keeps the head from ever passing the
     minute hand or the tail going back past the hour hand, without clamping.
     Each turn re-reads the hands (so a long hover never runs on stale angles), and its duration grows
     with D, so the arc turns at an even pace whether the minute hand is just ahead of the hour hand
     or just behind it. City hands go white while crimson lies under them; Seoul's hour and minute
     hands stay pale grey. A beat's rest between turns. */
  var sweeping = 0, homeA = 0, minA = 0, cityA = [];
  var REST = 600, BAND = 45, cyc = null;
  function ease(x) { x = Math.max(0, Math.min(1, x)); return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  function rel(a, from) { return ((a - from) % 360 + 360) % 360; }
  function light(line, on) { line.style.stroke = on ? 'var(--dial-on, #fff)' : ''; }
  function readHands() {
    var now = new Date(), H = hm(home, now);
    homeA = hourAng(H) * 180 / Math.PI; minA = (H.m + H.s / 60) * 6;
    cityA = zones.map(function (z) { return hourAng(hm(z.tz, now)) * 180 / Math.PI; });
  }
  function newCycle(t) {
    readHands();
    var D = 360 + rel(minA, homeA);
    cyc = { t: t, D: D, T: 1100 + (D - 360) / 360 * 700, Lmax: Math.min(360, 2 * D / Math.PI) };   /* 1.1s for one turn, 1.8s for two */
  }
  /* crimson between tail and head (unwrapped angles from the hour hand); a light edge at the head */
  function arc(tail, head) {
    var C1 = 'var(--dial-fill, var(--crimson))', C2 = 'var(--dial-edge, var(--crimson-light))';
    if (head - tail <= 0.2) return 'transparent';
    if (head - tail >= 359.9) return C1;
    var edge = Math.min(BAND, head - tail), eS = head - edge, pieces = [];
    function col(u) { if (u <= eS) return C1; var f = Math.round((u - eS) / edge * 100); return 'color-mix(in srgb, ' + C2 + ' ' + f + '%, ' + C1 + ')'; }
    function add(s0, e0) {   /* split at whole turns, then fold into 0..360 */
      for (var s1 = s0; s1 < e0 - 1e-6; ) {
        var nxt = Math.min(e0, (Math.floor(s1 / 360) + 1) * 360), base = Math.floor(s1 / 360) * 360;
        pieces.push({ a: s1 - base, b: nxt - base, ca: col(s1), cb: col(nxt) }); s1 = nxt;
      }
    }
    if (eS > tail) add(tail, eS);
    var steps = 6;   /* the light edge in a few slices, so its colour runs smoothly even across 0deg */
    for (var k = 0; k < steps; k++) add(eS + edge * k / steps, eS + edge * (k + 1) / steps);
    pieces.sort(function (p, q) { return p.a - q.a; });
    var st = [], cur = 0;
    pieces.forEach(function (p) {
      if (p.a > cur + 1e-3) st.push('transparent ' + cur + 'deg ' + p.a + 'deg');
      st.push(p.ca + ' ' + p.a + 'deg', p.cb + ' ' + p.b + 'deg'); cur = p.b;
    });
    if (cur < 360) st.push('transparent ' + cur + 'deg 360deg');
    return 'conic-gradient(from ' + homeA + 'deg, ' + st.join(', ') + ')';
  }
  function wipe(now) {
    if (!cyc || now - cyc.t >= cyc.T + REST) newCycle(now);
    var el = now - cyc.t, on = el < cyc.T, head = 0, tail = 0;
    if (on) {
      var p = ease(el / cyc.T), C = cyc.D * p, L = cyc.Lmax * Math.sin(Math.PI * p);
      head = C + L / 2; tail = C - L / 2;
    }
    fillDisc.style.background = on ? arc(tail, head) : 'transparent';
    cityHands.forEach(function (h, k) {
      var r = rel(cityA[k], homeA), lit = false;
      for (var t = r; t <= head; t += 360) if (t >= tail && t <= head - BAND / 2) lit = true;
      light(h, on && lit);
    });
    pin.style.fill = (on && head - tail > 40) ? 'var(--dial-on, #fff)' : '';
    sweeping = requestAnimationFrame(wipe);
  }
  var canHover = !window.matchMedia || window.matchMedia('(hover: hover)').matches;   /* touch screens: no sweep (a tap would leave it stuck) */
  box.addEventListener('mouseenter', function () {
    if (!canHover) return;
    cyc = null; if (!sweeping) sweeping = requestAnimationFrame(wipe);
    box.classList.add('live');
  });
  box.addEventListener('mouseleave', function () {
    cancelAnimationFrame(sweeping); sweeping = 0; box.classList.remove('live');
    [homeHand, minHand].concat(cityHands).forEach(function (h) { light(h, false); }); pin.style.fill = '';
  });

  function hm(tz, when) {
    var t = new Intl.DateTimeFormat('en-US', { timeZone: tz, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(when).split(':');
    return { h: +t[0], m: +t[1], s: +t[2] };
  }
  function point(line, ang, len) {
    line.setAttribute('x1', C); line.setAttribute('y1', C);
    line.setAttribute('x2', C + Math.sin(ang) * len); line.setAttribute('y2', C - Math.cos(ang) * len);
  }
  function hourAng(t) { return ((t.h % 12) + t.m / 60) * Math.PI / 6; }
  function isPhone() {   /* phones -- and any width where the time and mail share the half beside Explore More with the dial: it goes right of them or under them */
    var cmv = host.querySelector('.clock-main'); if (cmv && !cmv.getClientRects().length) return false;   /* no time and mail beside it: placed as on wide screens */
    return !!(window.matchMedia && window.matchMedia('(max-width: 40rem)').matches) || !!(host.closest('.pre-foot') && cmv);
  }

  /* the labels for a moment: one per hour hand (Seoul's left out on phones); hands pointing
     (nearly) the same way share one label */
  function groupsAt(when, phone) {
    var labelled = zones.map(function (z) { return { name: z.name, a: hourAng(hm(z.tz, when)) }; });
    if (homeName && !phone) labelled.push({ name: homeName, a: hourAng(hm(home, when)) });
    labelled.sort(function (p, q) { return p.a - q.a; });
    var groups = [];
    labelled.forEach(function (it) {
      var g = groups[groups.length - 1];
      if (g && it.a - g.a1 < 0.4) { g.names.push(it.name); g.a1 = it.a; } else groups.push({ names: [it.name], a0: it.a, a1: it.a });
    });
    if (groups.length > 1) {   /* the circle wraps round at 12 */
      var f = groups[0], z = groups[groups.length - 1];
      if (f.a0 + 2 * Math.PI - z.a1 < 0.4) { z.names = z.names.concat(f.names); z.a1 = f.a1 + 2 * Math.PI; groups.shift(); }
    }
    return groups;
  }

  /* label sizes, measured once each */
  var sizes = {};
  function fill(n, names, stacked) {
    n.textContent = '';
    if (stacked) names.forEach(function (nm, i) { if (i) n.appendChild(document.createElement('br')); n.appendChild(document.createTextNode(nm)); });
    else n.textContent = names.join(' · ');
  }
  function measure(names, stacked) {
    var key = names.join('|') + (stacked ? '#' : '') + (isPhone() ? 'p' : '');
    if (!sizes[key]) {
      var n = document.createElement('span'); n.className = 'lab'; fill(n, names, stacked); box.appendChild(n);
      var h = n.offsetHeight, lh = parseFloat(getComputedStyle(n).lineHeight) || h;
      sizes[key] = { w: n.offsetWidth, h: h, ih: h / 2 - lh * 0.2 };   /* ih: half the letters' own height */
      n.remove();
    }
    return sizes[key];
  }
  /* one label beside a dial of size D (px): its centre goes out along the hand's direction until the
     letters' nearest edge or corner is exactly GAP outside the rim. Beside the dial a shared label
     stacks its names on phones, to stay narrow; above or below, it runs them on one line, to stay
     low -- unless stackAll asks for every shared label to be stacked. */
  function geom(g, D, stackAll, phone) {
    var a = (g.a0 + g.a1) / 2, s = Math.sin(a), c = Math.cos(a), Rk = R * D / S, Ck = D / 2;
    var stacked = g.names.length > 1 && (stackAll || (phone && Math.abs(s) > Math.abs(c)));
    /* the label hangs off its point the way the hand points: straight out -> centred on it; on a
       diagonal -> by its near corner (a label up and to the left sits with its bottom-right corner
       there), so a wide shared label doesn't slide round to the top. The point goes out along the
       hand until the letters' nearest edge or corner is exactly GAP outside the rim. */
    var m = measure(g.names, stacked), k = 1 / Math.max(Math.abs(s), Math.abs(c));
    var ox = s * k * m.w / 2, oy = -c * k * m.ih, lo = 0, hi = Rk + GAP + m.w + m.h;
    for (var it = 0; it < 24; it++) {
      var md = (lo + hi) / 2, px = s * md + ox, py = -c * md + oy;
      var ex = Math.max(Math.abs(px) - m.w / 2, 0), ey = Math.max(Math.abs(py) - m.ih, 0);
      if (Math.hypot(ex, ey) < Rk + GAP) lo = md; else hi = md;
    }
    var cx = Ck + s * hi + ox, cy = Ck - c * hi + oy;
    return { names: g.names, stacked: stacked, x: cx - m.w / 2, y: cy - m.h / 2, w: m.w, h: m.h,
             l: cx - m.w / 2, r: cx + m.w / 2, t: cy - m.ih, b: cy + m.ih };
  }
  /* all the labels; two that would touch become one label, and everything is placed again */
  function layout(groups, D, stackAll, phone) {
    var gs = groups.map(function (g) { return { names: g.names.slice(), a0: g.a0, a1: g.a1 }; }), placed;
    for (var round = 0; round < 6; round++) {
      placed = gs.map(function (g) { return geom(g, D, stackAll, phone); });
      var hit = -1;
      for (var i2 = 0; i2 < placed.length && hit < 0; i2++) {
        var p = placed[i2], q = placed[(i2 + 1) % placed.length];
        if (placed.length > 1 && p !== q && p.l < q.r + 6 && q.l < p.r + 6 && p.t < q.b + 4 && q.t < p.b + 4) hit = i2;
      }
      if (hit < 0) break;
      var g1 = gs[hit], j = (hit + 1) % gs.length, g2 = gs[j];
      var span = g2.a1 < g1.a0 ? g2.a1 + 2 * Math.PI : g2.a1;
      gs.splice(hit, 1, { names: g1.names.concat(g2.names), a0: g1.a0, a1: span });
      gs.splice(j > hit ? j : 0, 1);
    }
    return placed;
  }

  /* the area the dial may use, and what it must keep clear of (all relative to the clocks block) */
  function area(phone) {
    var hr = host.getBoundingClientRect();
    function rel(e, cut) {
      var r = e.getBoundingClientRect(), c = r.height * cut;
      return { l: r.left - hr.left, r: r.right - hr.left, t: r.top - hr.top + c, b: r.bottom - hr.top - c };
    }
    var cm = host.querySelector('.clock-main');
    if (cm && !cm.getClientRects().length) cm = null;   /* hidden (phones): the dial sits beside the copyright, as on wide screens */
    if (host.closest('.pre-foot')) {
      /* beside Explore More's four cells: the whole half beside them is the dial's; the time and the
         mail (phones) are kept clear, and the dial goes right of them or under them */
      var kw = cm ? [].filter.call(host.querySelectorAll('.clock-main .hm, .clock-main .dow, .clock-main .city, .foot-mail'), function (e) { return e.getClientRects().length; })
                    .map(function (e) { return rel(e, 0.2); }) : [];
      var H0 = hr.height, top0 = kw.length ? Math.min.apply(null, kw.map(function (r) { return r.t; })) : 0;
      return { keep: kw, top: top0, bot: H0, ceil: 0, centre: !cm, cy: H0 / 2, colR: hr.width, cx0: hr.width };
    }
    if (!cm) {
      /* wide screens: the time and mail live in the left sketch area; the dial sits beside the one
         paragraph left in the footer (copyright, then the address), from its first line to its last */
      var relText = function (e, cut) {   /* the words' own extent (a block line is as wide as the column) */
        var g = document.createRange(); g.selectNodeContents(e); var r = g.getBoundingClientRect(), c = r.height * cut;
        return { l: r.left - hr.left, r: r.right - hr.left, t: r.top - hr.top + c, b: r.bottom - hr.top - c };
      };
      var lines = [].map.call(foot.querySelectorAll('.foot-contact > span:not(:empty)'), function (e) { return relText(e, 0.2); });
      var t0 = Math.min.apply(null, lines.map(function (r) { return r.t; })), b0 = Math.max.apply(null, lines.map(function (r) { return r.b; }));
      /* it may use the footer's padding too -- from --s2 under the top line's shade to --s2 above the
         page's end -- without the footer growing */
      var fr = foot.getBoundingClientRect(), floor0 = fr.bottom - hr.top - 8;
      /* the ceiling: an imagined line over the copyright, as far above its capitals as the address's
         last baseline is above the page's end -- the footer's margin mirrored, so the dial keeps within */
      var bl0 = function (el) { var z = document.createElement('span'); z.style.cssText = 'display:inline-block;width:0;height:0'; el.appendChild(z); var y = z.getBoundingClientRect().top; z.remove(); return y; };
      var copy = foot.querySelector('.foot-copy'), addrLast = [].slice.call(foot.querySelectorAll('.foot-contact > span:not(.updated)')).pop();
      var ccs = getComputedStyle(copy), cctx = document.createElement('canvas').getContext('2d');
      cctx.font = ccs.fontWeight + ' ' + ccs.fontSize + ' ' + ccs.fontFamily;
      var capTop = bl0(copy) - cctx.measureText('H').actualBoundingBoxAscent;
      /* the dial and its names keep within the paragraph: from the copyright's capitals to the
         address's last baseline (phones: to just above that long last line, which runs nearly across) */
      var ceil0 = capTop - hr.top;
      if (window.matchMedia('(max-width: 40rem)').matches) {
        /* phones: the dial has a row of its own over the buttons and the copyright, centred, the dial and
           its names together exactly as tall as that paragraph (the copyright's capitals to the last
           line's baseline) */
        var Hp = Math.round(bl0(addrLast) - capTop);
        if (Math.abs(host.offsetHeight - Hp) > 0.5) host.style.height = Hp + 'px';
        return { keep: [], top: 0, bot: Hp, ceil: 0, centre: true, mid: true, cy: Hp / 2, colR: hr.width, cx0: hr.width / 2 };
      }
      host.style.height = '';
      floor0 = bl0(addrLast) - hr.top;
      /* the circle itself a little taller than the paragraph; the city names may stand above and below it */
      var room = window.__dialRoom || 22;
      if (!window.matchMedia('(max-width: 40rem)').matches) { ceil0 -= room; floor0 += room; }
      return { keep: lines, top: ceil0, bot: floor0, ceil: ceil0, centre: true, cy: (ceil0 + floor0) / 2, colR: hr.width, cx0: hr.width };
    }
    var words = [].filter.call(host.querySelectorAll('.clock-main .hm, .clock-main .dow, .clock-main .city'), function (e) { return e.getClientRects().length; })
                  .map(function (e) { return rel(e, 0.2); });   /* only words actually shown */
    var mail = rel(host.querySelector('.foot-mail'), 0);
    /* below: the address (and, on wider screens, the copyright on the right) -- the dial stays clear of them */
    var below = [].map.call(foot.querySelectorAll('.foot-contact > span:not(:empty)'), function (e) { return rel(e, 0.2); });
    var keep = words.concat([mail], below);
    var top = Math.min.apply(null, words.map(function (r) { return r.t; }));
    /* down to the first thing under it: on phones the address line right under the mail (it runs the
       full width); on wider screens the copyright, which sits under the dial on the right */
    var bot = phone ? Math.min.apply(null, below.map(function (r) { return r.t; })) - 4
                    : foot.getBoundingClientRect().bottom - hr.top - 8;   /* wider: the right side is free down to the page's end (the words on the left are kept clear) */
    var colR = hr.width;
    if (!phone) {
      /* between phones and wide screens too: the dial and its names keep within the paragraph (the
         copyright's capitals to the address's last baseline), beside it on the right */
      var pc = foot.querySelector('.foot-copy'), pl = [].slice.call(foot.querySelectorAll('.foot-contact > span:not(.updated)')).pop();
      var bm = function (el) { var z = document.createElement('span'); z.style.cssText = 'display:inline-block;width:0;height:0'; el.appendChild(z); var y = z.getBoundingClientRect().top; z.remove(); return y; };
      var pcs = getComputedStyle(pc), pctx = document.createElement('canvas').getContext('2d');
      pctx.font = pcs.fontWeight + ' ' + pcs.fontSize + ' ' + pcs.fontFamily;
      var pT = bm(pc) - pctx.measureText('H').actualBoundingBoxAscent - hr.top, pB = bm(pl) - hr.top;
      var room2 = window.__dialRoom || 22; pT -= room2; pB += room2;   /* the circle a little taller than the paragraph, names above and below it */
      return { keep: keep, top: pT, bot: pB, ceil: pT, centre: true, cy: (pT + pB) / 2, colR: colR, cx0: colR };
    }
    /* the ceiling: names above the dial may rise to --s2 under the footer's top line and its shade */
    var ceil = (foot.querySelector('.foot-main') || foot).getBoundingClientRect().top - hr.top + 8 + 8;   /* the line, its shade, and --s2 */
    return { keep: keep, top: top, bot: bot, ceil: ceil, cy: (top + bot) / 2, colR: colR,
             cx0: phone ? (mail.r + colR) / 2 : colR };   /* phones: middle of the room beside the mail; wider: as far right as it goes */
  }
  /* where the dial's centre can go for one moment's labels at size D: the allowed x nearest cx0, or null */
  function bestX(groups, D, A, phone, stackAll) {
    if (stackAll === undefined) return bestX(groups, D, A, phone, false) || bestX(groups, D, A, phone, true);
    var placed = layout(groups, D, stackAll, phone), half = D / 2;
    var rects = placed.map(function (p) { return { l: p.l - half, r: p.r - half, t: p.t - half, b: p.b - half }; })
                      .concat([{ l: -half, r: half, t: -half, b: half }]);
    if (!phone) {
      /* wider screens, as on phones: the circle's top on the top of the time's digits (names above it
         may rise into the room over the time, up to --s5 above it), and the group's right edge (its
         rightmost name, or the circle) on the column's right */
      var gR = Math.max.apply(null, rects.map(function (q) { return q.r; }));
      var X = A.colR - gR, Y = A.top + half;
      if (A.mid) { var gL = Math.min.apply(null, rects.map(function (q) { return q.l; })); X = A.colR / 2 - (gL + gR) / 2; }   /* phones: the group in the middle */
      if (A.centre) {   /* sketch layout: the whole group centred in the footer's height, its own padding included */
        var gT = Math.min.apply(null, rects.map(function (q) { return q.t; })), gB = Math.max.apply(null, rects.map(function (q) { return q.b; }));
        Y = (A.ceil + A.bot) / 2 - (gT + gB) / 2;
      }
      var fits = rects.every(function (q) {
        var L = X + q.l, Rr = X + q.r, T = Y + q.t, B = Y + q.b;
        if (L < 0 || B > A.bot || T < Math.min(A.top, A.ceil)) return false;
        return A.keep.every(function (w) { return !(L < w.r + 8 && w.l < Rr + 8 && T < w.b + 4 && w.t < B + 4); });
      });
      return fits ? { x: X, cy: Y, stackAll: stackAll, placed: placed } : null;
    }
    /* phones: the circle's top on the top of the time's digits (names above it may rise into the
       space over the time -- the footer's own spacing stays as it is), and the group's right edge on
       the column's right edge */
    /* At some hours a name on the left would run into the words at that height; then, and only
       then, the dial drops a little at a time until it clears them. */
    var gR2 = Math.max.apply(null, rects.map(function (q) { return q.r; }));
    var X2 = A.colR - gR2;
    for (var Y2 = A.top + half; ; Y2 += 2) {
      var low = false;
      var fits2 = rects.every(function (q) {
        var L = X2 + q.l, Rr = X2 + q.r, T = Y2 + q.t, B = Y2 + q.b;
        if (B > A.bot) { low = true; return false; }
        if (L < 0) return false;
        return A.keep.every(function (w) { return !(L < w.r + 8 && w.l < Rr + 8 && T < w.b + 4 && w.t < B + 4); });
      });
      if (fits2) return { x: X2, cy: Y2, stackAll: stackAll, placed: placed };
      if (low) return null;
    }
  }

  var fit = null, labs = [], lastKey = '';
  /* the largest size that suits every half hour of the day */
  function makeFit(now, phone) {
    var A0 = area(phone), day = [];
    for (var k = 0; k < 48; k++) day.push(groupsAt(new Date(now.getTime() + k * 1800000), phone));
    var mid = A0.cy, span = 0, best = { A: A0, D: null };   /* the height comes from the top alignment */
    var offs = [0];
    for (var d = 4; d <= span; d += 4) offs.push(-d, d);
    offs.forEach(function (off) {
      var A = Object.assign({}, A0, { cy: mid + off });
      var ok = function (D) { return day.every(function (gs) { return bestX(gs, D, A, phone) !== null; }); };
      var lo = 40, hi = Math.floor(Math.min(A.bot - A.top, 150)), D = null;
      if (ok(lo)) { D = lo; while (hi - lo > 1) { var md = (lo + hi) >> 1; if (ok(md)) { lo = md; D = md; } else hi = md; } if (ok(hi)) D = hi; }
      if (D !== null && (best.D === null || D > best.D)) best = { A: A, D: D };
    });
    if (phone && best.D) {
      /* phones: of the sizes that work all day, the one that keeps the circle's top on the time's
         top at the most hours (the larger on a tie) */
      var bestDrops = Infinity, pick = best.D;
      for (var D2 = best.D; D2 >= 40; D2 -= 2) {
        var drops = 0, all = true;
        for (var j = 0; j < day.length && all; j++) {
          var r = bestX(day[j], D2, best.A, phone);
          if (!r) all = false; else if (r.cy > best.A.top + D2 / 2 + 0.5) drops++;
        }
        if (all && drops < bestDrops) { bestDrops = drops; pick = D2; }
        if (bestDrops === 0) break;
      }
      best.D = pick;
    }
    return { A: best.A, D: best.D, phone: phone };
  }

  function draw() {
    var now = new Date(), H = hm(home, now), phone = isPhone();
    point(minHand, (H.m + H.s / 60) * Math.PI / 30, R - 7);
    point(homeHand, hourAng(H), R * 0.55);
    var items = zones.map(function (z, k) {
      var t = hm(z.tz, now); point(cityHands[k], hourAng(t), R * 0.55); return { name: z.name, h: t.h };
    });
    var dow = (document.querySelector('.clock-main .dow') || {}).textContent;
    /* the room is measured again every second: anything that moved it (a restored window, a font
       arriving late, the time box leaving or joining the footer) brings a fresh fit */
    var A1 = area(phone);
    var fkey = phone + '|' + Math.round(host.getBoundingClientRect().width) + '|' + dow + '|' +
      [A1.top, A1.bot, A1.colR, A1.cx, A1.cy].map(function (v) { return Math.round(v || 0); }).join(',');
    if (!fit || fit.key !== fkey) { fit = makeFit(now, phone); fit.key = fkey; lastKey = ''; }
    var groups = groupsAt(now, phone);
    var key = groups.map(function (g) { return g.names.join() + Math.round((g.a0 + g.a1) * 20); }).join('|');
    if (key === lastKey) return;      /* labels only move a little each minute */
    lastKey = key;

    /* the largest dial that suits this moment's names (at hours when they crowd less, it grows);
       never smaller than the size that suits the whole day */
    var D = null, res = null;
    for (var d = Math.floor(Math.min(fit.A.bot - fit.A.top, 150)); d >= Math.max(40, fit.D || 40); d -= 2) {
      var r0 = bestX(groups, d, fit.A, phone); if (r0) { D = d; res = r0; break; }
    }
    if (!res && fit.D) { D = fit.D; res = bestX(groups, D, fit.A, phone); }
    if (!res) for (D = Math.floor(fit.A.bot - fit.A.top); D >= 40 && !res; D -= 2) res = bestX(groups, D, fit.A, phone);
    if (!res) {   /* nothing fits: the smallest dial, its rightmost name (not the circle) on the column's right */
      D = 40; var pl = layout(groups, 40, true, phone);
      var gR0 = Math.max.apply(null, pl.map(function (q) { return q.r - 20; }).concat([20]));
      res = { x: fit.A.colR - gR0, placed: pl };
    }

    box.style.width = box.style.height = D + 'px';
    box.style.left = (res.x - D / 2) + 'px'; box.style.top = ((res.cy !== undefined ? res.cy : fit.A.cy) - D / 2) + 'px';
    pin.setAttribute('r', 1.75 * S / D);   /* the centre dot stays 3.5px across at any size */
    labs.forEach(function (n) { n.remove(); }); labs = [];
    res.placed.forEach(function (p) {
      var n = document.createElement('span'); n.className = 'lab'; fill(n, p.names, p.stacked);
      n.style.left = p.x + 'px'; n.style.top = p.y + 'px'; box.appendChild(n); labs.push(n);
    });
    box.setAttribute('aria-label', 'Seoul ' + H.h + ':' + ('0' + H.m).slice(-2) + '; ' +
      items.map(function (i) { return i.name + ' ' + i.h + ':' + ('0' + H.m).slice(-2); }).join(', '));
  }
  box.setAttribute('role', 'img');
  draw(); setInterval(draw, 1000);
  window.addEventListener('resize', function () { fit = null; sizes = {}; draw(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) { fit = null; sizes = {}; lastKey = ''; draw(); } });   /* back from a minimised window */
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { fit = null; sizes = {}; draw(); });
})();

/* Link address tooltip: while the pointer is over a link, its address follows the pointer. */
(function () {
  if (!window.matchMedia || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  var tip = document.createElement('div');
  tip.className = 'link-tip';
  tip.setAttribute('aria-hidden', 'true');
  document.body.appendChild(tip);
  var cur = null;

  function label(a) {
    var h = a.getAttribute('href') || '';
    if (a.hasAttribute('data-no-tip')) return '';
    if (a.hasAttribute('data-tip')) return a.getAttribute('data-tip');   /* a link within the site that still shows where it goes */
    if (!h || h.charAt(0) === '#' || /^javascript:/i.test(h)) return '';
    if (/^mailto:/i.test(h)) return h.replace(/^mailto:/i, '').split('?')[0];
    if (/^tel:/i.test(h)) return h.replace(/^tel:/i, '');
    if (a.protocol === 'file:') return '';   /* local preview: no long file paths */
    if (a.hostname === location.hostname || /(^|\.)(hpaik\.me|habinpaik\.github\.io)$/i.test(a.hostname)) return '';   /* within this site (the other tabs, its own files): no tip */
    var u = a.href.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
    try { u = decodeURI(u); } catch (e) {}
    return u;
  }
  /* the box starts at the pointer's tip (the arrow's point, the finger's end) and opens up and to the
     right; near the right edge it opens to the left, near the top downward */
  function place(e) {
    var w = tip.offsetWidth, h = tip.offsetHeight, x = e.clientX, y = e.clientY - h;
    if (x + w > window.innerWidth - 8) x = e.clientX - w;
    if (y < 8) y = e.clientY;
    tip.style.transform = 'translate(' + Math.round(x) + 'px,' + Math.round(y) + 'px)';
  }
  function hide() { cur = null; tip.classList.remove('on'); }

  document.addEventListener('mouseover', function (e) {
    var a = e.target.closest ? e.target.closest('a[href]') : null;
    if (a === cur) return;
    var t = a ? label(a) : '';
    if (!t) { hide(); return; }
    cur = a; tip.textContent = t;
    tip.classList.add('on'); place(e);
  });
  document.addEventListener('mousemove', function (e) { if (cur) place(e); }, { passive: true });
  document.addEventListener('mouseleave', hide);
  window.addEventListener('blur', hide);
})();

/* Card rails (Portfolio): the thin bar under each row shows how far along you are;
   the arrows move one card at a time. */
(function () {
  document.querySelectorAll('.card-rail').forEach(function (rail) {
    var track = rail.querySelector('.rail-track'), thumb = rail.querySelector('.rail-thumb'),
        prev = rail.querySelector('.rail-btn.prev'), next = rail.querySelector('.rail-btn.next');
    function step() { var c = track.querySelector('.card, .blur-card'); return c ? c.getBoundingClientRect().width + parseFloat(getComputedStyle(track).columnGap || 0) : 300; }
    /* blurred, fading edges where more of the row lies that way (as the desk's) */
    var edges = rail.classList.contains('blur-rail') ? ['l', 'r'].map(function (k) {
      var d = document.createElement('div'); d.className = 'desk-edge ' + k; d.setAttribute('aria-hidden', 'true');
      d.innerHTML = '<span></span><span></span><span></span>'; rail.appendChild(d); return d;
    }) : [];
    function edgesUpdate() {
      if (!edges.length) return;
      var x = track.scrollLeft, max = track.scrollWidth - track.clientWidth;
      edges[0].classList.toggle('on', x > 2); edges[1].classList.toggle('on', x < max - 2);
      edges.forEach(function (d) { d.style.top = track.offsetTop + 'px'; d.style.height = track.clientHeight + 'px'; d.style.bottom = 'auto'; });
    }
    var map = rail.querySelector('.rail-map'), drag = false;
    function drawMap() {   /* the whole row in miniature, a frame round the part in view (as the desk's) */
      if (!map || !map.offsetParent) return;
      var W = map.clientWidth, H = map.clientHeight - 1, k = W / track.scrollWidth;
      var E = parseFloat(getComputedStyle(track).paddingLeft) || 0, x0 = track.getBoundingClientRect().left - track.scrollLeft;
      var html = '<span class="floor"></span>';
      [].forEach.call(track.querySelectorAll('.card, .blur-card'), function (c) {
        var r = c.getBoundingClientRect();
        html += '<span class="mp" style="left:' + ((r.left - x0) * k).toFixed(1) + 'px;width:' + Math.max(1, r.width * k).toFixed(1) + 'px;top:3px"></span>';   /* from 3px under the frame's top to the bottom: exactly the arrow buttons' height */
      });
      html += '<span class="view" style="left:' + ((track.scrollLeft + E) * k).toFixed(1) + 'px;width:' + ((track.clientWidth - 2 * E) * k).toFixed(1) + 'px"></span>';
      map.innerHTML = html;
    }
    if (map) {
      var seek = function (e) {
        var r = map.getBoundingClientRect(), f = (e.clientX - r.left) / r.width;
        var E = parseFloat(getComputedStyle(track).paddingLeft) || 0, col = track.clientWidth - 2 * E;
        track.style.scrollBehavior = drag === 2 ? 'auto' : ''; track.style.scrollSnapType = drag === 2 ? 'none' : '';
        track.scrollLeft = f * track.scrollWidth - E - col / 2;
      };
      map.addEventListener('pointerdown', function (e) { drag = 1; map.setPointerCapture(e.pointerId); seek(e); });
      map.addEventListener('pointermove', function (e) { if (drag) { drag = 2; seek(e); } });
      map.addEventListener('pointerup', function () { drag = false; track.style.scrollBehavior = ''; track.style.scrollSnapType = ''; });
    }
    function update() {
      var max = track.scrollWidth - track.clientWidth;
      if (thumb) { var w = track.clientWidth / track.scrollWidth; thumb.style.width = (Math.min(1, w) * 100) + '%'; thumb.style.left = (max > 0 ? (track.scrollLeft / max) * (1 - w) * 100 : 0) + '%'; }
      if (prev) prev.disabled = track.scrollLeft <= 1;
      if (next) next.disabled = track.scrollLeft >= max - 1;
      track.classList.toggle('at-start', track.scrollLeft <= 1); track.classList.toggle('at-end', track.scrollLeft >= max - 1);
      drawMap(); edgesUpdate();
    }
    if (prev) prev.addEventListener('click', function () { track.scrollBy({ left: -step(), behavior: 'smooth' }); });
    if (next) next.addEventListener('click', function () { track.scrollBy({ left: step(), behavior: 'smooth' }); });
    track.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update); window.addEventListener('load', update);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(update);
    update();
  });
})();

/* lets :active (the press shade) show on iOS */
document.addEventListener('touchstart', function () {}, { passive: true });

/* Journalism: one story, several links (its photo, its headline box): hovering any of them answers on
   all -- the photo enlarges, the headline box's shade deepens */
(function () {
  var photos = [].slice.call(document.querySelectorAll('.feat-photo[href], .side-photo[href]'));
  var boxes = [].slice.call(document.querySelectorAll('.side-head[href], .tuck-story[href], .print-tab[href]'));
  if (!photos.length) return;
  function set(a, on) {
    var href = a.getAttribute('href');
    photos.forEach(function (p) { if (p.getAttribute('href') === href) p.classList.toggle('zoom', on); });
    boxes.forEach(function (b) { if (b !== a && b.getAttribute('href') === href) b.classList.toggle('deep', on); });
  }
  document.addEventListener('mouseover', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a) set(a, true); });
  document.addEventListener('mouseout', function (e) { var a = e.target.closest && e.target.closest('a[href]'); if (a && !a.contains(e.relatedTarget)) set(a, false); });
})();

/* every tab: the outline of its sections in the left sketch area (see .outline in the css) */
(function () {
  var main = document.querySelector('main.wrap'), heads = [].slice.call(document.querySelectorAll('main h2.section-title, .pre-foot h2.section-title'));   /* Explore More too */
  if (!main || heads.length < 2) return;
  var nav = document.createElement('nav'); nav.className = 'outline'; nav.setAttribute('aria-label', 'On this page');
  var ol = document.createElement('ol');
  var links = heads.map(function (h, i) {
    if (!h.id) h.id = 'sec-' + h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    var li = document.createElement('li'), a = document.createElement('a');
    a.href = '#' + h.id; a.textContent = h.textContent.trim().replace(/\s*\d{4}(\s*[–-]\s*(\d{4}|present))?$/, '');   /* the title, without a trailing year */
    a.addEventListener('click', function (e) {
      e.preventDefault(); h.scrollIntoView({ behavior: 'smooth', block: 'start' });
      pinned = i; place();   /* the bar goes to what was clicked at once, and stays while the page glides there */
      clearTimeout(pinT); pinT = setTimeout(function () { pinned = null; place(); }, 900);
    });
    li.appendChild(a); ol.appendChild(li); return a;
  });
  /* the outline rides on a rail laid in the page beside the text, from the first section's title to the
     end of the page's text, and sticks (css position: sticky) under the menu bar -- the browser moves it
     with the scroll itself, so it never trails or shakes */
  var rail = document.createElement('div'); rail.className = 'outline-rail';
  /* a heading over the list: On and the page's name -- the name a series, so in the serif and larger, as the series
     are everywhere */
  var olab = document.createElement('p'); olab.className = 'outline-label';
  var curA = document.querySelector('.site-head .nav a[aria-current="page"]'), pname = curA ? curA.textContent.trim() : 'Home';
  olab.appendChild(document.createTextNode('On ')); var pn = document.createElement('span'); pn.className = 'o-page'; pn.textContent = pname; olab.appendChild(pn);
  nav.appendChild(olab); nav.appendChild(ol);
  /* the series before and after this one, above and below: the names in the small serif, a fine chevron
     hung in the margin so the name starts on the label's line (Home has none before, Meet none after) */
  [['prev', 'M.5 5.5 5 1l4.5 4.5', 'Previous'], ['next', 'M.5.5 5 5 9.5.5', 'Next']].forEach(function (d) {
    var t = document.querySelector('.series .turn[rel="' + d[0] + '"][href]'); if (!t) return;
    var a = document.createElement('a'); a.className = 'o-turn o-' + d[0]; a.href = t.getAttribute('href');
    var nm = t.textContent.trim(); a.setAttribute('aria-label', d[2] + ': ' + nm);
    a.innerHTML = '<svg viewBox="0 0 10 6" aria-hidden="true"><path d="' + d[1] + '"/></svg>';
    a.appendChild(document.createTextNode(nm));
    if (d[0] === 'prev') nav.insertBefore(a, olab); else nav.appendChild(a);
  });
  rail.appendChild(nav); main.appendChild(rail);
  if (getComputedStyle(main).position === 'static') main.style.position = 'relative';
  var head = document.querySelector('.site-head'), cur = -1;
  var pinned = null, pinT = 0;
  function baseline(el) { var z = document.createElement('span'); z.style.cssText = 'display:inline-block;width:0;height:0'; el.appendChild(z); var y = z.getBoundingClientRect().top; z.remove(); return y; }
  function layoutRail() {
    var pad = parseFloat(getComputedStyle(main).paddingLeft) || 0, m = main.getBoundingClientRect();
    rail.style.left = (pad - 56 - nav.offsetWidth) + 'px';   /* --s7 left of the text column */
    var hh = head ? head.offsetHeight : 0;
    room(); lift();
    rail.style.top = '0px';
    /* always afloat: the rail runs from the page's top, so the outline sits in the screen's middle from
       the first moment, not only once the first title arrives */
  }
  /* fixed in the screen's vertical middle; once the footer comes up, it is pushed up ahead of it */
  var foot = document.querySelector('.site-foot'), hero = document.querySelector('.hero');
  /* where the screen is too narrow for the box beside the centred text (tablets), the page moves over to
     the right of it: the box on the left, the text on the right; wider again, the text returns to the middle */
  var words = 0, shift = 0, root = document.documentElement;
  function gapPx(v) {   /* a spacing variable (rem) in px */
    var d = document.documentElement, r = parseFloat(getComputedStyle(d).fontSize) || 16;
    return parseFloat(getComputedStyle(d).getPropertyValue(v)) * r || 0;
  }
  function textLeft() { return main.getBoundingClientRect().left + (parseFloat(getComputedStyle(main).paddingLeft) || 0); }
  function room() {
    var was = shift;
    if (nav.getClientRects().length) { var li = nav.querySelector('li'); if (li) words = nav.getBoundingClientRect().right - li.getBoundingClientRect().left; }
    if (words) words = Math.max(words, 10 * (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16));   /* one width for every page (the longest outline, Journalism's, fits in 10rem), so the outline comes and goes at the same screen width everywhere */
    root.style.removeProperty('--shift'); shift = 0;
    if (words) {
      var vw = document.documentElement.clientWidth, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      var need = Math.min(3 * rem, Math.max(1.25 * rem, 0.04 * vw)) + words + gapPx('--s5');   /* the gutter, the words, and a gap */
      /* the text always stays in the middle; where the margin beside it cannot hold the box, the box steps aside */
      root.classList.toggle('no-outline', textLeft() < need);
    }
    if (Math.abs(shift - was) > 0.5) setTimeout(function () { window.dispatchEvent(new Event('resize')); }, 0);   /* the rest of the page re-measures */
  }
  function lift() {
    var h = nav.offsetHeight, t = (window.innerHeight - h) / 2;
    if (hero) t = Math.max(t, hero.getBoundingClientRect().bottom + gapPx('--s6'));   /* below Home's photo, never over it */
    if (foot) t = Math.min(t, foot.getBoundingClientRect().top - gapPx('--s6') - h);
    nav.style.top = t + 'px';
  }
  function place() {
    lift();
    var hb = head ? head.getBoundingClientRect().bottom : 0, vh = window.innerHeight;
    /* the section being read: the last whose title has passed the screen's middle (a click on the
       outline brings a title to the top, above it); at the page's very end, the last section */
    var line = hb + 2, k = 0;   /* the reading line: the menu bar's foot, as on phones -- a section is being read once its title has gone under the bar */
    heads.forEach(function (h, i) { if (h.getBoundingClientRect().top <= line) k = i; });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2 && heads[heads.length - 1].getBoundingClientRect().top < vh) k = heads.length - 1;
    if (pinned !== null) k = pinned;
    if (k !== cur) {
      cur = k; links.forEach(function (a, i) { a.classList.toggle('cur', i === k); });
    }
    gauge(line);
  }
  /* how far down the page you are, as in the phones' menu: a 4px bar down the list's right edge, crimson as far as you
     have read -- through each section's own row as you read that section -- the lines' grey for the rest */
  var obar = document.createElement('span'); obar.className = 'o-bar'; obar.setAttribute('aria-hidden', 'true');
  obar.appendChild(document.createElement('i')); nav.appendChild(obar);
  function gauge(line) {
    if (!ol.offsetHeight) return;
    obar.style.top = ol.offsetTop + 'px'; obar.style.height = ol.offsetHeight + 'px';
    var list = ol.getBoundingClientRect(), y = 0, sy = window.scrollY, reach = document.documentElement.scrollHeight - window.innerHeight + line;
    var tops = heads.map(function (h) { return h.getBoundingClientRect().top + sy; }), at = sy + line;
    for (var k = 0; k < heads.length; k++) {
      if (at < tops[k]) break;
      var next = k + 1 < heads.length ? tops[k + 1] : reach, frac = Math.max(0, Math.min(1, (at - tops[k]) / Math.max(1, next - tops[k])));
      var row = links[k].parentNode.getBoundingClientRect(); y = row.top - list.top + frac * row.height;
    }
    if (window.innerHeight + sy >= document.documentElement.scrollHeight - 2) y = list.height;   /* the page's very end: all of it */
    obar.firstChild.style.height = Math.max(0, y) + 'px';
  }
  var raf = 0; function soon() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; place(); }); }
  window.addEventListener('scroll', function () { lift(); soon(); }, { passive: true });   /* at once, so it rides up with the footer */
  window.addEventListener('resize', function () { layoutRail(); soon(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { layoutRail(); place(); });
  if (window.ResizeObserver) { var ro = new ResizeObserver(function () { layoutRail(); }); ro.observe(main); ro.observe(nav); }   /* the outline grows when the time joins it */
  layoutRail(); place();
})();

/* night from the copyright on: it turns as the copyright line comes into view (see html.night in the css) */
(function () {
  var root = document.documentElement, on = false, t = 0;
  function check() {
    var mark = document.querySelector('.pre-foot .pf-then') || document.querySelector('.foot-copy') || document.querySelector('.site-foot'); if (!mark) return;   /* night as Explore More's last line comes into view */
    var ft = mark.getBoundingClientRect().bottom, vv = window.visualViewport;   /* the cell's foot: night once the whole cell is up */
    /* the screen's real height in page px: on phones it grows as the address bar slides away (clientHeight
       stays at the smaller size, so the switch came late), and a pinch zoom doesn't change it */
    var vh = vv ? vv.height * vv.scale : window.innerHeight;
    var want = on ? ft < vh + 20 : ft <= vh;   /* on once that line is wholly in view; off once its foot has gone below the screen again */
    if (want === on) return;
    on = want;
    /* the page switches at once underneath a veil of the old ground, which then fades away (.3s) --
       one opacity fade on the compositor: every word, line and shade appears at the same pace, smooth,
       and the page keeps scrolling */
    var veil = document.createElement('div'); veil.className = 'night-veil';
    veil.style.background = getComputedStyle(document.body).backgroundColor;
    /* only over the part that turns -- the page above Explore More's bar; below it is night already.
       It rides with the page (absolute), so its edge stays on the bar while the page scrolls */
    var bar = document.querySelector('.pre-foot') || document.querySelector('.site-foot');
    if (bar) veil.style.height = (bar.getBoundingClientRect().top + window.scrollY) + 'px';
    document.body.appendChild(veil);
    root.classList.add('night-switch');
    root.classList.toggle('night', on);
    requestAnimationFrame(function () { requestAnimationFrame(function () { veil.classList.add('go'); }); });
    clearTimeout(t); t = setTimeout(function () { root.classList.remove('night-switch'); }, 50);
    setTimeout(function () { veil.remove(); }, 450);
  }
  window.addEventListener('scroll', check, { passive: true }); window.addEventListener('resize', check);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', check);
  /* the first look waits for the page's own layout (fonts, and what scripts draw in): never a flash of night */
  if (document.readyState === 'complete') check(); else window.addEventListener('load', check);
  if ('ResizeObserver' in window) new ResizeObserver(function () { if (document.readyState === 'complete') check(); }).observe(document.body);
})();

/* menu shades: each item's distance from its own top up to the top edge of its row in the menu bar
   (the bar's top; on phones the menu row's top, just under the name row) */
(function () {
  var head = document.querySelector('.site-head'); if (!head) return;
  /* one row if the name and the menu fit; else the menu in the small sans; else two rows */
  function fit() {
    var bar = head.querySelector('.bar'), brand = head.querySelector('.brand'), nav = head.querySelector('.nav');
    if (!bar || !brand || !nav) return;
    head.classList.remove('name-stack', 'two-row');
    function over() {
      var cs = getComputedStyle(bar), room = bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      return brand.getBoundingClientRect().width + (parseFloat(cs.columnGap) || 0) + nav.getBoundingClientRect().width > room + 0.5;
    }
    bar.style.minHeight = ''; nav.style.transform = ''; brand.style.transform = ''; nav.style.removeProperty('--nav-gap');
    var h0 = bar.getBoundingClientRect().height, n0 = nav.getBoundingClientRect().top;   /* the bar as it is with the full name */
    if (over()) { head.classList.add('name-stack');
      /* the smaller name must not make the bar shorter or move the menu: keep the bar's height, and
         nudge the menu back to where it stood */
      bar.style.minHeight = h0 + 'px';
      if (over()) { head.classList.remove('name-stack'); head.classList.add('two-row'); bar.style.minHeight = ''; }   /* two rows have room again: the usual letters */
      else {
        /* the menu's items get back as much of their usual gap as the room allows (not just 10px),
           keeping at least the bar's least gap between name and menu */
        var cs = getComputedStyle(bar), room = bar.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
        var n = nav.querySelectorAll('a').length, g0 = parseFloat(getComputedStyle(nav).columnGap) || 10;
        var slack = room - brand.getBoundingClientRect().width - nav.getBoundingClientRect().width - 2 * (parseFloat(cs.columnGap) || 0);
        var full = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--s4')) * 16 || 20;
        if (n > 1 && slack > 0) nav.style.setProperty('--nav-gap', Math.min(full, g0 + slack / (n - 1)).toFixed(1) + 'px');
      }
      if (!head.classList.contains('two-row')) {   /* both, so the small name still sits on the menu's baseline */
        var dn = n0 - nav.getBoundingClientRect().top;
        if (Math.abs(dn) > 0.2) nav.style.transform = brand.style.transform = 'translateY(' + dn + 'px)';
      }
    }
  }
  function set() {
    fit();
    var ht = head.getBoundingClientRect().top, brand = head.querySelector('.brand'), nav = head.querySelector('.nav');
    var two = brand && nav && nav.getBoundingClientRect().top >= brand.getBoundingClientRect().bottom - 1;   /* stacked rows */
    head.querySelectorAll('.nav a, .wordmark').forEach(function (a) {
      var top = ht;
      if (two && nav.contains(a)) top = brand.getBoundingClientRect().bottom;
      a.style.setProperty('--up', (a.getBoundingClientRect().top - top) + 'px');
    });
  }
  set(); window.addEventListener('resize', set);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
})();

/* the menu bar's height -> --head-h on every page: a section's title, jumped to, stops with its line exactly under
   the bar's own line (css scroll-margin-top) */
(function () {
  var head = document.querySelector('.site-head'); if (!head) return;
  function set() { document.documentElement.style.setProperty('--head-h', head.getBoundingClientRect().height + 'px'); }
  set(); window.addEventListener('resize', set);
  if (window.ResizeObserver) new ResizeObserver(set).observe(head);
})();

/* the line and shade under the menu bar: only once the page's first words have begun to pass under
   it -- not while the bar merely rests on the page's top or on the empty room above those words */
(function () {
  var head = document.querySelector('.site-head'); if (!head) return;
  var first = document.querySelector('.lead p, .jc-dek, main p, main h2');
  var rng = document.createRange();
  function on() {
    if (!first) { head.classList.toggle('scrolled', window.scrollY > 1); return; }
    rng.selectNodeContents(first); var r = rng.getClientRects()[0] || first.getBoundingClientRect();
    var hb = head.getBoundingClientRect().bottom;
    head.classList.toggle('scrolled', r.top < hb);
    head.classList.toggle('on-line', titles.some(function (t) { var y = t.getBoundingClientRect().top; return y > hb - 6 && y < hb + 2; }));
  }
  var titles = [].slice.call(document.querySelectorAll('main h2.section-title, .pre-foot h2.section-title'));
  on(); window.addEventListener('scroll', on, { passive: true });
})();

/* after a card-news rail, its scroll bar stands in for the next section's line: the next title (or
   Explore More's) is pulled up so that its line's place is the bar's top -- the usual line -> title
   distance, instead of a whole extra section gap */
(function () {
  return;   /* the card news no longer end on a scroll bar: the next title keeps its own line */
  var rails = [].slice.call(document.querySelectorAll('main > section > .card-rail.blur-rail:last-child'));
  if (!rails.length) return;
  function set() {
    rails.forEach(function (r) {
      var sec = r.parentNode, next = sec.nextElementSibling;
      var h = next && next.querySelector(':scope > h2.section-title');
      if (!h && sec === document.querySelector('main > section:last-of-type')) h = document.querySelector('.pre-foot h2.section-title');
      var bar = r.querySelector('.rail-bar');
      if (!h || !bar || !bar.offsetParent) return;
      h.style.marginTop = '';
      // the dark Explore More must not cover the bar and its arrows: it starts right under them
      var edge = h.closest('.pre-foot') ? r.querySelector('.rail-foot').getBoundingClientRect().bottom : bar.getBoundingClientRect().top;
      var d = h.getBoundingClientRect().top - edge;
      var m0 = parseFloat(getComputedStyle(h).marginTop) || 0;
      h.style.marginTop = (m0 - d) + 'px';
    });
  }
  set(); window.addEventListener('resize', set); window.addEventListener('load', set);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
})();

/* the footer's last ink (on wide screens the dial's city names hang below the footer's box) keeps the
   whole section gap under it: the overhang is added to the room below */
(function () {
  var fm = document.querySelector('.foot-main'), wrap = document.querySelector('.site-foot .wrap');
  if (!fm || !wrap) return;
  function set() {
    var low = fm.getBoundingClientRect().bottom;
    [].forEach.call(fm.querySelectorAll('.aclock .lab, .aclock'), function (e) { if (e.getClientRects().length) low = Math.max(low, e.getBoundingClientRect().bottom); });
    wrap.style.setProperty('--foot-over', Math.max(0, low - fm.getBoundingClientRect().bottom) + 'px');
  }
  set(); window.addEventListener('resize', set); window.addEventListener('load', set);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
  setTimeout(set, 1500);
})();

/* clean addresses: /research, not /research.html (and / for the home page) -- an old link still
   works, and the address bar is tidied without reloading */
(function () {
  var p = location.pathname, q = p.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  if (q !== p && history.replaceState) history.replaceState(history.state, '', q + location.search + location.hash);
})();

/* the last update, the footer's last line, under the address: when this page was last published -- the server's
   Last-Modified for it, in Seoul time */
(function () {
  var el = document.querySelector('.site-foot .foot-contact .updated'); if (!el || !window.fetch) return;
  fetch(location.pathname, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
    var lm = r.headers.get('last-modified'); if (!lm) return;
    var d = new Date(lm); if (isNaN(d)) return;
    var f = function (o) { return new Intl.DateTimeFormat('en-US', Object.assign({ timeZone: 'Asia/Seoul' }, o)).format(d); };
    el.textContent = 'Updated ' + f({ month: 'short', day: 'numeric', year: 'numeric' }) + ', ' + f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    el.title = 'Seoul time';
  }).catch(function () {});
})();

/* Explore More: mark the cells that stand taller than wide (their photos crop differently) */
(function () {
  var lis = document.querySelectorAll('.pre-foot li'); if (!lis.length) return;
  function set() { [].forEach.call(lis, function (li) { li.classList.toggle('tall', li.offsetHeight > li.offsetWidth); }); }
  set(); window.addEventListener('resize', set); window.addEventListener('load', set);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
})();

/* Explore More: the current cell runs past the others by its label, "You are here",
   and 10px on either side of it */
(function () {
  var li = document.querySelector('.pre-foot li:has(a[aria-current="page"])'); if (!li) return;
  function set() {
    var cs = getComputedStyle(li, '::after'), c = document.createElement('canvas').getContext('2d');
    c.font = cs.fontSize + ' ' + cs.fontFamily;
    var w = c.measureText('You are here').width;
    li.closest('.pre-foot').style.setProperty('--yah', (w + 20).toFixed(2) + 'px');
  }
  set(); window.addEventListener('resize', set);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
})();

/* while text is selected, the links drop their own marks (box line, highlighter), so the selection's
   crimson runs through them unbroken */
(function () {
  var root = document.documentElement;
  document.addEventListener('selectionchange', function () {
    var s = window.getSelection && window.getSelection();
    root.classList.toggle('selecting', !!(s && !s.isCollapsed && String(s).length));
  });
})();

/* Frosted bands without a live filter: under each headline laid on a photo, a copy of the photo, blurred
   once when it loads (an ordinary filter, kept with the page), instead of blurring what lies behind on
   every frame. The fade and the darkening stay as they were. */
(function () {
  var hosts = document.querySelectorAll('.feat-photo, figure.ph.overlay, .overlay-card, .blur-card, .card, .side-photo');
  if (!hosts.length) return;
  var ro = window.ResizeObserver ? new ResizeObserver(function (es) { es.forEach(function (e) { var f = e.target.__frost; if (f) f.style.setProperty('--band', e.target.offsetHeight + 'px'); }); }) : null;
  Array.prototype.forEach.call(hosts, function (host) {
    var img = host.querySelector('img'); if (!img) return;
    var side = host.classList.contains('side-photo');
    var f = document.createElement('span'); f.className = side ? 'frost side' : 'frost'; f.setAttribute('aria-hidden', 'true');
    var c = document.createElement('img'); c.alt = ''; c.decoding = 'async'; c.loading = img.loading || 'lazy';
    if (img.referrerPolicy) c.referrerPolicy = img.referrerPolicy;
    var own = getComputedStyle(img).filter;
    c.style.filter = 'blur(' + (side ? 2 : 14) + 'px)' + (own && own !== 'none' ? ' ' + own : '');
    c.src = img.getAttribute('src');
    f.appendChild(c); img.parentNode.insertBefore(f, img.nextSibling);
    var band = side ? null : host.querySelector('.cap, figcaption, .card-txt');
    if (band) { band.__frost = f; f.style.setProperty('--band', band.offsetHeight + 'px'); if (ro) ro.observe(band); }
  });
  document.documentElement.classList.add('frost-on');
})();

/* the menu's uprights on whole device pixels: a 1px line half-way between two words would otherwise
   fall across two pixels and look thicker and greyer than the site's other lines */
(function () {
  function snap() {
    var d = window.devicePixelRatio || 1;
    [].forEach.call(document.querySelectorAll('.nav a + a'), function (a) {
      var p = a.previousElementSibling, r = a.getBoundingClientRect().left, bw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--bw')) || 1, x = (p.getBoundingClientRect().right + r) / 2 - bw / 2;
      a.style.setProperty('--sx', (Math.round(x * d) / d - r) + 'px');
    });
  }
  snap(); window.addEventListener('resize', snap); window.addEventListener('load', snap);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(snap);
})();

/* phones: the menu bar. Its middle says where you are as a path -- the page and the section being read, or above
   the first section the page alone after a menu icon -- and opens the four pages, with this page's own sections under it;
   Esc, a press anywhere else, and leaving it with Tab close it. Its arrows go a section back or on */
(function () {
  var box = document.querySelector('.series'), btn = document.querySelector('.menu-btn'), menu = document.getElementById('menu'); if (!box || !btn || !menu) return;
  /* the sections, from the page's own titles (without a trailing year) */
  var heads = [].slice.call(document.querySelectorAll('main h2.section-title')), here = menu.querySelector('li:has(a[aria-current="page"])'), links = [];
  var names = heads.map(function (h) {
    if (!h.id) h.id = 'sec-' + h.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return h.textContent.trim().replace(/\s*\d{4}(\s*[–-]\s*(\d{4}|present))?$/, '');
  });
  if (here && heads.length) {
    var li = document.createElement('li'), ol = document.createElement('ol'); li.className = 'secs'; ol.setAttribute('aria-label', 'Sections');
    links = heads.map(function (h, i) {
      var it = document.createElement('li'), a = document.createElement('a');
      a.href = '#' + h.id; a.textContent = names[i];
      a.addEventListener('click', function (e) { e.preventDefault(); set(false); go(i); });
      it.appendChild(a); ol.appendChild(it); return a;
    });
    li.appendChild(ol); here.after(li);
    /* how far down the page you are: the crimson of "You are here" runs on down the right side of the sections, as
       far as you have read -- through each section's own row as you go through that section */
    var gaugeEl = document.createElement('span'); gaugeEl.className = 'secs-bar'; gaugeEl.setAttribute('aria-hidden', 'true');
    gaugeEl.appendChild(document.createElement('i')); li.appendChild(gaugeEl);
  }
  var say = btn.querySelector('.m-open'), atEl = say.querySelector('.at'), up = say.querySelector('.up'), page = atEl.textContent, name = up ? up.textContent : '', now = -1;
  if (!up) { up = document.createElement('span'); up.className = 'up'; say.insertBefore(up, atEl); }   /* Home: its photo already says the name */
     /* now: the section being read, -1 above the first */
  /* after a jump the bar holds to its section until the reader scrolls: a short last section may never reach the top */
  var held = false, gliding = false, rest = 0;
  function settle(ms) { clearTimeout(rest); rest = setTimeout(function () { gliding = false; last = at(); }, ms); }
  function go(k) {
    now = k; held = gliding = true; settle(600); mark(); move();
    if (k < 0) window.scrollTo({ top: 0, behavior: 'smooth' }); else heads[k].scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  /* the arrows: the series before and after, always (plain links). Above the first section, where the bar says only
     the page's name, each arrow carries the name of the series it leads to */
  var tls = [].slice.call(box.querySelectorAll('.turn .tl'));
  function fit() { say.classList.remove('tight'); say.classList.toggle('tight', atEl.scrollWidth > atEl.clientWidth + 1); level(); }
  /* the capitals of the word that says where you are, on the bar's middle line, measured on this device with its
     own font: where the baseline falls and how tall the capitals are; the separator's middle on the line too */
  var closeEl = btn.querySelector('.m-close');
  var runs = [];   /* the turning title's animations under way */
  function capOf(el) { var cs = getComputedStyle(el), c = document.createElement('canvas').getContext('2d'); c.font = cs.fontWeight + ' ' + parseFloat(cs.fontSize) * 10 + 'px ' + cs.fontFamily; return c.measureText('H').actualBoundingBoxAscent / 10; }   /* at ten times the size: the canvas rounds to whole pixels */
  function baseOf(el) { var s = document.createElement('span'); s.style.cssText = 'display:inline-block;width:0;height:0'; el.insertBefore(s, el.firstChild); var y = s.getBoundingClientRect().top; s.remove(); return y; }
  var later = 0;
  /* the arrows' names, their capitals on the line too. Measured at once, the moment they appear -- they never move
     with the title, so there is nothing to wait for -- and left as they were while hidden, so they come back already
     in place rather than 1px off until the title has come to rest */
  function levelTl(mid) {
    if (mid == null) { var bar = box.querySelector('.turns').getBoundingClientRect(); if (!bar.height) return; mid = bar.top + bar.height / 2; }
    tls.forEach(function (l) {
      if (!l.offsetWidth) return;
      l.style.setProperty('--tl-shift', '0px');
      l.style.setProperty('--tl-shift', Math.round(mid + capOf(l) / 2 - Math.round(baseOf(l))) + 'px');
    });
  }
  function level() {
    /* never while the title turns: the word is then up to 30px off its place, and that would be taken for its place.
       (A phone's address bar sliding away fires resize at just that moment.) Once it has come to rest, then */
    clearTimeout(later);
    if (runs.some(function (r) { return r.playState === 'running'; })) { later = setTimeout(level, 120); return; }
    /* and from nothing each time, so that no error is ever carried on into the next */
    say.style.setProperty('--cap-shift', '0px'); say.style.setProperty('--sep-v', '0px'); if (closeEl) closeEl.style.setProperty('--close-shift', '0px');
    var bar = box.querySelector('.turns').getBoundingClientRect(); if (!bar.height || !atEl.offsetWidth) return;
    var mid = bar.top + bar.height / 2;
    var b0 = Math.round(baseOf(atEl)), shift = Math.round(mid + capOf(atEl) / 2 - b0);   /* glyphs are drawn on whole pixels: the nearest */
    say.style.setProperty('--cap-shift', shift.toFixed(2) + 'px');
    if (up.offsetWidth) say.style.setProperty('--sep-v', Math.round(Math.round(baseOf(up)) - mid - 4) + 'px');   /* raise the mark's 8px box so its middle sits on the line */
    levelTl(mid);
    if (closeEl && closeEl.offsetWidth && closeEl.textContent.trim()) closeEl.style.setProperty('--close-shift', Math.round(mid + capOf(closeEl) / 2 - Math.round(baseOf(closeEl))) + 'px');   /* laid out even while hidden */
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(level);
  window.addEventListener('resize', level);   /* both names, or where there is no room the last alone */
  /* the title changes as a counter turns: reading on, the old one leaves upward and the new one rises from below;
     back up the page, the other way round. Between two sections only the section turns -- the page's name before
     it stays, and glides to its new place */
  var was = -1, ghost = null, calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
  function roll(change, dir) {
    runs.forEach(function (r) { r.cancel(); }); runs = []; if (ghost) { ghost.remove(); ghost = null; }
    if (!say.animate || (calm && calm.matches) || !menu.hidden || !btn.offsetWidth) { change(); return; }
    var old = say.cloneNode(true), before = up.textContent, beforeAt = atEl.textContent,
        r0 = (before ? up : atEl).getBoundingClientRect();   /* where the page's name stood */
    change();
    var room = up.offsetWidth && !say.classList.contains('tight') && !old.classList.contains('tight');
    var keep = room && before && before === up.textContent;              /* section to section: the page's name stays */
    var lift = room && !before && beforeAt === up.textContent;           /* from the page alone into its first section */
    var drop = !before ? false : (!up.textContent && atEl.textContent === before && !old.classList.contains('tight'));   /* and back */
    old.classList.add('ghost'); old.setAttribute('aria-hidden', 'true'); btn.appendChild(old); ghost = old;
    var t = { duration: 320, easing: 'cubic-bezier(.3, .7, .2, 1)' }, far = 30 * dir;
    function run(el, a, b, o) { var r = el.animate([a, b], o ? Object.assign({}, t, o) : t); runs.push(r); return r; }
    function gone() { old.remove(); if (ghost === old) ghost = null; }
    var ink = getComputedStyle(atEl).color, stone = getComputedStyle(up).color;
    if (lift || drop) {
      /* the page's name is the same word before and after: it glides between the middle (alone, behind the menu
         icon) and the path's start, greying or darkening on the way; the icon goes or comes with it, and only
         the section turns, rising in from below as you read on, leaving downward as you go back */
      var word = lift ? up : atEl, r1 = word.getBoundingClientRect(), dx = r0.left - r1.left, dy = r0.top - r1.top;
      var from = 'translate(' + dx + 'px, ' + dy + 'px)', to = 'translate(' + -dx + 'px, ' + -dy + 'px)';
      run(word, { transform: from, color: lift ? ink : stone }, { transform: 'none', color: lift ? stone : ink });
      if (lift) {
        old.querySelector('.at').style.visibility = 'hidden';                     /* the old one keeps only its icon */
        run(old, { transform: 'none', opacity: 1 }, { transform: to, opacity: 0 }, { fill: 'forwards' }).onfinish = gone;
        run(up, { opacity: 0 }, { opacity: 1 }, { pseudoElement: '::after', delay: 120, duration: 200, fill: 'backwards' });   /* the separator comes in as the name settles */
        run(atEl, { transform: 'translateY(' + far + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 });
      } else {
        var oup = old.querySelector('.up'); oup.style.webkitTextFillColor = 'transparent';   /* the old one keeps its section and separator */
        run(oup, { opacity: 1 }, { opacity: 0 }, { pseudoElement: '::after', duration: 120, fill: 'forwards' });   /* the separator goes first */
        run(old.querySelector('.at'), { transform: 'none', opacity: 1 }, { transform: 'translateY(' + -far + 'px)', opacity: 0 }, { fill: 'forwards' }).onfinish = gone;
        var ico = say.querySelector('.m-ico'); if (ico) run(ico, { transform: from, opacity: 0 }, { transform: 'none', opacity: 1 });
      }
      return;
    }
    if (keep) old.querySelector('.up').style.visibility = 'hidden';
    run(keep ? old.querySelector('.at') : old, { transform: 'none', opacity: 1 }, { transform: 'translateY(' + -far + 'px)', opacity: 0 }, { fill: 'forwards' }).onfinish = gone;   /* held gone until it is removed */
    run(keep ? atEl : say, { transform: 'translateY(' + far + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 });
    if (keep) run(up, { transform: 'translateX(' + (r0.left - up.getBoundingClientRect().left) + 'px)' }, { transform: 'none' });
  }
  function gauge() {
    var g = box.querySelector('.secs-bar'); if (!g || menu.hidden || !heads.length) return;
    var list = g.parentNode.getBoundingClientRect(), line = window.scrollY + document.querySelector('.site-head').getBoundingClientRect().bottom + 2, y = 0;   /* the reading line: the bar's foot, as for the sections -- jumped to a section, the crimson stands at the top of its row */
    var tops = heads.map(function (h) { return h.getBoundingClientRect().top + window.scrollY; });
    var mainEl = document.querySelector('main'), end = Math.min(mainEl ? mainEl.getBoundingClientRect().bottom + window.scrollY : Infinity, document.documentElement.scrollHeight - window.innerHeight + document.querySelector('.site-head').getBoundingClientRect().bottom + 2);
    for (var k = 0; k < heads.length; k++) {
      if (line < tops[k]) break;
      var next = k + 1 < heads.length ? tops[k + 1] : end, frac = Math.max(0, Math.min(1, (line - tops[k]) / Math.max(1, next - tops[k])));
      var row = links[k].parentNode.getBoundingClientRect(); y = row.top - list.top + frac * row.height;
    }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) y = list.height;   /* the page's very end: all of it */
    g.firstChild.style.height = Math.max(0, list.top + y - g.getBoundingClientRect().top) + 'px';
  }
  function mark() {   /* the last section whose title has passed the screen's middle; at the page's very end, the last one */
    if (!held) {
      var hb = document.querySelector('.site-head').getBoundingClientRect().bottom + 2;   /* the reading line: the bar's foot -- a section is where you are once its title has gone under the bar */
      now = -1; heads.forEach(function (h, i) { if (h.getBoundingClientRect().top <= hb) now = i; });
      if (at() > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) now = heads.length - 1;
    }
    links.forEach(function (a, i) { if (i === now) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); });
    gauge();
    var t = now < 0 ? page : names[now], u0 = now < 0 ? '' : page;   /* above the first section the page alone, behind the menu icon; below it the page > the section */
    if (atEl.textContent !== t || up.textContent !== u0) roll(function () { atEl.textContent = t; up.textContent = u0; atEl.classList.toggle('sec', now >= 0); fit(); }, now < was ? -1 : 1);
    was = now;
    btn.setAttribute('aria-label', menu.hidden ? t + ', contents' : 'Close');
    var top = now < 0; if (box.classList.contains('top') !== top) { box.classList.toggle('top', top); levelTl(); }
  }
  /* wide screens: the menu bar by the way you scroll -- reading on (down) it is the path, as on phones; going back (up)
     it is the masthead, the name and the pages, and at the very top always the masthead. The masthead leaves upward
     as the path rises in, and back the other way; a few pixels of jitter change nothing */
  var headEl = document.querySelector('.site-head'), wideQ = window.matchMedia('(min-width: 40.01rem)'), swapRuns = [], swapT = 0;
  var lastY = window.scrollY, acc = 0, homeFirst = document.body.classList.contains('home') ? heads[0] : null;
  function byWay() {
    var y = window.scrollY, dy = y - lastY; lastY = y;
    if (y <= 0) { acc = 0; swapHead(false); return; }
    if (homeFirst && homeFirst.getBoundingClientRect().top > headEl.getBoundingClientRect().bottom + 2) { acc = 0; swapHead(false); return; }   /* Home: the masthead until Education begins -- its title gone under the bar */
    if (!menu.hidden || !dy) return;                       /* the open contents stay with the path */
    acc = (dy > 0) === (acc > 0) ? acc + dy : dy;          /* how far in one way, without turning */
    if (acc > 8) swapHead(true); else if (acc < -8) swapHead(false);
  }
  window.addEventListener('scroll', byWay, { passive: true });
  function swapHead(on) {
    if (!headEl || headEl.classList.contains('pathed') === on) return;
    swapRuns.forEach(function (r) { r.cancel(); }); swapRuns = []; clearTimeout(swapT);
    headEl.classList.toggle('pathed', on);
    if (!wideQ.matches || !headEl.animate || (calm && calm.matches) || window.scrollY < 1) { headEl.classList.remove('swapping'); if (on) level(); return; }
    headEl.classList.add('swapping'); if (on) level();
    var t = { duration: 320, easing: 'cubic-bezier(.3, .7, .2, 1)', fill: 'both' }, far = 30;
    var outs = on ? [headEl.querySelector('.brand'), headEl.querySelector('.nav')] : [box], ins = on ? [box] : [headEl.querySelector('.brand'), headEl.querySelector('.nav')];
    var d = on ? 1 : -1;
    outs.forEach(function (el) { if (el) swapRuns.push(el.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(' + (-far * d) + 'px)', opacity: 0 }], t)); });
    ins.forEach(function (el) { if (el) swapRuns.push(el.animate([{ transform: 'translateY(' + (far * d) + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], t)); });
    swapT = setTimeout(function () { headEl.classList.remove('swapping'); swapRuns.forEach(function (r) { r.cancel(); }); swapRuns = []; }, 340);
  }
  function set(open) {
    if (open) menu.style.setProperty('--room', (window.innerHeight - box.getBoundingClientRect().bottom - 8) + 'px');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false'); menu.hidden = !open; mark();
  }
  btn.addEventListener('click', function () { set(menu.hidden); });
  document.addEventListener('pointerdown', function (e) { if (!menu.hidden && !box.contains(e.target)) set(false); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !menu.hidden) { set(false); btn.focus(); } });
  box.addEventListener('focusout', function (e) { if (e.relatedTarget && !box.contains(e.relatedTarget)) set(false); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) set(false); });   /* back to this page: closed */
  var last = 0;
  function at() { return Math.max(0, Math.min(window.scrollY, document.documentElement.scrollHeight - window.innerHeight)); }   /* not the bounce past either end */
  function move() {
    var y = at(), d = y - last;
    if (gliding) last = y; else if (Math.abs(d) >= 8) { held = false; last = y; }
    mark();
  }
  last = at(); move(); level();
  window.addEventListener('scroll', function () { if (gliding) settle(150); move(); }, { passive: true });
  document.addEventListener('pointerdown', function (e) { if (gliding && !box.contains(e.target)) { gliding = false; last = at(); } });   /* a finger on the page takes over */
  window.addEventListener('resize', function () { fit(); move(); }); window.addEventListener('load', move);
  fit(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})();

/* Explore More: the small photo of the series after next is the card's copy at half size -- half its column's
   width and half its height, measured (the column, not the card, which widens under the pointer) */
(function () {
  var pf = document.querySelector('.pre-foot'), ul = pf && pf.querySelector('.pf-row ul'), li = ul && ul.querySelector('li');
  if (!li || !pf.querySelector('.pf-thumb')) return;
  function set() {
    var w = parseFloat(getComputedStyle(ul).gridTemplateColumns) || li.offsetWidth;
    pf.style.setProperty('--pf-card-w', w + 'px');
    pf.style.setProperty('--pf-card-h', li.getBoundingClientRect().height + 'px');
  }
  set();
  if (window.ResizeObserver) new ResizeObserver(set).observe(ul); else window.addEventListener('resize', set);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(set);
})();

