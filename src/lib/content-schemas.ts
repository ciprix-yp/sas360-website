// Schemele zod ale colecțiilor de conținut. Modul pur: fără `astro:content`, ca să se poată testa cu node --test.
//
// `key` NU stă în frontmatter: se derivă din numele fișierului (`<key>.ro.md` / `<key>.en.md`), vezi `content-validate.ts`.
// `slug` (tradus) stă în frontmatter, pentru că așa îl scrie editorul de conținut.
// Imaginile vin prin `image()` (furnizat de `astro:content`); testele pasează un înlocuitor.
//
// Câmpuri comune tuturor colecțiilor (D9):
// - `sursa`: `client` = furnizat sau aprobat de client (inclusiv manualul de brand aprobat); `derivat` = redactat de
//   echipă din sursele clientului.
// - `stare`: `de-validat` (ciornă) sau `aprobat`.
// - `aprobatLa`: data aprobării, `AAAA-LL-ZZ`; obligatorie la `stare: aprobat`, interzisă altfel.
// Ce se întâmplă cu intrările `de-validat` în producție: vezi `content-gate.ts`.
import { z } from 'astro/zod';

/** kebab-case, litere mici ASCII, fără diacritice. */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const SURSE = ['client', 'derivat'] as const;
export const STARI = ['de-validat', 'aprobat'] as const;
export const GRUPE_SERVICII = ['arhitectura', 'topografie'] as const;
export type Stare = (typeof STARI)[number];

