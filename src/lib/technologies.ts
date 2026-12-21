// Pagina /tehnologii/: împărțirea unei secțiuni de echipament în „La ce îl folosim / Cum funcționează / Limite” și
// imaginea fiecărui echipament (fotografie sau imagine generată cu AI). Pure, ca să se testeze fără Astro.
import type { Block } from './md-lite.js';

/** Tipul imaginii unui echipament; legenda derivă din el, nu se scrie de mână. */
export type VisualKind = 'foto' | 'ai';

/**
 * Legenda după tip: doar fotografia de la workshop are una vizibilă („Foto: SAS 360”). Imaginea generată cu AI nu are
 * legendă vizibilă (decizia operatorului din 19.12, ADR-0023); mențiunea „Imagine generată cu AI: ” stă în `alt`.
 */
export const CAPTIONS: Readonly<Partial<Record<VisualKind, string>>> = {
  foto: 'Foto: SAS 360',
};

/** Un fișier de imagine: `src` începe cu `/img/`, iar `width`/`height` sunt dimensiunile reale (le verifică testul). */
export interface ImageFile {
  readonly src: string;
  readonly width: number;
  readonly height: number;
}

/** Fotografia: fișierul cel mai mare (`src`, dimensiunile declarate pe `<img>`) și variantele pentru `srcset`. */
export interface PhotoFiles extends ImageFile {
  readonly variants: readonly ImageFile[];
}

/**
 * Locul imaginii unui echipament, cheia fiind id-ul secțiunii din `pages/technologies.ro.md`.
 * `foto`: poză reală de la workshopul SAS 360 din 11.12 (acordurile GDPR ale persoanelor din poze sunt semnate), 4:3;
 * `ai`: imagine realistă generată cu AI (originalele cu manifest C2PA stau în afara git-ului; sumele lor SHA-256 sunt în registrul de licențe din repo-ul intern), 16:9.
 */
export interface PhotoSlot {
  readonly kind: VisualKind;
  readonly alt: string;
  readonly photo: PhotoFiles | null;
}

// Fotografiile se exportă din telefon fără EXIF/GPS, rotite fizic (fără tagul Orientation) și decupate 4:3; imaginile AI
// sunt 16:9. Doar WebP, în 640 și 1280 de pixeli lățime, ca `width`/`height` declarate să fie cele afișate și să nu apară
// CLS. Rămâne `<img>` simplu, nu astro:assets. `large` e lățimea celei mai mari variante, când decupajul e mai mic de 1280.
const photo = (name: string, ratio: readonly [number, number] = [4, 3], large = 1280): PhotoFiles => {
  const file = (width: number): ImageFile => ({ src: `/img/tehnologii/${name}.${width}.webp`, width, height: (width * ratio[1]) / ratio[0] });
  return { ...file(large), variants: [file(640), file(large)] };
};

export const PHOTO_SLOTS: Readonly<Record<string, PhotoSlot>> = {
  'robot-go2': {
    kind: 'ai',
    alt: 'Imagine generată cu AI: robotul patruped Unitree Go2, cu un senzor LiDAR montat pe spate, pe un teren pietros; în jur, norul de puncte colorat al scanării, care redă vegetația și o clădire.',
    photo: photo('robot-go2.v1', [16, 9]),
  },
  'scaner-slam': {
    kind: 'foto',
    alt: 'Scanerul laser portabil SHARE SLAM, ținut de mâner, la workshopul SAS 360.',
    // v2: decupaj fără scaunele albastre și masă; literele de pe carcasă sunt estompate, fiindcă în panou poza se vede mai mare.
    photo: photo('scaner-slam-01.v2', [4, 3], 952),
  },
  // Georadarul nu apare în nicio fotografie a firmei.
  georadar: {
    kind: 'ai',
    alt: 'Imagine generată cu AI: georadar pe un cărucior cu patru roți, cu antenă GNSS și unitate de control, pe un pavaj de piatră, lângă zidurile joase ale unor ruine.',
    photo: photo('georadar.v1', [16, 9]),
  },
  'receptor-gnss': {
    kind: 'foto',
    alt: 'Receptorul GNSS RTK ținut în mână: inelul portocaliu, cele două camere și deschiderea laserului.',
    photo: photo('receptor-gnss-05.v1'),
  },
};

