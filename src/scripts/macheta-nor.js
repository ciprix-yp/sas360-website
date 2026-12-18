/* Norul de puncte al scenei „Macheta” (ADR-0019). Un scaner laser stă pe platou și face o rotație de 360°; punctele apar
   pe suprafețele machetei pe măsură ce trece raza, rare la început, apoi tot mai dese, și se așază pe locul lor. Apoi
   macheta plină apare din CSS (opacitate), iar norul se stinge. Final la 2,8 s, o singură rulare, fără buclă.
   Legătura cu poarta public/js/macheta.v1.js (neschimbată): pornește când scena primește `is-playing`, se oprește la
   `is-done`, la scoaterea clasei sau la schimbarea pragului de 960 px. Fără motion-ok (reduced-motion), fără JS, fără
   Path2D sau fără o culoare din tokeni care poate fi citită nu face nimic: CSS-ul face singur apariția, iar macheta nu
   rămâne niciodată ascunsă.
   Punctele vin determinist din geometrie: căile foilor se citesc din DOM (nu intră în bundle), corpurile clădirii vin din
   src/lib/macheta-geometry.js, plus un PRNG cu seed. Scena finală se desenează într-un raster mic, cu câte un ID pe
   suprafață (ce se vede și unde), apoi se eșantionează: punctele ascunse nu apar, iar muchiile sunt granițele dintre ID-uri.
   Generarea e împărțită în 10 bucăți, una pe cadru (fără sarcini lungi), și se termină înainte să treacă raza peste primul
   punct. Nu se cere rAF cât tabla nu se vede și nici după final. */