const slug = z.string().regex(SLUG_PATTERN, 'slug în kebab-case, litere mici, fără diacritice');

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `true` pentru o dată calendaristică reală `AAAA-LL-ZZ` (nu 2026-02-30). */
const isRealDate = (value: string): boolean => {
  if (!ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** YAML nequotat produce `Date`: îl aducem la `AAAA-LL-ZZ` înainte de validare. */
const isoDate = z.preprocess(
  (value) => (value instanceof Date && !Number.isNaN(value.getTime()) ? value.toISOString().slice(0, 10) : value),
  z.string().refine(isRealDate, 'dată calendaristică reală, în forma AAAA-LL-ZZ'),
);

export const INSCRIERI = ['deschis', 'complet'] as const;

/** Stadiul unui proiect de implicare socială (etichetele: `social.etapa.<valoare>` în ro.json). */
export const ETAPE = ['planificat', 'in-desfasurare', 'scanare-realizata', 'incheiat'] as const;

/** Ora `HH:MM`, 00:00–23:59. */
const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'ora în forma HH:MM');

const text = z.string().min(1);
const textList = z.array(text);

/** Câmpurile comune tuturor colecțiilor, plus regula `aprobatLa` (vezi `approvalRule`). */
const common = {
  sursa: z.enum(SURSE),
  stare: z.enum(STARI),
  aprobatLa: isoDate.optional(),
};

/** `aprobatLa` e obligatorie la `stare: aprobat` și interzisă la `de-validat`. */
function approvalRule(data: { stare: Stare; aprobatLa?: string | undefined }, ctx: z.RefinementCtx): void {
  if (data.stare === 'aprobat' && data.aprobatLa === undefined) {
    ctx.addIssue({ code: 'custom', path: ['aprobatLa'], message: 'obligatorie când stare e „aprobat”' });
  }
  if (data.stare !== 'aprobat' && data.aprobatLa !== undefined) {
    ctx.addIssue({ code: 'custom', path: ['aprobatLa'], message: 'interzisă când stare nu e „aprobat”' });
  }
}

/** `image` = funcția `image()` din contextul schemei Astro (sau un înlocuitor în teste). */
export function makeSchemas<I extends z.ZodType>(image: () => I) {
  const base = {
    slug,
    title: z.string().min(1),
    /** Descrierea SEO (meta description). */
    description: z.string().min(1).max(300),
    ...common,
  };

  return {
    pages: z
      .object({
        ...base,
        /** Imaginea Open Graph, opțională. */
        image: image().optional(),
        noindex: z.boolean().default(false),
      })
      .superRefine(approvalRule),

    services: z
      .object({
        ...base,
        grupa: z.enum(GRUPE_SERVICII),
        ordine: z.number().int().nonnegative(),
        problema: text,
        livrabile: textList.min(1),
        limite: textList,
      })
      .superRefine(approvalRule),

    projects: z
      .object({
        ...base,
        context: text,
        nevoie: text,
        metoda: text,
        livrabile: textList,
        limite: textList,
        rezultate: text,
        /** Acordul beneficiarului de a fi prezentat; obligatoriu `true` la un proiect aprobat. */
        permisiune: z.boolean(),
        /** Numele beneficiarului; apare doar cu permisiune. */
        beneficiar: text.optional(),
        image: image().optional(),
      })
      .superRefine((data, ctx) => {
        approvalRule(data, ctx);
        if (data.stare === 'aprobat' && data.permisiune !== true) {
          ctx.addIssue({ code: 'custom', path: ['permisiune'], message: 'trebuie să fie true când stare e „aprobat”' });
        }
        if (data.beneficiar !== undefined && data.permisiune !== true) {
          ctx.addIssue({ code: 'custom', path: ['beneficiar'], message: 'poate apărea doar când permisiune e true' });
        }
      }),
    // Proiectele de pe pagina Implicare socială: câte un fișier per proiect, în `src/content/implicare/`. Câmpurile
    // opționale lipsesc din pagină când nu au valoare (src/lib/implicare.ts); un șir gol sau doar cu spații nu trece.
    implicare: z
      .object({
        slug,
        title: z.string().trim().min(1),
        ...common,
        /** Id-ul secțiunii din `pages/socialImpact.ro.md` sub care apare proiectul. */
        sectiune: slug,
        /** Ordinea în pagină (crescător). */
        ordine: z.number().int().nonnegative(),
        /** Stadiul proiectului; nu se confundă cu `stare` (editorială). */
        etapa: z.enum(ETAPE),
        cand: z.string().trim().min(1),
        unde: z.string().trim().min(1),
        pentruCine: z.string().trim().min(1).optional(),
        cuSprijinul: z.string().trim().min(1).optional(),
        partener: z.string().trim().min(1).optional(),
        /** Link intern opțional (calea trece prin parserul din md-lite la randare). */
        linkText: z.string().trim().min(1).optional(),
        linkHref: z.string().trim().min(1).optional(),
      })
      .superRefine((data, ctx) => {
        approvalRule(data, ctx);
        if ((data.linkText === undefined) !== (data.linkHref === undefined)) {
          ctx.addIssue({ code: 'custom', path: ['linkHref'], message: 'linkText și linkHref apar împreună sau deloc' });
        }
      }),
    workshops: z
      .object({
        ...base,
        /** Ziua evenimentului (calendar București), `AAAA-LL-ZZ`. */
        data: isoDate,
        /** Ora de început / de sfârșit, `HH:MM`, opționale (un workshop fără oră sigură nu o publică). */
        oraStart: hhmm.optional(),
        oraSfarsit: hhmm.optional(),
        loc: text,
        /** Localitatea (pentru `Event` JSON-LD; fără stradă, ADR-0016). */
        localitate: text.optional(),
        pentruCine: text,
        /** Condiția de participare, afișată în calendar („gratuită” sau condiția stabilită). */
        participare: text,
        /** Id-ul secțiunii din pagină cu detalii despre workshop (`pages/education.ro.md`); linkul „Vezi ce am prezentat” la cele încheiate. */
        detalii: slug.optional(),
        /** Starea înscrierilor; nu se confundă cu `stare` (editorială). */
        inscrieri: z.enum(INSCRIERI),
        rezumat: text,
      })
      .superRefine((data, ctx) => {
        approvalRule(data, ctx);
        if (data.oraSfarsit !== undefined && data.oraStart === undefined) {
          ctx.addIssue({ code: 'custom', path: ['oraSfarsit'], message: 'cere și oraStart' });
        }
        if (data.oraStart !== undefined && data.oraSfarsit !== undefined && data.oraSfarsit <= data.oraStart) {
          ctx.addIssue({ code: 'custom', path: ['oraSfarsit'], message: 'trebuie să fie după oraStart' });
        }
      }),
  };
}

export const COLLECTIONS = ['pages', 'services', 'projects', 'workshops', 'implicare'] as const;
export type CollectionName = (typeof COLLECTIONS)[number];
