// Textele juridice RO ale paginilor /legal/confidentialitate/ și /legal/cookies/, în forma avizată de jurist
// (SAS360_Texte_Juridice_Ciorna_v1.2.md, fără modificări), cu varianta „fără Google Analytics” aplicată exact cum
// o descrie ciorna: la lansare nu există Google Analytics, banner sau „Setări cookies” (ADR-0015, nota de stare).
// Nu se rescrie nicio propoziție aici: o schimbare de text cere un nou aviz. tests/legal-text-v12.test.mjs compară
// textul din pagini cu tests/fixtures/legal-v1.2-fara-ga.md.
//
// `**text**` = îngroșat, exact unde îl are ciorna. Forma blocurilor (LegalDoc.astro): șir = paragraf, tablou de șiruri = listă, `{ table }` = tabel. Marcajele din
// șiruri (src/lib/legal-text.js): `{FIRMA_*}` pentru datele firmei (src/lib/firm.js), `[text](https://…)` pentru
// linkuri. Data „Ultima actualizare” vine din DATA_PUBLICARII_RO (src/lib/firm.js), nu de aici.

/** @typedef {string | ReadonlyArray<string> | { table: { head: ReadonlyArray<string>, rows: ReadonlyArray<ReadonlyArray<string>> } }} LegalBlock */
/** @typedef {{ heading?: string, blocks: ReadonlyArray<LegalBlock> }} LegalSection */

