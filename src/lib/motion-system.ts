// Sistemul comun de mișcare al site-ului: apariții la scroll bazate pe atribute HTML.
// Încărcat dintr-un singur <script> în BaseLayout (pachet 'self', fără JS inline, compatibil cu CSP).
//
// Atribute:
//   data-reveal                 un element care apare când intră în viewport.
//   data-reveal-role="lead|text|media"  rolul în secțiune; implicit titlurile (H1-H6) sunt `lead`, restul `text`.
//   data-reveal-stagger         o listă; copiii cu [data-reveal-item] (sau, dacă nu există, copiii direcți) sunt rândurile ei
//                               (rol `item`, decalaje din `planSection`).
//   data-reveal-media           o fotografie (tiparul A: cortină + linie de scanare + imagine), vezi `MEDIA` mai jos.
//   data-reveal-media-group     tripticul de fotografii (tiparul C), un singur declanșator pe container.
//   data-reveal-hero            doar pe un `data-reveal-media-group` (tripticul): rulează la încărcare, în loc de „deja în ecran:
//                               fără animație”; dacă plasa CSS `curtain-failsafe` a pornit deja (modul sosit târziu), grupul
//                               e marcat `is-revealed` direct, fără animație (vezi `failsafeState`).
//   data-reveal-y="px"          suprascrie urcarea din plan (de regulă nu se folosește).
//
// O secțiune = un declanșator (capul ei, „top 96%”); vezi `planSection` și `CHOREO`: ce e în primul ecran al secțiunii intră
// din el, în ordinea titlu -> text + media -> listă; ce e dedesubt intră pe loturi (ScrollTrigger.batch).
// Standardul pentru pagini noi este REVEAL (y 24 titlu / 12 text, 0,6 s, power4.out, start „top 96%”, decalaj 0,08 s); o secțiune cu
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
  /** Pauzele dintre rândurile unei liste: 60 -> 50 -> 40 ms (`--beat-list-1..3`). */
  beatList: [0.06, 0.05, 0.04],
} as const;

/** Valorile standard ale aparițiilor pe paginile noi. */
export const REVEAL = {
  /** Urcarea implicită (titlul secțiunii, rolul „lead”); textul de sprijin folosește `ySupport`. */
  y: MOTION.riseLead,
  ySupport: MOTION.riseSupport,
  duration: MOTION.enter,
  ease: MOTION.ease,
  /**
   * 96%, nu 88% (valoarea veche): cu ~500 px/s, banda 88-100% înseamnă ~215 ms (la 900 px înălțime) în care titlul stă în ecran, ascuns, înainte de declanșator
   * (golul „în ecran, dar invizibil”); banda 96-100% îl reduce la ~70 ms, deci decalajul planului (cel mult 160 ms până la
   * primul rând al listei) nu mai împinge golul peste 300 ms. La 92% primul rând al unei liste lipite de titlu ajungea la 367 ms.
   */
  start: 'top 96%',
  stagger: MOTION.beat,
} as const;

export type Role = 'lead' | 'text' | 'media' | 'item';

/** Un bloc al unei secțiuni, în ordinea din document. `group` separă listele (elementele `item` ale aceleiași liste). */
export interface PlanBlock {
  role: Role;
  group?: number;
}

export interface PlanStep {
  index: number;
  /** Secunde de la declanșatorul secțiunii. */
  delay: number;
  /** Urcarea în px; 0 pentru media (cortina nu se deplasează). */
  y: number;
}

/**
 * Coregrafia unei secțiuni (audit §c, pasul 3). Un singur declanșator (capul secțiunii), în ordinea rolurilor:
 * titlul la 0 (24 px) -> textul la +80 ms (12 px) -> media la +80 ms (împreună cu textul, fără urcare) -> lista la +160 ms,
 * cu decalaje descrescătoare 60 / 50 / 40 ms între primele 4 rânduri; rândurile de la al 4-lea încolo pornesc odată cu
 * al 4-lea. Totalul listei (primul -> ultimul start) e 150 ms, sub plafonul de 300 ms.
 * `firstScreen` = blocurile cu vârful la mai puțin de `firstScreen` x înălțimea viewportului sub capul secțiunii
 * (plus coloanele alăturate, care au același vârf); restul intră pe loturi (`batch`).
 */
