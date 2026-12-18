// Pagina /tehnologii/: împărțirea unei secțiuni de echipament în „La ce îl folosim / Cum funcționează / Limite” și
// imaginea fiecărui echipament (fotografie sau ilustrație). Pure, ca să se testeze fără Astro.
import type { Block } from './md-lite.js';

/** Tipul imaginii unui echipament; legenda derivă din el, nu se scrie de mână. */
export type VisualKind = 'foto' | 'ilustratie';

/** Legenda după tip: fotografia de la workshop = „Foto: SAS 360”; desenul = „Ilustrație: SAS 360”, ca să nu pară poză. */
export const CAPTIONS: Readonly<Record<VisualKind, string>> = {
  foto: 'Foto: SAS 360',
  ilustratie: 'Ilustrație: SAS 360',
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

/** Numele componentelor din `src/components/illustrations/` (fără sufixul `Illustration.astro`). */
export type IllustrationName = 'Georadar' | 'Robot';

/**
 * Locul imaginii unui echipament, cheia fiind id-ul secțiunii din `pages/technologies.ro.md`.
 * `foto`: poză reală de la workshopul SAS 360 din 11.12 (acordurile GDPR ale persoanelor din poze sunt semnate);
 * `ilustratie`: desen tehnic în stilul machetei de pe Acasă, componentă SVG inline cu raport 4:3 ca fotografiile.
 */
export type PhotoSlot =
  | { readonly kind: 'foto'; readonly alt: string; readonly photo: PhotoFiles | null }
  | { readonly kind: 'ilustratie'; readonly alt: string; readonly illustration: IllustrationName | null };

// Fotografiile se exportă din telefon fără EXIF/GPS, rotite fizic (fără tagul Orientation) și decupate 4:3; doar WebP,
// în 640 și 1280 de pixeli lățime, ca `width`/`height` declarate să fie cele afișate și să nu apară CLS. Rămâne `<img>`
// simplu, nu astro:assets.
const photo = (name: string): PhotoFiles => {
  const file = (width: number): ImageFile => ({ src: `/img/tehnologii/${name}.v1.${width}.webp`, width, height: (width * 3) / 4 });
  return { ...file(1280), variants: [file(640), file(1280)] };
};

export const PHOTO_SLOTS: Readonly<Record<string, PhotoSlot>> = {
  // Poza din cutia de transport nu se folosește; robotul are ilustrație.
  'robot-go2': {
    kind: 'ilustratie',
    alt: 'Ilustrație tehnică a robotului patruped Unitree Go2: corp alungit cu fereastra camerei în față și cupola senzorului LiDAR sub ea, un motor la fiecare șold și patru picioare cu genunchii spre spate.',
    illustration: 'Robot',
  },
  'scaner-slam': {
    kind: 'foto',
    alt: 'Scanerul laser portabil SHARE SLAM, ținut de mâner, la workshopul SAS 360.',
    photo: photo('scaner-slam-01'),
  },
  // Georadarul nu apare în nicio fotografie a firmei.
  georadar: {
    kind: 'ilustratie',
    alt: 'Ilustrație tehnică a georadarului VIY5-300 pe căruciorul Cart-46, cu patru roți și odometru, deasupra unei secțiuni prin sol: straturi și două hiperbole de reflexie, fiecare deasupra unui obiect îngropat.',
    illustration: 'Georadar',
  },
  'receptor-gnss': {
    kind: 'foto',
    alt: 'Receptorul GNSS RTK ținut în mână: inelul portocaliu, cele două camere și deschiderea laserului.',
    photo: photo('receptor-gnss-05'),
  },
};

/** Imaginea activă a unei secțiuni, gata de randat. */
export type TechVisual =
  | { readonly kind: 'foto'; readonly alt: string; readonly caption: string; readonly photo: PhotoFiles }
  | { readonly kind: 'ilustratie'; readonly alt: string; readonly caption: string; readonly illustration: IllustrationName };

/** Imaginea activă a unei secțiuni, sau `null`: fără fișier/componentă sau cu un marcaj `[…]` rămas în alt. Legenda vine din tip. */
export function activePhoto(id: string, slots: Readonly<Record<string, PhotoSlot>> = PHOTO_SLOTS): TechVisual | null {
  const slot = slots[id];
  if (slot === undefined || slot.alt.includes('[')) return null;
  const caption = CAPTIONS[slot.kind];
  if (slot.kind === 'foto') return slot.photo === null ? null : { kind: 'foto', alt: slot.alt, caption, photo: slot.photo };
  return slot.illustration === null ? null : { kind: 'ilustratie', alt: slot.alt, caption, illustration: slot.illustration };
}

/** Atributul `srcset` al unei fotografii: variantele cu lățimea lor în pixeli. */
export const srcsetOf = (photoFiles: PhotoFiles): string => photoFiles.variants.map((v) => `${v.src} ${v.width}w`).join(', ');

/** `sizes` al fotografiilor: coloana de text are cel mult 40em (`.tech-figure img`), sub 48em ocupă tot ecranul. */
export const PHOTO_SIZES = '(min-width: 48em) 40em, 100vw';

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
