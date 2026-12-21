// Fotografiile generice de atmosferă (decorative, `alt=""`): ce fișiere există, pe ce pagină și în ce secțiune stă
// fiecare. Pure, ca să se testeze fără Astro. Tipurile de fișier și `srcset` vin din `technologies.ts` (aceleași
// `ImageFile` / `PhotoFiles` / `srcsetOf` ca la fotografiile echipamentelor), nu se dublează.
//
// Dimensiunile de mai jos sunt cele reale ale fișierelor din `public/img/foto/` (le verifică `tests/foto.test.mjs` din
// antetul WebP). Imaginile sunt decorative: sensul îl poartă textul din jur, deci nu există text alternativ, legendă
// sau mențiune de sursă.
import type { Block } from './md-lite.js';
import type { ImageFile, PhotoFiles } from './technologies.js';

export type Ratio = '3:2' | '4:3' | '4:5' | '16:9';

interface FotoDef {
  readonly ratio: Ratio;
  /** Lățimile disponibile, crescător (ultima = fișierul declarat pe `<img>`). */
  readonly widths: readonly [number, number];
}

const DEFS = {
  'acasa-arh': { ratio: '3:2', widths: [640, 1280] },
  'acasa-top': { ratio: '3:2', widths: [640, 1280] },
  'arh-planuri': { ratio: '4:3', widths: [640, 1280] },
  'arh-renovare': { ratio: '4:3', widths: [640, 1280] },
  'arh-limite': { ratio: '4:5', widths: [640, 960] },
  'top-teren': { ratio: '16:9', widths: [640, 1280] },
  'top-gnss': { ratio: '4:3', widths: [640, 1280] },
  'top-subsol': { ratio: '4:3', widths: [640, 1152] },
  'teh-cladire': { ratio: '4:5', widths: [640, 960] },
  'teh-teren': { ratio: '4:5', widths: [640, 960] },
  'teh-subsol': { ratio: '4:5', widths: [640, 960] },
  'ws-receptor': { ratio: '4:3', widths: [640, 960] },
  'ws-robot': { ratio: '4:3', widths: [640, 1280] },
  'ws-unghi': { ratio: '16:9', widths: [640, 1280] },
  'soc-macheta': { ratio: '3:2', widths: [640, 1280] },
  'soc-lumina': { ratio: '16:9', widths: [640, 1280] },
  'soc-cerc': { ratio: '4:5', widths: [640, 960] },
} as const satisfies Record<string, FotoDef>;

export type FotoName = keyof typeof DEFS;
export const FOTO_NAMES = Object.keys(DEFS) as FotoName[];

const RATIO: Record<Ratio, readonly [number, number]> = { '3:2': [3, 2], '4:3': [4, 3], '4:5': [4, 5], '16:9': [16, 9] };

/** Calea fișierului unei fotografii la o lățime dată. */
export const fotoSrc = (name: FotoName, width: number): string => `/img/foto/${name}.v1.${width}.webp`;

/** Clasa de raport a cadrului (`photo--3x2` …), definită în `global.css`. */
export const ratioClass = (name: FotoName): string => `photo--${DEFS[name].ratio.replace(':', 'x')}`;

/** Fișierele unei fotografii, în forma `PhotoFiles` (înălțimea derivată din raport, rotunjită ca la export). */
export function fotoFiles(name: FotoName): PhotoFiles {
  const [rw, rh] = RATIO[DEFS[name].ratio];
  const file = (width: number): ImageFile => ({ src: fotoSrc(name, width), width, height: Math.round((width * rh) / rw) });
  const variants = DEFS[name].widths.map(file);
  return { ...(variants.at(-1) as ImageFile), variants };
}

export type Layout =
  /** În corpul secțiunii, după `at` blocuri. */
  | 'inline'
  /** Bandă lată, pe ambele coloane ale secțiunii (pe telefon: după titlu, ca o poză obișnuită). */
  | 'band'
  /** În coloana titlului, sub h2 (pe telefon: după titlu). */
  | 'side';

export interface Placement {
  readonly foto: FotoName;
  /** Câte blocuri ale secțiunii stau înaintea pozei (0 = imediat sub titlu). Doar pentru `inline`. */
  readonly at: number;
  readonly layout: Layout;
  /** Intră în primul ecran: doar `loading="eager"` + `fetchpriority="high"` (animația o decide runtime-ul: „deja în ecran”). */
  readonly eager?: boolean;
}

export type FotoPage = 'servicii' | 'arhitectura' | 'topografie' | 'workshopuri' | 'implicare';

const at = (foto: FotoName, n: number, extra: Partial<Placement> = {}): Placement => ({ foto, at: n, layout: 'inline', ...extra });

