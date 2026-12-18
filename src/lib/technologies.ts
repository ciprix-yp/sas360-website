// Pagina /tehnologii/: împărțirea unei secțiuni de echipament în „La ce îl folosim / Cum funcționează / Limite” și
// fotografiile pregătite pentru fiecare echipament. Pure, ca să se testeze fără Astro.
import type { Block } from './md-lite.js';

/** O fotografie activă a unui echipament: tot ce are nevoie `<img>` ca să nu producă salt de pagină (CLS). */
export interface TechPhoto {
  readonly src: string;
  readonly alt: string;
  readonly width: number;
  readonly height: number;
  readonly caption: string;
}

/**
 * Locul unei fotografii. `alt` și `caption` vin din ciorna copywriterului (tabelul „Fotografii”); `photo` rămâne `null`
 * până sosesc imaginile și acordurile producătorilor. Cheia e id-ul secțiunii din `pages/technologies.ro.md`.
 * `caption: null` = legenda nu e încă hotărâtă (lipsește modelul sau marca); fără legendă nu se afișează nicio poză.
 */
export interface PhotoSlot {
  readonly alt: string;
  readonly caption: string | null;
  readonly photo: { readonly src: string; readonly width: number; readonly height: number } | null;
}

export const PHOTO_SLOTS: Readonly<Record<string, PhotoSlot>> = {
  // Condiție: acordul scris Unitree (EULA 4.3), cerut pe 18.12; poziția senzorului se verifică pe imaginea aleasă.
  'robot-go2': {
    alt: 'Unitree Go2, robot patruped cu patru picioare articulate și senzor LiDAR montat în față.',
    caption: 'Unitree Go2. Foto de produs: Unitree Robotics',
    photo: null,
  },
  // Condiție: modelul (S100/S20/S20 SE) și acordul producătorului. Legenda: „SHARE SLAM [model]. Foto de produs: SHARE3DCAM”.
  'scaner-slam': {
    alt: 'Scaner laser portabil SHARE SLAM, cu mâner, pentru scanarea spațiilor în timp ce operatorul le parcurge.',
    caption: null,
    photo: null,
  },
  // Condiție: acordul producătorului.
  georadar: {
    alt: 'Georadarul VIY5-300 montat pe căruciorul pliabil Cart-46, pe care operatorul îl împinge de-a lungul traseului investigat.',
    caption: 'Georadar VIY5-300 pe căruciorul Cart-46. Foto de produs: Transient Technologies',
    photo: null,
  },
  // Condiție: marca și modelul lipsesc. Legenda: „[Marca, modelul]. Foto de produs: [producător]”; cu poză proprie:
  // „Receptorul GNSS RTK al SAS 360. Foto: SAS 360”.
  'receptor-gnss': {
    alt: 'Receptor GNSS RTK montat pe jalon, cu camere și distomat laser pentru măsurarea punctelor greu accesibile.',
    caption: null,
    photo: null,
  },
};

/** Fotografia activă a unei secțiuni, sau `null`: fără imagine, fără legendă sau cu un marcaj `[…]` rămas în legendă. */
export function activePhoto(id: string, slots: Readonly<Record<string, PhotoSlot>> = PHOTO_SLOTS): TechPhoto | null {
  const slot = slots[id];
  if (slot?.photo == null || slot.caption === null || slot.caption.includes('[')) return null;
  return { ...slot.photo, alt: slot.alt, caption: slot.caption };
}

export interface TechSection {
  /** Paragrafele de dinaintea primului „La ce îl folosim.” */
  readonly intro: Block[];
  /** Câte un grup pe fiecare paragraf care începe cu un text îngroșat, cu paragrafele care îl continuă. */
  readonly facts: Block[][];
  /** Ce urmează după ultimul grup (ultimul grup, „Limite”, ia doar paragraful lui). */
  readonly outro: Block[];
}

const startsFact = (b: Block): boolean => b.type === 'p' && b.inline[0]?.type === 'strong';

/** Împarte blocurile unei secțiuni de echipament; textul rămâne neschimbat, doar se grupează. */
export function splitSection(blocks: readonly Block[]): TechSection {
  const intro: Block[] = [];
  const facts: Block[][] = [];
  const outro: Block[] = [];
  const lastLead = blocks.map(startsFact).lastIndexOf(true);
  blocks.forEach((b, i) => {
    if (startsFact(b)) facts.push([b]);
    else if (facts.length === 0) intro.push(b);
    else if (i > lastLead) outro.push(b);
    else facts.at(-1)?.push(b);
  });
  return { intro, facts, outro };
}
