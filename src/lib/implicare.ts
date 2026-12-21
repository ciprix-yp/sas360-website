// Blocul de proiect de pe /implicare-sociala/: logică pură (fără Astro), testată direct.
// Regula centrală: un câmp opțional fără valoare (lipsă, gol sau doar spații) NU se afișează, nici ca rând, nici ca
// etichetă singură. Câmpurile obligatorii (stare, când, unde) apar mereu.
import type { ETAPE } from './content-schemas.ts';

export type Etapa = (typeof ETAPE)[number];

export interface ProjectData {
  readonly etapa: Etapa;
  readonly cand: string;
  readonly unde: string;
  readonly pentruCine?: string | undefined;
  readonly cuSprijinul?: string | undefined;
  readonly partener?: string | undefined;
}

/** Cheile etichetelor din ro.json, în ordinea afișării (ordinea din textul aprobat: stare, când, unde, pentru cine, cu sprijinul, partener). */
export type FactKey = 'etapa' | 'cand' | 'unde' | 'pentruCine' | 'cuSprijinul' | 'partener';

export interface Fact {
  readonly key: FactKey;
  readonly value: string;
}

const present = (value: string | undefined): value is string => typeof value === 'string' && value.trim() !== '';

/** Rândurile de afișat ale unui proiect, în ordine; `etapa` e valoarea tehnică (eticheta o pune șablonul). */
export function projectFacts(p: ProjectData): Fact[] {
  const out: Fact[] = [
    { key: 'etapa', value: p.etapa },
    { key: 'cand', value: p.cand.trim() },
    { key: 'unde', value: p.unde.trim() },
  ];
  for (const key of ['pentruCine', 'cuSprijinul', 'partener'] as const) {
    const value = p[key];
    if (present(value)) out.push({ key, value: value.trim() });
  }
  return out;
}

/** Numărul de ordine afișat în coloana din stânga („01”), pe pagină. */
export const rowNumber = (index: number): string => String(index + 1).padStart(2, '0');