export const CHOREO = {
  textAt: MOTION.beat,
  mediaAt: MOTION.beat,
  listAt: 2 * MOTION.beat,
  /** Pauzele dintre rândurile unei liste, apoi rândurile rămase pornesc cu ultimul. Nu se folosește `REVEAL.stagger`. */
  itemGaps: MOTION.beatList,
  /** Primul ecran al secțiunii: cât din înălțimea viewportului sub vârful capului. Cu ~500 px/s, 35% e conținutul care ajunge în ecran cât rulează planul. */
  firstScreen: 0.35,
  /** Lotul de sub primul ecran: urmează planul secțiunii (titlu 0, text +80, listă +160 ... +310 ms), pornit de la 0; total ≤ 310 ms (`planBatch`). */
  batchStart: REVEAL.start,
  /** Fereastra de adunare a lotului (implicit GSAP: 0,1 s, care se adună la golul „în ecran, dar invizibil”). */
  batchInterval: 0.04,
} as const;

const ms = (n: number): number => Math.round(n * 1000) / 1000;

/** Urcarea după rol (px): 24 titlul, 12 textul și rândurile listei, 0 media (cortina nu se deplasează). O singură sursă pentru plan și loturi. */
export function riseFor(role: Role): number {
  if (role === 'lead') return MOTION.riseLead;
  if (role === 'media') return 0;
  return MOTION.riseSupport;
}

/**
 * Împărțirea unei secțiuni (funcție pură). Capul = primul `lead` (altfel primul bloc); `first` = capul plus blocurile cu
 * vârful la mai puțin de `reach` px sub el (inclusiv cele DE DEASUPRA lui). Declanșatorul = blocul cu `at` minim din `first`
 * (nu capul: un text deasupra titlului n-are voie să fie pornit după el); rolurile rămân pe rol, deci titlul pornește tot primul.
 * Primul ecran se calculează o singură dată, la init. E acceptabil: (1) ScrollTrigger își recalculează pozițiile la
 * redimensionare (refresh), (2) elementele ascunse sau deasupra viewportului primesc `is-revealed` la init, (3) dacă
 * scroll-ul sare peste declanșator, `onEnter` pornește oricum planul.
 */
export function sectionSplit<T extends { role: Role; at: number }>(blocks: readonly T[], reach: number): { first: T[]; rest: T[]; trigger: T } | null {
  const head = blocks.find((b) => b.role === 'lead') ?? blocks[0];
  if (!head) return null;
  const first = blocks.filter((b) => b === head || b.at < head.at + reach);
  const rest = blocks.filter((b) => !first.includes(b));
  const trigger = first.reduce((min, b) => (b.at < min.at ? b : min), head);
  return { first, rest, trigger };
}

/** Starea unei animații `curtain-failsafe`: `progress` din `getComputedTiming()` (null cât timp e în întârziere, fără fill înapoi) și `currentTime` local. */
export interface FailsafeAnim {
  progress: number | null;
  currentTime: number | null;
}
/** `idle` = plasa n-a început (modulul animă tripticul); `running` = fade-ul ei e în curs (se așteaptă sfârșitul); `done` = terminată. */
export type FailsafeState = 'idle' | 'running' | 'done';

/**
 * Plasa CSS `curtain-failsafe` (global.css): decizie pură, din ceasul ANIMAȚIEI, nu din `performance.now()` (care curge de la
 * începutul navigării, deci include TTFB-ul și parsarea; animația CSS pornește abia la prima stilizare). „Pornită” = `progress`
 * nenul-null sau `currentTime >= delayMs` (`--t-media`); „terminată” = toate la `progress === 1` (fill forwards).
 * Doar dacă nu există nicio animație (poarta `motion-ok` n-a pus-o) se folosește timpul paginii, ca rezervă.
 */
