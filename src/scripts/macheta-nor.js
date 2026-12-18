/* Norul de puncte al scenei „Macheta” (ADR-0019, ADR-0020): un scaner laser stă pe platou; raza face o tură și punctele
   desenează terenul (suprafețele foilor și curbele de nivel), apoi raza urcă pe turnul „Spirala” și punctele îl construiesc
   etaj cu etaj (podium, 17 etaje, coroană): cad pe loc și se așază, iar muchiile, montanții și lamelele se îndesesc după
   fiecare etaj. Apoi macheta plină apare din CSS (opacitate), iar norul se stinge. Final la 4,5 s, o singură rulare, fără buclă.
   Legătura cu poarta public/js/macheta.v1.js (neschimbată): pornește când scena primește `is-playing`, se oprește la
   `is-done`, la scoaterea clasei sau la schimbarea pragului de 960 px. Fără motion-ok (reduced-motion), fără JS, fără
   Path2D sau fără o culoare din tokeni care poate fi citită nu face nimic: CSS-ul face singur apariția, iar macheta nu
   rămâne niciodată ascunsă.
   Canvas 2D, nu WebGL (ADR-0020): două canvasuri. Punctele așezate se „coc” o singură dată în stratul de jos (`nor-bake`);
   pe fiecare cadru se desenează doar punctele în mișcare (cel mult ~1,5k) și raza, în stratul de sus (`nor-live`).
   Punctele vin determinist din geometrie: căile foilor se citesc din DOM (nu intră în bundle), fețele turnului vin din
   `towerFaces()` (src/lib/macheta-geometry.js), plus un PRNG cu seed. Scena finală se desenează într-un raster mic, cu câte
   un ID pe suprafață (ce se vede și unde), apoi se eșantionează: punctele ascunse nu apar, iar muchiile sunt segmentele
   fețelor. Curbele de nivel se aplatizează direct din atributul `d` (fără getPointAtLength, care forța layout-ul).
   Generarea e împărțită în bucăți, una pe cadru (fără sarcini lungi). Nu se cere rAF cât tabla nu se vede și nici după final.
   Timpi (ms de la `is-playing`): scanerul 150, tura razei 150–1350 (terenul), turnul etaj cu etaj 1150–~3150 (19 trepte, pași
   care se strâng 115 → 55 ms), raza se stinge 3150–3450, norul se stinge 3350–3950 (CSS aduce foile de la 3300, clădirea SVG
   de la 3450 și etichetele la 3950 / 4030), final 4500. */
import {
  BUILDING_LEVEL, EDGE_OFFSET, LIFT_CQW, MODEL_RATIO, PHI_DEG, SHEET_BOX, SHEET_VIEWBOX, THETA_DEG, TOWER, TOWER_TOP, towerFaces,
} from '../lib/macheta-geometry.js';

