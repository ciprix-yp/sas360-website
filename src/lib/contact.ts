// Datele de contact public ale firmei, într-un singur loc. Layout-ul, formularul și constructorii JSON-LD (seo.ts) le
// citesc de aici. Telefonul și emailul sunt publice, confirmate de client, 14.12.2026.
import { FIRMA_LOCALITATE, FIRMA_STRADA } from './firm.js';

/** Telefonul public, în forma afișată în pagină. */
export const CONTACT_TELEPHONE = '0744 523 220';
/** Același telefon în forma internațională, pentru linkurile `tel:` și JSON-LD (nu se derivă din forma afișată). */
export const CONTACT_TELEPHONE_INTL = '+40744523220';
/** Emailul public oficial. */
export const CONTACT_EMAIL = 'contact@sas360.ro';
/** Sediul, în forma din pagina de contact (strada și localitatea vin din firm.js, sursa unică a adresei; „str.” cu literă mică, după eticheta „Sediu:”). */
export const CONTACT_ADDRESS = `${FIRMA_STRADA.charAt(0).toLowerCase()}${FIRMA_STRADA.slice(1)}, ${FIRMA_LOCALITATE}`;