import { BOXES, BUILDING_LEVEL, EDGE_OFFSET, LIFT_CQW, MODEL_RATIO, PHI_DEG, SHEET_BOX, SHEET_VIEWBOX, THETA_DEG } from '../lib/macheta-geometry.js';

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
  // Scanerul: pe platou, la dreapta clădirii; raza pornește spre clădire și face o tură în sensul acelor de ceasornic
  var STATION = [0.6, 0.56];
  // Timpii (ms de la `is-playing`), aceiași cu macheta.css: foile 1800+, fețele 2150, etichetele 2450, final 2800
  // (END = durata lui `macheta-hold`, verificat în tests/macheta-nor.test.mjs; garda ADR-0014: END <= 4000)
  var TB0 = 150, TB1 = 1750, END = 2800;
  var RS = 0.3, RW = 300, RH = 270; // rasterul de ID-uri: 0,3 px pe unitate
  var NS = 1700, NE = 1000, NB = 350; // puncte pe suprafețe, pe curbele de nivel, pe muchiile clădirii
  // Clase: 0 ecoul proaspăt (accent), 1 suprafață (fg-muted), 2 curbă de nivel (accent), 3 muchie de clădire (fg)
  var ALPHA = [0.95, 0.3, 0.9, 0.85];

  var canvas, ctx, it, lift, wc, pxu, sc, sz, rgb, fills, slv, sxp, syp, SX, SY, B0;
  var N = 0, X, Y, T, C, OX, OY, PX, PY, BK, count = new Uint16Array(32);
  var running = false, visible = !w.IntersectionObserver, raf = 0, t0 = 0, dead = false;

  function proj(x, y, z, lv) {
    return [CX + CT * x - ST * y, CY - lv * lift + CP * (ST * x + CT * y) - z * SP];
  }
  // Inversul proiecției pe un plan orizontal (nivelul lv, înălțimea z): coordonatele în plan, pentru unghiul razei
  function unproj(Xs, Ys, lv, z) {
    var dX = Xs - CX, dY = Ys - CY + lv * lift + z * SP;
    return [CT * dX + (ST * dY) / CP, -ST * dX + (CT * dY) / CP];
  }

  function* gen() {
    var seed = 360;
    var rnd = function () { // mulberry32
      seed = (seed + 0x6d2b79f5) | 0;
      var t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    var c = d.createElement('canvas');
    c.width = RW;
    c.height = RH;
    var g = c.getContext('2d', { willReadFrequently: true });
    yield;
    var id = 0, k, e, o, i, v, x, y;
    var paint = function (fill) {
      id++;
      g.fillStyle = hx([id * 13, (id * 37) & 255, 0], 1); // ID-ul suprafeței, codat într-o culoare (raster tehnic, nu design)
      fill();
    };
    // Foile, de jos în sus: muchia (aceeași cale, mutată) și fața; ID 2k+1 = muchia, 2k+2 = fața
    var faces = scene.querySelectorAll('.sheet .face');
    for (k = 0; k < faces.length; k++) {
      var path = new Path2D(faces[k].getAttribute('d'));
      for (e = 0; e < 2; e++) {
        o = proj(UNIT * (e ? 0 : EDGE[0]) + SHIFT, UNIT * (e ? 0 : EDGE[1]) + SHIFT, 0, k);
        g.setTransform(RS * CT * UNIT, RS * CP * ST * UNIT, -RS * ST * UNIT, RS * CP * CT * UNIT, RS * o[0], RS * o[1]);
        paint(function () { g.fill(path); });
      }
      yield;
    }
    // Corpurile: vest, sud, acoperiș (ID 13…18), pe nivelul clădirii, în ordinea posterului
    g.setTransform(RS, 0, 0, RS, 0, 0);
    var box = [];
    BOXES.forEach(function (bx) {
      var x0 = bx.left * SIZE - SIZE / 2, y0 = bx.top * SIZE - SIZE / 2, x1 = x0 + bx.width * SIZE, y1 = y0 + bx.height * SIZE, h = bx.h * 10;
      box.push([x0, y1, h]);
      [[x0, y0, 0, x0, y1, 0, x0, y1, h, x0, y0, h], [x0, y1, 0, x1, y1, 0, x1, y1, h, x0, y1, h],
        [x0, y0, h, x1, y0, h, x1, y1, h, x0, y1, h]].forEach(function (q) {
        paint(function () {
          g.beginPath();
          for (var j = 0; j < 12; j += 3) {
            var p = proj(q[j], q[j + 1], q[j + 2], BLV);
            g.lineTo(p[0], p[1]);
          }
          g.fill();
        });
      });
    });
    var px = g.getImageData(0, 0, RW, RH).data;
    var n = RW * RH, ids = new Uint8Array(n);
    for (i = 0; i < n; i++) {
      v = px[4 * i] / 13;
      ids[i] = px[4 * i + 3] === 255 && v === (v | 0) && px[4 * i + 1] === ((v * 37) & 255) ? v : px[4 * i + 3] ? 255 : 0;
    }
    // Scanerul: nivelul lui e al foii pe care cade; raza pornește puțin înaintea colțului clădirii
    sxp = (STATION[0] - 0.5) * SIZE;
    syp = (STATION[1] - 0.5) * SIZE;
    for (slv = 5; slv > 0; slv--) {
      o = proj(sxp, syp, 0, slv);
      v = ids[((o[1] * RS) | 0) * RW + ((o[0] * RS) | 0)];
      if (v && v <= 12 && (v - 1) >> 1 === slv) break;
    }
    o = proj(sxp, syp, 0, slv);
    SX = o[0];
    SY = o[1];
    o = unproj.apply(null, proj(BOXES[0].left * SIZE - SIZE / 2, BOXES[0].top * SIZE - SIZE / 2, 0, BLV).concat(BLV, 0));
    B0 = Math.atan2(o[1] - syp, o[0] - sxp) - 0.5;
    yield;

    // Muchiile: granițe între ID-uri, atribuite suprafeței de deasupra (ID-ul cel mai mare din vecinătate). Granița de
    // sub o muchie de foaie (ID impar) nu e linie în machetă și se sare.
    var edges = [], bedges = [], max, a, b;
    for (y = 1; y < RH - 1; y++) {
      for (x = 1; x < RW - 1; x++) {
        i = y * RW + x;
        v = ids[i];
        if (v !== 255 && v === ids[i + 1] && v === ids[i + RW]) continue;
        max = 0;
        for (a = -RW; a <= RW; a += RW) {
          for (b = -1; b <= 1; b++) {
            e = ids[i + a + b];
            if (e !== 255 && e > max) max = e;
          }
        }
        if (max > 12) bedges.push(i, max);
        else if (max && !(max & 1)) edges.push(i, max);
      }
    }
    var cand = [];
    var take = function (list, want, cls) {
      var m = list.length / 2;
      for (var j = 0; j < want && j < m; j++) {
        var r = j + ((rnd() * (m - j)) | 0), p = list[2 * r], q = list[2 * r + 1];
        list[2 * r] = list[2 * j];
        list[2 * r + 1] = list[2 * j + 1];
        cand.push(((p % RW) + 0.5 + (rnd() - 0.5) * 0.5) / RS, (((p / RW) | 0) + 0.5 + (rnd() - 0.5) * 0.5) / RS, q, cls);
      }
    };
    take(bedges, NB, 3);
    take(edges, NE, 2);
    // Suprafețele: eșantion uniform pe ecran, doar unde se vede o suprafață
    for (k = 0, a = 0; k < NS && a < NS * 6; a++) {
      i = (rnd() * n) | 0;
      v = ids[i];
      if (!v || v === 255) continue;
      cand.push(((i % RW) + rnd()) / RS, (((i / RW) | 0) + rnd()) / RS, v, 1);
      k++;
    }
    yield;

    var m = cand.length / 4;
    X = new Float32Array(m); Y = new Float32Array(m); T = new Float32Array(m); C = new Uint8Array(m);
    OX = new Float32Array(m); OY = new Float32Array(m); PX = new Float32Array(m); PY = new Float32Array(m);
    BK = new Uint8Array(m);
    for (i = 0; i < m; i++) {
      x = X[i] = cand[4 * i];
      y = Y[i] = cand[4 * i + 1];
      v = cand[4 * i + 2];
      C[i] = cand[4 * i + 3];
      // poziția în plan (pentru unghiul față de scaner): foile și acoperișurile pe planul lor, pereții pe planul lor
      if (v <= 12) o = unproj(x, y, (v - 1) >> 1, 0);
      else {
        b = box[((v - 13) / 3) | 0];
        e = (v - 13) % 3;
        o = e === 2 ? unproj(x, y, BLV, b[2]) : e ? [(x - CX + ST * b[1]) / CT, b[1]] : [b[0], (CT * b[0] - (x - CX)) / ST];
      }
      var f = ((Math.atan2(o[1] - syp, o[0] - sxp) - B0) / (2 * Math.PI)) % 1;
      if (f < 0) f += 1;
      // trecerea razei (inversul lui ease-in-out sine), plus întârzierea: 35% „primul ecou”, restul se îndesesc
      T[i] = TB0 + (Math.acos(1 - 2 * f) / Math.PI) * (TB1 - TB0) +
        (rnd() < 0.35 ? rnd() * 30 : 40 + Math.pow(rnd(), 1.6) * 450);
      // se adună: pornesc puțin mai aproape de scaner, pe rază, și ajung pe suprafață
      var dx = x - SX, dy = y - SY, len = Math.sqrt(dx * dx + dy * dy) || 1, s = Math.min(0.12, 18 / len);
      OX[i] = -dx * s;
      OY[i] = -dy * s;
    }
    N = m;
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
  var clamp = function (v) { return v < 0 ? 0 : v > 1 ? 1 : v; };
  var smooth = function (v) { v = clamp(v); return v * v * (3 - 2 * v); };

  function draw(t) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!N) return;
    ctx.setTransform(sc, 0, 0, sc, 0, 0);
    var acc = rgb[0], i, a, q, e, cl, b;
    // Raza: o linie fină, pe planul scanerului, care se stinge spre capăt
    var ba = smooth((t - TB0) / 150) * (1 - smooth((t - TB1 + 100) / 250));
    if (ba > 0) {
      var beta = B0 + Math.PI * (1 - Math.cos(Math.PI * clamp((t - TB0) / (TB1 - TB0))));
      var f0 = proj(sxp + 460 * Math.cos(beta), syp + 460 * Math.sin(beta), 0, slv);
      var gr = ctx.createLinearGradient(SX, SY, f0[0], f0[1]);
      gr.addColorStop(0, hx(acc, 0.75 * ba));
      gr.addColorStop(1, hx(acc, 0));
      ctx.strokeStyle = gr;
      ctx.lineWidth = pxu;
      ctx.beginPath();
      ctx.moveTo(SX, SY);
      ctx.lineTo(f0[0], f0[1]);
      ctx.stroke();
    }
    // Scanerul: pătratul de marcaj al etichetelor
    var sa = smooth(t / 200) * (1 - smooth((t - 1900) / 400));
    if (sa > 0) {
      ctx.globalAlpha = sa;
      ctx.fillStyle = fills[0];
      ctx.fillRect(SX - sz * 2.2, SY - sz * 2.2, sz * 4.4, sz * 4.4);
    }
    // Punctele, grupate pe clasă și pe 6 trepte de opacitate: cel mult 24 de umpleri pe cadru
    var fs = 1 - smooth((t - 1850) / 450), fe = 1 - smooth((t - 2150) / 550);
    count.fill(0);
    for (i = 0; i < N; i++) {
      a = (t - T[i]) / 340;
      BK[i] = 255;
      if (a <= 0) continue;
      if (a > 1) a = 1;
      cl = a < 0.3 ? 0 : C[i];
      q = Math.round(6 * ALPHA[cl] * clamp(a * 3) * (C[i] === 1 ? fs : fe));
      if (!q) continue;
      e = (1 - a) * (1 - a) * (1 - a);
      PX[i] = X[i] + OX[i] * e;
      PY[i] = Y[i] + OY[i] * e;
      BK[i] = b = cl * 8 + q;
      count[b]++;
    }
    for (b = 0; b < 32; b++) {
      if (!count[b]) continue;
      cl = b >> 3;
      ctx.globalAlpha = (b & 7) / 6;
      ctx.fillStyle = fills[cl === 1 ? 1 : cl === 3 ? 2 : 0];
      var s = cl > 1 ? sz * 1.15 : sz, h = s / 2;
      ctx.beginPath();
      for (i = 0; i < N; i++) if (BK[i] === b) ctx.rect(PX[i] - h, PY[i] - h, s, s);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    var t = now - t0;
    if (t >= END) return stop();
    try {
      if (it && it.next().done) it = null; // o bucată de generare pe cadru
      if (!it) draw(t < 0 ? 0 : t);
    } catch (e) { // orice eroare de generare sau desen: norul se oprește definitiv, CSS-ul trece în modul fără nor (fără `nor-on`)
      dead = true;
      return stop();
    }
    if (visible) raf = w.requestAnimationFrame(frame);
  }

  function start() {
    if (dead) return;
    if (!canvas) {
      var cs = w.getComputedStyle(root);
      var cols = ['--color-accent', '--color-fg-muted', '--color-fg'].map(function (p) { return parseColor(cs.getPropertyValue(p)); });
      if (!cols.every(Boolean)) { // token ilizibil: norul nu rulează, CSS-ul face singur apariția
        dead = true;
        return;
      }
      rgb = cols;
      fills = cols.map(function (c) { return hx(c, 1); });
      canvas = d.createElement('canvas');
      canvas.className = 'nor';
      canvas.setAttribute('aria-hidden', 'true');
      ctx = canvas.getContext('2d');
      if (!ctx) {
        dead = true;
        canvas = null;
        return;
      }
      stage.appendChild(canvas);
    }
    var l = LIFT[mq.matches ? 1 : 0];
    if (l !== lift) { // prima rulare sau alt prag de lățime: punctele se generează din nou
      lift = l;
      N = 0;
      it = gen();
    }
    // lățimea vine din IntersectionObserver (fără layout forțat); fără el, din clientWidth
    var cw = wc || stage.clientWidth, dpr = Math.min(2, w.devicePixelRatio || 1);
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(cw * MODEL_RATIO * dpr);
    sc = (cw * dpr) / 1000;
    pxu = 1000 / cw; // unități de machetă pe pixel CSS
    sz = Math.max(1.1, Math.min(1.7, cw / 380)) * pxu; // mărimea punctului: 1,1–1,7 px CSS
    canvas.hidden = false;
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
    if (canvas) {
      // golește și eliberează bitmap-ul (pe mobil, ~2 MB); „Reia demonstrația” îl redimensionează în start()
      canvas.width = canvas.height = 0;
      canvas.hidden = true;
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
  // (încă „pending” sau la 0): apariția CSS, în modul fără nor, n-a început. Altfel `nor-on` ar muta întârzierile la 1800+ ms
  // în mijlocul apariției și macheta ar dispărea și ar reapărea; orice pornire mai târzie lasă macheta în modul fără nor.
  if (scene.classList.contains('is-playing')) {
    var bl = scene.querySelector('[data-el="building"]');
    var an = bl && bl.getAnimations && bl.getAnimations()[0];
    if (an && (an.pending || !an.currentTime)) start();
  }
})(window, document);
