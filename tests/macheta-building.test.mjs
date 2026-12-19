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

test('straturile au `role`, în ordinea de desen așteptată de randarea live (umbrele nu au rol); `towerScene` nu are stare între apeluri', () => {
  const scene = towerScene(null);
  assert.deepEqual(scene.map((i) => i.role ?? 'shadow'), ['shadow', 'podium', 'shadow', 'tops', 'top', 'glass', 'frame', 'mullions', 'crown']);
  assert.equal(JSON.stringify(towerScene()), JSON.stringify(towerScene()), 'același rezultat la apeluri repetate, indiferent de apelul anterior cu null');
});

test('`towerScene(null)` (randarea live, toate fețele laterale) conține fețele și liniile vizibile din `towerScene()`, în aceeași ordine de straturi', () => {
  const visible = towerScene();
  const all = towerScene(null);
  towerScene(); // revine la proiecția SVG
  assert.equal(all.length, visible.length, 'aceleași straturi');
  const isSubsequence = (sub, full) => {
    let i = 0;
    for (const x of full) if (i < sub.length && x === sub[i]) i++;
    return i === sub.length;
  };
  let extra = 0;
  visible.forEach((layer, j) => {
    assert.equal(Boolean(all[j].shadow), Boolean(layer.shadow), `stratul ${j}: același tip`);
    const f = (l) => (l.faces ?? []).map((x) => key(x.pts));
    const ln = (l) => (l.lines ?? []).map((x) => key([x.a, x.b]));
    assert.ok(isSubsequence(f(layer), f(all[j])), `stratul ${j}: fețele vizibile, în aceeași ordine`);
    assert.ok(isSubsequence(ln(layer), ln(all[j])), `stratul ${j}: liniile vizibile, în aceeași ordine`);
    extra += f(all[j]).length - f(layer).length;
  });
  assert.ok(extra > 0, 'randarea live are în plus fețele laterale ascunse de proiecția SVG');
  // fiecare față poartă normala, ca randarea live să le filtreze pe cadru
  for (const layer of all) for (const x of layer.faces ?? []) assert.equal(x.n.length, 3);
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