export function failsafeState(anims: readonly FailsafeAnim[], nowMs: number, delayMs: number): FailsafeState {
  if (anims.length === 0) return nowMs >= delayMs ? 'done' : 'idle';
  if (anims.every((a) => a.progress === 1)) return 'done';
  if (anims.some((a) => a.progress !== null || (a.currentTime !== null && a.currentTime >= delayMs))) return 'running';
  return 'idle';
}

/** Lotul de sub primul ecran: același plan ca în primul ecran, pornit de la 0 (se scade cel mai mic decalaj). Total ≤ 310 ms (0 / 80 / 160 / 220 / 270 / 310). */
export function planBatch(blocks: readonly PlanBlock[]): PlanStep[] {
  const steps = planSection(blocks);
  const base = Math.min(...steps.map((s) => s.delay));
  return steps.map((s) => ({ ...s, delay: ms(Math.max(0, s.delay - base)) }));
}

/** `900ms` / `0.9s` -> milisecunde; `NaN` dacă nu se poate citi. */
export function parseTimeMs(value: string): number {
  const v = value.trim();
  const n = Number.parseFloat(v);
  if (v.endsWith('ms')) return n;
  return v.endsWith('s') ? n * 1000 : Number.NaN;
}

/** Starea plasei pe cortinele grupului și animațiile ei (pentru a le aștepta, dacă fade-ul e în curs). */
function curtainFailsafe(group: HTMLElement): { state: FailsafeState; anims: Animation[] } {
  const delayMs = parseTimeMs(getComputedStyle(document.documentElement).getPropertyValue('--t-media'));
  const anims = Array.from(group.querySelectorAll<HTMLElement>('.photo-curtain'))
    .flatMap((c) => c.getAnimations())
    .filter((a) => (a as CSSAnimation).animationName === 'curtain-failsafe');
  if (!Number.isFinite(delayMs)) return { state: 'idle', anims };
  const timing = anims.map((a) => ({ progress: a.effect?.getComputedTiming().progress ?? null, currentTime: a.currentTime === null ? null : Number(a.currentTime) }));
  return { state: failsafeState(timing, performance.now(), delayMs), anims };
}

export function planSection(blocks: readonly PlanBlock[]): PlanStep[] {
  const seenItems = new Map<number, number>();
  return blocks.map((b, index) => {
    if (b.role === 'lead') return { index, delay: 0, y: riseFor('lead') };
    if (b.role === 'text') return { index, delay: CHOREO.textAt, y: riseFor('text') };
    if (b.role === 'media') return { index, delay: CHOREO.mediaAt, y: riseFor('media') };
    const group = b.group ?? 0;
    const k = seenItems.get(group) ?? 0;
    seenItems.set(group, k + 1);
    const gaps = CHOREO.itemGaps.slice(0, Math.min(k, CHOREO.itemGaps.length));
    return { index, delay: ms(CHOREO.listAt + gaps.reduce((a, g) => a + g, 0)), y: riseFor('item') };
  });
}

export const MOTION_CLASS = 'js-motion';
export const REVEALED_CLASS = 'is-revealed';

const prefersReducedMotion = (): boolean => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Urcarea elementului: `data-reveal-y` (pe element sau pe lista lui) bate valoarea din plan. */
function offsetFor(el: HTMLElement, planned: number): number {
  const raw = el.dataset.revealY ?? el.closest<HTMLElement>('[data-reveal-stagger]')?.dataset.revealY;
  const parsed = raw === undefined ? Number.NaN : Number(raw);
  return Number.isFinite(parsed) ? parsed : planned;
}