(function (w, d) {
  'use strict';
  var root = d.documentElement;
  var scene = d.querySelector('[data-scene="macheta"]');
  var stage = scene && scene.querySelector('.macheta-stage');
  var mq = w.matchMedia('(min-width: 60rem)');
  if (!stage || !w.Path2D || !mq.addEventListener || !root.classList.contains('motion-ok')) return;

  // Geometria, în unitățile posterului: lățimea machetei = 1000, înălțimea = 900, 1 cqw = 10
  var RAD = Math.PI / 180;
  var CT = Math.cos(THETA_DEG * RAD), ST = Math.sin(THETA_DEG * RAD), CP = Math.cos(PHI_DEG * RAD), SP = Math.sin(PHI_DEG * RAD);
  var SIZE = SHEET_BOX.size * 1000, CX = (SHEET_BOX.left + SHEET_BOX.size / 2) * 1000, CY = SHEET_BOX.top * 1000 * MODEL_RATIO + SIZE / 2;
  var UNIT = SIZE / SHEET_VIEWBOX.size, SHIFT = -SHEET_VIEWBOX.min * UNIT - SIZE / 2;
  var EDGE = [EDGE_OFFSET.x, EDGE_OFFSET.y], LIFT = [LIFT_CQW.mobile * 10, LIFT_CQW.desktop * 10], BLV = BUILDING_LEVEL;
  var STA = [78, -22], C0 = TOWER.center; // scanerul pe platou, la dreapta turnului; axa turnului
  // Timpii (ms de la `is-playing`), aceiași cu macheta.css; END = durata lui `macheta-hold` (verificat în
  // tests/macheta-nor.test.mjs și tests/nor-build.mjs; garda ADR-0014: END <= 4800, sub plafonul de 5 s)
  var T_SCAN0 = 150, T_SCAN = 1200, T_B0 = 1150, T_BEAM1 = 3150, T_FADE0 = 3350, T_FADE = 600, END = 4500;
  var FALL = 300, FRESH = 120, ECHO = 100, SETTLE = 180, DENS = 200, DUR = [ECHO + SETTLE, FALL + FRESH, DENS];
  // Treptele construcției: 0 podium, 1–17 etajele, 18 coroana; momentul în care începe fiecare (pași 115 → 55 ms)
  var NFL = TOWER.floors + 2, FS = [], TOPZ = [TOWER.podium.height], tt0 = T_B0, k;
  for (k = 0; k < NFL; k++) { FS.push(tt0); tt0 += 115 - (60 * k) / (NFL - 2); }
  for (k = 1; k <= TOWER.floors; k++) TOPZ.push(TOWER.podium.height + k * TOWER.floorHeight);
  TOPZ.push(TOWER_TOP);
  var RS = 0.5, RW = 500, RH = 450; // rasterul de ID-uri: 0,5 px pe unitate
  // Clase finale: 0 teren, 1 curbă de nivel, 2 sticlă, 3 cadru/placă, 4 muchie, 5 montant/lamelă; culoarea: 0 fg-muted, 1 accent, 2 fg
  var CLC = [0, 1, 0, 0, 2, 0], CLA = [0.32, 0.85, 0.5, 0.3, 0.85, 0.55], CLS = [1, 1.1, 1, 1, 1.2, 1];

  var canvases, cb, cl, fills, it, lift, wc, W = 0, H = 0, kp = 1, base = 1, lastOp = '', cur = '';
  var N = 0, X, Y, T0, HF, KD, CL, order, head = 0, active = [];
  var running = false, visible = !w.IntersectionObserver, raf = 0, t0 = 0, dead = false;
  var a0 = Math.atan2(C0[1] - STA[1], C0[0] - STA[0]);

  function P(x, y, z, lv) { return [CX + CT * x - ST * y, CY - lv * lift + CP * (ST * x + CT * y) - z * SP]; }

  function* gen() {
    var seed = 360;
    var rnd = function () { // mulberry32
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    var dens = mq.matches ? 1 : 0.62;
    var c = d.createElement('canvas');
    c.width = RW;
    c.height = RH;
    var g = c.getContext('2d', { willReadFrequently: true });
    // ID-ul suprafeței, codat într-o culoare (raster tehnic, nu design)
    var col = function (id) { return hx([id & 255, id >> 8, 0], 1); };
    var paths = scene.querySelectorAll('.sheet .face'), mats = [], k2, e, i, j;
    yield;
    // Foile, de jos în sus: ID 60000 + 2k = muchia, 60001 + 2k = fața
    for (k2 = 0; k2 < paths.length; k2++) {
      var path = new w.Path2D(paths[k2].getAttribute('d'));
      for (e = 0; e < 2; e++) {
        var o = P(UNIT * (e ? 0 : EDGE[0]) + SHIFT, UNIT * (e ? 0 : EDGE[1]) + SHIFT, 0, k2);
        var m = [CT * UNIT, CP * ST * UNIT, -ST * UNIT, CP * CT * UNIT, o[0], o[1]];
        if (e) mats[k2] = m;
        g.setTransform(RS * m[0], RS * m[1], RS * m[2], RS * m[3], RS * m[4], RS * m[5]);
        g.fillStyle = col(60000 + k2 * 2 + e);
        g.fill(path);
      }
    }
    yield;
    // Turnul, pe nivelul clădirii, în ordinea de desen a SVG-ului
    var faces = towerFaces();
    g.setTransform(RS, 0, 0, RS, 0, 0);
    faces.forEach(function (f) {
      f.sp = f.pts.map(function (q) { return P(q[0], q[1], q[2], BLV); });
      g.fillStyle = col(f.id);
      g.beginPath();
      f.sp.forEach(function (q, n) { if (n) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
      g.closePath();
      g.fill();
    });
    var img = g.getImageData(0, 0, RW, RH).data;
    var idAt = function (x, y) {
      var xi = (x * RS) | 0, yi = (y * RS) | 0;
      if (xi < 0 || yi < 0 || xi >= RW || yi >= RH) return -1;
      var q = (yi * RW + xi) * 4;
      return img[q] | (img[q + 1] << 8);
    };
    var near = function (x, y, id) {
      for (var dx = -1; dx <= 1; dx++) for (var dy = -1; dy <= 1; dy++) if (idAt(x + dx / RS, y + dy / RS) === id) return true;
      return false;
    };
    var px = [], py = [], pt = [], ph = [], pk = [], pc = [];
    var add = function (x, y, t, h, kind, cls) { px.push(x); py.push(y); pt.push(t); ph.push(h); pk.push(kind); pc.push(cls); };
    var einv = function (f) { return Math.acos(1 - 2 * f) / Math.PI; };
    // Momentul în care raza (ease-in-out sine, o tură) trece peste un punct al platoului, plus o mică întârziere aleatoare
    var beamT = function (x, y) {
      var f = (Math.atan2(y - STA[1], x - STA[0]) - a0) / (2 * Math.PI);
      f -= Math.floor(f);
      var r = rnd();
      return T_SCAN0 + T_SCAN * einv(f) + r * r * 350;
    };
    yield;
    // Terenul: suprafețele foilor (uniform în plan), în două bucăți
    for (var part = 0; part < 2; part++) {
      var acc = 0;
      for (var tries = 0; tries < 20000 && acc < 560 * dens; tries++) {
        var sk = (rnd() * 6) | 0, u = -15 + rnd() * 460, v = -15 + rnd() * 460;
        var mm = mats[sk], X0 = mm[0] * u + mm[2] * v + mm[4], Y0 = mm[1] * u + mm[3] * v + mm[5];
        if (idAt(X0, Y0) === 60001 + sk * 2) { add(X0, Y0, beamT(UNIT * u + SHIFT, UNIT * v + SHIFT), 0, 0, 0); acc++; }
      }
      yield;
    }
    // Curbele de nivel: conturul (M + C… + Z) aplatizat direct din atributul `d`
    for (k2 = 0; k2 < paths.length; k2++) {
      var nums = paths[k2].getAttribute('d').match(/-?[\d.]+/g).map(Number), lx = [nums[0]], ly = [nums[1]], cum = [0];
      for (i = 2; i + 5 < nums.length; i += 6) {
        var x0 = lx[lx.length - 1], y0 = ly[ly.length - 1];
        for (var sN = 1; sN <= 12; sN++) {
          var tB = sN / 12, mB = 1 - tB, w0 = mB * mB * mB, w1 = 3 * mB * mB * tB, w2 = 3 * mB * tB * tB, w3 = tB * tB * tB;
          var bx = w0 * x0 + w1 * nums[i] + w2 * nums[i + 2] + w3 * nums[i + 4], by = w0 * y0 + w1 * nums[i + 1] + w2 * nums[i + 3] + w3 * nums[i + 5];
          cum.push(cum[cum.length - 1] + Math.hypot(bx - lx[lx.length - 1], by - ly[ly.length - 1]));
          lx.push(bx);
          ly.push(by);
        }
      }
      cum.push(cum[cum.length - 1] + Math.hypot(lx[0] - lx[lx.length - 1], ly[0] - ly[ly.length - 1]));
      lx.push(lx[0]);
      ly.push(ly[0]);
      var len = cum[cum.length - 1], n2 = Math.round((len / 4.8) * dens), seg0 = 1, m2 = mats[k2];
      for (j = 0; j < n2; j++) {
        var sL = ((j + rnd() * 0.8) / n2) * len;
        while (seg0 < cum.length - 1 && cum[seg0] < sL) seg0++;
        var fL = (sL - cum[seg0 - 1]) / (cum[seg0] - cum[seg0 - 1] || 1), qx = lx[seg0 - 1] + (lx[seg0] - lx[seg0 - 1]) * fL, qy = ly[seg0 - 1] + (ly[seg0] - ly[seg0 - 1]) * fL;
        var X1 = m2[0] * qx + m2[2] * qy + m2[4], Y1 = m2[1] * qx + m2[3] * qy + m2[5];
        if (near(X1, Y1, 60001 + k2 * 2)) add(X1, Y1, beamT(UNIT * qx + SHIFT, UNIT * qy + SHIFT), 0, 0, 1);
      }
    }
    yield;
    // Turnul: suprafețe (după aria proiectată), etaj cu etaj
    var fallT = function (fl) { return FS[fl] + rnd() * (fl ? 120 : 260); };
    var fallH = function () { return (28 + rnd() * 42) * SP; };
    faces.forEach(function (f) {
      var s = f.sp, dn = (f.kind ? 0.045 : 0.075) * dens;
      for (i = 1; i + 1 < s.length; i++) {
        var a = s[0], b = s[i], cc = s[i + 1];
        var ar = Math.abs((b[0] - a[0]) * (cc[1] - a[1]) - (cc[0] - a[0]) * (b[1] - a[1])) / 2, n3 = ar * dn;
        n3 = Math.floor(n3) + (rnd() < n3 % 1 ? 1 : 0);
        for (j = 0; j < n3; j++) {
          var uu = rnd(), vv = rnd();
          if (uu + vv > 1) { uu = 1 - uu; vv = 1 - vv; }
          var x = a[0] + (b[0] - a[0]) * uu + (cc[0] - a[0]) * vv, y = a[1] + (b[1] - a[1]) * uu + (cc[1] - a[1]) * vv;
          if (idAt(x, y) === f.id) add(x, y, fallT(f.fl), fallH(), 1, f.kind ? 3 : 2);
        }
      }
    });
    yield;
    // Muchiile, montanții și lamelele: 60% cad cu etajul, 40% apar mai târziu (muchiile se îndesesc)
    var seg = function (A, B, fid, fl, cls, step) {
      var a = P(A[0], A[1], A[2], BLV), b = P(B[0], B[1], B[2], BLV), n4 = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) / step) * dens));
      for (var q = 0; q < n4; q++) {
        var tq = (q + rnd() * 0.9) / n4, x = a[0] + (b[0] - a[0]) * tq, y = a[1] + (b[1] - a[1]) * tq;
        if (!near(x, y, fid)) continue;
        if (rnd() < 0.4) add(x, y, FS[fl] + 650 + rnd() * 300, 0, 2, cls);
        else add(x, y, fallT(fl), fallH(), 1, cls);
      }
    };
    faces.forEach(function (f) {
      var p = f.pts, n5 = p.length;
      for (i = 0; i < n5; i++) seg(p[i], p[(i + 1) % n5], f.id, f.fl, 4, 3.2);
      if (f.kind || n5 !== 4) return;
      var A = p[0], B = p[1], z0 = p[0][2], z1 = p[2][2] - (f.o.cut || 0), L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (f.o.mull) {
        var km = Math.max(1, Math.round(L / f.o.mull));
        for (j = 1; j < km; j++) { var tx = A[0] + (B[0] - A[0]) * j / km, ty = A[1] + (B[1] - A[1]) * j / km; seg([tx, ty, z0], [tx, ty, z1], f.id, f.fl, 5, 5); }
      }
      if (f.o.louver) for (var zl = z0 + f.o.louver; zl < z1 - 0.5; zl += f.o.louver) seg([A[0], A[1], zl], [B[0], B[1], zl], f.id, f.fl, 5, 4.6);
    });
    yield;
    N = px.length;
    X = new Float32Array(px);
    Y = new Float32Array(py);
    T0 = new Float32Array(pt);
    HF = new Float32Array(ph);
    KD = new Uint8Array(pk);
    CL = new Uint8Array(pc);
    order = new Uint32Array(N);
    for (i = 0; i < N; i++) order[i] = i;
    order.sort(function (p1, p2) { return T0[p1] - T0[p2]; });
  }

  // Culoarea unui token, ca [r, g, b]: forma hexazecimală cu 3, 4, 6 sau 8 cifre sau funcțiile rgb și rgba (numere,
  // separate prin virgulă sau spațiu). Canalul alfa se ignoră (opacitatea o dau clasele de puncte). Altceva, sau valori în
  // afara 0–255: null, iar norul nu rulează.
  function parseColor(s) {
    var m, v, out = [], i;
    s = s.trim();
    m = /^#([0-9a-f]+)$/i.exec(s);
    if (m) {
      v = m[1];
      if (v.length < 5) v = v.replace(/./g, '$&$&');
      if (v.length !== 6 && v.length !== 8) return null;
      for (i = 0; i < 3; i++) out.push(parseInt(v.slice(2 * i, 2 * i + 2), 16));
      return out;
    }
    m = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)(?:[\s,/]+[\d.]+%?)?\s*\)$/i.exec(s);
    if (!m) return null;
    for (i = 1; i < 4; i++) {
      if (m[i] > 255) return null;
      out.push(Math.round(m[i]));
    }
    return out;
  }
  // Culoare CSS din canale 0–255 și opacitate 0–1, în forma #rrggbbaa: culorile vin doar din tokeni, aici se formatează
  function hx(c, a) {
    return '#' + (0x1000000 | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1) + (0x100 | Math.round(a * 255)).toString(16).slice(1);
  }

  function opacity(v) {
    if (v !== lastOp) { canvases[0].style.opacity = canvases[1].style.opacity = v; lastOp = v; }
  }
  // Un punct așezat se pictează o singură dată în stratul de jos
  function bake(i) {
    var c = fills[CLC[CL[i]]], s = base * CLS[CL[i]];
    if (cur !== c) cb.fillStyle = cur = c;
    cb.globalAlpha = CLA[CL[i]];
    cb.fillRect(X[i] * kp - s / 2, Y[i] * kp - s / 2, s, s);
  }
  // Starea unui punct în mișcare: alfa în accent (ecoul / căderea / proaspăt), alfa în culoarea clasei, căderea rămasă
  var sA = 0, sC = 0, sY = 0, sL = 0;
  function state(i, tt) {
    var dt = tt - T0[i], kd = KD[i], p;
    sY = Y[i];
    sL = 0;
    if (kd === 0) { // teren: ecoul razei, apoi culoarea clasei
      if (dt < ECHO) { sA = 0.9 * dt / ECHO; sC = 0; } else { p = (dt - ECHO) / SETTLE; sA = 0.9 * (1 - p); sC = CLA[CL[i]] * p; }
    } else if (kd === 1) { // turn: cade (cu dâră), apoi se așază
      if (dt < FALL) { p = dt / FALL; var q = 1 - p; sY = Y[i] - HF[i] * q * q * q; sL = 7 * q * q; sA = 0.3 + 0.55 * p; sC = 0; } else { p = (dt - FALL) / FRESH; sA = 0.85 * (1 - p); sC = CLA[CL[i]] * p; }
    } else { sA = 0; sC = CLA[CL[i]] * dt / DENS; } // muchie târzie: apare pe loc
  }
  function beam(tt) {
    if (tt < T_SCAN0 || tt > T_BEAM1 + 300) return;
    var al = tt < T_SCAN0 + 200 ? (tt - T_SCAN0) / 200 : tt > T_BEAM1 ? 1 - (tt - T_BEAM1) / 300 : 1;
    var hd = P(STA[0], STA[1], 15, BLV), dir, tg = null, ang, e2 = 0, dist = 0;
    var sweep = function (t) {
      var p = Math.min(1, (t - T_SCAN0) / T_SCAN);
      ang = a0 + Math.PI * (1 - Math.cos(Math.PI * p));
      var e = P(STA[0] + Math.cos(ang) * 700, STA[1] + Math.sin(ang) * 700, 0, BLV);
      return [e[0] - hd[0], e[1] - hd[1]];
    };
    if (tt < T_SCAN0 + T_SCAN) dir = sweep(tt);
    else { // raza urcă pe turn: ținta e vârful etajului în construcție, cu o mică legănare
      var kf = 0;
      while (kf + 1 < NFL && FS[kf + 1] + 200 <= tt) kf++;
      var sw = Math.sin((tt - T_SCAN0 - T_SCAN) / 170) * 34;
      tg = P(C0[0] + sw * 0.6, C0[1] - sw * 0.8, TOPZ[kf], BLV);
      dir = [tg[0] - hd[0], tg[1] - hd[1]];
      dist = Math.hypot(dir[0], dir[1]);
      var bl = (tt - T_SCAN0 - T_SCAN) / 200;
      e2 = 1;
      if (bl < 1) {
        var s0 = sweep(T_SCAN0 + T_SCAN), l0 = Math.hypot(s0[0], s0[1]), l1 = Math.hypot(dir[0], dir[1]);
        e2 = bl * bl * (3 - 2 * bl);
        dir = [s0[0] / l0 * (1 - e2) + dir[0] / l1 * e2, s0[1] / l0 * (1 - e2) + dir[1] / l1 * e2];
      }
    }
    var a = Math.atan2(dir[1], dir[0]), R = (520 * (1 - e2) + dist * 1.04 * e2) * kp, hx0 = hd[0] * kp, hy0 = hd[1] * kp;
    var wedge = function (a1, a2, alpha) {
      cl.globalAlpha = alpha;
      cl.beginPath();
      cl.moveTo(hx0, hy0);
      cl.lineTo(hx0 + Math.cos(a1) * R, hy0 + Math.sin(a1) * R);
      cl.lineTo(hx0 + Math.cos(a2) * R, hy0 + Math.sin(a2) * R);
      cl.closePath();
      cl.fill();
    };
    cl.fillStyle = fills[1];
    wedge(a - 0.06, a + 0.06, 0.12 * al);
    if (e2 < 1) { // urma razei se stinge când raza ajunge pe clădire
      var sg = tt < T_SCAN0 + T_SCAN / 2 ? 1 : -1, ga = al * (1 - e2);
      wedge(a - sg * 0.06, a - sg * 0.18, 0.05 * ga);
      wedge(a - sg * 0.18, a - sg * 0.3, 0.025 * ga);
    }
    cl.globalAlpha = 0.55 * al;
    cl.strokeStyle = fills[1];
    cl.lineWidth = base * 0.85;
    cl.beginPath();
    cl.moveTo(hx0, hy0);
    cl.lineTo(hx0 + Math.cos(a) * R, hy0 + Math.sin(a) * R);
    cl.stroke();
    if (tg) {
      cl.globalAlpha = 0.9 * al * e2;
      cl.fillRect(tg[0] * kp - base * 1.6, tg[1] * kp - base * 1.6, base * 3.2, base * 3.2);
    }
    // Scanerul: trei picioare și corpul (fg)
    cl.globalAlpha = al;
    cl.strokeStyle = fills[2];
    cl.lineWidth = base * 0.95;
    cl.beginPath();
    for (var l = 0; l < 3; l++) {
      var ft = P(STA[0] + Math.cos(l * 2.1) * 7, STA[1] + Math.sin(l * 2.1) * 7, 0, BLV);
      cl.moveTo(hx0, hy0);
      cl.lineTo(ft[0] * kp, ft[1] * kp);
    }
    cl.stroke();
    cl.fillStyle = fills[2];
    cl.fillRect(hx0 - 3 * base, hy0 - 4 * base, 6 * base, 5 * base);
  }
  // Un cadru: punctele care s-au așezat trec în stratul de jos, cele în mișcare și raza se redesenează în cel de sus
  function render(tt) {
    while (head < N && T0[order[head]] <= tt) active.push(order[head++]);
    var live = [], i, j, id, c, s;
    for (j = 0; j < active.length; j++) {
      id = active[j];
      if (tt >= T0[id] + DUR[KD[id]]) bake(id); else live.push(id);
    }
    active = live;
    cl.clearRect(0, 0, W, H);
    cl.fillStyle = fills[1];
    for (j = 0; j < live.length; j++) {
      i = live[j];
      state(i, tt);
      if (sA <= 0) continue;
      s = base * 1.1;
      cl.globalAlpha = sA;
      cl.fillRect(X[i] * kp - s / 2, (sY - sL) * kp - s / 2, s, s + sL * kp);
    }
    for (c = 0; c < 3; c++) {
      cl.fillStyle = fills[c];
      for (j = 0; j < live.length; j++) {
        i = live[j];
        if (CLC[CL[i]] !== c) continue;
        state(i, tt);
        if (sC <= 0) continue;
        s = base * CLS[CL[i]];
        cl.globalAlpha = sC;
        cl.fillRect(X[i] * kp - s / 2, sY * kp - s / 2, s, s);
      }
    }
    beam(tt);
    opacity(tt < T_FADE0 ? '1' : String(Math.max(0, 1 - (tt - T_FADE0) / T_FADE).toFixed(3)));
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    var t = now - t0;
    if (t >= END) return stop();
    try {
      if (it && it.next().done) it = null; // o bucată de generare pe cadru
      if (!it) {
        // după fade canvasurile sunt transparente: nu se mai desenează nimic; rAF rămâne doar ca să oprească la END
        // (`stop()` mai devreme ar scoate `nor-on`, iar `.tag-teren` ar apărea brusc)
        if (t < T_FADE0 + T_FADE) render(t < 0 ? 0 : t);
        else opacity('0');
      }
    } catch (e) { // orice eroare de generare sau desen: norul se oprește definitiv, CSS-ul trece în modul fără nor (fără `nor-on`)
      dead = true;
      return stop();
    }
    if (visible) raf = w.requestAnimationFrame(frame);
  }

  function start() {
    if (dead) return;
    if (!canvases) {
      var cs = w.getComputedStyle(root);
      var cols = ['--color-fg-muted', '--color-accent', '--color-fg'].map(function (p) { return parseColor(cs.getPropertyValue(p)); });
      if (!cols.every(Boolean)) { // token ilizibil: norul nu rulează, CSS-ul face singur apariția
        dead = true;
        return;
      }
      var made = ['nor nor-bake', 'nor nor-live'].map(function (name) {
        var c = d.createElement('canvas');
        c.className = name;
        c.setAttribute('aria-hidden', 'true');
        return c;
      });
      cb = made[0].getContext('2d');
      cl = made[1].getContext('2d');
      if (!cb || !cl) {
        dead = true;
        return;
      }
      fills = cols.map(function (c) { return hx(c, 1); });
      canvases = made;
      made.forEach(function (c) { stage.appendChild(c); });
    }
    var l = LIFT[mq.matches ? 1 : 0];
    if (l !== lift) { // prima rulare sau alt prag de lățime: punctele se generează din nou
      lift = l;
      N = 0;
      it = gen();
    }
    // lățimea vine din IntersectionObserver (fără layout forțat); fără el, din clientWidth
    var cw = wc || stage.clientWidth, dpr = Math.min(2, w.devicePixelRatio || 1);
    W = canvases[0].width = canvases[1].width = Math.round(cw * dpr);
    H = canvases[0].height = canvases[1].height = Math.round(cw * MODEL_RATIO * dpr);
    kp = W / 1000;
    base = 1.05 * dpr; // punctul: ~1,05 px CSS
    canvases[0].hidden = canvases[1].hidden = false;
    lastOp = '';
    cur = '';
    opacity('1');
    head = 0;
    active = [];
    stage.classList.add('nor-on'); // CSS: apariția cu întârzierile coregrafiei (fără clasă: plasa, apare imediat)
    running = true;
    // CSS-ul a pornit în cadrul în care s-a pus `is-playing`: ceasul norului pornește din același cadru
    t0 = (d.timeline && d.timeline.currentTime != null ? d.timeline.currentTime : performance.now());
    if (visible) raf = w.requestAnimationFrame(frame);
  }

  function stop() {
    running = false;
    stage.classList.remove('nor-on');
    if (raf) w.cancelAnimationFrame(raf);
    raf = 0;
    if (canvases) {
      // golește și eliberează bitmap-urile (pe mobil, ~2 MB fiecare); „Reia demonstrația” le redimensionează în start()
      canvases.forEach(function (c) { c.width = c.height = 0; c.hidden = true; });
    }
  }

  new w.MutationObserver(function () {
    var c = scene.classList;
    if (c.contains('is-playing')) { if (!running) start(); } else if (running) stop();
  }).observe(scene, { attributes: true, attributeFilter: ['class'] });

  // Pragul de 960 px schimbat în timpul rulării: norul se oprește curat (punctele sunt pentru alt prag), CSS-ul termină singur
  mq.addEventListener('change', function () { if (running) stop(); });

  // rAF oprit cât tabla nu se vede; ceasul merge mai departe, ca animațiile CSS, deci la întoarcere scena e la zi
  if (w.IntersectionObserver) {
    new w.IntersectionObserver(function (es) {
      var en = es[es.length - 1];
      visible = en.isIntersecting;
      wc = en.boundingClientRect.width;
      if (visible && running && !raf) raf = w.requestAnimationFrame(frame);
    }).observe(stage);
  }

  // Pornire târzie: modulul a ajuns după `is-playing`. Norul pornește doar dacă animația planului clădirii n-a avansat deloc
  // (încă „pending” sau la 0): apariția CSS, în modul fără nor, n-a început. Altfel `nor-on` ar muta întârzierile la 3300+ ms
  // în mijlocul apariției și macheta ar dispărea și ar reapărea; orice pornire mai târzie lasă macheta în modul fără nor.
  if (scene.classList.contains('is-playing')) {
    var bl = scene.querySelector('[data-el="building"]');
    var an = bl && bl.getAnimations && bl.getAnimations()[0];
    if (an && (an.pending || !an.currentTime)) start();
  }
})(window, document);
