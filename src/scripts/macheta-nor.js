/* Scena „Macheta” cu cameră de dronă, în buclă (ADR-0021; schimbă ADR-0020 și ADR-0014).
   Un ciclu: clădirea „Bucla” se naște din nor (puncte care cad corp cu corp și trec în suprafețe), stă 3 s în starea finală,
   apoi se dizolvă înapoi în puncte (de sus în jos, punctele se ridică și se sting) și renaște. Primul ciclu începe cu
   scanarea terenului; terenul rămâne apoi plin. Camera se rotește cu viteză constantă, în același sens, deci nu sare între
   cicluri; scroll-ul adaugă un decalaj amortizat. Toate duratele și formulele camerei: src/lib/macheta-timeline.js.
   Contractul cu poarta (public/js/macheta.v1.js) rămâne: `is-playing` → `animationend` pe `.bplane` (4800 ms) → `is-done`;
   primul ciclu e sincron cu animațiile CSS (foile pline), după `is-done` bucla continuă doar în JS, pe canvas.
   Bucla avansează doar cât scena e în ecran (IntersectionObserver) și tab-ul e vizibil; altfel 0 rAF și ceasul buclei stă.
   Foile rămân CSS 3D: unghiul ajunge la ele prin `--orb` (pe `.sheets`), deci se rotesc în compozitor. Clădirea e desenată
   pe canvas la orice unghi (src/scripts/macheta-tower.js); cât bucla e vie, SVG-ul `.bld` e ascuns (`live-on`).
   Plasa: fără motion-ok (reduced-motion), fără JS, fără Path2D sau cu un token ilizibil nu face nimic (macheta statică,
   CSS-ul o arată în ≤ 750 ms); orice eroare oprește definitiv bucla (`die()`) și lasă macheta statică, cu SVG-ul. */
