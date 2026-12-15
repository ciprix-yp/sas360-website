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

export function serviceLabels(lang: Lang): Record<Grupa, ServiceLabels> {
  return {
    arhitectura: { see: t(lang, 'services.seeArchitecture'), offer: t(lang, 'services.offerArchitecture') },
    topografie: { see: t(lang, 'services.seeTopography'), offer: t(lang, 'services.offerTopography') },
  };
}