/** Pe fiecare pagină: id-ul secțiunii (cel din HTML) -> fotografiile ei. */
export const PLACEMENTS: Readonly<Record<FotoPage, Readonly<Record<string, readonly Placement[]>>>> = {
  servicii: {
    // Măsurat (puppeteer, 390×844 și 1440×900): coperta de arhitectură începe la ~780 px, deci intră în primul ecran.
    arhitectura: [at('acasa-arh', 0, { eager: true })],
    topografie: [at('acasa-top', 0)],
  },
  arhitectura: {
    'de-la-cladire-la-date': [at('arh-planuri', 1)],
    releveu: [at('arh-renovare', 2)],
    limite: [{ foto: 'arh-limite', at: 0, layout: 'side' }],
  },
  topografie: {
    'cunoaste-terenul': [{ foto: 'top-teren', at: 0, layout: 'band' }],
    'gnss-rtk': [at('top-gnss', 3)],
    georadar: [at('top-subsol', 1)],
  },
  // /workshopuri/: ws-receptor are rezoluție slabă, deci stă mic, în coloana titlului.
  workshopuri: {
    'workshop-11-decembrie-2026': [{ foto: 'ws-receptor', at: 0, layout: 'side' }],
    'ce-inveti': [at('ws-robot', 2)],
    'pentru-cine': [{ foto: 'ws-unghi', at: 0, layout: 'band' }],
  },
  // /implicare-sociala/: `educatie` nu are blocuri de text proprii (doar proiectele), deci poza stă înaintea listei.
  implicare: {
    // Măsurat (puppeteer, 390×844): începe la ~810 px, deci în primul ecran (la 1440×900 începe la ~904 px).
    educatie: [at('soc-macheta', 0, { eager: true })],
    cladiri: [{ foto: 'soc-lumina', at: 0, layout: 'band' }],
    'ce-ne-propunem': [{ foto: 'soc-cerc', at: 0, layout: 'side' }],
  },
};

/** Tripticul din introducerea paginii /tehnologii/ (tiparul C), în ordinea afișării. */
export const TRIPTIC: readonly FotoName[] = ['teh-cladire', 'teh-teren', 'teh-subsol'];

/**
 * Fotografiile eager (lista albă, măsurată cu puppeteer pe 390×844 și 1440×900): cele marcate în hartă și tripticul
 * (începe la ~630–675 px). `eager` controlează doar `loading`/`fetchpriority`; animația rămâne la runtime, care pune o poză
 * deja în ecran direct în starea finală.
 */
export const EAGER_FOTO: ReadonlySet<FotoName> = new Set([
  ...Object.values(PLACEMENTS).flatMap((page) => Object.values(page).flat()).filter((p) => p.eager).map((p) => p.foto),
  ...TRIPTIC,
]);

/** Coperțile cardurilor de serviciu de pe Acasă (fără tween propriu: intră cu cardul). */
export const HOME_COVERS = { arhitectura: 'acasa-arh', topografie: 'acasa-top' } as const satisfies Record<string, FotoName>;

/**
 * Verifică harta unei pagini față de secțiunile randate: un id din hartă fără secțiune (sau un `at` în afara
 * secțiunii) aruncă o eroare cu mesaj clar, ca o redenumire din conținut să nu facă poza să dispară în tăcere.
 */
export function assertPlacements(page: FotoPage, sections: readonly { id: string; blocks: readonly unknown[] }[], only?: readonly string[]): void {
  const byId = new Map(sections.map((s) => [s.id, s]));
  // `only`: hub-ul /servicii/ randează doar serviciile publicabile; ciorna unui serviciu nu are secțiune și nu pică.
  for (const [id, list] of Object.entries(PLACEMENTS[page]).filter(([id]) => only === undefined || only.includes(id))) {
    const section = byId.get(id);
    if (!section) {
      throw new Error(`foto: pagina „${page}” are fotografii pentru secțiunea „${id}”, dar secțiunea nu există (ids: ${[...byId.keys()].join(', ')}). Adaugă cheia „{#${id}}” titlului sau actualizează PLACEMENTS din src/lib/foto.ts.`);
    }
    for (const p of list) {
      if (p.layout === 'inline' && p.at > section.blocks.length) {
        throw new Error(`foto: „${p.foto}” cere ${p.at} blocuri înaintea ei în „${id}”, dar secțiunea are doar ${section.blocks.length}.`);
      }
    }
  }
}

/** Fotografiile unei secțiuni, după layout. */
export const placementsOf = (page: FotoPage, id: string, layout: Layout): Placement[] => (PLACEMENTS[page][id] ?? []).filter((p) => p.layout === layout);

/** Clasa de layout a secțiunii (`svc-section--band` / `--side`), după fotografiile ei; altfel șir gol. */
export function sectionClass(page: FotoPage, id: string): string {
  const list = PLACEMENTS[page][id] ?? [];
  if (list.some((p) => p.layout === 'band')) return 'svc-section--band';
  if (list.some((p) => p.layout === 'side')) return 'svc-section--side';
  return '';
}

/** Împarte blocurile unei secțiuni în segmente; după fiecare segment (în afară de ultimul) urmează o fotografie `inline`. */
export function segments(blocks: readonly Block[], placements: readonly Placement[]): { blocks: Block[]; photo: Placement | null }[] {
  const out: { blocks: Block[]; photo: Placement | null }[] = [];
  let from = 0;
  for (const p of [...placements].sort((a, b) => a.at - b.at)) {
    out.push({ blocks: blocks.slice(from, p.at), photo: p });
    from = p.at;
  }
  out.push({ blocks: blocks.slice(from), photo: null });
  return out;
}

/** `sizes` după layout: coloana de conținut (cel mult ~52rem pe desktop), banda (cel mult 80rem), coloana laterală (24rem). */
export const SIZES: Readonly<Record<Layout | 'home' | 'triptic', string>> = {
  inline: '(min-width: 60rem) 40em, 100vw',
  band: '(min-width: 80rem) 80rem, 100vw',
  side: '(min-width: 60rem) 24rem, 100vw',
  home: '(min-width: 45rem) 38rem, 100vw',
  triptic: '(min-width: 48rem) 16rem, 33vw',
};
