// Sistemul comun de mișcare al site-ului: apariții la scroll bazate pe atribute HTML.
// Încărcat dintr-un singur <script> în BaseLayout (pachet 'self', fără JS inline, compatibil cu CSP).
//
// Atribute:
//   data-reveal                 un element care apare când intră în viewport.
//   data-reveal-stagger[="s"]   un container; copiii cu [data-reveal-item] (sau, dacă nu există, copiii direcți) apar cu
//                               decalaj între ei (implicit REVEAL.stagger, sau "s" secunde). Elementele care intră în
//                               viewport împreună (un rând de carduri) apar împreună, decalat.
//   data-reveal-media           o fotografie (tiparul A: cortină + linie de scanare + imagine), vezi `MEDIA` mai jos.
//   data-reveal-media-group     tripticul de fotografii (tiparul C), un singur declanșator pe container.
//   data-reveal-y="px"          distanța de urcare, pe element sau pe containerul stagger (implicit REVEAL.y).
//
// Standardul pentru pagini noi este REVEAL (y 24 titlu / 12 text, 0,6 s, power4.out, start „top 88%”, stagger 0,08 s); o secțiune cu
// coregrafie proprie (scena-semnătură, ADR-0009) își păstrează valorile locale.
// Starea ascunsă (opacity: 0) se aplică în CSS DOAR sub html.js-motion, pusă de acest script după ce GSAP s-a încărcat,
// doar pe ecran și fără prefers-reduced-motion: fără JS, la tipărire, cu reduced-motion sau dacă scriptul nu rulează,
// tot conținutul e vizibil. Elementele deja în viewport la inițializare (sau deasupra lui) rămân vizibile, fără
// animație, ca să nu dispară și să reapară. Fiecare element primește `is-revealed` în același moment în care îi sunt
// curățate transform/opacity inline (clearProps), ca :hover din CSS (.card-lift) să poată muta elementul.

import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/**
 * Tokenii de mișcare v2, în SECUNDE și pixeli pentru GSAP. Oglinda lui `@theme` din src/styles/global.css
 * (`--t-enter`, `--t-media`, `--rise-lead`, `--rise-support`, `--beat`, `--ease-signature`); tests/motion-tokens.test.mjs
 * păzește paritatea. `ease` = curba CSS `--ease-signature` cubic-bezier(0.22, 1, 0.36, 1), adică GSAP `power4.out`.
 */
export const MOTION = {
  ease: 'power4.out',
  enter: 0.6,
  media: 0.9,
  riseLead: 24,
  riseSupport: 12,
  beat: 0.08,
} as const;

/** Valorile standard ale aparițiilor pe paginile noi. */
export const REVEAL = {
  /** Urcarea implicită (titlul secțiunii, rolul „lead”); textul de sprijin folosește `ySupport`. */
  y: MOTION.riseLead,
  ySupport: MOTION.riseSupport,
  duration: MOTION.enter,
  ease: MOTION.ease,
  start: 'top 88%',
  /** Fracțiunea din înălțimea viewportului la care „start” se declanșează (88%); nu se folosește la „deja vizibil”. */
  startRatio: 0.88,
  stagger: MOTION.beat,
} as const;

export const MOTION_CLASS = 'js-motion';
export const REVEALED_CLASS = 'is-revealed';

const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function offsetFor(el: HTMLElement): number {
  const raw = el.dataset.revealY ?? el.closest<HTMLElement>('[data-reveal-stagger]')?.dataset.revealY;
  const parsed = raw === undefined ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) ? parsed : REVEAL.y;
}

/**
 * Elementul e vizibil acum (oriunde în viewport, inclusiv banda 88-100% de jos) sau deasupra lui (ancoră, scroll
 * restaurat): se vede deja la prima desenare, deci nu are voie să fie ascuns. `startRatio` (88%) rămâne doar pentru
 * momentul declanșării aparițiilor la scroll.
 */
function alreadyReached(el: HTMLElement): boolean {
  return el.getBoundingClientRect().top < window.innerHeight;
}

/**
 * Fotografiile decorative (src/components/Photo.astro). Tiparul A (`data-reveal-media`, o poză într-o secțiune): cortina
 * culorii paginii se ridică (scaleY 1→0, 0,9 s, power4.out), o linie de 1 px o însoțește de sus în jos, iar imaginea
 * se așază (scale 1,06→1, tot 0,9 s, power4.out): cortina și imaginea se termină împreună. Tiparul C
 * (`data-reveal-media-group`, tripticul de pe /tehnologii/): trei panouri cu aceleași valori, decalate cu 0 / 0,11 /
 * 0,19 s; linia doar pe panoul care o are.
 * Doar transform și opacity; fără buclă, cel mult 1,2 s. Starea inițială (cortina peste imagine) e în CSS, sub
 * html.js-motion; la final cortina rămâne la scaleY 0, iar clasa is-revealed scoate regula CSS de pornire.
 */
export const MEDIA = {
  curtain: { duration: MOTION.media, ease: MOTION.ease },
  image: { from: 1.06, duration: MOTION.media, ease: MOTION.ease },
  scan: { fadeIn: 0.12, fadeOut: 0.3, fadeOutAt: 0.75 },
  triptych: { curtain: MOTION.media, image: MOTION.media, delays: [0, 0.11, 0.19] },
} as const;

