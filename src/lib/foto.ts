// Fotografiile generice de atmosferă (decorative, `alt=""`; excepție: `soc-scoala`, cu text alternativ, ADR-0022): ce fișiere există, pe ce pagină și în ce secțiune stă
// fiecare. Pure, ca să se testeze fără Astro. Tipurile de fișier și `srcset` vin din `technologies.ts` (aceleași
// `ImageFile` / `PhotoFiles` / `srcsetOf` ca la fotografiile echipamentelor), nu se dublează.
//
// Dimensiunile de mai jos sunt cele reale ale fișierelor din `public/img/foto/` (le verifică `tests/foto.test.mjs` din
// antetul WebP). Imaginile sunt decorative: sensul îl poartă textul din jur, deci nu există text alternativ, legendă
// sau mențiune de sursă. Excepție: `soc-scoala` e o ilustrație proprie care spune ceva (nor de puncte -> releveu), deci
// are `alt` descriptiv; textul lui stă în `ro.json` (`foto.alt.socScoala`) și e legat în PanelPhoto.astro.
//
// Toate pozele din secțiuni au același cadru, „Panoul” (ADR-0026, src/styles/photo-panel.css): harta spune doar ce poză
// are o secțiune; partea (stânga / dreapta) vine din ordinea în pagină. Ce parte din poză se vede (punctul de interes)
// stă în `global.css`, pe `data-foto`.
import type { ImageFile, PhotoFiles } from './technologies.js';

export type Ratio = '3:2' | '4:3' | '4:5' | '16:9';

interface FotoDef {
  readonly ratio: Ratio;
  /** Versiunea din numele fișierului (`<nume>.v<versiune>.<lățime>.webp`): o poză înlocuită primește una nouă (cache). */
  readonly version: 1 | 2;
  /** Lățimile disponibile, crescător, două, trei sau patru (ultima = fișierul declarat pe `<img>`). */
  readonly widths: readonly [number, number] | readonly [number, number, number] | readonly [number, number, number, number];
}

const DEFS = {
  'acasa-arh': { ratio: '3:2', version: 2, widths: [640, 1280, 1920] },
  'acasa-top': { ratio: '3:2', version: 2, widths: [640, 1280, 1920] },
  'arh-planuri': { ratio: '4:3', version: 2, widths: [640, 1280, 1920] },
  'arh-renovare': { ratio: '4:3', version: 2, widths: [640, 1280, 1920] },
  'arh-limite': { ratio: '4:5', version: 2, widths: [640, 960, 1440] },
  // 960: poza e LCP pe telefon (412 px la DPR 1,75 cere ~721 px); generată din 1920 cu `cwebp -q 75 -resize 960 540`.
  'top-teren': { ratio: '16:9', version: 1, widths: [640, 960, 1280, 1920] },
  'top-gnss': { ratio: '4:3', version: 2, widths: [640, 1280, 1920] },
  // 1280: cât cere telefonul la DPR 3; varianta de 1440 (mai grea) rămâne pentru desktop la DPR 2.
  'top-subsol': { ratio: '4:3', version: 2, widths: [640, 1280, 1440] },
  // Tripticul nu are a treia lățime: 416 px pe panou, 960 ajunge la DPR 2.
  'teh-cladire': { ratio: '4:5', version: 2, widths: [640, 960] },
  'teh-teren': { ratio: '4:5', version: 2, widths: [640, 960] },
  'teh-subsol': { ratio: '4:5', version: 1, widths: [640, 960] },
  'ws-receptor': { ratio: '4:3', version: 2, widths: [640, 1280, 1920] },
  'ws-robot': { ratio: '4:3', version: 2, widths: [640, 1280] },
  'ws-unghi': { ratio: '16:9', version: 2, widths: [640, 1280, 1920] },
  'soc-macheta': { ratio: '3:2', version: 2, widths: [640, 1280, 1920] },
  'soc-scoala': { ratio: '3:2', version: 1, widths: [640, 1280, 1920] },
  'soc-cerc': { ratio: '4:5', version: 2, widths: [640, 960, 1440] },
} as const satisfies Record<string, FotoDef>;

