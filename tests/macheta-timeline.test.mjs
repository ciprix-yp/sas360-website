// Cronologia buclei și camera dronei (src/lib/macheta-timeline.js, ADR-0021): funcții pure, fără DOM. Toate valorile se
// citesc din modul (sursa unică); testele cer doar identități și limite care decurg din formule. Concordanța cu CSS-ul
// (END = macheta-hold, SHEET_FILL = întârzierile foilor) e în tests/nor-build.mjs, pe sursă și pe dist.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as tl from '../src/lib/macheta-timeline.js';
import { BAND } from '../src/lib/macheta-geometry.js';

const { CAMERA, END, CYC0, CYC, DZ0, DZ, DISS, HOLD, BREATH, PTS_END, REB } = tl;

test('cronologia: sumele fazelor dau 9670 ms (ciclul 1) și 8870 ms (ciclurile următoare), END ≤ 4800 (ADR-0014)', () => {
  assert.equal(PTS_END + HOLD + DISS + BREATH, 9670, 'naștere 4650 + stare finală 3000 + dizolvare 1920 + pauză 100');
  assert.equal(CYC0, 9670);
  assert.equal(CYC, 8870);
  assert.equal(CYC0 - CYC, REB, 'ciclurile 2+ sar peste scanarea terenului: cu REB mai scurte');
  assert.equal(DZ0 - DZ, REB);
  assert.equal(DISS, 1920);
  assert.equal(PTS_END, 4650);
  assert.ok(END <= 4800 && END >= PTS_END, `END = ${END}`);
  assert.equal(END, 4800);
});

test('creșterea: `tau` urcă strict de la 0 la 1 + BAND, fără trepte; `growTime` și `backTime` sunt inversele', () => {
  assert.equal(tl.PACE[0], 0);
  assert.equal(tl.PACE.at(-1), 1);
  assert.ok(Math.abs(tl.tauAt(tl.GROW0)) < 1e-9 && Math.abs(tl.tauAt(tl.GROW1) - 1 - BAND) < 1e-9);
  assert.ok(Math.abs(tl.tauBack(tl.DPRE) - 1 - BAND) < 1e-9 && Math.abs(tl.tauBack(tl.DPRE + tl.DFRONT)) < 1e-9);
  for (let t = tl.GROW0; t < tl.GROW1; t += 20) {
    assert.ok(tl.tauAt(t + 20) > tl.tauAt(t), `${t} ms`);
    assert.ok(Math.abs(tl.growTime(tl.tauAt(t)) - t) < 1e-6, `invers la ${t} ms`);
  }
  for (let u = tl.DPRE; u < tl.DPRE + tl.DFRONT; u += 20) assert.ok(Math.abs(tl.backTime(tl.tauBack(u)) - u) < 1e-6);
  assert.equal(tl.DPRE + tl.DFRONT + tl.DRISE, DISS);
});

test('phase(): ciclul 1 pe [0, CYC0), apoi cicluri de CYC ms; nu sare la graniță', () => {
  assert.deepEqual(tl.phase(0), [0, 0]);
  assert.deepEqual(tl.phase(CYC0 - 1), [0, CYC0 - 1]);
  assert.deepEqual(tl.phase(CYC0), [1, 0]);
  assert.deepEqual(tl.phase(CYC0 + CYC - 1), [1, CYC - 1]);
  assert.deepEqual(tl.phase(CYC0 + CYC), [2, 0]);
  assert.deepEqual(tl.phase(CYC0 + 5 * CYC + 123), [6, 123]);
});

test('foile pline: întârzierea crește cu nivelul și ultima foaie e plină înaintea primului loc plin al clădirii', () => {
  const s = [0, 1, 2, 3, 4, 5].map(tl.sheetT);
  for (let k = 1; k < s.length; k++) assert.ok(s[k] > s[k - 1], `foaia ${k}`);
  assert.ok(s[5] + 500 <= tl.growTime(BAND), 'terenul e plin când primul loc al clădirii e plin');
});

