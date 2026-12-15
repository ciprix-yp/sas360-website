// Etichetele butoanelor pe grupă de serviciu: o singură hartă, folosită de hub și de paginile de serviciu.
// Grupele vin din `GRUPE_SERVICII` (content-schemas.ts); cheile se scriu literal, ca testul i18n să le găsească.
import { GRUPE_SERVICII } from './content-schemas.ts';
import { t, type Lang } from './i18n.ts';

export type Grupa = (typeof GRUPE_SERVICII)[number];

export interface ServiceLabels {
  /** „Vezi serviciile de …” (linkul spre pagina serviciului). */
  readonly see: string;
  /** „Solicită o ofertă pentru …”. */
  readonly offer: string;
}

/** Ordinea serviciilor: după `ordine`, apoi după `slug` (stabilă chiar dacă validarea ar lăsa un duplicat). */
export const byOrder = (a: { ordine: number; slug: string }, b: { ordine: number; slug: string }): number =>
  a.ordine - b.ordine || a.slug.localeCompare(b.slug);

export function serviceLabels(lang: Lang): Record<Grupa, ServiceLabels> {
  return {
    arhitectura: { see: t(lang, 'services.seeArchitecture'), offer: t(lang, 'servicesPage.offerArchitecture') },
    topografie: { see: t(lang, 'services.seeTopography'), offer: t(lang, 'servicesPage.offerTopography') },
  };
}