export type FotoName = keyof typeof DEFS;
export const FOTO_NAMES = Object.keys(DEFS) as FotoName[];

const RATIO: Record<Ratio, readonly [number, number]> = { '3:2': [3, 2], '4:3': [4, 3], '4:5': [4, 5], '16:9': [16, 9] };

/** Calea fișierului unei fotografii la o lățime dată. */
export const fotoSrc = (name: FotoName, width: number): string => `/img/foto/${name}.v${DEFS[name].version}.${width}.webp`;

/** Clasa de raport a cadrului (`photo--3x2` …), definită în `global.css`. */
export const ratioClass = (name: FotoName): string => `photo--${DEFS[name].ratio.replace(':', 'x')}`;

/** Fișierele unei fotografii, în forma `PhotoFiles` (înălțimea derivată din raport, rotunjită ca la export). */
export function fotoFiles(name: FotoName): PhotoFiles {
  const [rw, rh] = RATIO[DEFS[name].ratio];
  const file = (width: number): ImageFile => ({ src: fotoSrc(name, width), width, height: Math.round((width * rh) / rw) });
  const variants = DEFS[name].widths.map(file);
  return { ...(variants.at(-1) as ImageFile), variants };
}

export interface Placement {
  readonly foto: FotoName;
  /** Intră în primul ecran: doar `loading="eager"` + `fetchpriority="high"` (animația o decide runtime-ul: „deja în ecran”). */
  readonly eager?: boolean;
}

export type FotoPage = 'servicii' | 'arhitectura' | 'topografie' | 'workshopuri' | 'implicare';

/** Pe fiecare pagină: id-ul secțiunii (cel din HTML) -> poza ei. */
export const PLACEMENTS: Readonly<Record<FotoPage, Readonly<Record<string, Placement>>>> = {
  servicii: {
    // Măsurat (puppeteer, 390×844 și 1440×900): coperta de arhitectură intră în primul ecran.
    arhitectura: { foto: 'acasa-arh', eager: true },
    topografie: { foto: 'acasa-top' },
  },
  arhitectura: {
    // Măsurat (Lighthouse mobil): intră în primul ecran și e elementul LCP.
    'de-la-cladire-la-date': { foto: 'arh-planuri', eager: true },
    releveu: { foto: 'arh-renovare' },
    limite: { foto: 'arh-limite' },
  },
  topografie: {
    // Măsurat (Lighthouse, 412×823): cu hero-ul scund intră în primul ecran și e elementul LCP.
    'cunoaste-terenul': { foto: 'top-teren', eager: true },
    'gnss-rtk': { foto: 'top-gnss' },
    georadar: { foto: 'top-subsol' },
  },
  // /workshopuri/: pozele de la workshop, în ordinea secțiunilor.
  workshopuri: {
    'workshop-11-decembrie-2026': { foto: 'ws-receptor' },
    'ce-inveti': { foto: 'ws-robot' },
    'pentru-cine': { foto: 'ws-unghi' },
  },
  // /implicare-sociala/: lista de proiecte a secțiunii stă sub panou, pe toată grila (fișa nu încape în jumătatea de text).
  implicare: {
    // Măsurat (puppeteer, 390×844): începe la ~810 px, deci în primul ecran (la 1440×900 începe la ~904 px, sub el).
    educatie: { foto: 'soc-macheta', eager: true },
    cladiri: { foto: 'soc-scoala' },
    'ce-ne-propunem': { foto: 'soc-cerc' },
  },
};

/** Tripticul din introducerea paginii /tehnologii/ (tiparul C), în ordinea afișării. */
export const TRIPTIC: readonly FotoName[] = ['teh-cladire', 'teh-teren', 'teh-subsol'];

