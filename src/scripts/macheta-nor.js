/* Scena „Macheta” cu cameră de dronă (ADR-0021, PROTOTIP pe proto/drona; înlocuiește cronologia din ADR-0020).
   1. Nașterea (o singură rulare, END = 4800 ms de la `is-playing`, sub plafonul de 5 s din ADR-0014): un scaner laser
      scanează terenul (o tură de rază), foile devin pline (CSS), apoi turnul „Spirala” se ridică din puncte etaj cu etaj
      (19 trepte în 2,7 s), iar fiecare etaj trece din puncte în suprafețe imediat după ce s-a așezat. În tot acest timp
      camera se rotește în jurul turnului (CAMERA.birth → 0, ease-out cubic) și se oprește lin pe unghiul de hero.
   2. Orbita la scroll: după naștere, unghiul camerei e o funcție de poziția de scroll prin hero (CAMERA.orbit), amortizată
      cu un filtru exponențial (CAMERA.smoothMs). Fără scroll nu rulează niciun rAF; la unghiul de hero exact se vede SVG-ul
      `.bld` (identic cu posterul), la orice alt unghi turnul desenat live (src/scripts/macheta-tower.js).
   Foile rămân CSS 3D: unghiul ajunge la ele prin `--orb` (pe `.sheets`), deci se rotesc în compozitor, fără repaint.
   Punctele sunt în coordonate de lume (x, y, z, nivel) și se proiectează pe fiecare cadru cu unghiul curent; se desenează
   grupate pe culoare și opacitate (sortare prin numărare), fără strat „copt”, fiindcă și camera se mișcă.
   Plasa: fără motion-ok (reduced-motion), fără JS, fără Path2D sau cu un token ilizibil nu face nimic (CSS-ul face apariția
   în ≤ 750 ms, fără orbită); orice eroare oprește definitiv nașterea și orbita (`die()`), iar macheta rămâne statică. */
import {
  BUILDING_LEVEL, CAMERA, EDGE_OFFSET, LIFT_CQW, MODEL_RATIO, SHEET_BOX, THETA_DEG, TOWER, TOWER_TOP, towerFaces,
} from '../lib/macheta-geometry.js';
import { C0, CP, OX, OY, SHIFT, SP, UNIT, camera, createTower } from './macheta-tower.js';

