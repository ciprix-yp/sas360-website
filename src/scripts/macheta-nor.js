/* Scena „Macheta” cu cameră de dronă, în buclă (ADR-0021, PROTOTIP pe proto/drona, iterația 2; înlocuiește ADR-0020).
   Un ciclu: turnul „Spirala” se naște din nor (puncte care cad etaj cu etaj și trec în suprafețe), stă 3 s în starea finală,
   apoi se dizolvă înapoi în puncte (de sus în jos, punctele se ridică și se sting) și renaște. Primul ciclu începe cu
   scanarea terenului; terenul rămâne apoi plin. Camera se rotește cu viteză constantă, în același sens, deci nu sare între
   cicluri; scroll-ul adaugă un decalaj amortizat (CAMERA în src/lib/macheta-geometry.js).
   Contractul cu poarta (public/js/macheta.v1.js) rămâne: `is-playing` → `animationend` pe `.bplane` (4800 ms) → `is-done`;
   primul ciclu e sincron cu animațiile CSS (foile pline), după `is-done` bucla continuă doar în JS, pe canvas.
   Bucla avansează doar cât scena e în ecran (IntersectionObserver) și tab-ul e vizibil; altfel 0 rAF și ceasul buclei stă.
   Foile rămân CSS 3D: unghiul ajunge la ele prin `--orb` (pe `.sheets`), deci se rotesc în compozitor. Turnul e desenat pe
   canvas la orice unghi (src/scripts/macheta-tower.js); cât bucla e vie, SVG-ul `.bld` e ascuns (`live-on`).
   Plasa: fără motion-ok (reduced-motion), fără JS, fără Path2D sau cu un token ilizibil nu face nimic (macheta statică,
   CSS-ul o arată în ≤ 750 ms); orice eroare oprește definitiv bucla (`die()`) și lasă macheta statică, cu SVG-ul. */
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
  // Nașterea (ms „de naștere”; în primul ciclu = ms de la `is-playing`, aceleași valori în macheta.css). Turnul: 19 trepte
  // (podium, 17 etaje, coroană), pași 180 → 120 ms (2,7 s); fiecare treaptă devine suprafață la FS + SOLID (în SOLID_D),
  // iar punctele ei se sting la FS + GONE (în GONE_D). Coroana: treapta la 3650, plină la 4450, puncte stinse la 4650.
  var T_SCAN0 = 60, T_SCAN = 950, T_B0 = 950, STEP0 = 180, STEP1 = 120, T_BEAM1 = 3800, END = 4800;
  var SOLID = 420, SOLID_D = 380, GONE = 620, GONE_D = 380;
  var FALL = 300, FRESH = 120, ECHO = 100, SETTLE = 180, DENS = 200;
  var NFL = TOWER.floors + 2, FS = [], TOPZ = [TOWER.podium.height], tt0 = T_B0, k;
  for (k = 0; k < NFL; k++) { FS.push(tt0); tt0 += STEP0 - ((STEP0 - STEP1) * k) / (NFL - 2); }
  for (k = 1; k <= TOWER.floors; k++) TOPZ.push(TOWER.podium.height + k * TOWER.floorHeight);
  TOPZ.push(TOWER_TOP);
  // Bucla. Ciclurile 2+ sar peste scanarea terenului (terenul rămâne plin): timpul de naștere pornește de la REB (scanerul
  // apare în 300 ms, primele puncte la 950 − 800 = 150 ms), deci renașterea durează 4650 − 800 = 3850 ms. PTS_END: după el
  // nașterea nu mai are puncte. HOLD = starea finală, 3 s: turnul se citește întreg, iar camera îl arată din unghiuri care
  // se schimbă (în primul ciclu, unghiul de hero cade la mijlocul ei, la 6150 ms). Dizolvarea: treptele de sus în jos la câte
  // DSTEP ms (18 × 65 = 1170 ms, de 2,3 ori mai repede decât nașterea: e tranziție, nu subiectul); fiecare: suprafața se
  // stinge în DSOLID, punctele apar în DPRE + DIN cu un fulger de accent, apoi urcă și se sting în DRISE. BREATH + 150 ms =
  // ≈ 250 ms de platou gol, cu scanerul aprinzându-se: bătaia care marchează granița, fără tăietură.
  var REB = 800, PTS_END = FS[NFL - 1] + GONE + GONE_D, HOLD = 3000;
  var DSTEP = 65, DSOLID = 250, DPRE = 100, DIN = 150, DRISE = 500, BREATH = 100;
  var DISS = DPRE + (NFL - 1) * DSTEP + DIN + DRISE;
  var DZ0 = PTS_END + HOLD, DZ = PTS_END - REB + HOLD; // începutul dizolvării: primul ciclu / ciclurile următoare
  var CYC0 = DZ0 + DISS + BREATH, CYC = DZ + DISS + BREATH; // 9670 / 8870 ms (DISS = 1920)
  // Foile devin pline (CSS, macheta.css) la 650 + k(80 − 6k) ms; punctele terenului de pe foaia k se sting după 250 ms
  var sheetT = function (lv) { return 650 + lv * (80 - 6 * lv); };
  var RS = 0.5, RW = 500, RH = 450; // rasterul de ID-uri: 0,5 px pe unitate
  // Clase finale: 0 teren, 1 curbă de nivel, 2 sticlă, 3 cadru/placă, 4 muchie, 5 montant/lamelă; culoarea: 0 fg-muted, 1 accent, 2 fg
  var CLC = [0, 1, 0, 0, 2, 0], CLA = [0.32, 0.85, 0.5, 0.3, 0.85, 0.55], CLS = [1, 1.1, 1, 1, 1.2, 1];
  var NA = 17; // trepte de opacitate pentru gruparea desenului (0 … 16 / 16)

  var cv, g, fills, tower, plateau, it, wc, W = 0, H = 0, kp = 1, base = 1, lift = LIFT[mq.matches ? 1 : 0];
  var N = 0, WX, WY, WZ, LV, T0, HF, KD, CL, TF, FLR;
  var RX, RY, RWd, RHt, RK, ORD, CNT = new Uint32Array(3 * NA), nR = 0;
  var looping = false, dead = false, shown = false, visible = !w.IntersectionObserver, raf = 0, t0 = 0, lastNow = 0, lt = 0;
  var camOff = 0, orb = 0, orbT = 0, R = 0, cssOrb = '', aMean = 0;
  var cc = CT, ss = ST; // unghiul curent al camerei (cos, sin)
  var a0 = Math.atan2(C0[1] - STA[1], C0[0] - STA[0]);
  // Diagnostic (doar cu ?drona-diag=1, pentru măsurători; nu intră în integrare): pe fiecare cadru [lt, unghi față de hero,
  // opacitatea medie a turnului, decalajul scroll, puncte desenate]; `__dronaFreeze(ms)` ține ceasul buclei pe loc (null: pornește)
  var diag = /[?&]drona-diag=1(?:&|$)/.test(w.location.search), freeze = null, nPts = 0, ink = 0;
  if (diag) {
    w.__dronaLog = [];
    w.__dronaFreeze = function (v) { freeze = typeof v === 'number' && isFinite(v) ? v : null; kick(); };
  }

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
    var ax = [], ay = [], az = [], al = [], pt = [], ph = [], pk = [], pc = [], pf = [], pl = [];
    var add = function (x, y, z, lv, t, h, kind, cls, fl) {
      ax.push(x); ay.push(y); az.push(z); al.push(lv); pt.push(t); ph.push(h); pk.push(kind); pc.push(cls); pl.push(fl);
      pf.push(kind ? FS[fl] + GONE : sheetT(lv) + 250);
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
        var sk = (rnd() * 6) | 0, u = -15 + rnd() * 460, v = -15 + rnd() * 460;
        var mm = mats[sk], X0 = mm[0] * u + mm[2] * v + mm[4], Y0 = mm[1] * u + mm[3] * v + mm[5];
        if (idAt(X0, Y0) === 60001 + sk * 2) {
          var wx = UNIT * u + SHIFT, wy = UNIT * v + SHIFT;
          add(wx, wy, 0, sk, beamT(wx, wy), 0, 0, 0, 255);
          acc++;
        }
      }
      yield;
    }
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
        if (near(X1, Y1, 60001 + k2 * 2)) add(cx, cy, 0, k2, beamT(cx, cy), 0, 0, 1, 255);
      }
    }
    yield;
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
            A[2] + (B[2] - A[2]) * uu + (C[2] - A[2]) * vv, BLV, fallT(f.fl), fallH(), 1, f.kind ? 3 : 2, f.fl);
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
      if (f.kind || n5 !== 4) return;
      var A = p[0], B = p[1], z0 = p[0][2], z1 = p[2][2] - (f.o.cut || 0), L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (f.o.mull) {
        var km = Math.max(1, Math.round(L / f.o.mull));
        for (j = 1; j < km; j++) { var tx = A[0] + (B[0] - A[0]) * j / km, ty = A[1] + (B[1] - A[1]) * j / km; seg([tx, ty, z0], [tx, ty, z1], f.id, f.fl, 5, 5); }
      }
      if (f.o.louver) for (var zl = z0 + f.o.louver; zl < z1 - 0.5; zl += f.o.louver) seg([A[0], A[1], zl], [B[0], B[1], zl], f.id, f.fl, 5, 4.6);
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
    scene.setAttribute('data-nor-n', String(n6));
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
    ink += b;
  }
  // Sortare prin numărare după cheie (culoare × opacitate), apoi câte o schimbare de stare pe cheie
  function drawRects() {
    var i, acc = 0, kk, n, cur = -1;
    nPts = Math.round(ink / (NA - 1)); // „cerneala”: suma opacităților punctelor desenate (diagnostic)
    ink = 0;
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
  // Raza scanerului: în primul ciclu face tura terenului, apoi urcă pe turn; în ciclurile următoare urcă direct pe turn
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
      var kf = 0;
      while (kf + 1 < NFL && FS[kf + 1] + 200 <= tt) kf++;
      var sw = Math.sin((tt - T_SCAN0 - T_SCAN) / 170) * 34;
      tg = P(C0[0] + sw * 0.6, C0[1] - sw * 0.8, TOPZ[kf], BLV);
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
  // Proiecția unui punct pe ecranul canvasului (px), la unghiul curent; `up` = ridicarea pe ecran (unități de poster)
  var pxX = 0, pxY = 0;
  function proj(i, up) {
    var x = WX[i] - C0[0], y = WY[i] - C0[1];
    pxX = (OX + cc * x - ss * y) * kp;
    pxY = (OY - LV[i] * lift - WZ[i] * SP + CP * (ss * x + cc * y) - up) * kp;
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
  function phase(t) {
    if (t < CYC0) return [0, t];
    var r = t - CYC0, n = Math.floor(r / CYC);
    return [n + 1, r - n * CYC];
  }
  // Un cadru al buclei la timpul lt: turnul (pe trepte), punctele, raza
  function render(t) {
    var ph = phase(t), first = ph[0] === 0, tau = ph[1], dz = first ? DZ0 : DZ, al, fl, sum = 0;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, W, H);
    var cam = camera(camOff + orb, kp, lift);
    if (tau < dz) {
      var bt = first ? tau : tau + REB;
      al = function (f) { return smooth((bt - FS[f] - SOLID) / SOLID_D); };
      tower.draw(g, cam, plateau, al);
      if (bt < PTS_END) birthPoints(bt, first);
      drawRects();
      beam(bt, first ? 1 : Math.min(1, (bt - REB) / 300), !first);
    } else {
      var u = tau - dz;
      al = function (f) { return 1 - smooth((u - DPRE - (NFL - 1 - f) * DSTEP) / DSOLID); };
      tower.draw(g, cam, plateau, al);
      if (u < DISS) dissolvePoints(u);
      drawRects();
    }
    if (!shown) { // primul cadru desenat: canvasul preia turnul, SVG-ul se ascunde în același cadru
      shown = true;
      cv.hidden = false;
      stage.classList.add('live-on');
    }
    if (diag) {
      for (fl = 0; fl < NFL; fl++) sum += al(fl);
      aMean = sum / NFL;
      var log = w.__dronaLog;
      log.push([+t.toFixed(1), +(camOff + orb).toFixed(4), +aMean.toFixed(4), +orb.toFixed(4), nPts]);
      if (log.length > 6000) log.shift();
    }
  }

  function scrollTarget() {
    var y = w.scrollY || 0;
    return R > 0 ? CAMERA.orbit * Math.min(1, Math.max(0, y / R)) : 0;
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
      orbT = scrollTarget();
      if (Math.abs(orbT - orb) < 0.005) orb = orbT;
      else orb += (orbT - orb) * (1 - Math.exp(-Math.min(dt, 100) / CAMERA.smoothMs));
      // primul ciclu merge pe ceasul animațiilor CSS; după END, ceasul buclei avansează doar cu cadrele desenate
      var tw = (d.timeline && d.timeline.currentTime != null ? d.timeline.currentTime : now) - t0;
      lt = lt < END ? tw : lt + Math.min(dt, 50);
      if (freeze != null) lt = freeze;
      if (lt >= END && stage.classList.contains('nor-on')) stage.classList.remove('nor-on');
      camOff = (CAMERA.drift * (lt - CAMERA.heroAt)) / 1000;
      var th = (THETA_DEG + camOff + orb) * RAD;
      cc = Math.cos(th);
      ss = Math.sin(th);
      setOrb(camOff + orb);
      if (it && it.next().done) it = null; // o bucată de generare pe cadru; până atunci N = 0 și se desenează doar turnul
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
    lift = LIFT[mq.matches ? 1 : 0];
  }
  // R: scroll-ul la care jumătatea de sus a turnului a intrat sub meniu (mijlocul turnului atinge baza meniului): toată
  // rotirea se vede cât turnul e încă în ecran. Citit doar la încărcare și la redimensionare, niciodată pe scroll.
  function measure() {
    var top = parseFloat(w.getComputedStyle(root).getPropertyValue('--nav-h')) || 0;
    var b = stage.getBoundingClientRect(), y = w.scrollY || 0;
    var mid = (OY - BLV * lift - 0.5 * TOWER_TOP * SP) / (1000 * MODEL_RATIO);
    R = Math.max(80, b.top + y + mid * b.height - top);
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
  w.addEventListener('resize', function () { if (cv && !dead) { wc = 0; size(); measure(); } });
  // Tab ascuns: bucla stă (0 rAF), ceasul ei nu avansează; la întoarcere continuă din același punct
  d.addEventListener('visibilitychange', function () { if (d.hidden) halt(); else kick(); });

  if (w.IntersectionObserver) {
    new w.IntersectionObserver(function (es) {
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