/**
 * Fotografiile eager (lista albă, măsurată cu puppeteer pe 390×844 și 1440×900, iar pe arhitectură și topografie cu Lighthouse): cele
 * marcate în hartă și tripticul.
 * `eager` controlează doar `loading`/`fetchpriority`; animația rămâne la runtime, care pune o poză deja în ecran direct în
 * starea finală.
 */
export const EAGER_FOTO: ReadonlySet<FotoName> = new Set([
  ...Object.values(PLACEMENTS).flatMap((page) => Object.values(page)).filter((p) => p.eager).map((p) => p.foto),
  ...TRIPTIC,
]);

/** Coperțile cardurilor de serviciu de pe Acasă (fără tween propriu: intră cu cardul). */
export const HOME_COVERS = { arhitectura: 'acasa-arh', topografie: 'acasa-top' } as const satisfies Record<string, FotoName>;

/**
 * Verifică harta unei pagini față de secțiunile randate: un id din hartă fără secțiune aruncă o eroare cu mesaj clar, ca
 * o redenumire din conținut să nu facă poza să dispară în tăcere.
 */
export function assertPlacements(page: FotoPage, sections: readonly { id: string }[], only?: readonly string[]): void {
  const ids = sections.map((s) => s.id);
  // `only`: hub-ul /servicii/ randează doar serviciile publicabile; ciorna unui serviciu nu are secțiune și nu pică.
  for (const id of Object.keys(PLACEMENTS[page]).filter((key) => only === undefined || only.includes(key))) {
    if (!ids.includes(id)) {
      throw new Error(`foto: pagina „${page}” are o fotografie pentru secțiunea „${id}”, dar secțiunea nu există (ids: ${ids.join(', ')}). Adaugă cheia „{#${id}}” titlului sau actualizează PLACEMENTS din src/lib/foto.ts.`);
    }
  }
}

/** Poza unei secțiuni, sau `null`. */
export const placementOf = (page: FotoPage, id: string): Placement | null => PLACEMENTS[page][id] ?? null;

/**
 * Clasele cadrului pentru secțiunile cu poză, în ordinea lor din pagină: prima cu poza în stânga, apoi alternativ. Folosit
 * și de /tehnologii/, unde pozele vin din `PHOTO_SLOTS`, nu din hartă.
 */
export const panelClasses = (ids: readonly string[]): ReadonlyMap<string, string> =>
  new Map(ids.map((id, i) => [id, i % 2 === 0 ? 'photo-panel' : 'photo-panel photo-panel--end']));

/**
 * `sizes` pentru o poză din panou, după raportul ei (lățime / înălțime). De la 60rem cadrul 4:3 are jumătate din grila
 * de 80rem plus fâșia de sub panou: 716 px de la 89rem (640 + 12 + 64), 49,5vw + 12 px randați între 60 și 89rem, iar
 * dedesubt tot ecranul (photo-panel.css). `sizes` emite acolo `calc(50vw + 12px)`: 49,5 rotunjit în sus. O
 * poză mai lată decât cadrul e decupată pe laterale (object-fit: cover), deci se desenează mai lată decât cadrul. Sub
 * 960 px rămâne 100vw, intenționat: un telefon cu DPR 3 (390 × 3 = 1.170 px) ia varianta de 1.280, nu pe cea de 1.920.
 */
export function panelSizes(ratio: number): string {
  const over = Math.max(1, ratio / (4 / 3));
  const of = (n: number): number => Math.ceil(n * over);
  return `(min-width: 89rem) ${of(716)}px, (min-width: 60rem) calc(${of(49.5)}vw + ${of(12)}px), 100vw`;
}

/** `sizes` în afara panoului: coperțile de pe Acasă și tripticul. */
export const SIZES = {
  // Cadru 4:3 cu o poză 3:2, deci desenată cu 12,5 % mai lată decât cardul (628 px din grila de 80rem, altfel ~45vw).
  home: '(min-width: 89rem) 707px, (min-width: 45rem) 51vw, 100vw',
  // Trei coloane pe toată grila de 80rem, cu goluri de 24 px (411 px fiecare).
  triptic: '(min-width: 89rem) 411px, 33vw',
} as const;
