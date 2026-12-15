// Țintele linkurilor din Acasă (docs/design/implementare-B.md §3.7), pure, ca să se testeze fără Astro.
import { INTERESTS, SERVICES } from './lead-contract.js';

/**
 * Linkul către formular cu interesul preselectat (`?interes=…`; valoarea o validează formularul, CaptureFormScript).
 * Pagina de contact, dacă ruta e `live` (`contactPath` nenul), altfel ancora formularului de pe prima pagină.
 * @param {string} interest una dintre INTERESTS (oferta, educatie…)
 * @param {{ contactPath: string, homePath: string }} where `contactPath` gol = ruta de contact nu e live
 * @param {string} [service] serviciul preselectat (una dintre SERVICES); doar cu `interest` = `oferta`, ca în formular
 */
export function interestHref(interest, { contactPath, homePath }, service) {
  if (!INTERESTS.includes(interest)) throw new Error(`interes necunoscut: ${interest}`);
  if (service !== undefined && !SERVICES.includes(service)) throw new Error(`serviciu necunoscut: ${service}`);
  if (service !== undefined && interest !== 'oferta') throw new Error('serviciul se preselectează doar cu interes=oferta');
  const query = `?interes=${encodeURIComponent(interest)}${service === undefined ? '' : `&serviciu=${encodeURIComponent(service)}`}`;
  return contactPath === '' ? `${homePath}${query}#contact` : `${contactPath}${query}`;
}

/**
 * „Vezi serviciile”: pagina de servicii dacă ruta e `live`, altfel secțiunea `#servicii` din pagina principală.
 * @param {string | null} servicesPath calea paginii de servicii dacă e `live`, altfel null
 */
export function servicesLink(servicesPath) {
  return servicesPath ?? '#servicii';
}
