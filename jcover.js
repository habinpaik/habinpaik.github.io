/* Portfolio cover: a ring of photos -> one pair folded into a two-way picture (an agamograph).
   The 12 photos turn in a ring on the page's own ground, slow down and stop with this visit's pair
   in front; the pair steps out, and the two pictures become one zigzag-folded board: every fold has
   a face turned left (the first photo, cut into strips) and a face turned right (the second photo).
   Pull the pointer right and the board turns to face right -- the left-turned faces come round to
   you and the first photo shows whole; pull left for the second. Touch: drag sideways.
   Click (or tap) the board: the ring turns again and brings another pair.
   Photos: images/journalism/grid/<name>.webp (small, the ring) and <full>/<name>.webp (the board). */
(function () {
  var stage = document.querySelector('.j-cover');
  if (!stage) return;
  var JC = window.JC || {};
  var DIR = 'images/journalism/';
  var GROUPS = JC.groups || [['morning', 'night'], ['one', 'embracing'], ['inside', 'outside'],
                ['sunny', 'rain'], ['summer', 'winter'], ['black', 'color']];
  var FULL = JC.full || DIR;
  var NAMES = [].concat.apply([], GROUPS);          /* ring order: each pair side by side */
  var STEP = 360 / NAMES.length;
  var THETA = 45;                                     /* fold: each face 45 deg off the board's plane */
  var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var pair = JC.pair || GROUPS[Math.floor(Math.random() * GROUPS.length)];

  function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function easeOut(k) { return 1 - Math.pow(1 - k, 3); }
  function easeIO(k) { return (1 - Math.cos(Math.PI * k)) / 2; }

  /* ---------- the ring ---------- */
  var ring = document.createElement('div'); ring.className = 'jc-ring';
  var cards = NAMES.map(function (n) {
    var c = document.createElement('div'); c.className = 'jc-card';
    var im = document.createElement('img'); im.src = DIR + 'grid/' + n + '.webp'; im.alt = ''; im.draggable = false;
    c.appendChild(im); ring.appendChild(c); return c;
  });
  stage.appendChild(ring);

  /* ---------- the board ---------- */
  var board = document.createElement('div'); board.className = 'jc-board';
  stage.appendChild(board);
  var labels = document.createElement('div'); labels.className = 'jc-labels';
  var labA = document.createElement('span'), labB = document.createElement('span');
  labels.appendChild(labA); labels.appendChild(labB); stage.appendChild(labels);

  var faces = [], N = 0, F = 0, BW = 0, BH = 0, ratios = {}, RES = 0;
  var PERSP = 1700, MAX = THETA - 3;   /* the stage's perspective; the furthest the board turns (just short of edge-on) */
  /* the size of everything, from the stage */
  var W = 0, H = 0, CW = 0, R = 0, LIFTZ = 0;
  /* the opener ("All is uncertain...") sits over the top of the stage, where it would be without
     the photos; the ring and the board take the room under it */
  var dek = document.querySelector('main > p.dek');
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight;
    var portrait = H > W * 1.1;
    RES = 0;
    if (dek) {
      var pad = parseFloat(getComputedStyle(document.querySelector('main')).paddingTop) || 0;
      RES = pad + dek.offsetHeight + (portrait ? 16 : 28);
    }
    stage.style.setProperty('--res', RES + 'px');
    H = H - RES;
    var Hs0 = H + RES;   /* the whole stage: the board is centred in it, so it must clear the opener above and its names below */
    BW = Math.min(W * (portrait ? 0.94 : 0.8), (H - 96) * 4 / 3, (Hs0 - 112) * 4 / 3, 960);   /* the folded board, 4:3 -- large: let down under the opener where it must be */
    if (W >= 1200) BW = Math.min(BW, W - 526);   /* the corner's buttons stand in the left margin there (48px + 191px wide): the board and its names keep 24px clear of them */
    BH = BW * 3 / 4;
    N = BW >= 560 ? 20 : BW >= 380 ? 14 : 10;                          /* folds */
    F = BW / (N * 2 * Math.cos(THETA * Math.PI / 180));                   /* one face's width */
    CW = Math.min(W * (portrait ? 0.36 : 0.19), 240, H * 0.3 * 4 / 3);   /* a card in the ring */
    R = CW / (2 * Math.tan(Math.PI / NAMES.length)) * 1.18;
    stage.style.setProperty('--cw', CW + 'px');
    LIFTZ = Math.max(0, PERSP * (1 - CW / BW));   /* how far a card comes forward to look as wide as the board */
    stage.style.setProperty('--bh', BH + 'px'); stage.style.setProperty('--bw', BW + 'px');
    /* the board in the middle of the screen under the menu bar, as if the opener weren't there (the
       opener stays at the top); only if they would touch is the board let down, never past its names */
    var Hs = stage.clientHeight, c = Hs / 2;
    c = Math.max(c, RES + BH / 2); c = Math.min(c, Hs - BH / 2 - 56);
    stage.style.setProperty('--bcy', c + 'px');
  }

  /* Each face shows its strip of the photo, the photo cropped to fill the faces' full run, centred.
     The strips are not equal slices: seen from the far end of its turn (the board at +-MAX), the board's
     far side is further from you and shrinks in perspective, so a photo cut evenly would look squeezed
     toward that side. Each face gets the share of the photo that its width takes on screen at that
     angle -- the far faces show less of the picture, stretched -- so from there it reads as the photo.
     (Exact at the end of the turn; in between, the stripes of the two photos mix anyway.) */
  function screenX(x, z, phi) {   /* a point of the board (x, z), the board turned by phi: its place on screen */
    var c = Math.cos(phi), sn = Math.sin(phi), X = x * c + z * sn, Z = -x * sn + z * c;
    return X * PERSP / (PERSP - Z);
  }
  function shares(k) {   /* k 0: the left-turned faces at +MAX; 1: the right-turned ones at -MAX */
    var t = THETA * Math.PI / 180, p = 2 * F * Math.cos(t), d = F * Math.sin(t), w = N * p;
    var phi = (k ? -MAX : MAX) * Math.PI / 180, ed = [];
    for (var i = 0; i < N; i++) {
      var x = i * p - w / 2;
      if (!k) ed.push([screenX(x, -d / 2, phi), screenX(x + F * Math.cos(t), d / 2, phi)]);
      else ed.push([screenX(x + p / 2, d / 2, phi), screenX(x + p / 2 + F * Math.cos(t), -d / 2, phi)]);
    }
    var a = ed[0][0], b = ed[N - 1][1];
    return ed.map(function (e) { return [(e[0] - a) / (b - a), (e[1] - a) / (b - a)]; });
  }
  var SH = [[], []], UN = [];   /* each face's share of its photo: SH as seen from the end of the turn; UN even slices */
  /* the photo cropped to fill the faces' run (N faces of width F) by BH, centred -- the same crop as a
     card's object-fit: cover in a box of that shape */
  function crop(name) {
    var run = N * F, r = ratios[name] || 4 / 3;
    return r > run / BH ? { sw: BH * r, sh: BH, x0: (BH * r - run) / 2, y0: 0 } : { sw: run, sh: run / r, x0: 0, y0: (run / r - BH) / 2 };
  }
  /* face j shows share u of the run, stretched across its width */
  function paint(j, u) {
    var f = faces[j], c = f._crop, run = N * F, kx = F / ((u[1] - u[0]) * run);
    f.style.backgroundSize = (c.sw * kx) + 'px ' + c.sh + 'px';
    f.style.backgroundPosition = (-(c.x0 + u[0] * run) * kx) + 'px ' + (-c.y0) + 'px';
  }
  function build() {
    board.textContent = ''; faces = []; SH = [shares(0), shares(1)]; UN = [];
    for (var i = 0; i < N; i++) UN.push([i / N, (i + 1) / N]);
    for (var i = 0; i < N; i++) {
      ['a', 'b'].forEach(function (s, k) {
        var f = document.createElement('div'); f.className = 'jc-face ' + s;
        f.style.width = (F + 1) + 'px'; f.style.height = BH + 'px';   /* 1px over the next strip: no hairline of the ground between them */
        f.style.backgroundImage = 'url(' + FULL + pair[k] + '.webp), url(' + DIR + 'grid/' + pair[k] + '.webp)';
        f._crop = crop(pair[k]); f._i = i; f._k = k; f._m = -1;
        board.appendChild(f); faces.push(f);
      });
    }
    faces.forEach(function (f, j) { paint(j, SH[f._k][f._i]); f._m = 1; });
    labA.textContent = cap(pair[0]); labB.textContent = cap(pair[1]);
  }
  /* the content of face j between even slices (m 0: the strips as cut from the photo) and the shares
     for the turned board (m 1) */
  function mixTo(j, m) {
    var f = faces[j]; if (Math.abs(f._m - m) < 0.002) return;
    var u0 = UN[f._i], u1 = SH[f._k][f._i];
    paint(j, [u0[0] + (u1[0] - u0[0]) * m, u0[1] + (u1[1] - u0[1]) * m]); f._m = m;
  }
  /* face j as strip i of its photo seen through a window of aspect A (the photo cover-cropped to it),
     drawn on the face's own F x BH (scaled to the window's strip by the face's transform) */
  function paintWin(j, A) {
    var f = faces[j], r = ratios[pair[f._k]] || 4 / 3, wn = r > A ? A / r : 1, hn = r > A ? 1 : r / A;
    var bw = F * N / wn, bh = BH / hn, x0 = (0.5 - wn / 2 + f._i / N * wn) * bw, y0 = (0.5 - hn / 2) * bh;
    f.style.backgroundSize = bw + 'px ' + bh + 'px';
    f.style.backgroundPosition = (-x0) + 'px ' + (-y0) + 'px'; f._m = -1;
  }
  function fitScale(w) { return Math.min(1, (W - 24) / w); }   /* never wider than the stage */
  function cutGap() { return Math.max(2, F * 0.07); }
  function flatScale() { return fitScale((2 * N * F + (2 * N - 1) * cutGap()) * 1.08); }   /* the flat board's size: room for the cuts and the strips' lift as they pass */
  function light(j, worldAng) {   /* a face darkens as it turns away from you */
    faces[j].style.setProperty('--dk', (0.42 * (1 - Math.max(0, Math.cos(worldAng * Math.PI / 180)))).toFixed(3));
  }
  /* the board flat, every strip where pos says (x of its left edge from the board's middle, z), facing you */
  function layFlat(pos, S) {   /* written as the strips' flight is, so the landing and the rest are the same picture */
    for (var j = 0; j < faces.length; j++) {
      faces[j].style.transform = 'translateZ(' + (-R) + 'px) rotateX(0deg) rotateY(0deg) translateZ(' + (R + pos[j].z * S) + 'px) translateX(' + (pos[j].x * S) + 'px) scale(' + S + ',' + S + ')';
      light(j, 0);
    }
    board.style.transform = 'none';
  }
  /* the board as a chain of creases: face j turned by ang[j] (the left-turned faces forward, the
     right-turned ones back), the whole kept in the middle; turned by phi */
  function layChain(ang, phi, sFn) {
    var x = 0, z = 0, zs = [], xs = [], zmin = 0, zmax = 0;
    for (var j = 0; j < faces.length; j++) {
      xs.push(x); zs.push(z);
      var t = ang[j] * Math.PI / 180;
      x += F * Math.cos(t); z += (j % 2 ? -1 : 1) * F * Math.sin(t);
      zmin = Math.min(zmin, z); zmax = Math.max(zmax, z);
    }
    var cx = x / 2, cz = (zmin + zmax) / 2;
    for (var j = 0; j < faces.length; j++) {
      var th = j % 2 ? ang[j] : -ang[j];
      faces[j].style.transform = 'translate3d(' + (xs[j] - cx) + 'px,0,' + (zs[j] - cz) + 'px) rotateY(' + th + 'deg)';
      light(j, phi + th);
    }
    var S = sFn ? sFn(x) : fitScale(x);
    board.style.transform = 'rotateX(' + psi + 'deg) rotateY(' + phi + 'deg) scale3d(' + S + ',' + S + ',' + S + ')';   /* psi: tipped up or down toward the pointer */
  }
  /* fold the board to angle th (0 = flat, THETA = folded) and turn it by phi (deg; + = to the right) */
  function fold(th, phi) {
    var ang = []; for (var j = 0; j < faces.length; j++) { ang.push(th); mixTo(j, 1); }
    layChain(ang, phi);
    /* the name of the photo you are seeing more of, in ink; the other in grey */
    labA.classList.toggle('on', phi > 4); labB.classList.toggle('on', phi < -4);
  }

  /* ---------- the ring's motion ---------- */
  var ang = 0;
  function placeRing(a, liftK) {
    ring.style.transform = 'translateZ(' + (-R) + 'px) rotateX(' + (-9 * (1 - (liftK || 0))) + 'deg) rotateY(' + a + 'deg)';   /* the tilt levels out as the pair comes forward */
    cards.forEach(function (c, i) {
      var th = i * STEP, world = ((th + a) % 360 + 540) % 360 - 180;   /* -180..180, 0 = facing you */
      var isPair = NAMES[i] === pair[0] || NAMES[i] === pair[1];
      var z = R, op = 0.3 + 0.7 * Math.max(0, Math.cos(world * Math.PI / 180));
      /* the pair comes toward you, turns to face you square, and is cropped to the board's shape: side by
         side, each as tall as the board and as wide as its photo's run of strips -- exactly the two
         halves the board is first cut from */
      var dx = 0;
      if (liftK) {
        if (isPair) {
          var first = NAMES[i] === pair[0], side = world < 0 ? -1 : 1, Sf = flatScale();
          var s1 = BW * Sf / CW, wEnd = N * F * CW / BW;   /* its final scale, and its final width before that scale */
          z = R + liftK * PERSP * (1 - 1 / s1); op = 1;
          var w0 = side * STEP / 2, wk = w0 * (1 - liftK);
          th += wk - world;
          /* its middle travels straight from where it stood in the ring to its place beside the other,
             on screen, never out and back: dx is solved for that point at this depth and angle */
          var wr = w0 * Math.PI / 180, xs0 = R * Math.sin(wr) * PERSP / (PERSP - (R * Math.cos(wr) - R));
          var xs1 = (first ? -1 : 1) * N * F * Sf / 2, xs = xs0 + (xs1 - xs0) * liftK, wq = wk * Math.PI / 180;
          dx = (PERSP * z * Math.sin(wq) - xs * (PERSP + R - z * Math.cos(wq))) / (xs * Math.sin(wq) - PERSP * Math.cos(wq));
          var wNow = CW + (wEnd - CW) * liftK;
          c.style.width = wNow + 'px'; c.style.left = (-wNow / 2) + 'px';
        } else op *= 1 - liftK;
      }
      c.style.transform = 'rotateY(' + th + 'deg) translateZ(' + z + 'px)' + (dx ? ' translateX(' + dx + 'px)' : '');
      c.style.opacity = op.toFixed(3);
    });
  }

  var raf = 0, mode = 'intro', phi = 0, target = 0, last = 0, user = false, psi = 0, targetPsi = 0, PSI = 12, px = null, py = null;
  function run(fn) { cancelAnimationFrame(raf); var t0 = performance.now(); (function f(now) { if (fn(now - t0) !== false) raf = requestAnimationFrame(f); })(t0); }

  function play() {
    mode = 'intro'; user = false; psi = 0; targetPsi = 0;
    stage.classList.remove('folded', 'named'); stage.classList.add('spinning');
    measure(); build();
    cards.forEach(function (c, i) {   /* the ring's cards back to their own size; the pair's pictures at full size */
      c.style.width = ''; c.style.left = '';
      var full = NAMES[i] === pair[0] || NAMES[i] === pair[1], src = (full ? FULL : DIR + 'grid/') + NAMES[i] + '.webp';
      c.classList.toggle('jc-pair', full);
      var pre = new Image();
      pre.onload = function () {
        if (c.firstChild.getAttribute('src') !== src) c.firstChild.src = src;
        if (!full) return;
        /* the full photo's own ratio for the strips' crop (the ring's small pictures are cut to fit) */
        ratios[NAMES[i]] = pre.naturalWidth / pre.naturalHeight;
        faces.forEach(function (f, j) { if (pair[f._k] === NAMES[i]) { f._crop = crop(NAMES[i]); var m = f._m; f._m = -1; mixTo(j, m < 0 ? 1 : m); } });
      };
      pre.src = src;
    });
    var i0 = NAMES.indexOf(pair[0]);
    var stop = -(i0 * STEP + STEP / 2);                    /* the pair's middle in front */
    var start = ang, least = still ? 0 : 360;
    var end = stop; while (end > start - least) end -= 360;   /* whole turns only (the pair must land in front): always the same way, at least one turn */
    var M = still ? 0 : 1;
    var SPIN = 2200 * M, FLY = 1900 * M, REST = 250 * M, FOLD = 2400 * M;
    var n2 = 2 * N, ARC = BW * 0.015, Sf = flatScale(), AF = N * F / BH;
    function slotX(k) { return -n2 * F / 2 + k * F; }
    var T1 = SPIN, T2 = T1 + FLY, T3 = T2 + REST, T4 = T3 + FOLD;
    /* the pair, as two pictures leaving the ring (cp 0 -> 1): each turns square to you, comes forward and
       grows to the board's height, cropped to the board's shape; their inner edges close in steadily on
       the middle (never apart), the outer ones run outward as they grow */
    var s1 = BW * Sf / CW, wEnd = N * F * CW / BW, LZ = PERSP * (1 - 1 / s1);
    function cardAt(k, cp) {
      var side = k ? 1 : -1, w0 = side * STEP / 2, wr = w0 * Math.PI / 180;
      var z = R + cp * LZ, W = w0 * (1 - cp), wq = W * Math.PI / 180;
      var wNow = CW + (wEnd - CW) * cp;
      var sc0 = PERSP / (PERSP - (R * Math.cos(wr) - R)), xs0 = R * Math.sin(wr) * sc0;
      var inner0 = xs0 - side * CW * sc0 / 2;            /* its inner edge on screen, in the ring */
      var sc = PERSP / (PERSP - (z - R)), inner = inner0 * (1 - cp);
      var xs = inner + side * wNow * sc / 2;
      var dx = (PERSP * z * Math.sin(wq) - xs * (PERSP + R - z * Math.cos(wq))) / (xs * Math.sin(wq) - PERSP * Math.cos(wq));
      return { tilt: -9 * (1 - cp), W: W, z: z, dx: dx, wNow: wNow };
    }
    run(function (t) {
      if (t < T1) { ang = start + (end - start) * easeOut(t / SPIN); placeRing(ang, 0); return; }
      ang = end;
      var j;
      /* 1. the two pictures fly out of the ring and, on the way, come apart into their strips: each
         strip leaves its picture in its turn (those by the seam first) and flies on to its own place in
         the board -- a strip of the first picture, a strip of the second -- the first's lifting a little
         toward you, the second's dropping back, so they pass; they land as one flat board */
      if (t < T2) {
        var kf = (t - T1) / FLY, cp = easeIO(clamp(kf / 0.62, 0, 1));   /* the pictures arrive first ... */
        placeRing(ang, cp);   /* the rest of the ring fades away */
        if (!stage.classList.contains('folded')) { stage.classList.remove('spinning'); stage.classList.add('folded'); board.style.transform = 'none'; }
        var C = [cardAt(0, cp), cardAt(1, cp)];
        for (j = 0; j < n2; j++) {
          var k = j % 2, i = j >> 1, c = C[k];
          var hs = k ? N + i : i, dist = Math.abs(hs + 0.5 - N) / N;
          var q = easeIO(clamp((kf - 0.42 - 0.14 * dist) / 0.44, 0, 1));   /* ... and come apart only as they settle, so the strips just slide sideways into place */
          var xa = c.dx - c.wNow / 2 + i * c.wNow / N, xf = slotX(j) * Sf;
          var sxa = (c.wNow / N) / F, sya = 0.75 * CW / BH;
          var tl = c.tilt * (1 - q), W = c.W * (1 - q), z = c.z + (R - c.z) * q + (k ? -1 : 1) * ARC * Math.sin(Math.PI * q);
          var x = xa + (xf - xa) * q, sx = sxa + (Sf - sxa) * q, sy = sya + (Sf - sya) * q;
          faces[j].style.transform = 'translateZ(' + (-R) + 'px) rotateX(' + tl + 'deg) rotateY(' + W + 'deg) translateZ(' + z + 'px) translateX(' + x + 'px) scale(' + sx + ',' + sy + ')';
          faces[j].style.setProperty('--dk', '0');
          paintWin(j, (c.wNow / (0.75 * CW)) + (AF - c.wNow / (0.75 * CW)) * q);
        }
        return;
      }
      var pos = [];
      /* 2. the flat board, a moment */
      if (t < T3) {
        for (j = 0; j < n2; j++) { pos.push({ x: slotX(j), z: 0 }); mixTo(j, 0); }
        layFlat(pos, Sf); return;
      }
      /* 3. it folds, every crease together and quickly (done in the first 0.72s), while over the whole
         2.4s it turns once to each side -- right, left, back to the middle -- so you see the two
         pictures; each strip's picture settles into its share for the turned board as it folds */
      if (t < T4) {
        var q2 = (t - T3) / FOLD, pk = easeIO(clamp(q2 / 0.3, 0, 1)), angs = [];
        for (j = 0; j < n2; j++) { angs.push(THETA * pk); mixTo(j, pk); }
        phi = 38 * Math.sin(2 * Math.PI * easeIO(q2)) * (1 - 0.15 * q2);
        labA.classList.toggle('on', phi > 4); labB.classList.toggle('on', phi < -4);
        if (q2 > 0.3) stage.classList.add('named');
        /* the board's scale eases from the flat board's to the folded one's as it narrows */
        layChain(angs, phi, function (x) { var w0 = n2 * F, sp = clamp((w0 - x) / (w0 - BW), 0, 1); return Sf + (fitScale(BW) - Sf) * sp; }); return;
      }
      stage.classList.add('named');
      phi = 0; fold(THETA, 0);
      /* then straight to the pointer, if it is over the cover -- no need to move it first */
      mode = 'live'; target = 0;
      if (px != null) {
        var so = stage.getBoundingClientRect();
        inside = px >= so.left && px <= so.right && py >= so.top && py <= so.bottom;   /* checked now, not when it last moved (the page may have scrolled) */
        if (inside) { aim(px, py); follow(); }
      }
      return false;
    });
  }

  /* ---------- the pointer ---------- */
  function follow() {
    cancelAnimationFrame(raf); last = 0;
    raf = requestAnimationFrame(function f(now) {
      var dt = last ? now - last : 16; last = now;
      var e = 1 - Math.exp(-dt / 60);   /* catches up quicker */
      phi += (target - phi) * e; psi += (targetPsi - psi) * e;
      if (Math.abs(target - phi) < 0.05) phi = target;
      if (Math.abs(targetPsi - psi) < 0.05) psi = targetPsi;
      fold(THETA, phi);
      if (phi !== target || psi !== targetPsi) raf = requestAnimationFrame(f);
    });
  }
  function aim(x, y) {
    var o = stage.getBoundingClientRect();
    target = clamp(((x - o.left) / o.width * 2 - 1) * MAX * 2, -MAX, MAX);   /* the full turn halfway to the stage's edge */
    if (y != null) {   /* and tipped toward it: up when the pointer is above the board's middle, down below */
      var b = board.getBoundingClientRect(), cy = b.top + b.height / 2;
      targetPsi = clamp((cy - y) / (o.height / 2) * PSI * 1.6, -PSI, PSI);
    }
  }
  var dragX = null, dragged = false;
  /* the mouse is followed over the whole stage, also where the opener or the time box lie on it */
  var inside = false;
  /* where the mouse is, always -- also when it rests and the page moves under it (the browser then
     sends mouseover), so the board can turn to it the moment the cover ends */
  window.addEventListener('mouseover', function (e) { px = e.clientX; py = e.clientY; }, { passive: true });
  window.addEventListener('pointermove', function (e) {
    if (e.pointerType === 'mouse') { px = e.clientX; py = e.clientY; }
    if (e.pointerType === 'mouse') {
      var o = stage.getBoundingClientRect();
      var now = e.clientX >= o.left && e.clientX <= o.right && e.clientY >= o.top && e.clientY <= o.bottom;
      if (!now) { if (inside && mode === 'live') { target = 0; targetPsi = 0; follow(); } inside = false; return; }
      inside = true; user = true; px = e.clientX; py = e.clientY;   /* remembered while the cover still plays */
      if (mode !== 'live') return;
      aim(e.clientX, e.clientY); follow();
    } else if (dragX != null) {
      if (Math.abs(e.clientX - dragX) > 4) dragged = true;
      user = true; if (mode !== 'live') { dragX = e.clientX; return; }
      target = clamp(target + (e.clientX - dragX) * 0.35, -MAX, MAX); dragX = e.clientX; follow();
    }
  }, { passive: true });
  stage.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse') { dragX = e.clientX; dragged = false; } });
  window.addEventListener('pointerup', function () { dragX = null; });

  /* phones: the board follows the phone's tilt -- tipping it left or right turns the board that way,
     as moving the mouse does (iOS asks for leave first, on the first touch of the cover) */
  var tiltAt = 0, dragAt = 0;
  function onTilt(e) {
    if (e.gamma == null || mode !== 'live' || dragX != null || performance.now() - dragAt < 1500) return;
    var o = stage.getBoundingClientRect(); if (o.bottom < 0 || o.top > innerHeight) return;   /* only while the cover is on screen */
    var ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    var g = ang === 90 ? e.beta : ang === -90 || ang === 270 ? -e.beta : ang === 180 ? -e.gamma : e.gamma;   /* left-right tilt, whichever way the phone is held */
    target = clamp(g * 1.6, -MAX, MAX); user = true;
    if (hint && Math.abs(g) > 8) {   /* tried it: the hint gives way to the next step -- scrolling on */
      var h = hint; hint = null; h.classList.add('gone');
      setTimeout(function () {
        h.textContent = 'Scroll down'; h.classList.remove('gone');
        function bye() { if (window.scrollY > 40) { h.classList.add('gone'); window.removeEventListener('scroll', bye); } }
        window.addEventListener('scroll', bye, { passive: true }); bye();
      }, 1400);
    }
    if (performance.now() - tiltAt > 30) { tiltAt = performance.now(); follow(); }
  }
  var hint = null;
  if (window.DeviceOrientationEvent && matchMedia('(pointer: coarse)').matches) {
    /* phones: a word between the two names, saying what to do */
    hint = document.createElement('span'); hint.className = 'jc-hint'; hint.textContent = 'Tilt your phone';
    labels.insertBefore(hint, labB);
    window.addEventListener('deviceorientation', onTilt);   /* where no leave is needed (Android), this is all */
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {   /* where it is (iOS), asked on the first touch */
      stage.addEventListener('pointerdown', function ask() {
        stage.removeEventListener('pointerdown', ask);
        DeviceOrientationEvent.requestPermission().catch(function () {});
      });
    }
  }
  window.addEventListener('pointerup', function () { if (dragged) dragAt = performance.now(); });

  /* a click on the board: another pair */
  board.addEventListener('click', function () {
    if (mode !== 'live' || dragged) { dragged = false; return; }
    var others = GROUPS.filter(function (g) { return g[0] !== pair[0]; });
    pair = others[Math.floor(Math.random() * others.length)];
    [0, 1].forEach(function (k) { var im = new Image(); im.src = FULL + pair[k] + '.webp'; });
    play();
  });
  /* keyboard: the arrows turn it */
  stage.tabIndex = 0;
  stage.addEventListener('keydown', function (e) {
    if (mode !== 'live') return;
    if (e.key === 'ArrowRight') target = clamp(target + 15, -MAX, MAX);
    else if (e.key === 'ArrowLeft') target = clamp(target - 15, -MAX, MAX);
    else return;
    e.preventDefault(); user = true; follow();
  });

  window.addEventListener('resize', function () {
    var was = mode; measure(); build();
    if (stage.classList.contains('folded')) fold(THETA, phi); else placeRing(ang, 0);
    mode = was;
  });

  /* each photo's own ratio (for the crop), then go */
  var pending = NAMES.length;
  NAMES.forEach(function (n, i) {
    var im = cards[i].firstChild;
    function done() { ratios[n] = im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 4 / 3; if (--pending === 0) { measure(); placeRing(0, 0); stage.classList.add('ready'); play(); } }
    if (im.complete && im.naturalWidth) done(); else { im.addEventListener('load', done); im.addEventListener('error', done); }
  });
  measure(); placeRing(0, 0);

  /* the opener sits on the top of the stage, on the column's line, and scrolls away with the photos;
     the page's text starts right under the stage */
  if (dek) {
    var hold = stage.parentNode, main = dek.closest('main');
    hold.style.position = 'relative';
    hold.appendChild(dek);
    dek.classList.add('jc-dek');
    var size = function () {
      var m = main.getBoundingClientRect(), h = hold.getBoundingClientRect(), cs = getComputedStyle(main);
      dek.style.position = 'absolute';
      dek.style.top = (parseFloat(cs.paddingTop) || 0) + 'px';
      dek.style.left = (m.left - h.left + (parseFloat(cs.paddingLeft) || 0)) + 'px';
      var ds = getComputedStyle(dek);   /* its own side margins (the body's inset) come off the width */
      dek.style.width = (m.width - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - (parseFloat(ds.marginLeft) || 0) - (parseFloat(ds.marginRight) || 0)) + 'px';
    };
    size(); window.addEventListener('resize', size); window.addEventListener('load', size);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(size);
  }
})();