test('camera, în funcție de scroll: determinist, reversibil, cu clamp 0…orbit', () => {
  const R = 266;
  assert.equal(tl.scrollOrbit(0, R), 0);
  assert.equal(tl.scrollOrbit(R, R), CAMERA.orbit);
  assert.equal(tl.scrollOrbit(R / 2, R), CAMERA.orbit / 2);
  assert.equal(tl.scrollOrbit(-50, R), 0, 'clamp jos (overscroll)');
  assert.equal(tl.scrollOrbit(10 * R, R), CAMERA.orbit, 'clamp sus');
  assert.equal(tl.scrollOrbit(100, 0), 0, 'fără R măsurat: nicio orbită');
  // determinist și reversibil: aceeași intrare, aceeași ieșire, în orice ordine
  const ys = [0, 40, 133, 266, 400, 133, 40, 0];
  const first = ys.map((y) => tl.scrollOrbit(y, R));
  assert.deepEqual(ys.map((y) => tl.scrollOrbit(y, R)), first);
  assert.equal(first[2], first[5]);
  assert.equal(first[0], first[7]);
  // monoton
  for (let y = 1; y <= 300; y++) assert.ok(tl.scrollOrbit(y, R) >= tl.scrollOrbit(y - 1, R));
});

test('orbita la scroll: amplitudine 40°, pantă ≤ 0,1°/px pe orice hero realist (R ≥ 400 px)', () => {
  assert.equal(CAMERA.orbit, 40);
  for (const r of [400, 600, 744, 1000, 1400]) {
    let worst = 0;
    for (let y = 1; y <= r; y++) worst = Math.max(worst, tl.scrollOrbit(y, r) - tl.scrollOrbit(y - 1, r));
    assert.ok(worst <= 0.1 + 1e-9, `R = ${r}: panta ${worst}°/px`);
  }
});

test('viteza unghiulară a orbitei e plafonată la CAMERA.maxRate (≤ 90°/s), fără depășire, în ambele sensuri', () => {
  assert.ok(CAMERA.maxRate <= 90);
  for (const dt of [8, 16.7, 33, 100, 5000]) {
    for (const sign of [1, -1]) {
      let orb = 0, worst = 0;
      for (let i = 0; i < 2000; i++) {
        const next = tl.slewOrbit(orb, sign * CAMERA.orbit, dt);
        worst = Math.max(worst, (Math.abs(next - orb) * 1000) / Math.min(dt, 100));
        assert.ok(Math.abs(next) <= CAMERA.orbit, 'fără depășire');
        orb = next;
      }
      assert.equal(orb, sign * CAMERA.orbit, 'ajunge la țintă');
      assert.ok(worst <= CAMERA.maxRate + 1e-9, `dt ${dt}: ${worst}°/s`);
    }
  }
  assert.equal(tl.slewOrbit(10, 10.5, 16), 10.5, 'o țintă apropiată se atinge direct (fără întârziere)');
  assert.equal(tl.slewOrbit(5, 5, 16), 5);
  assert.equal(tl.slewOrbit(0, 40, 5000), tl.slewOrbit(0, 40, 100), 'un cadru lung nu sare dincolo de plafonul de 100 ms');
});

test('camera, în funcție de lt: egală cu 0 la heroAt, liniară, fără salt la granița dintre cicluri', () => {
  assert.equal(tl.cameraDeg(CAMERA.heroAt, 0), 0, 'unghiul de hero');
  assert.equal(tl.cameraDeg(CAMERA.heroAt + 1000, 0), CAMERA.drift, '4°/s');
  assert.equal(tl.cameraDeg(CAMERA.heroAt, 30), 30);
  // diferența maximă între două momente apropiate: drift × Δ / 1000 (+ nimic de la ciclu); verificat în jurul fiecărei granițe
  const dt = 16;
  const bound = (CAMERA.drift * dt) / 1000 + 1e-9;
  const boundaries = [0, 1, 2, 3].map((n) => (n === 0 ? CYC0 : CYC0 + n * CYC));
  for (const b of boundaries) {
    let worst = 0;
    for (let t = b - 200; t < b + 200; t += 1) worst = Math.max(worst, Math.abs(tl.cameraDeg(t + dt, 0) - tl.cameraDeg(t, 0)));
    assert.ok(worst <= bound, `la ${b} ms: salt ${worst}° > ${bound}°`);
  }
  // și în afara granițelor, cu orbita activă: derivă + variația orbitei (aici 0)
  for (let t = 0; t < 3 * CYC; t += 997) assert.ok(Math.abs(tl.cameraDeg(t + dt, 12) - tl.cameraDeg(t, 12)) <= bound);
});
