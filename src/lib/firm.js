// Datele firmei, într-un singur loc. Se completează AICI, când vin datele de la client.
//
// - Câmpurile goale se văd în pagină ca {{NUME_CÂMP}} în orice build care nu e de producție.
// - Build-ul de PRODUCȚIE (ținta `production` din src/lib/site-stage.js, aceeași ca în scripts/guard-build.mjs) pică
//   cu o eroare care numește câmpurile lipsă, ca să nu apară niciodată text necompletat pe site-ul live.
// - Sursele datelor se notează aici când se completează (denumire, CUI, sediu, număr de înregistrare: ANAF /
//   Registrul Comerțului; entitatea Zoho: pagina oficială Zoho).
//   Sursele valorilor de acum: denumire, CUI (fără prefixul RO: neplătitoare de TVA), Nr. Reg. Com. și sediu din
//   API-ul public ANAF (PlatitorTvaRest v9), verificate pe 2026-12-14; capitalul social (500 de lei), confirmat
//   de client, 14.12.2026. Diacriticele cu virgulă (ț) sunt cele standard; ANAF le întoarce cu sedilă.
// - Valorile rămân aici pentru textul legal (politica de confidențialitate și emailurile, unde e cazul), dar ADRESA SEDIULUI
//   nu apare în site: nici în subsol, nici în pagina Contact, nici în JSON-LD, nici în emailul de confirmare (ADR-0016;
//   clientul nu e la sediul din ANAF). Doar politica de confidențialitate poate purta identificarea completă
//   (denumire, sediu, Reg. Com., CUI): scripts/check-deploy.mjs o cere acolo în producție și pică dacă strada apare în alte pagini.
// - Politicile numesc doar operatorul (FIRMA_DENUMIRE).
// - DATA_PUBLICARII trebuie ținută în pas cu CONSENT_VERSION din server/lead.js
//   ('confidentialitate-' + DATA_PUBLICARII); un test verifică asta.
//
// Doar pentru teste: cu FIRM_TEST=1, câmpurile se pot suprascrie din process.env.FIRM_<NUME_CÂMP>
// (ex. FIRM_FIRMA_DENUMIRE). Fără FIRM_TEST=1 suprascrierile sunt ignorate, deci o variabilă
// rătăcită din mediu nu poate schimba textele legale.

import { resolveTarget } from './site-stage.js';

/**
 * @typedef {'FIRMA_DENUMIRE'|'FIRMA_SEDIU'|'FIRMA_RC'|'FIRMA_CUI'|'FIRMA_CAPITAL'} FirmField
 */

/** Numele distinctiv al străzii: acul gărzilor care împiedică adresa să apară în site (normalizeForMatch din build-guards.js). */
export const FIRMA_STRADA_NUME = 'Gavril Lazăr de Purcăreți';
/** Părțile adresei sediului (sursa unică: FIRMA_SEDIU le compune de aici). Codul poștal lipsește: nu e confirmat dintr-o sursă oficială. */
export const FIRMA_STRADA = `Str. ${FIRMA_STRADA_NUME} nr. 12`;
export const FIRMA_LOCALITATE = 'Satu Mare';
export const FIRMA_JUDET = 'Satu Mare';
/** Numele site-ului (marca), cum apare în titluri, logo și JSON-LD. */
export const NUME_SITE = 'SAS 360';

/** @type {Readonly<Record<FirmField, string>>} */
const VALUES = Object.freeze({
  FIRMA_DENUMIRE: 'SAS 360 S.R.L.',
  FIRMA_SEDIU: `${FIRMA_STRADA}, ${FIRMA_LOCALITATE}, jud. ${FIRMA_JUDET}`,
  FIRMA_RC: 'J2025049076009',
  FIRMA_CUI: '52105000',
  // Spații fixe (U+00A0) între sumă, „de” și monedă: „500 de lei” nu se rupe la capăt de rând.
  FIRMA_CAPITAL: '500 de lei',
});

/**
 * Sediul în forma EN (strada rămâne în română; județul și țara în engleză). Nu e câmp separat în FIRM_FIELDS:
 * se derivă din FIRMA_SEDIU doar cât timp acesta are valoarea din fișier; gol = în EN se afișează FIRMA_SEDIU ca atare.
 * Regula la suprascriere din mediu (FIRM_TEST=1) e în `firm(name, lang)`: dacă FIRMA_SEDIU e suprascris și
 * FIRM_FIRMA_SEDIU_EN nu, în EN se afișează valoarea suprascrisă (ca să nu apară în EN o adresă veche lângă una nouă în RO).
 * Constanta e derivată din `FIRMA_STRADA`, `FIRMA_LOCALITATE` și `FIRMA_JUDET` (aceleași ca la FIRMA_SEDIU), deci la
 * schimbarea sediului se schimbă componentele, nu constanta; tests/firm.test.mjs verifică că partea cu strada e aceeași în RO și EN.
 */