(function (w, d) {
  'use strict';
  var root = d.documentElement;
  var scene = d.querySelector('[data-scene="macheta"]');
  var stage = scene && scene.querySelector('.macheta-stage');
  var sheets = stage && stage.querySelector('.sheets');
  var mq = w.matchMedia('(min-width: 60rem)');
  if (!stage || !sheets || !w.Path2D || !mq.addEventListener || !root.classList.contains('motion-ok')) return;

  var RAD = Math.PI / 180;
  var CT = Math.cos(THETA_DEG * RAD), ST = Math.sin(THETA_DEG * RAD);
  var SIZE = SHEET_BOX.size * 1000, CX = (SHEET_BOX.left + SHEET_BOX.size / 2) * 1000, CY = SHEET_BOX.top * 1000 * MODEL_RATIO + SIZE / 2;
  var EDGE = [EDGE_OFFSET.x, EDGE_OFFSET.y], LIFT = [LIFT_CQW.mobile * 10, LIFT_CQW.desktop * 10], BLV = BUILDING_LEVEL;
  var STA = [78, -22]; // scanerul pe platou, la dreapta turnului
  // Cronologia (ms de la `is-playing`; aceleași valori în macheta.css). Turnul: 19 trepte (podium, 17 etaje, coroană),
  // pași care se strâng 180 → 120 ms (2,7 s); fiecare etaj devine suprafață la FS + SOLID (în SOLID_D), iar punctele lui
  // se sting la FS + GONE (în GONE_D). Ultima treaptă (coroana) începe la 3650: suprafață la 4450, puncte stinse la 4650.
  var T_SCAN0 = 60, T_SCAN = 950, T_B0 = 950, STEP0 = 180, STEP1 = 120, T_BEAM1 = 3800, END = 4800;
  var SOLID = 420, SOLID_D = 380, GONE = 620, GONE_D = 380;
  var FALL = 300, FRESH = 120, ECHO = 100, SETTLE = 180, DENS = 200;
  var NFL = TOWER.floors + 2, FS = [], TOPZ = [TOWER.podium.height], tt0 = T_B0, k;
  for (k = 0; k < NFL; k++) { FS.push(tt0); tt0 += STEP0 - ((STEP0 - STEP1) * k) / (NFL - 2); }
  for (k = 1; k <= TOWER.floors; k++) TOPZ.push(TOWER.podium.height + k * TOWER.floorHeight);
  TOPZ.push(TOWER_TOP);
  // Foile devin pline (CSS, macheta.css) la 650 + k(80 − 6k) ms; punctele terenului de pe foaia k se sting după 250 ms
  var sheetT = function (lv) { return 650 + lv * (80 - 6 * lv); };
  var RS = 0.5, RW = 500, RH = 450; // rasterul de ID-uri: 0,5 px pe unitate
  // Clase finale: 0 teren, 1 curbă de nivel, 2 sticlă, 3 cadru/placă, 4 muchie, 5 montant/lamelă; culoarea: 0 fg-muted, 1 accent, 2 fg
  var CLC = [0, 1, 0, 0, 2, 0], CLA = [0.32, 0.85, 0.5, 0.3, 0.85, 0.55], CLS = [1, 1.1, 1, 1, 1.2, 1];
  var NA = 17; // trepte de opacitate pentru gruparea desenului (0 … 16 / 16)

  var cv, g, fills, tower, plateau, it, wc, W = 0, H = 0, kp = 1, base = 1, lift = LIFT[mq.matches ? 1 : 0];
  var N = 0, WX, WY, WZ, LV, T0, HF, KD, CL, TF;
  var RX, RY, RWd, RHt, RK, ORD, CNT = new Uint32Array(3 * NA), nR = 0;
  var running = false, dead = false, visible = !w.IntersectionObserver, raf = 0, t0 = 0, lastNow = 0;
  var camOff = 0, orb = 0, orbT = 0, R = 0, cssOrb = '', drawn = NaN, cvOn = false;
  var cc = CT, ss = ST; // unghiul curent al camerei (cos, sin)
  var a0 = Math.atan2(C0[1] - STA[1], C0[0] - STA[0]);

  // Proiecția la unghiul curent (cc, ss), în unități de poster; P0: la unghiul de hero (rasterul de vizibilitate)
  function P(x, y, z, lv) {
    var dx = x - C0[0], dy = y - C0[1];
    return [OX + cc * dx - ss * dy, OY - lv * lift - z * SP + CP * (ss * dx + cc * dy)];
  }
  function P0(x, y, z, lv) { return [CX + CT * x - ST * y, CY - lv * lift + CP * (ST * x + CT * y) - z * SP]; }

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
    var rg = c.getContext('2d', { willReadFrequently: true });
    var col = function (id) { return hx([id & 255, id >> 8, 0], 1); };
    var paths = scene.querySelectorAll('.sheet .face'), mats = [], k2, e, i, j;
    yield;
    // Foile, de jos în sus: ID 60000 + 2k = muchia, 60001 + 2k = fața (la unghiul de hero)
    for (k2 = 0; k2 < paths.length; k2++) {
      var path = new w.Path2D(paths[k2].getAttribute('d'));
      for (e = 0; e < 2; e++) {
        var o = P0(UNIT * (e ? 0 : EDGE[0]) + SHIFT, UNIT * (e ? 0 : EDGE[1]) + SHIFT, 0, k2);
        var m = [CT * UNIT, CP * ST * UNIT, -ST * UNIT, CP * CT * UNIT, o[0], o[1]];
        if (e) mats[k2] = m;
        rg.setTransform(RS * m[0], RS * m[1], RS * m[2], RS * m[3], RS * m[4], RS * m[5]);
        rg.fillStyle = col(60000 + k2 * 2 + e);
        rg.fill(path);
      }
    }
    yield;
    var faces = towerFaces();
    rg.setTransform(RS, 0, 0, RS, 0, 0);
    faces.forEach(function (f) {
      f.sp = f.pts.map(function (q) { return P0(q[0], q[1], q[2], BLV); });
      rg.fillStyle = col(f.id);
      rg.beginPath();
      f.sp.forEach(function (q, n) { if (n) rg.lineTo(q[0], q[1]); else rg.moveTo(q[0], q[1]); });
      rg.closePath();
      rg.fill();
    });
    var img = rg.getImageData(0, 0, RW, RH).data;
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
    var ax = [], ay = [], az = [], al = [], pt = [], ph = [], pk = [], pc = [], pf = [];
    var add = function (x, y, z, lv, t, h, kind, cls, tf) { ax.push(x); ay.push(y); az.push(z); al.push(lv); pt.push(t); ph.push(h); pk.push(kind); pc.push(cls); pf.push(tf); };
    var einv = function (f) { return Math.acos(1 - 2 * f) / Math.PI; };
    var beamT = function (x, y) {
      var f = (Math.atan2(y - STA[1], x - STA[0]) - a0) / (2 * Math.PI);
      f -= Math.floor(f);
      var r = rnd();
      return T_SCAN0 + T_SCAN * einv(f) + r * r * 250;
    };
    yield;
    // Terenul: suprafețele foilor (uniform în plan), în două bucăți
    for (var part = 0; part < 2; part++) {
      var acc = 0;
      for (var tries = 0; tries < 20000 && acc < 560 * dens; tries++) {
        var sk = (rnd() * 6) | 0, u = -15 + rnd() * 460, v = -15 + rnd() * 460;
        var mm = mats[sk], X0 = mm[0] * u + mm[2] * v + mm[4], Y0 = mm[1] * u + mm[3] * v + mm[5];
        if (idAt(X0, Y0) === 60001 + sk * 2) {
          var wx = UNIT * u + SHIFT, wy = UNIT * v + SHIFT;
          add(wx, wy, 0, sk, beamT(wx, wy), 0, 0, 0, sheetT(sk) + 250);
          acc++;
        }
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
        var cx = UNIT * qx + SHIFT, cy = UNIT * qy + SHIFT;
        if (near(X1, Y1, 60001 + k2 * 2)) add(cx, cy, 0, k2, beamT(cx, cy), 0, 0, 1, sheetT(k2) + 250);
      }
    }
    yield;
    // Turnul: suprafețe (după aria proiectată), etaj cu etaj; punctul e luat în lume (fan de triunghiuri pe fața 3D)
    var fallT = function (fl) { return FS[fl] + rnd() * (fl ? 140 : 260); };
    var fallH = function () { return 30 + rnd() * 44; };
    faces.forEach(function (f) {
      var s = f.sp, p = f.pts, dn = (f.kind ? 0.045 : 0.075) * dens;
      for (i = 1; i + 1 < s.length; i++) {
        var a = s[0], b = s[i], cc2 = s[i + 1];
        var ar = Math.abs((b[0] - a[0]) * (cc2[1] - a[1]) - (cc2[0] - a[0]) * (b[1] - a[1])) / 2, n3 = ar * dn;
        n3 = Math.floor(n3) + (rnd() < n3 % 1 ? 1 : 0);
        for (j = 0; j < n3; j++) {
          var uu = rnd(), vv = rnd();
          if (uu + vv > 1) { uu = 1 - uu; vv = 1 - vv; }
          var x = a[0] + (b[0] - a[0]) * uu + (cc2[0] - a[0]) * vv, y = a[1] + (b[1] - a[1]) * uu + (cc2[1] - a[1]) * vv;
          if (idAt(x, y) !== f.id) continue;
          var A = p[0], B = p[i], C = p[i + 1];
          add(A[0] + (B[0] - A[0]) * uu + (C[0] - A[0]) * vv, A[1] + (B[1] - A[1]) * uu + (C[1] - A[1]) * vv,
            A[2] + (B[2] - A[2]) * uu + (C[2] - A[2]) * vv, BLV, fallT(f.fl), fallH(), 1, f.kind ? 3 : 2, FS[f.fl] + GONE);
        }
      }
    });
    yield;
    // Muchiile, montanții și lamelele: 60% cad cu etajul, 40% apar pe loc mai târziu (muchiile se îndesesc)
    var seg = function (A, B, fid, fl, cls, step) {
      var a = P0(A[0], A[1], A[2], BLV), b = P0(B[0], B[1], B[2], BLV), n4 = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) / step) * dens));
      for (var q = 0; q < n4; q++) {
        var tq = (q + rnd() * 0.9) / n4, x = a[0] + (b[0] - a[0]) * tq, y = a[1] + (b[1] - a[1]) * tq;
        if (!near(x, y, fid)) continue;
        var X2 = A[0] + (B[0] - A[0]) * tq, Y2 = A[1] + (B[1] - A[1]) * tq, Z2 = A[2] + (B[2] - A[2]) * tq;
        if (rnd() < 0.4) add(X2, Y2, Z2, BLV, FS[fl] + 330 + rnd() * 240, 0, 2, cls, FS[fl] + GONE);
        else add(X2, Y2, Z2, BLV, fallT(fl), fallH(), 1, cls, FS[fl] + GONE);
      }
    };
    faces.forEach(function (f) {
      var p = f.pts, n5 = p.length;
      for (i = 0; i < n5; i++) seg(p[i], p[(i + 1) % n5], f.id, f.fl, 4, 3.6);
      if (f.kind || n5 !== 4) return;
      var A = p[0], B = p[1], z0 = p[0][2], z1 = p[2][2] - (f.o.cut || 0), L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (f.o.mull) {
        var km = Math.max(1, Math.round(L / f.o.mull));
        for (j = 1; j < km; j++) { var tx = A[0] + (B[0] - A[0]) * j / km, ty = A[1] + (B[1] - A[1]) * j / km; seg([tx, ty, z0], [tx, ty, z1], f.id, f.fl, 5, 5); }
      }
      if (f.o.louver) for (var zl = z0 + f.o.louver; zl < z1 - 0.5; zl += f.o.louver) seg([A[0], A[1], zl], [B[0], B[1], zl], f.id, f.fl, 5, 4.6);
    });
    yield;
    // Ordinea după momentul apariției: bucla de desen se oprește la primul punct încă neapărut
    var n6 = pt.length, ord = new Uint32Array(n6);
    for (i = 0; i < n6; i++) ord[i] = i;
    ord.sort(function (p1, p2) { return pt[p1] - pt[p2]; });
    var pick = function (src, Typed) { var out = new Typed(n6); for (var q = 0; q < n6; q++) out[q] = src[ord[q]]; return out; };
    WX = pick(ax, Float32Array); WY = pick(ay, Float32Array); WZ = pick(az, Float32Array); LV = pick(al, Uint8Array);
    T0 = pick(pt, Float32Array); HF = pick(ph, Float32Array); KD = pick(pk, Uint8Array); CL = pick(pc, Uint8Array); TF = pick(pf, Float32Array);
    RX = new Float32Array(2 * n6); RY = new Float32Array(2 * n6); RWd = new Float32Array(2 * n6); RHt = new Float32Array(2 * n6);
    RK = new Uint8Array(2 * n6); ORD = new Uint32Array(2 * n6);
    N = n6;
    scene.setAttribute('data-nor-n', String(N));
  }

  // Culoarea unui token, ca [r, g, b] (hex cu 3, 4, 6 sau 8 cifre, rgb/rgba); altceva: null, iar scena rămâne statică.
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
  function hx(c, a) {
    return '#' + (0x1000000 | (c[0] << 16) | (c[1] << 8) | c[2]).toString(16).slice(1) + (0x100 | Math.round(a * 255)).toString(16).slice(1);
  }

  // Starea unui punct: alfa în accent (ecou / cădere / proaspăt), alfa în culoarea clasei, căderea rămasă și dâra
  var sA = 0, sC = 0, sY = 0, sL = 0;
  function state(i, tt) {
    var dt = tt - T0[i], kd = KD[i], p, q;
    sY = 0;
    sL = 0;
    if (kd === 0) {
      if (dt < ECHO) { sA = 0.9 * dt / ECHO; sC = 0; } else if (dt < ECHO + SETTLE) { p = (dt - ECHO) / SETTLE; sA = 0.9 * (1 - p); sC = CLA[CL[i]] * p; } else { sA = 0; sC = CLA[CL[i]]; }
    } else if (kd === 1) {
      if (dt < FALL) { p = dt / FALL; q = 1 - p; sY = HF[i] * q * q * q; sL = 7 * q * q; sA = 0.3 + 0.55 * p; sC = 0; } else if (dt < FALL + FRESH) { p = (dt - FALL) / FRESH; sA = 0.85 * (1 - p); sC = CLA[CL[i]] * p; } else { sA = 0; sC = CLA[CL[i]]; }
    } else { sA = 0; sC = CLA[CL[i]] * Math.min(1, dt / DENS); }
  }
  function emit(x, y, wd, ht, c, a) {
    if (a <= 0.03) return;
    var b = Math.round(Math.min(1, a) * (NA - 1));
    if (!b) return;
    RX[nR] = x; RY[nR] = y; RWd[nR] = wd; RHt[nR] = ht; RK[nR] = c * NA + b; nR++;
  }
  function beam(tt) {
    if (tt > T_BEAM1 + 300) return;
    var al = tt < T_SCAN0 + 200 ? Math.max(0, (tt - T_SCAN0) / 200) : tt > T_BEAM1 ? 1 - (tt - T_BEAM1) / 300 : 1;
    if (al <= 0) return;
    var hd = P(STA[0], STA[1], 15, BLV), dir, tg = null, ang, e2 = 0, dist = 0;
    var sweep = function (t) {
      var p = Math.min(1, Math.max(0, (t - T_SCAN0) / T_SCAN));
      ang = a0 + Math.PI * (1 - Math.cos(Math.PI * p));
      var e = P(STA[0] + Math.cos(ang) * 700, STA[1] + Math.sin(ang) * 700, 0, BLV);
      return [e[0] - hd[0], e[1] - hd[1]];
    };
    if (tt < T_SCAN0 + T_SCAN) dir = sweep(tt);
    else {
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
    var a = Math.atan2(dir[1], dir[0]), Rb = (520 * (1 - e2) + dist * 1.04 * e2) * kp, hx0 = hd[0] * kp, hy0 = hd[1] * kp;
    var wedge = function (a1, a2, alpha) {
      g.globalAlpha = alpha;
      g.beginPath();
      g.moveTo(hx0, hy0);
      g.lineTo(hx0 + Math.cos(a1) * Rb, hy0 + Math.sin(a1) * Rb);
      g.lineTo(hx0 + Math.cos(a2) * Rb, hy0 + Math.sin(a2) * Rb);
      g.closePath();
      g.fill();
    };
    g.fillStyle = fills[1];
    wedge(a - 0.06, a + 0.06, 0.12 * al);
    if (e2 < 1) {
      var sg = tt < T_SCAN0 + T_SCAN / 2 ? 1 : -1, ga = al * (1 - e2);
      wedge(a - sg * 0.06, a - sg * 0.18, 0.05 * ga);
      wedge(a - sg * 0.18, a - sg * 0.3, 0.025 * ga);
    }
    g.globalAlpha = 0.55 * al;
    g.strokeStyle = fills[1];
    g.lineWidth = base * 0.85;
    g.beginPath();
    g.moveTo(hx0, hy0);
    g.lineTo(hx0 + Math.cos(a) * Rb, hy0 + Math.sin(a) * Rb);
    g.stroke();
    if (tg) {
      g.globalAlpha = 0.9 * al * e2;
      g.fillRect(tg[0] * kp - base * 1.6, tg[1] * kp - base * 1.6, base * 3.2, base * 3.2);
    }
    g.globalAlpha = al;
    g.strokeStyle = fills[2];
    g.lineWidth = base * 0.95;
    g.beginPath();
    for (var l = 0; l < 3; l++) {
      var ft = P(STA[0] + Math.cos(l * 2.1) * 7, STA[1] + Math.sin(l * 2.1) * 7, 0, BLV);
      g.moveTo(hx0, hy0);
      g.lineTo(ft[0] * kp, ft[1] * kp);
    }
    g.stroke();
    g.fillStyle = fills[2];
    g.fillRect(hx0 - 3 * base, hy0 - 4 * base, 6 * base, 5 * base);
    g.globalAlpha = 1;
  }
  // Opacitatea suprafețelor treptei fl în timpul nașterii
  function solidAt(tt) {
    return function (fl) { var p = (tt - FS[fl] - SOLID) / SOLID_D; return p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p); };
  }
  // Un cadru al nașterii: turnul plin (treptele gata), apoi punctele, grupate pe culoare și opacitate, apoi raza
  function renderBirth(tt) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    var cam = camera(camOff + orb, kp, lift);
    tower.draw(g, cam, plateau, solidAt(tt));
    nR = 0;
    var i, x, y, fo, fade, sx, sy, s;
    var oxk = OX * kp, c0x = C0[0], c0y = C0[1], ck = cc * kp, sk = ss * kp, cpk = CP * kp, spk = SP * kp, oyk = OY * kp, lk = lift * kp;
    for (i = 0; i < N; i++) {
      if (T0[i] > tt) break;
      fo = tt - TF[i];
      if (fo >= GONE_D) continue;
      fade = fo > 0 ? 1 - fo / GONE_D : 1;
      state(i, tt);
      x = WX[i] - c0x;
      y = WY[i] - c0y;
      sx = oxk + ck * x - sk * y;
      sy = oyk - LV[i] * lk - WZ[i] * spk + cpk * (ss * x + cc * y) - sY * kp;
      if (sA > 0) { s = base * 1.1; emit(sx - s / 2, sy - s / 2 - sL * kp, s, s + sL * kp, 1, sA * fade); }
      if (sC > 0) { s = base * CLS[CL[i]]; emit(sx - s / 2, sy - s / 2, s, s, CLC[CL[i]], sC * fade); }
    }
    // sortare prin numărare după cheie (culoare × opacitate), apoi câte o schimbare de stare pe cheie
    CNT.fill(0);
    for (i = 0; i < nR; i++) CNT[RK[i]]++;
    var acc = 0, kk, n;
    for (kk = 0; kk < CNT.length; kk++) { n = CNT[kk]; CNT[kk] = acc; acc += n; }
    for (i = 0; i < nR; i++) ORD[CNT[RK[i]]++] = i;
    var cur = -1;
    for (i = 0; i < nR; i++) {
      var r = ORD[i], key = RK[r];
      if (key !== cur) { cur = key; g.fillStyle = fills[(key / NA) | 0]; g.globalAlpha = (key % NA) / (NA - 1); }
      g.fillRect(RX[r], RY[r], RWd[r], RHt[r]);
    }
    g.globalAlpha = 1;
    beam(tt);
  }
  // Turnul singur, la unghiul curent (orbita, după naștere)
  function renderTower() {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    tower.draw(g, camera(camOff + orb, kp, lift), plateau, null);
  }
  function showCanvas(on) {
    if (on === cvOn) return;
    cvOn = on;
    cv.hidden = !on;
  }

  function scrollTarget() {
    var y = w.scrollY || 0;
    return R > 0 ? CAMERA.orbit * Math.min(1, Math.max(0, y / R)) : 0;
  }
  function setOrb(v) {
    var s = v.toFixed(2) + 'deg';
    if (s !== cssOrb) { sheets.style.setProperty('--orb', s); cssOrb = s; }
  }

  function frame(now) {
    raf = 0;
    if (dead) return;
    try {
      var dt = lastNow ? Math.min(100, now - lastNow) : 16.7;
      lastNow = now;
      orbT = scrollTarget();
      if (!visible || Math.abs(orbT - orb) < 0.005) orb = orbT;
      else orb += (orbT - orb) * (1 - Math.exp(-dt / CAMERA.smoothMs));
      var settled = orb === orbT;
      if (running) {
        var t = (d.timeline && d.timeline.currentTime != null ? d.timeline.currentTime : now) - t0;
        if (t >= END) finish();
        else {
          var p = Math.max(0, Math.min(1, t / CAMERA.birthMs)), q = 1 - p;
          camOff = CAMERA.birth * q * q * q;
          var th = (THETA_DEG + camOff + orb) * RAD;
          cc = Math.cos(th);
          ss = Math.sin(th);
          setOrb(camOff + orb);
          if (it && it.next().done) it = null; // o bucată de generare pe cadru
          if (!it && visible) renderBirth(t < 0 ? 0 : t);
        }
      }
      if (!running) {
        camOff = 0;
        setOrb(orb);
        orbit();
      }
      if (running || !settled) { if (visible) raf = w.requestAnimationFrame(frame); }
      else lastNow = 0;
    } catch (e) {
      die();
    }
  }
  // După naștere: la unghiul de hero se vede SVG-ul `.bld`; la orice alt unghi, turnul desenat live
  function orbit() {
    if (!cv || !scene.classList.contains('is-done')) return;
    if (orb === 0) {
      showCanvas(false);
      stage.classList.remove('orb-on');
      drawn = NaN;
      return;
    }
    if (!visible) return;
    if (orb !== drawn || !cvOn) {
      var th = (THETA_DEG + orb) * RAD;
      cc = Math.cos(th);
      ss = Math.sin(th);
      renderTower();
      drawn = orb;
    }
    showCanvas(true);
    stage.classList.add('orb-on');
  }
  function kick() {
    if (dead || raf || !cv) return;
    if (!running && !scene.classList.contains('is-done')) return;
    raf = w.requestAnimationFrame(frame);
  }

  function size() {
    var cw = wc || stage.clientWidth, dpr = Math.min(2, w.devicePixelRatio || 1);
    var nw = Math.round(cw * dpr), nh = Math.round(cw * MODEL_RATIO * dpr);
    if (nw !== W || nh !== H) { W = cv.width = nw; H = cv.height = nh; drawn = NaN; }
    kp = W / 1000;
    base = 1.05 * dpr;
    lift = LIFT[mq.matches ? 1 : 0];
  }
  // R: scroll-ul la care orbita e completă; citit doar la încărcare și la redimensionare, niciodată pe scroll.
  // Macheta fixată (sticky, așezarea b): textul urcă peste ea; R = ¾ din drumul textului până sub meniu (mai rămâne o
  // bandă vizibilă). Altfel: când mai rămâne vizibil un sfert din machetă sub meniu (baza machetei − meniul − ¼ din înălțime).
  function measure() {
    var media = scene.parentElement, y = w.scrollY || 0;
    var cs = media && w.getComputedStyle(media);
    var top = parseFloat(w.getComputedStyle(root).getPropertyValue('--nav-h')) || 0;
    var copy = media && media.parentElement.querySelector('.hero-copy');
    if (cs && cs.position === 'sticky' && copy) {
      R = 0.75 * (copy.getBoundingClientRect().top + y - top);
    } else {
      var b = stage.getBoundingClientRect();
      R = b.bottom + y - top - b.height / 4;
    }
    R = Math.max(1, R);
  }

  function init() {
    var cs = w.getComputedStyle(root);
    var tok = function (t) { var c = parseColor(cs.getPropertyValue('--color-' + t)); return c ? hx(c, 1) : null; };
    var cols = ['fg-muted', 'accent', 'fg'].map(tok);
    if (!cols.every(Boolean)) throw new Error('token');
    fills = cols;
    tower = createTower(tok);
    var top = scene.querySelectorAll('.sheet .face');
    plateau = new w.Path2D(top[top.length - 1].getAttribute('d'));
    var c = d.createElement('canvas');
    c.className = 'nor';
    c.setAttribute('aria-hidden', 'true');
    c.hidden = true;
    g = c.getContext('2d');
    if (!g) throw new Error('2d');
    stage.appendChild(c);
    cv = c;
    measure();
  }

  function start() {
    if (dead) return;
    try {
      if (!cv) init();
      size();
      if (!N && !it) it = gen();
      running = true;
      stage.classList.add('nor-on');
      showCanvas(true);
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, W, H);
      // CSS-ul a pornit în cadrul în care s-a pus `is-playing`: ceasul nașterii pornește din același cadru
      t0 = d.timeline && d.timeline.currentTime != null ? d.timeline.currentTime : performance.now();
      lastNow = 0;
      if (raf) w.cancelAnimationFrame(raf);
      raf = 0;
      kick();
    } catch (e) {
      die();
    }
  }
  // Sfârșitul nașterii (END sau `is-playing` scos de poartă): camera e pe unghiul de hero (plus orbita), turnul complet
  function finish() {
    running = false;
    camOff = 0;
    stage.classList.remove('nor-on');
    if (it || !N) { showCanvas(false); return; } // generarea n-a terminat: rămâne SVG-ul
    var th = (THETA_DEG + orb) * RAD;
    cc = Math.cos(th);
    ss = Math.sin(th);
    renderTower();
    drawn = orb;
  }
  function die() {
    dead = true;
    running = false;
    if (raf) w.cancelAnimationFrame(raf);
    raf = 0;
    stage.classList.remove('nor-on', 'orb-on');
    sheets.style.removeProperty('--orb');
    if (cv) { cv.hidden = true; cv.width = cv.height = 0; }
  }

  new w.MutationObserver(function () {
    var c = scene.classList;
    if (c.contains('is-playing')) { if (!running) start(); } else if (running) finish();
    if (c.contains('is-done')) kick();
  }).observe(scene, { attributes: true, attributeFilter: ['class'] });

  // Pragul de 960 px schimbat: ridicarea nivelelor se schimbă; nașterea se încheie curat, orbita se redesenează
  mq.addEventListener('change', function () { if (running) finish(); if (cv) { size(); measure(); drawn = NaN; kick(); } });
  w.addEventListener('scroll', kick, { passive: true });
  w.addEventListener('resize', function () { if (cv && !dead) { wc = 0; size(); measure(); drawn = NaN; kick(); } });

  if (w.IntersectionObserver) {
    new w.IntersectionObserver(function (es) {
      var en = es[es.length - 1];
      visible = en.isIntersecting;
      wc = en.boundingClientRect.width;
      if (cv && Math.round(wc * Math.min(2, w.devicePixelRatio || 1)) !== W) size();
      if (visible) kick();
    }).observe(stage);
  }

  // Diagnostic (doar cu ?drona-diag=1): desenează turnul live la `deg` față de hero, pentru măsurarea diferenței de pixeli
  if (/[?&]drona-diag=1(?:&|$)/.test(w.location.search)) {
    w.__drona = function (deg) {
      if (!cv) init();
      size();
      var th = (THETA_DEG + deg) * RAD;
      cc = Math.cos(th);
      ss = Math.sin(th);
      renderTower();
      showCanvas(true);
      stage.classList.add('orb-on');
      return W;
    };
  }

  // Pornire târzie: modulul a ajuns după `is-playing`; nașterea pornește doar dacă animația planului n-a avansat deloc
  if (scene.classList.contains('is-playing')) {
    var bl = scene.querySelector('[data-el="building"]');
    var an = bl && bl.getAnimations && bl.getAnimations()[0];
    if (an && (an.pending || !an.currentTime)) start();
  } else if (scene.classList.contains('is-done')) {
    try { init(); size(); kick(); } catch (e) { die(); }
  }
})(window, document);
