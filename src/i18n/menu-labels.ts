// Etichetele elementelor de meniu, într-un singur loc (antetul și subsolul). Cheile sunt literale, ca testul de i18n să
// le vadă; `Record<MenuKey, …>` cere o etichetă pentru fiecare cheie nouă din `MENU_KEYS`.
import { t, type Lang } from '../lib/i18n';
import type { MenuKey } from './menu';

export function menuLabels(lang: Lang): Record<MenuKey, string> {
  return {
    about: t(lang, 'nav.menu.about'),
    services: t(lang, 'nav.menu.services'),
    technologies: t(lang, 'nav.menu.technologies'),
    projects: t(lang, 'nav.menu.projects'),
    socialImpact: t(lang, 'nav.menu.socialImpact'),
    education: t(lang, 'nav.menu.education'),
  };
}