export const FIRMA_SEDIU_EN = `${FIRMA_STRADA}, ${FIRMA_LOCALITATE}, ${FIRMA_JUDET} County, Romania`;

/** @type {ReadonlyArray<FirmField>} */
export const FIRM_FIELDS = Object.freeze(/** @type {FirmField[]} */ (Object.keys(VALUES)));

/**
 * Câmpurile goale din fișier (valorile de aici, fără suprascrieri din mediu). Folosit de scripts/check-deploy.mjs.
 * `values` există doar ca testele să poată verifica logica pe valori sintetice; apelanții reali nu-l dau.
 * @param {Readonly<Partial<Record<FirmField, string>>>} [values]
 * @returns {FirmField[]}
 */
export function emptyFirmFields(values = VALUES) {
  return FIRM_FIELDS.filter((name) => (values[name] ?? '').trim() === '');
}

/**
 * Valorile din fișier, fără suprascrieri din mediu. Folosit de scripts/check-deploy.mjs ca să verifice că
 * ele apar efectiv în dist.
 * @returns {Readonly<Record<FirmField, string>>}
 */
export function firmFileValues() {
  return Object.freeze(Object.fromEntries(FIRM_FIELDS.map((name) => [name, VALUES[name].trim()])));
}

/** Data publicării politicilor, ISO; până la publicare rămâne marcaj și oprește build-ul de producție (check:deploy). */
export const DATA_PUBLICARII = '{{DATA_PUBLICARII}}';
/** Forma afișată în paginile RO. */
export const DATA_PUBLICARII_RO = '{{DATA_PUBLICARII}}';
/** Forma afișată în paginile EN (folosită în faza EN). */
export const DATA_PUBLICARII_EN = '{{DATA_PUBLICARII}}';

/** @param {string} key numele variabilei FIRM_* fără prefix */
function envOverride(key) {
  if (process.env.FIRM_TEST !== '1') return undefined;
  const v = process.env[`FIRM_${key}`];
  return v === undefined ? undefined : v.trim();
}

/** @param {FirmField} name */
function resolve(name) {
  if (process.env.FIRM_TEST === '1') {
    const override = process.env[`FIRM_${name}`];
    if (override !== undefined) return override.trim();
  }
  return VALUES[name].trim();
}

function isProduction() {
  return resolveTarget(process.env) === 'production';
}

/**
 * Valoarea unui câmp al firmei. În producție, dacă ORICE câmp e gol, aruncă o eroare cu numele câmpurilor
 * lipsă (fără alte valori). În rest, un câmp gol se întoarce ca literalul `{{NUME_CÂMP}}`.
 * Cu `lang = 'en'`, FIRMA_SEDIU se întoarce în forma EN (FIRMA_SEDIU_EN, dacă e completată); celelalte câmpuri nu depind de limbă.
 * Override din mediu (doar cu FIRM_TEST=1): FIRM_FIRMA_SEDIU_EN are prioritate în EN; altfel, dacă
 * FIRM_FIRMA_SEDIU e setat, EN îl folosește ca atare (nu avem traducere pentru o adresă necunoscută).
 * @param {FirmField} name
 * @param {'ro'|'en'} [lang] orice altceva decât 'en' => RO
 * @returns {string}
 */
export function firm(name, lang = 'ro') {
  if (!FIRM_FIELDS.includes(name)) throw new Error(`firm: câmp necunoscut „${String(name)}”`);
  if (isProduction()) {
    const missing = FIRM_FIELDS.filter((f) => resolve(f) === '');
    if (missing.length > 0) {
      throw new Error(`firm: build de producție oprit, câmpuri goale în src/lib/firm.js: ${missing.join(', ')}`);
    }
  }
  let value = resolve(name);
  if (name === 'FIRMA_SEDIU' && lang === 'en' && value !== '') {
    const enOverride = envOverride('FIRMA_SEDIU_EN');
    if (enOverride !== undefined && enOverride !== '') value = enOverride;
    else if (envOverride('FIRMA_SEDIU') === undefined && FIRMA_SEDIU_EN !== '') value = FIRMA_SEDIU_EN;
  }
  return value === '' ? `{{${name}}}` : value;
}