/** Un panou foto: cortina, imaginea și (opțional) linia de scanare animate pe `tl`, de la momentul `at`. */
function revealPanel(tl: gsap.core.Timeline, frame: HTMLElement, at: number, curtainDuration: number, imageDuration: number): void {
  const curtain = frame.querySelector<HTMLElement>('.photo-curtain');
  const scan = frame.querySelector<HTMLElement>('.photo-scan');
  const img = frame.querySelector<HTMLElement>('img');
  const h = frame.getBoundingClientRect().height; // citită o singură dată, înainte de animație
  if (curtain) tl.fromTo(curtain, { scaleY: 1 }, { scaleY: 0, transformOrigin: '50% 100%', duration: curtainDuration, ease: MEDIA.curtain.ease }, at);
  if (scan) {
    tl.fromTo(scan, { y: 0 }, { y: h, duration: curtainDuration, ease: MEDIA.curtain.ease }, at)
      .fromTo(scan, { opacity: 0 }, { opacity: 1, duration: MEDIA.scan.fadeIn, ease: 'none' }, at)
      .to(scan, { opacity: 0, duration: MEDIA.scan.fadeOut, ease: 'power1.out' }, at + MEDIA.scan.fadeOutAt);
  }
  if (img) tl.fromTo(img, { scale: MEDIA.image.from }, { scale: 1, duration: imageDuration, ease: MEDIA.image.ease, clearProps: 'transform' }, at);
}

function revealMedia(frame: HTMLElement): void {
  const tl = gsap.timeline({ onComplete: () => frame.classList.add(REVEALED_CLASS) });
  revealPanel(tl, frame, 0, MEDIA.curtain.duration, MEDIA.image.duration);
}

function revealMediaGroup(group: HTMLElement): void {
  const tl = gsap.timeline({ onComplete: () => group.classList.add(REVEALED_CLASS) });
  Array.from(group.querySelectorAll<HTMLElement>('.photo')).forEach((panel, i) => {
    const at = MEDIA.triptych.delays[Math.min(i, MEDIA.triptych.delays.length - 1)] ?? 0;
    revealPanel(tl, panel, at, MEDIA.triptych.curtain, MEDIA.triptych.image);
  });
}

export function initMotion(): void {
  if (prefersReducedMotion()) return;

  const singles = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
  const medias = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal-media]'));
  const mediaGroups = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal-media-group]'));
  const groups = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal-stagger]')).map((group) => {
    const explicit = Array.from(group.querySelectorAll<HTMLElement>('[data-reveal-item]'));
    const items = explicit.length > 0 ? explicit : Array.from(group.children).filter((c): c is HTMLElement => c instanceof HTMLElement);
    items.forEach((item) => {
      item.dataset.revealItem = '';
    });
    const parsed = Number(group.dataset.revealStagger);
    const stagger = group.dataset.revealStagger !== undefined && Number.isFinite(parsed) && parsed > 0 ? parsed : REVEAL.stagger;
    return { items, stagger };
  });
  if (singles.length === 0 && medias.length === 0 && mediaGroups.length === 0 && groups.every((g) => g.items.length === 0)) return;

  // Ce e deja în viewport rămâne vizibil: se marchează ÎNAINTE de js-motion, deci nu trece niciodată prin opacity 0.
  const settled = (el: HTMLElement): boolean => {
    if (!alreadyReached(el)) return false;
    el.classList.add(REVEALED_CLASS);
    return true;
  };
  const pendingSingles = singles.filter((el) => !settled(el));
  const pendingMedias = medias.filter((el) => !settled(el));
  const pendingMediaGroups = mediaGroups.filter((el) => !settled(el));
  const pendingGroups = groups.map(({ items, stagger }) => ({ items: items.filter((el) => !settled(el)), stagger }));

  gsap.registerPlugin(ScrollTrigger);

  function reveal(els: HTMLElement[], stagger: number): void {
    els.forEach((el, i) => {
      // Un tween per element (nu un singur tween cu stagger): fiecare primește is-revealed exact când i se curăță
      // proprietățile inline, deci nu apare un gol în care regula CSS l-ar ascunde din nou.
      gsap.fromTo(
        el,
        { opacity: 0, y: offsetFor(el) },
        {
          opacity: 1,
          y: 0,
          duration: REVEAL.duration,
          ease: REVEAL.ease,
          delay: i * stagger,
          // Fără transform inline după apariție: altfel :hover din CSS nu mai poate ridica cardul.
          clearProps: 'opacity,transform',
          onComplete: () => el.classList.add(REVEALED_CLASS),
        },
      );
    });
  }

  pendingSingles.forEach((el) => {
    ScrollTrigger.create({ trigger: el, start: REVEAL.start, once: true, onEnter: () => reveal([el], 0) });
  });
  pendingMedias.forEach((el) => {
    ScrollTrigger.create({ trigger: el, start: REVEAL.start, once: true, onEnter: () => revealMedia(el) });
  });
  pendingMediaGroups.forEach((el) => {
    ScrollTrigger.create({ trigger: el, start: REVEAL.start, once: true, onEnter: () => revealMediaGroup(el) });
  });
  pendingGroups.forEach(({ items, stagger }) => {
    if (items.length === 0) return;
    ScrollTrigger.batch(items, {
      start: REVEAL.start,
      once: true,
      onEnter: (batch) => reveal(batch as HTMLElement[], stagger),
    });
  });

  document.documentElement.classList.add(MOTION_CLASS);
}
