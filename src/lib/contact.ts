// Datele de contact public ale firmei, într-un singur loc. Layout-ul, formularul și constructorii JSON-LD (seo.ts) le
// citesc de aici. Până vin datele de la client rămân marcaje `{{NUME_CÂMP}}`; build-ul de producție le respinge
// (scripts/check-deploy.mjs caută orice `{{…}}` în dist).

/** Telefonul public, în forma afișată (și în JSON-LD). */
export const CONTACT_TELEPHONE = '{{TELEFON_PUBLIC}}';
/** Emailul public oficial. */
export const CONTACT_EMAIL = '{{EMAIL_PUBLIC}}';