/** Imaginea activă a unei secțiuni, gata de randat. */
export interface TechVisual {
  readonly kind: VisualKind;
  readonly alt: string;
  /** Legenda vizibilă, sau `null` (imaginile generate cu AI n-au). */
  readonly caption: string | null;
  readonly photo: PhotoFiles;
}

/** Imaginea activă a unei secțiuni, sau `null`: fără fișier sau cu un marcaj `[…]` rămas în alt. Legenda vine din tip. */
export function activePhoto(id: string, slots: Readonly<Record<string, PhotoSlot>> = PHOTO_SLOTS): TechVisual | null {
  const slot = slots[id];
  if (slot === undefined || slot.photo === null || slot.alt.includes('[')) return null;
  return { kind: slot.kind, alt: slot.alt, caption: CAPTIONS[slot.kind] ?? null, photo: slot.photo };
}

/** Atributul `srcset` al unei fotografii: variantele cu lățimea lor în pixeli. */
export const srcsetOf = (photoFiles: PhotoFiles): string => photoFiles.variants.map((v) => `${v.src} ${v.width}w`).join(', ');

export interface TechSection {
  /** Paragrafele de dinaintea primului „La ce îl folosim.” */
  readonly intro: Block[];
  /** Câte un grup pe fiecare paragraf care începe cu un text îngroșat, cu paragrafele care îl continuă. */
  readonly facts: Block[][];
  /** Ce urmează după ultimul grup (ultimul grup, „Limite”, ia doar paragraful lui). */
  readonly outro: Block[];
}

/** Etichetele exacte ale celor trei grupuri, în ordinea din ciornă. */
export const FACT_LABELS = ['La ce îl folosim.', 'Cum funcționează.', 'Limite.'] as const;

const leadLabel = (b: Block): string | null => (b.type === 'p' && b.inline[0]?.type === 'strong' ? b.inline[0].text : null);

/**
 * Împarte blocurile unei secțiuni de echipament; textul rămâne neschimbat, doar se grupează.
 * Grupurile se recunosc după etichetele exacte din `FACT_LABELS`, în această ordine. Un paragraf care nu începe cu o
 * etichetă continuă grupul dinaintea lui, cu o excepție: ultimul grup („Limite.”) ia doar paragraful lui, iar orice
 * paragraf de după el (ex. „Școlile și grupurile…” la Go2) merge în `outro`, după grupuri. Paragrafele de dinaintea
 * primei etichete sunt `intro`. Lipsa unei etichete, o etichetă în plus sau una în altă ordine aruncă eroare, cu
 * fișierul și secțiunea (`where`), ca o redenumire din text să nu strice pagina în tăcere.
 */
export function splitSection(blocks: readonly Block[], where = ''): TechSection {
  const intro: Block[] = [];
  const facts: Block[][] = [];
  const outro: Block[] = [];
  const found: string[] = [];
  for (const b of blocks) {
    const label = leadLabel(b);
    if (label !== null) {
      found.push(label);
      facts.push([b]);
    } else if (facts.length === 0) intro.push(b);
    else if (found.length === FACT_LABELS.length) outro.push(b);
    else facts.at(-1)?.push(b);
  }
  if (found.join('|') !== FACT_LABELS.join('|')) {
    throw new Error(`${where === '' ? 'secțiune' : where}: etichete „${found.join('”, „')}”, așteptate „${FACT_LABELS.join('”, „')}”`);
  }
  return { intro, facts, outro };
}