/** @type {ReadonlyArray<LegalSection>} */
export const PRIVACY_SECTIONS = [
  {
    heading: '1. Cine suntem',
    blocks: [
      'Site-ul sas360.ro aparține {FIRMA_DENUMIRE}, cu sediul în {FIRMA_SEDIU}, nr. Registrul Comerțului {FIRMA_RC}, CUI {FIRMA_CUI}. Noi hotărâm cum și de ce sunt folosite datele tale, deci suntem operatorul lor.',
      'Pentru orice întrebare despre date ne scrii la contact@sas360.ro sau ne suni la 0744 523 220.',
    ],
  },
  {
    heading: '2. Ce date folosim',
    blocks: [
      [
        '**Când completezi formularul:** numele, adresa de e-mail, tipul cererii și mesajul. Dacă vrei, și telefonul, compania sau organizația și domeniul proiectului.',
        '**Odată cu formularul:** pagina de pe care l-ai trimis, limba, campania din care ai ajuns la noi, dacă există, și momentul în care ți-ai dat acordul.',
        '**Când ne scrii sau ne suni direct:** datele pe care ni le dai.',
        '**Când vizitezi site-ul:** adresa IP și date tehnice despre browser, prelucrate de furnizorul care găzduiește și protejează site-ul.',
      ],
      'Te rugăm să nu trimiți prin formular date despre sănătate, acte de identitate sau date despre copii.',
    ],
  },
  {
    heading: '3. De ce le folosim și pe ce temei',
    blocks: [
      {
        table: {
          head: ['Scopul', 'Temeiul legal (GDPR)'],
          rows: [
            ['Îți răspundem la mesajul trimis prin formular', 'Acordul tău, art. 6 alin. (1) lit. a)'],
            ['Pregătim o propunere sau un contract, la cererea ta', 'Demersuri înaintea încheierii unui contract și executarea lui, art. 6 alin. (1) lit. b)'],
            ['Emitem facturi și păstrăm documentele cerute de lege', 'Obligația legală, art. 6 alin. (1) lit. c)'],
            ['Protejăm site-ul de mesaje automate și de atacuri', 'Interesul nostru legitim ca site-ul să funcționeze în siguranță, art. 6 alin. (1) lit. f)'],
          ],
        },
      },
      'Nu folosim datele din formular pentru newsletter sau reclame și nu le vindem.',
    ],
  },
  {
    heading: '4. Cine mai are acces la date',
    blocks: [
      'Lucrăm cu furnizori care prelucrează datele în numele nostru:',
      [
        '**Cloudflare**, pentru găzduirea site-ului și verificarea anti-robot;',
        '**Resend** (Plus Five Five, Inc.), pentru trimiterea e-mailurilor din formular;',
        '**Zoho**, pentru căsuța noastră de e-mail;',
        '**Deep Logic S.R.L.**, pentru administrarea tehnică a site-ului.',
      ],
      'Dacă lucrarea ta are nevoie de un arhitect sau de un specialist în cadastru, îi transmitem datele necesare doar după ce îți spunem cine este.',
      'Putem transmite date autorităților când legea ne obligă.',
    ],
  },
  {
    heading: '5. Date transferate în afara Spațiului Economic European',
    blocks: [
      'Resend păstrează datele în Statele Unite. Cloudflare poate prelucra date și în afara Spațiului Economic European. Transferurile se bazează pe clauzele contractuale standard aprobate de Comisia Europeană și pe Cadrul UE–SUA privind confidențialitatea datelor. Ne poți cere detalii la contact@sas360.ro.',
    ],
  },
  {
    heading: '6. Cât timp păstrăm datele',
    blocks: [
      [
        '**Cererile care nu duc la un contract:** 12 luni de la ultimul mesaj.',
        '**E-mailurile procesate de Resend:** 30 de zile.',
        '**Datele din contracte și facturi:** cât timp cere legea.',
      ],
      'Dacă îți retragi acordul mai devreme, ștergem datele pe care nu avem obligația legală să le păstrăm.',
    ],
  },
  {
    heading: '7. Drepturile tale',
    blocks: [
      'Poți să ne ceri:',
      [
        'să afli ce date avem despre tine și să primești o copie;',
        'să le corectăm sau să le completăm;',
        'să le ștergem;',
        'să le folosim doar în anumite limite;',
        'să ți le dăm într-un format pe care îl poți transmite altcuiva;',
        'să nu le mai folosim, atunci când ne bazăm pe interesul legitim.',
      ],
      'Îți poți retrage acordul oricând, la contact@sas360.ro. Retragerea nu afectează ce am făcut înainte de ea.',
      'Ne scrii la contact@sas360.ro și îți răspundem în cel mult o lună. Dacă cererea e complexă, termenul se poate prelungi cu două luni, iar noi te anunțăm.',
      'Dacă nu ești mulțumit de răspuns, poți depune o plângere la Autoritatea Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal, pe [dataprotection.ro](https://www.dataprotection.ro), sau te poți adresa instanței.',
    ],
  },
  {
    heading: '8. Verificarea anti-robot',
    blocks: [
      'Înainte de trimiterea formularului, serviciul Cloudflare Turnstile verifică automat dacă cererea vine de la o persoană. Dacă verificarea nu reușește, ne poți scrie direct la contact@sas360.ro. Cloudflare folosește o parte din aceste date și ca să își îmbunătățească serviciul, pe răspunderea sa. Nu luăm decizii despre tine exclusiv prin mijloace automate.',
    ],
  },
  {
    heading: '9. Copii',
    blocks: [
      'Formularul nu se adresează copiilor. Pentru activitățile educaționale, discuția o începe un adult, fără nume sau alte date despre copii.',
    ],
  },
  {
    heading: '10. Modificări',
    blocks: ['Când schimbăm această politică, publicăm aici versiunea nouă și data ei.'],
  },
];

/** Politica de cookies, „varianta scurtă” din ciornă (fără titluri de secțiune). @type {ReadonlyArray<LegalSection>} */
export const COOKIES_SECTIONS = [
  {
    blocks: [
      'Site-ul sas360.ro nu salvează cookie-uri pentru statistici sau reclame și nu te urmărește pe alte site-uri. De aceea nu îți cerem un acord pentru cookie-uri.',
      'Formularul folosește Cloudflare Turnstile, care analizează date tehnice din browser ca să deosebească o persoană de un program automat. Cloudflare poate folosi și cookie-uri tehnice de securitate, strict pentru acest scop. Ele nu cer acordul tău.',
      'Poți șterge sau bloca toate cookie-urile din setările browserului. Dacă blochezi verificarea anti-robot, formularul s-ar putea să nu funcționeze; ne poți scrie la contact@sas360.ro.',
    ],
  },
];
