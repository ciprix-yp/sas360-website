import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MENU_KEYS, menuItems, contactHref } from '../src/i18n/menu.ts';
import { ROUTES } from '../src/i18n/routes.ts';

const variant = (path, status) => ({ path, status });
const synthetic = (statuses) => ({
  about: { ro: variant('/despre/', statuses.about ?? 'planned'), en: variant('/en/about/', 'planned') },
  services: { ro: variant('/servicii/', statuses.services ?? 'planned'), en: variant('/en/services/', 'planned') },
  projects: { ro: variant('/proiecte/', statuses.projects ?? 'planned'), en: variant('/en/projects/', 'live') },
  contact: { ro: variant('/contact/', statuses.contact ?? 'planned'), en: variant('/en/contact/', 'planned') },
});

test('ordinea meniului D9', () => {
  assert.deepEqual([...MENU_KEYS], ['about', 'services', 'technologies', 'projects', 'education', 'socialImpact']);
});

test('fiecare cheie de meniu are etichetă în ro.json, cu textele cerute', () => {
  const ro = JSON.parse(readFileSync(new URL('../src/i18n/ro.json', import.meta.url), 'utf8'));
  const labels = MENU_KEYS.map((k) => ro[`nav.menu.${k}`]);
  assert.deepEqual(labels, ['Despre noi', 'Servicii', 'Tehnologii', 'Proiecte', 'Workshopuri', 'Implicare socială']);
});

test('meniul din harta reală are Servicii, Tehnologii și Workshopuri (în ordinea din design), doar în RO', () => {
  assert.deepEqual(menuItems(), [{ key: 'services', path: '/servicii/' }, { key: 'technologies', path: '/tehnologii/' }, { key: 'education', path: '/workshopuri/' }, { key: 'socialImpact', path: '/implicare-sociala/' }]);
  assert.deepEqual(menuItems(ROUTES, 'en'), []);
});

test('o rută planned nu apare în meniu', () => {
  assert.deepEqual(menuItems(synthetic({ services: 'live' }), 'ro'), [{ key: 'services', path: '/servicii/' }]);
});

test('ordinea din MENU_KEYS e respectată, indiferent de ordinea din hartă', () => {
  const routes = synthetic({ about: 'live', services: 'live', projects: 'live' });
  assert.deepEqual(menuItems(routes, 'ro').map((i) => i.key), ['about', 'services', 'projects']);
  // Hartă cu cheile în ordine inversă: tot ordinea din MENU_KEYS câștigă.
  const reversed = Object.fromEntries(Object.entries(routes).reverse());
  assert.deepEqual(menuItems(reversed, 'ro').map((i) => i.key), ['about', 'services', 'projects']);
});

test('limba contează: se ia varianta limbii cerute', () => {
  const routes = synthetic({});
  assert.deepEqual(menuItems(routes, 'ro'), []);
  assert.deepEqual(menuItems(routes, 'en'), [{ key: 'projects', path: '/en/projects/' }]);
});

test('o cheie din meniu care lipsește din hartă e ignorată', () => {
  // `synthetic` nu are `technologies`, `socialImpact` și `education`: lipsa lor nu aruncă.
  assert.deepEqual(menuItems(synthetic({ about: 'live' }), 'ro'), [{ key: 'about', path: '/despre/' }]);
});

test('butonul Contact: ținta de rezervă cât timp ruta e planned, /contact/ când devine live', () => {
  assert.equal(contactHref('/#contact'), '/contact/', 'harta reală: contact e live');
  assert.equal(contactHref('/#contact', synthetic({}), 'ro'), '/#contact');
  assert.equal(contactHref('/#contact', synthetic({ contact: 'live' }), 'ro'), '/contact/');
  assert.equal(contactHref('/en/#contact', synthetic({ contact: 'live' }), 'en'), '/en/#contact', 'EN rămâne planned');
  assert.equal(contactHref('/#contact', { about: synthetic({}).about }, 'ro'), '/#contact', 'fără cheia contact în hartă');
});