import {
  AXIS_X, AXIS_Y, BUILDING_LEVEL, CP, EDGE, FL, LIFT, MODEL_RATIO, SP, THETA_DEG, camera,
} from '../lib/macheta-geometry.js';
import {
  CAMERA, DENS, DIN, DISS, DPRE, DRISE, DSOLID, DSTEP, DZ, DZ0, ECHO, END, FALL, FRESH, FS, GONE, GONE_D,
  NFL, PTS_END, REB, SETTLE, SHEET_FADE, SOLID, SOLID_D, T_BEAM1, T_SCAN, T_SCAN0, cameraDeg, phase, scrollOrbit,
  sheetT, slewOrbit,
} from '../lib/macheta-timeline.js';
import { facesOf, order } from '../lib/macheta-paint.js';
import { SMALL_SCENE, createTower } from './macheta-tower.js';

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
  var BLV = BUILDING_LEVEL;
  var STA = [4, -25]; // scanerul pe platou, în curtea clădirii
  // Cronologia (nașterea, starea finală, dizolvarea, bucla) și camera: src/lib/macheta-timeline.js; în primul ciclu, ms de
  // la `is-playing`, sincron cu macheta.css (END = durata lui `macheta-hold`, SHEET_FILL = întârzierile foilor).
  var RS = 0.5, RW = 500, RH = 450; // rasterul de ID-uri: 0,5 px pe unitate
  // Clase finale: 0 teren, 1 curbă de nivel, 2 sticlă, 3 cadru/placă, 4 muchie; culoarea: 0 fg-muted, 1 accent, 2 fg
  var CLC = [0, 1, 0, 0, 2], CLA = [0.32, 0.85, 0.5, 0.3, 0.85], CLS = [1, 1.1, 1, 1, 1.2];
  var NA = 17; // trepte de opacitate pentru gruparea desenului (0 … 16 / 16)

  var cv, g, fills, tower, plateau, aim, it, wc, W = 0, H = 0, kp = 1, base = 1, small = false;
  var N = 0, WX, WY, WZ, LV, T0, HF, KD, CL, TF, FLR;
  var RX, RY, RWd, RHt, RK, ORD, CNT = new Uint32Array(3 * NA), nR = 0;
  var looping = false, dead = false, shown = false, visible = !w.IntersectionObserver, raf = 0, t0 = 0, lastNow = 0, lt = 0;
  var camOff = 0, orb = 0, R = 0, cssOrb = '';
  var cc = CT, ss = ST; // unghiul curent al camerei (cos, sin)
  var a0 = Math.atan2(-STA[1], -STA[0]); // scanarea pornește spre axa orbitei

  // Punctul (x, y, z) de pe foaia `lv`, în unități de machetă: la unghiul curent (P), la cel de hero (P0)
  function P(x, y, z, lv) {
    return [AXIS_X + cc * x - ss * y, AXIS_Y + (BLV - lv) * LIFT - z * SP + CP * (ss * x + cc * y)];
  }
  function P0(x, y, z, lv) { return [AXIS_X + CT * x - ST * y, AXIS_Y + (BLV - lv) * LIFT - z * SP + CP * (ST * x + CT * y)]; }
  /** Conturul unei foi (atributul `d`, poligon cu perechi absolute) ca listă de puncte. */
  function outline(path) {
    var n = path.getAttribute('d').match(/-?[\d.]+/g).map(Number), out = [], i;
    for (i = 0; i + 1 < n.length; i += 2) out.push([n[i], n[i + 1], 0]);
    return out;
  }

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
    for (k2 = 0; k2 < paths.length; k2++) {
      var path = new w.Path2D(paths[k2].getAttribute('d'));
      for (e = 0; e < 2; e++) { // 0 = muchia (coborâtă), 1 = foaia
        var o = P0(0, 0, 0, k2);
        var m = [CT, CP * ST, -ST, CP * CT, o[0], o[1] + (e ? 0 : EDGE)];
        if (e) mats[k2] = m;
        rg.setTransform(RS * m[0], RS * m[1], RS * m[2], RS * m[3], RS * m[4], RS * m[5]);
        rg.fillStyle = col(60000 + k2 * 2 + e);
        rg.fill(path);
      }
    }
    yield;
    // fețele clădirii văzute din unghiul de hero, în ordinea de desen (cele din spate sunt acoperite în raster)
    var cam0 = camera(0), faces = [];
    order(tower.solids, tower.rel, cam0).res.forEach(function (n) {
      var s = tower.solids[n];
      facesOf(s).forEach(function (f) {
        if (f.n[0] * cam0.v[0] + f.n[1] * cam0.v[1] + f.n[2] * cam0.v[2] <= 1e-6) return;
        faces.push({ pts: f.pts, id: faces.length + 1, fl: s.fl, glass: s.mat === 'glass' && !f.roof });
      });
    });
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
    var ax = [], ay = [], az = [], al = [], pt = [], ph = [], pk = [], pc = [], pf = [], pl = [];
    var add = function (x, y, z, lv, t, h, kind, cls, fl) {
      ax.push(x); ay.push(y); az.push(z); al.push(lv); pt.push(t); ph.push(h); pk.push(kind); pc.push(cls); pl.push(fl);
      pf.push(kind ? FS[fl] + GONE : sheetT(lv) + SHEET_FADE);
    };
    var einv = function (f) { return Math.acos(1 - 2 * f) / Math.PI; };
    var beamT = function (x, y) {
      var f = (Math.atan2(y - STA[1], x - STA[0]) - a0) / (2 * Math.PI);
      f -= Math.floor(f);
      var r = rnd();
      return T_SCAN0 + T_SCAN * einv(f) + r * r * 250;
    };
    yield;
    for (var part = 0; part < 2; part++) {
      var acc = 0;
      for (var tries = 0; tries < 20000 && acc < 560 * dens; tries++) {
        var sk = (rnd() * 6) | 0, u = -450 + rnd() * 900, v = -450 + rnd() * 900;
        var mm = mats[sk], X0 = mm[0] * u + mm[2] * v + mm[4], Y0 = mm[1] * u + mm[3] * v + mm[5];
        if (idAt(X0, Y0) === 60001 + sk * 2) {
          add(u, v, 0, sk, beamT(u, v), 0, 0, 0, 255);
          acc++;
        }
      }
      yield;
    }
    for (k2 = 0; k2 < paths.length; k2++) {
      var ring = outline(paths[k2]), lx = ring.map(function (q) { return q[0]; }), ly = ring.map(function (q) { return q[1]; }), cum = [0];
      lx.push(lx[0]);
      ly.push(ly[0]);
      for (i = 1; i < lx.length; i++) cum.push(cum[i - 1] + Math.hypot(lx[i] - lx[i - 1], ly[i] - ly[i - 1]));
      var len = cum[cum.length - 1], n2 = Math.round((len / 4.8) * dens), seg0 = 1, m2 = mats[k2];
      for (j = 0; j < n2; j++) {
        var sL = ((j + rnd() * 0.8) / n2) * len;
        while (seg0 < cum.length - 1 && cum[seg0] < sL) seg0++;
        var fL = (sL - cum[seg0 - 1]) / (cum[seg0] - cum[seg0 - 1] || 1), qx = lx[seg0 - 1] + (lx[seg0] - lx[seg0 - 1]) * fL, qy = ly[seg0 - 1] + (ly[seg0] - ly[seg0 - 1]) * fL;
        var X1 = m2[0] * qx + m2[2] * qy + m2[4], Y1 = m2[1] * qx + m2[3] * qy + m2[5];
        if (near(X1, Y1, 60001 + k2 * 2)) add(qx, qy, 0, k2, beamT(qx, qy), 0, 0, 1, 255);
      }
    }
    yield;
    var fallT = function (fl) { return FS[fl] + rnd() * (fl ? 140 : 260); };
    var fallH = function () { return 30 + rnd() * 44; };
    faces.forEach(function (f) {
      var s = f.sp, p = f.pts, dn = (f.glass ? 0.075 : 0.045) * dens;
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
            A[2] + (B[2] - A[2]) * uu + (C[2] - A[2]) * vv, BLV, fallT(f.fl), fallH(), 1, f.glass ? 2 : 3, f.fl);
        }
      }
    });
    yield;
    var seg = function (A, B, fid, fl, cls, step) {
      var a = P0(A[0], A[1], A[2], BLV), b = P0(B[0], B[1], B[2], BLV), n4 = Math.max(1, Math.round((Math.hypot(b[0] - a[0], b[1] - a[1]) / step) * dens));
      for (var q = 0; q < n4; q++) {
        var tq = (q + rnd() * 0.9) / n4, x = a[0] + (b[0] - a[0]) * tq, y = a[1] + (b[1] - a[1]) * tq;
        if (!near(x, y, fid)) continue;
        var X2 = A[0] + (B[0] - A[0]) * tq, Y2 = A[1] + (B[1] - A[1]) * tq, Z2 = A[2] + (B[2] - A[2]) * tq;
        if (rnd() < 0.4) add(X2, Y2, Z2, BLV, FS[fl] + 330 + rnd() * 240, fallH(), 2, cls, fl);
        else add(X2, Y2, Z2, BLV, fallT(fl), fallH(), 1, cls, fl);
      }
    };
    faces.forEach(function (f) {
      var p = f.pts, n5 = p.length;
      for (i = 0; i < n5; i++) seg(p[i], p[(i + 1) % n5], f.id, f.fl, 4, 3.6);
    });
    yield;
    var n6 = pt.length, ord = new Uint32Array(n6);
    for (i = 0; i < n6; i++) ord[i] = i;
    ord.sort(function (p1, p2) { return pt[p1] - pt[p2]; });
    var pick = function (src, Typed) { var out = new Typed(n6); for (var q = 0; q < n6; q++) out[q] = src[ord[q]]; return out; };
    WX = pick(ax, Float32Array); WY = pick(ay, Float32Array); WZ = pick(az, Float32Array); LV = pick(al, Uint8Array);
    T0 = pick(pt, Float32Array); HF = pick(ph, Float32Array); KD = pick(pk, Uint8Array); CL = pick(pc, Uint8Array);
    TF = pick(pf, Float32Array); FLR = pick(pl, Uint8Array);
    RX = new Float32Array(2 * n6); RY = new Float32Array(2 * n6); RWd = new Float32Array(2 * n6); RHt = new Float32Array(2 * n6);
    RK = new Uint8Array(2 * n6); ORD = new Uint32Array(2 * n6);
    N = n6;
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
  var smooth = function (p) { return p <= 0 ? 0 : p >= 1 ? 1 : p * p * (3 - 2 * p); };

  // Starea unui punct la naștere: alfa în accent (ecou / cădere / proaspăt), alfa în culoarea clasei, căderea rămasă și dâra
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
  // Sortare prin numărare după cheie (culoare × opacitate), apoi câte o schimbare de stare pe cheie
  function drawRects() {
    var i, acc = 0, kk, n, cur = -1;
    CNT.fill(0);
    for (i = 0; i < nR; i++) CNT[RK[i]]++;
    for (kk = 0; kk < CNT.length; kk++) { n = CNT[kk]; CNT[kk] = acc; acc += n; }
    for (i = 0; i < nR; i++) ORD[CNT[RK[i]]++] = i;
    for (i = 0; i < nR; i++) {
      var r = ORD[i], key = RK[r];
      if (key !== cur) { cur = key; g.fillStyle = fills[(key / NA) | 0]; g.globalAlpha = (key % NA) / (NA - 1); }
      g.fillRect(RX[r], RY[r], RWd[r], RHt[r]);
    }
    g.globalAlpha = 1;
    nR = 0;
  }
  // Ținta razei: corpul care se naște (centrul de sus al sticlei lui). Pe o treaptă cu mai multe corpuri, raza
  // pendulează între primul și ultimul (treapta 3 are c2, w2, w3 și c4: între c2 și c4).
  // Trecerea de la o treaptă la următoarea durează 160 ms.
  function targets(solids) {
    var groups = [];
    solids.forEach(function (s) {
      if (s.mat !== 'glass') return;
      var x = 0, y = 0;
      s.poly.forEach(function (q) { x += q[0] / s.poly.length; y += q[1] / s.poly.length; });
      var z = s.zt[0] + s.zt[1] * x + s.zt[2] * y, gr = groups.filter(function (g1) { return g1.fl === s.fl; })[0];
      if (gr) gr.b = [x, y, z];
      else groups.push({ fl: s.fl, a: [x, y, z], b: [x, y, z] });
    });
    return groups.sort(function (p, q) { return p.fl - q.fl; });
  }
  function target(tt) {
    var k = 0;
    while (k + 1 < aim.length && FS[aim[k + 1].fl] + 200 <= tt) k++;
    var at = function (gr) {
      var sw = Math.sin((tt - T_SCAN0 - T_SCAN) / 170), m = gr.a === gr.b ? 0 : 0.5 + 0.5 * sw;
      var j = gr.a === gr.b ? sw * 34 : 0;
      return [gr.a[0] + (gr.b[0] - gr.a[0]) * m + j * 0.6, gr.a[1] + (gr.b[1] - gr.a[1]) * m - j * 0.8, gr.a[2] + (gr.b[2] - gr.a[2]) * m];
    };
    var now = at(aim[k]), u = k ? smooth((tt - FS[aim[k].fl] - 200) / 160) : 1;
    if (u >= 1) return now;
    var was = at(aim[k - 1]);
    return [was[0] + (now[0] - was[0]) * u, was[1] + (now[1] - was[1]) * u, was[2] + (now[2] - was[2]) * u];
  }
  // Raza scanerului: în primul ciclu face tura terenului, apoi trece pe clădire; în ciclurile următoare urcă direct pe clădire
  function beam(tt, mult, noSweep) {
    if (tt > T_BEAM1 + 300) return;
    var al = (tt < T_SCAN0 + 200 ? Math.max(0, (tt - T_SCAN0) / 200) : tt > T_BEAM1 ? 1 - (tt - T_BEAM1) / 300 : 1) * mult;
    if (al <= 0) return;
    var hd = P(STA[0], STA[1], 15, BLV), dir, tg = null, ang, e2 = 0, dist = 0;
    var sweep = function (t) {
      var p = Math.min(1, Math.max(0, (t - T_SCAN0) / T_SCAN));
      ang = a0 + Math.PI * (1 - Math.cos(Math.PI * p));
      var e = P(STA[0] + Math.cos(ang) * 700, STA[1] + Math.sin(ang) * 700, 0, BLV);
      return [e[0] - hd[0], e[1] - hd[1]];
    };
    if (!noSweep && tt < T_SCAN0 + T_SCAN) dir = sweep(tt);
    else {
      var t3 = target(tt);
      tg = P(t3[0], t3[1], t3[2], BLV);
      dir = [tg[0] - hd[0], tg[1] - hd[1]];
      dist = Math.hypot(dir[0], dir[1]);
      var bl = noSweep ? 1 : (tt - T_SCAN0 - T_SCAN) / 200;
      e2 = 1;
      if (bl < 1) {
        var s0 = sweep(T_SCAN0 + T_SCAN), l0 = Math.hypot(s0[0], s0[1]), l1 = Math.hypot(dir[0], dir[1]);
        e2 = bl * bl * (3 - 2 * bl);
        dir = [s0[0] / l0 * (1 - e2) + dir[0] / l1 * e2, s0[1] / l0 * (1 - e2) + dir[1] / l1 * e2];
      }
    }
    var a = Math.atan2(dir[1], dir[0]), Rb = (520 * (1 - e2) + dist * 1.04 * e2) * kp, hx0 = hd[0] * kp, hy0 = hd[1] * kp;
    // Raza mai lungă decât scena ar fi tăiată drept de marginea canvasului: se termină la margine, estompată
    var ink = fills[1];
    var toEdge = function (ang) {
      var cx = Math.cos(ang), cy = Math.sin(ang);
      return Math.min(cx > 0 ? (W - hx0) / cx : cx < 0 ? -hx0 / cx : Infinity, cy > 0 ? (H - hy0) / cy : cy < 0 ? -hy0 / cy : Infinity);
    };
    var end = Math.min(toEdge(a - 0.06), toEdge(a), toEdge(a + 0.06));
    if (end > 0 && end < Rb) {
      Rb = end;
      ink = g.createRadialGradient(hx0, hy0, end * 0.65, hx0, hy0, end);
      ink.addColorStop(0, fills[1]);
      ink.addColorStop(1, fills[1].slice(0, 7) + '00');
    }
    var wedge = function (a1, a2, alpha) {
      g.globalAlpha = alpha;
      g.beginPath();
      g.moveTo(hx0, hy0);
      g.lineTo(hx0 + Math.cos(a1) * Rb, hy0 + Math.sin(a1) * Rb);
      g.lineTo(hx0 + Math.cos(a2) * Rb, hy0 + Math.sin(a2) * Rb);
      g.closePath();
      g.fill();
    };
    g.fillStyle = ink;
    wedge(a - 0.06, a + 0.06, 0.12 * al);
    if (e2 < 1) {
      var sg = tt < T_SCAN0 + T_SCAN / 2 ? 1 : -1, ga = al * (1 - e2);
      wedge(a - sg * 0.06, a - sg * 0.18, 0.05 * ga);
      wedge(a - sg * 0.18, a - sg * 0.3, 0.025 * ga);
    }
    g.globalAlpha = 0.55 * al;
    g.strokeStyle = ink;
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
  // Proiecția unui punct pe ecranul canvasului (px), la unghiul curent; `up` = ridicarea pe ecran (unități de poster)
  var pxX = 0, pxY = 0;
  function proj(i, up) {
    var x = WX[i], y = WY[i];
    pxX = (AXIS_X + cc * x - ss * y) * kp;
    pxY = (AXIS_Y + (BLV - LV[i]) * LIFT - WZ[i] * SP + CP * (ss * x + cc * y) - up) * kp;
  }
  // Punctele nașterii (în ciclurile 2+ fără teren)
  function birthPoints(tt, first) {
    var i, fo, fade, s;
    for (i = 0; i < N; i++) {
      if (T0[i] > tt) break;
      if (!first && KD[i] === 0) continue;
      fo = tt - TF[i];
      if (fo >= GONE_D) continue;
      fade = fo > 0 ? 1 - fo / GONE_D : 1;
      state(i, tt);
      proj(i, sY);
      if (sA > 0) { s = base * 1.1; emit(pxX - s / 2, pxY - s / 2 - sL * kp, s, s + sL * kp, 1, sA * fade); }
      if (sC > 0) { s = base * CLS[CL[i]]; emit(pxX - s / 2, pxY - s / 2, s, s, CLC[CL[i]], sC * fade); }
    }
  }
  // Dizolvarea: pentru treapta fl, v = u − DPRE − (18 − fl) · DSTEP; punctele apar din 0 (v = −DPRE), cu un fulger de accent
  // care crește și scade (vârf la v = 25), cât suprafața se stinge (v 0 … DSOLID); apoi urcă și se sting
  function dissolvePoints(u) {
    var i, v, p, a, acc, s, up;
    for (i = 0; i < N; i++) {
      if (KD[i] === 0) continue;
      v = u - DPRE - (NFL - 1 - FLR[i]) * DSTEP;
      if (v < -DPRE || v > DIN + DRISE) continue;
      up = 0;
      if (v < DIN) { p = (v + DPRE) / (DPRE + DIN); a = CLA[CL[i]] * p; acc = 0.8 * Math.max(0, 1 - Math.abs(v - 25) / 125); }
      else { p = (v - DIN) / DRISE; up = HF[i] * p * p; a = CLA[CL[i]] * (1 - p); acc = 0; }
      proj(i, up);
      s = base * CLS[CL[i]];
      emit(pxX - s / 2, pxY - s / 2, s, s, CLC[CL[i]], a);
      if (acc > 0) { s = base * 1.1; emit(pxX - s / 2, pxY - s / 2, s, s, 1, acc); }
    }
  }
  // Un cadru al buclei la timpul lt: clădirea (pe trepte), punctele, raza
  function render(t) {
    var ph = phase(t), first = ph[0] === 0, tau = ph[1], dz = first ? DZ0 : DZ, al;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    if (tau < dz) {
      var bt = first ? tau : tau + REB;
      al = function (f) { return smooth((bt - FS[f] - SOLID) / SOLID_D); };
      tower.draw(g, camOff, kp, plateau, al, small);
      if (bt < PTS_END) birthPoints(bt, first);
      drawRects();
      // trepiedul și raza stau în curte, iar aripa w4 trece prin fața lor: se sting pe măsură ce ea capătă suprafață
      beam(bt, (first ? 1 : Math.min(1, (bt - REB) / 300)) * (1 - al(FL.w4)), !first);
    } else {
      var u = tau - dz;
      al = function (f) { return 1 - smooth((u - DPRE - (NFL - 1 - f) * DSTEP) / DSOLID); };
      tower.draw(g, camOff, kp, plateau, al, small);
      if (u < DISS) dissolvePoints(u);
      drawRects();
    }
    if (!shown) { // primul cadru desenat: canvasul preia clădirea, SVG-ul se ascunde în același cadru
      shown = true;
      cv.hidden = false;
      stage.classList.add('live-on');
    }
  }

  function setOrb(v) {
    var s = (((v % 360) + 360) % 360).toFixed(2) + 'deg';
    if (s !== cssOrb) { sheets.style.setProperty('--orb', s); cssOrb = s; }
  }

  function frame(now) {
    raf = 0;
    if (dead || !looping) return;
    try {
      var dt = lastNow ? now - lastNow : 16.7;
      lastNow = now;
      orb = slewOrbit(orb, scrollOrbit(w.scrollY || 0, R), dt);
      // primul ciclu merge pe ceasul animațiilor CSS; după END, ceasul buclei avansează doar cu cadrele desenate
      var tw = (d.timeline && d.timeline.currentTime != null ? d.timeline.currentTime : now) - t0;
      // (după o absență lungă în ciclul 1, ceasul se oprește la END, în pas cu CSS-ul, nu sare cicluri)
      lt = lt < END ? Math.min(tw, END) : lt + Math.min(dt, 50);
      if (lt >= END && stage.classList.contains('nor-on')) stage.classList.remove('nor-on');
      camOff = cameraDeg(lt, orb);
      var th = (THETA_DEG + camOff) * RAD;
      cc = Math.cos(th);
      ss = Math.sin(th);
      setOrb(camOff);
      if (it && it.next().done) it = null; // o bucată de generare pe cadru; până atunci N = 0 și se desenează doar clădirea
      render(lt);
    } catch (e) { // orice eroare: bucla se oprește definitiv, macheta rămâne statică (SVG)
      return die();
    }
    kick();
  }
  function kick() {
    if (dead || raf || !looping || !visible || d.hidden) return;
    raf = w.requestAnimationFrame(frame);
  }
  function halt() {
    if (raf) w.cancelAnimationFrame(raf);
    raf = 0;
    lastNow = 0;
  }

  function size() {
    var cw = wc || stage.clientWidth, dpr = Math.min(2, w.devicePixelRatio || 1);
    var nw = Math.round(cw * dpr), nh = Math.round(cw * MODEL_RATIO * dpr);
    if (nw !== W || nh !== H) { W = cv.width = nw; H = cv.height = nh; }
    kp = W / 1000;
    base = 1.05 * dpr;
    small = cw < SMALL_SCENE;
  }
  // R = min(ieșirea hero-ului, ieșirea scenei), cu minim 240 px sub 60rem (scena e sus și mică) și 400 px de la 60rem. „Ieșirea” e scroll-ul la care partea de jos a elementului
  // ajunge sub meniu (sus + înălțime − `--nav-h`). Bucla se oprește când scena nu mai e vizibilă (ADR-0021), deci rotirea
  // trebuie să se încheie până atunci: altfel pe mobil (scena iese înaintea hero-ului) se văd doar ~22° din 40°. Fără
  // secțiune (marcaj schimbat), hero-ul = scena. Citit doar la încărcare și la redimensionare, niciodată pe scroll.
  function measure() {
    var nav = parseFloat(w.getComputedStyle(root).getPropertyValue('--nav-h')) || 0;
    var y = w.scrollY || 0;
    var exit = function (el) { var b = el.getBoundingClientRect(); return b.top + y + b.height - nav; };
    var hero = (scene.closest && scene.closest('section')) || stage;
    R = Math.max(mq.matches ? 400 : 240, Math.min(exit(hero), exit(stage)));
  }
  function remeasure() {
    if (!cv || dead) return;
    var old = W;
    wc = 0;
    size();
    measure();
    // o lățime nouă golește canvasul: se redesenează acum, altfel clădirea lipsește un cadru
    if (W !== old && shown && looping && visible && !d.hidden) {
      try { render(lt); } catch (e) { die(); }
    }
  }

  function init() {
    var cs = w.getComputedStyle(root);
    var tok = function (t) { var c = parseColor(cs.getPropertyValue('--color-' + t)); return c ? hx(c, 1) : null; };
    var cols = ['fg-muted', 'accent', 'fg'].map(tok);
    if (!cols.every(Boolean)) throw new Error('token');
    fills = cols;
    tower = createTower(tok);
    aim = targets(tower.solids);
    var top = scene.querySelectorAll('.sheet .face');
    plateau = outline(top[top.length - 1]);
    var c = d.createElement('canvas');
    c.className = 'nor';
    c.setAttribute('aria-hidden', 'true');
    c.hidden = true;
    g = c.getContext('2d');
    if (!g) throw new Error('2d');
    stage.appendChild(c);
    cv = c;
    size();
    measure();
  }

  // late = modulul a ajuns după ce CSS-ul a arătat deja macheta: bucla preia din starea finală, exact la unghiul de hero
  function start(late) {
    if (dead || looping) return;
    try {
      if (!cv) init();
      size();
      it = gen();
      looping = true;
      if (!late) stage.classList.add('nor-on');
      var now = d.timeline && d.timeline.currentTime != null ? d.timeline.currentTime : performance.now();
      t0 = late ? now - CAMERA.heroAt : now;
      lt = late ? CAMERA.heroAt : 0;
      lastNow = 0;
      kick();
    } catch (e) {
      die();
    }
  }
  function die() {
    dead = true;
    looping = false;
    halt();
    stage.classList.remove('nor-on', 'live-on');
    sheets.style.removeProperty('--orb');
    if (cv) { cv.hidden = true; cv.width = cv.height = 0; }
  }

  new w.MutationObserver(function () {
    if (scene.classList.contains('is-playing')) start(false);
  }).observe(scene, { attributes: true, attributeFilter: ['class'] });

  mq.addEventListener('change', function () { if (cv && !dead) { size(); measure(); } });
  w.addEventListener('scroll', kick, { passive: true });
  w.addEventListener('resize', remeasure);
  // Scena își poate schimba mărimea fără `resize` (rândul ei depinde de text); fonturile web mută textul după prima măsurare
  if (w.ResizeObserver) new w.ResizeObserver(remeasure).observe(stage);
  if (d.fonts && d.fonts.ready) d.fonts.ready.then(remeasure);
  // Tab ascuns: bucla stă (0 rAF), ceasul ei nu avansează; la întoarcere continuă din același punct
  d.addEventListener('visibilitychange', function () { if (d.hidden) halt(); else kick(); });

  if (w.IntersectionObserver) {
    new w.IntersectionObserver(function (es) {
      if (dead) return;
      var en = es[es.length - 1];
      visible = en.isIntersecting;
      wc = en.boundingClientRect.width;
      if (cv && Math.round(wc * Math.min(2, w.devicePixelRatio || 1)) !== W) size();
      if (visible) kick(); else halt();
    }).observe(stage);
  }

  // Pornire târzie: nașterea completă doar dacă animația planului n-a avansat deloc; altfel bucla preia din starea finală
  if (scene.classList.contains('is-playing') || scene.classList.contains('is-done')) {
    var bl = scene.querySelector('[data-el="building"]');
    var an = bl && bl.getAnimations && bl.getAnimations()[0];
    start(!(an && (an.pending || !an.currentTime)));
  }
})(window, document);
