// Clădirea „Spirala” (ADR-0020): o singură sursă de geometrie pentru SVG (src/lib/macheta-building.js, la build) și pentru norul
// de puncte (`towerFaces()` din src/lib/macheta-geometry.js, în bundle), plus ID-urile SVG-ului clădirii.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildingSvg, towerScene } from '../src/lib/macheta-building.js';
import { TOWER, towerFaces } from '../src/lib/macheta-geometry.js';

const key = (pts) => JSON.stringify(pts);

test('fețele din `towerFaces()` (norul) sunt aceleași poligoane ca cele emise de `towerScene()` (SVG): aceleași puncte, în aceeași ordine', () => {
  const nor = towerFaces().map((f) => key(f.pts));
  const svg = towerScene().flatMap((item) => item.faces ?? []).map((f) => key(f.pts));
  assert.ok(nor.length > 100, `${nor.length} fețe`);
  assert.equal(svg.length, nor.length, 'același număr de fețe vizibile');
  // SVG-ul le așază în straturi (capace, sticlă, cant), norul în ordinea construcției: se compară ca mulțimi de poligoane,
  // iar punctele fiecărui poligon se compară exact, cu același început și aceeași ordine
  assert.deepEqual([...svg].sort(), [...nor].sort());
});

test('montanții sticlei se opresc la TOWER.mullionCut sub placă: aceeași constantă în geometria norului și în SVG', () => {
  assert.equal(TOWER.mullionCut, 2.5);
  const cuts = new Set(towerFaces().filter((f) => f.o?.cut !== undefined).map((f) => f.o.cut));
  assert.deepEqual([...cuts], [TOWER.mullionCut]);
  const lines = towerScene().flatMap((item) => item.lines ?? []).filter((l) => l.cls === 'ml');
  assert.ok(lines.length > 0);
  // fiecare montant al etajelor se termină la `mullionCut` sub un capăt de sticlă (z1 al unui etaj = z0 + glassHeight)
  const tops = new Set(Array.from({ length: TOWER.floors }, (_, i) => TOWER.podium.height + i * TOWER.floorHeight + TOWER.plate.glassHeight - TOWER.mullionCut));
  const floorLines = lines.filter((l) => l.b[2] > TOWER.podium.height);
  assert.ok(floorLines.length > 0);
  for (const l of floorLines) assert.ok(tops.has(l.b[2]), `capătul montantului la z = ${l.b[2]}`);
});

test('toate ID-urile din `buildingSvg()` încep cu `bld-` (se întâlnesc în aceeași pagină cu alte SVG-uri) și referințele `url(#…)` le folosesc', () => {
  const svg = buildingSvg();
  const ids = [...svg.matchAll(/\bid="([^"]*)"/g)].map((m) => m[1]);
  assert.ok(ids.length >= 2, `${ids.length} ID-uri`);
  assert.equal(new Set(ids).size, ids.length, 'ID-uri unice');
  for (const id of ids) assert.ok(id.startsWith('bld-'), `ID fără prefix: ${id}`);
  const refs = [...svg.matchAll(/url\(#([^)]*)\)/g)].map((m) => m[1]);
  assert.ok(refs.length > 0);
  for (const ref of refs) assert.ok(ids.includes(ref), `url(#${ref}) fără ID`);
});