/**
 * Elementul e vizibil acum (oriunde în viewport, inclusiv banda 96-100% de jos) sau deasupra lui (ancoră, scroll
 * restaurat): se vede deja la prima desenare, deci nu are voie să fie ascuns. `REVEAL.start` (96%) rămâne doar pentru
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

function revealMedia(frame: HTMLElement, delay = 0): void {
  const tl = gsap.timeline({ delay, onComplete: () => frame.classList.add(REVEALED_CLASS) });
  revealPanel(tl, frame, 0, MEDIA.curtain.duration, MEDIA.image.duration);
}

function revealMediaGroup(group: HTMLElement, delay = 0): void {
  const tl = gsap.timeline({ delay, onComplete: () => group.classList.add(REVEALED_CLASS) });
  Array.from(group.querySelectorAll<HTMLElement>('.photo')).forEach((panel, i) => {
    const at = MEDIA.triptych.delays[Math.min(i, MEDIA.triptych.delays.length - 1)] ?? 0;
    revealPanel(tl, panel, at, MEDIA.triptych.curtain, MEDIA.triptych.image);
  });
}

export function initMotion(): void {
  if (prefersReducedMotion()) return;

  // Listele: copiii cu [data-reveal-item] (sau, fără ei, copiii direcți) ai fiecărui [data-reveal-stagger]; `group` = lista.
  const itemGroup = new Map<HTMLElement, number>();
  document.querySelectorAll<HTMLElement>('[data-reveal-stagger]').forEach((container, group) => {
    const explicit = Array.from(container.querySelectorAll<HTMLElement>('[data-reveal-item]'));
    const items = explicit.length > 0 ? explicit : Array.from(container.children).filter((c): c is HTMLElement => c instanceof HTMLElement);
    items.forEach((item) => {
      item.dataset.revealItem = '';
      itemGroup.set(item, group);
    });
  });

  // Toate blocurile cu hook, în ordinea din document, cu rolul lor.
  const all = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal], [data-reveal-item], [data-reveal-media], [data-reveal-media-group]')).map(
    (el): Block => {
      if (el.hasAttribute('data-reveal-media-group')) return { el, role: 'media', group: 0, kind: 'group' };
      if (el.hasAttribute('data-reveal-media')) return { el, role: 'media', group: 0, kind: 'frame' };
      if (itemGroup.has(el)) return { el, role: 'item', group: itemGroup.get(el) ?? 0, kind: 'text' };
      return { el, role: roleOf(el), group: 0, kind: 'text' };
    },
  );
  if (all.length === 0) return;

  // Ce e deja în viewport rămâne vizibil: se marchează ÎNAINTE de js-motion, deci nu trece niciodată prin opacity 0.
  // Excepție: media din hero (`data-reveal-hero`, tripticul C) rulează la încărcare, nu stă statică.
  // Toate pozițiile se citesc întâi, apoi se scrie (fără layout thrash).
  const tops = all.map((b) => b.el.getBoundingClientRect().top + window.scrollY);
  const heroNow: HTMLElement[] = [];
  const pending: Pending[] = [];
  all.forEach((b, i) => {
    if (!alreadyReached(b.el)) {
      pending.push({ ...b, at: tops[i] ?? 0 });
    } else if (b.kind === 'group' && b.el.hasAttribute('data-reveal-hero')) {
      heroNow.push(b.el);
    } else {
      b.el.classList.add(REVEALED_CLASS);
    }
  });

  gsap.registerPlugin(ScrollTrigger);

  function play(b: Block, delay: number, y: number): void {
    if (b.kind === 'frame') return revealMedia(b.el, delay);
    if (b.kind === 'group') return revealMediaGroup(b.el, delay);
    // Un tween per element (nu un singur tween cu stagger): fiecare primește is-revealed exact când i se curăță
    // proprietățile inline, deci nu apare un gol în care regula CSS l-ar ascunde din nou.
    gsap.fromTo(
      b.el,
      { opacity: 0, y: offsetFor(b.el, y) },
      {
        opacity: 1,
        y: 0,
        duration: REVEAL.duration,
        ease: REVEAL.ease,
        delay,
        // Fără transform inline după apariție: altfel :hover din CSS nu mai poate ridica cardul.
        clearProps: 'opacity,transform',
        onComplete: () => b.el.classList.add(REVEALED_CLASS),
      },
    );
  }

  // Un declanșator pe secțiune: capul (primul `lead`, altfel primul bloc) la 96%. Primul ecran al secțiunii intră din el, planificat.
  const sections = new Map<Element, Pending[]>();
  pending.forEach((b) => {
    const key = b.el.closest('section') ?? b.el.parentElement ?? b.el;
    sections.set(key, [...(sections.get(key) ?? []), b]);
  });
  const rest: Pending[] = [];
  const reach = CHOREO.firstScreen * window.innerHeight;
  sections.forEach((blocks) => {
    const split = sectionSplit(blocks, reach);
    if (!split) return;
    const { first, trigger } = split;
    rest.push(...split.rest);
    const steps = planSection(first);
    ScrollTrigger.create({
      trigger: trigger.el,
      start: REVEAL.start,
      once: true,
      onEnter: () => first.forEach((b, i) => play(b, steps[i]?.delay ?? 0, steps[i]?.y ?? MOTION.riseSupport)),
    });
  });

  // Secțiunile lungi: ce e sub primul ecran intră pe loturi, care urmează planul secțiunii (`planBatch`, total ≤ 310 ms), cu aceiași tokeni.
  const restOf = new Map(rest.map((b) => [b.el, b]));
  if (rest.length > 0) {
    ScrollTrigger.batch(
      rest.map((b) => b.el),
      {
        start: CHOREO.batchStart,
        interval: CHOREO.batchInterval,
        once: true,
        onEnter: (batch) => {
          // Aceeași coregrafie ca în primul ecran (`planSection`): titlul primul, oricare ar fi ordinea în lot; lotul pornește
          // de la 0 (se scade cel mai mic decalaj), deci un lot fără titlu nu așteaptă degeaba.
          const inBatch = (batch as HTMLElement[]).map((el) => restOf.get(el)).filter((b): b is Pending => b !== undefined);
          const steps = planBatch(inBatch);
          inBatch.forEach((b, i) => play(b, steps[i]?.delay ?? 0, steps[i]?.y ?? riseFor(b.role)));
        },
      },
    );
  }

  // Tripticul din hero: dacă plasa `curtain-failsafe` a pornit deja (modul sosit târziu, rețea lentă), cortina se retrage și
  // imaginile se văd; a o acoperi din nou ar da „vizibil, acoperit, descoperit”. Se decide ÎNAINTE de `js-motion` (care oprește
  // plasa), din ceasul animației (`failsafeState`). Dacă fade-ul plasei e în curs, `is-revealed` și `js-motion` se pun abia la
  // sfârșitul lui (`finished`), ca opacitatea să nu sară de la ~0,5 la 0 (sau la 1, sub `js-motion`).
  const heroPlay: HTMLElement[] = [];
  const settled: HTMLElement[] = [];
  const fading: Promise<unknown>[] = [];
  heroNow.forEach((el) => {
    const { state, anims } = curtainFailsafe(el);
    if (state === 'idle') heroPlay.push(el);
    else {
      settled.push(el);
      if (state === 'running') fading.push(...anims.map((a) => a.finished));
    }
  });
  const start = (): void => {
    settled.forEach((el) => el.classList.add(REVEALED_CLASS));
    document.documentElement.classList.add(MOTION_CLASS);
    heroPlay.forEach((el) => revealMediaGroup(el));
  };
  if (fading.length > 0) void Promise.allSettled(fading).then(start);
  else start();
}

type Kind = 'text' | 'frame' | 'group';
/** Un bloc încă ascuns, cu poziția lui în document (px de la începutul paginii). */
type Pending = Block & { at: number };
interface Block {
  el: HTMLElement;
  role: Role;
  group: number;
  kind: Kind;
}

function roleOf(el: HTMLElement): Role {
  const explicit = el.dataset.revealRole;
  if (explicit === 'lead' || explicit === 'media' || explicit === 'text') return explicit;
  return /^H[1-6]$/.test(el.tagName) ? 'lead' : 'text';
}
