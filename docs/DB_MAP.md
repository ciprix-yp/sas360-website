# Harta datelor — Site SAS 360

> Contractul datelor. Se predă odată cu proiectul: oricine preia site-ul trebuie să înțeleagă din acest fișier
> ce date personale atinge, unde ajung și cât rămân. Actualizat: 2026-12-14 (plan).

## Pe scurt

Site-ul **nu are bază de date** la lansare (ADR-0003). Singurele date personale vin din formularul unic (ADR-0013)
și trec prin Worker spre email; nu se stochează pe site. Prin formular nu se primesc înscrieri
individuale și nici date despre copii; textul de ajutor din formular cere să nu se treacă astfel de date. La lansare nu există cookie-uri de măsurare: statisticile sunt Cloudflare Web Analytics, fără GA4 (ADR-0015). Faptul că nu pune cookie-uri se confirmă prin testul practic de la lansare.

**Motor:** niciunul. **Migrări:** nu există. **Medii:** local, preview, producție (în `CLAUDE.md` §12).

## Fluxul cererii

```mermaid
flowchart LR
    V[Vizitator] -->|"nume, email, telefon și firmă opționale,<br/>interes, serviciu, workshop, mesaj, pagina sursă, UTM"| W[Worker /api/lead]
    W -->|"token"| T[Turnstile]
    W -->|"notificare"| R[Resend]
    W -.->|"confirmare, în fundal"| R
    R -->|SMTP| Z[(Inboxul firmei, Zoho)]
    R -->|SMTP| VI[(Inboxul vizitatorului)]
```

## Câmpurile formularului

| Câmp | Obligatoriu | Validare | Unde ajunge |
|---|---|---|---|
| nume | da | text pe un rând; invizibilele de copy-paste se scot, caracterele de control și bidi se resping (`src/lib/lead-contract.js`) | notificare |
| email | da | format valid, normalizat | notificare; destinatarul confirmării |
| telefon | nu | format RO/internațional; fără `+`/`00`, 0 + 9 cifre sau 9 cifre cu 7 primesc +40 (notificarea arată și textul introdus) | doar notificare |
| firmă (`company`) | nu | aceeași regulă de text ca la nume; caracterele interzise dau codul propriu `company` | doar notificare |
| interes (`interest`) | da | listă fixă: oferta, educatie, colaborare, altceva | notificare |
| serviciu (`service`) | nu; doar la interesul „oferta” | listă fixă: arhitectura, topografie, nu-stiu | notificare |
| workshop (`workshop`) | nu; doar la interesul „educatie” | `urmatoarea-data` sau `workshop-AAAA-LL-ZZ` cu dată reală și sufix opțional de 1–12 litere mici sau cifre, cel mult 40 de caractere, comparație exactă (`parseWorkshop`, `src/lib/lead-contract.js`); serverul nu are lista workshopurilor, deci valoarea e o etichetă, nu dovada că workshopul există. Trimis cu altă valoare, cererea se acceptă, iar notificarea are rândul fix „Workshop: valoare nerecunoscută” (valoarea primită nu se afișează și nu se loghează). Cu alt interes se ignoră | notificare (rândul „Workshop” și subiectul); nu și în confirmare |
| mesaj (`message`) | da | cel mult 2000 de code points; text simplu: HTML-ul nu se filtrează, ajunge ca text în varianta text a notificării (unde fiecare rând începe cu `> `) și escapat, într-un panou, în varianta `html` (ADR-0028); se păstrează doar `\n`, invizibilele de copy-paste se scot, caracterele de control, bidi, tag și surogatele izolate se resping (`message_chars`) | notificare |
| acord GDPR (`gdpr`) | da | trebuie bifat | nicăieri |
| pagina sursă (`page`) | nu | cale validată, nu listă: începe cu un singur `/`, cel mult 200 de caractere, doar `[A-Za-z0-9_.~%/-]`, fără `//`, `..`, segment `.`, `%2e`, `%2f`, `%5c`; `%` doar urmat de 2 cifre hex, deci fără `%25` (dublă codare), `%c0`, `%c1` (overlong) și `%u`; orice altceva devine „-” și cererea nu se respinge | notificare |
| UTM (sursă, mediu, campanie) | nu | listă albă de caractere | notificare |
| câmp-capcană | — | trebuie gol | nicăieri |
| token Turnstile | da | verificat la Cloudflare | nicăieri după verificare |

Câmpurile exacte sunt cele din cod (`/api/lead`); lista de mai sus e aliniată la ele (M1, T12b). Contractul are o
singură sursă, `src/lib/lead-contract.js`, importată de server și de formular. Preselecția vine din `?interes=…&serviciu=…`; canonical
rămâne `/contact/`. Textul de ajutor de la mesaj cere să nu se treacă date despre copii.

Regula de text, în detaliu, este o LISTĂ DE CARACTERE PERMISE (nu una de interzise): trec doar literele, cifrele,
punctuația, simbolurile și spațiul (`\p{L}`, `\p{N}`, `\p{P}`, `\p{S}`, U+0020) și `\n` doar în mesaj. Orice altceva se
respinge. Înainte se scot fără eroare U+00AD, 200B, 200E, 200F, 061C, 2060–2064, FEFF și ZWNJ; orice `\p{Zs}` (NBSP,
NNBSP, 2000–200A, 3000 etc.) devine U+0020, TAB devine spațiu, CRLF și CR devin `\n`. Excepții cu context:
- semne combinate (`\p{M}`): doar cele din blocurile 0300–036F, 1AB0–1AFF, 1DC0–1DFF, 20D0–20FF și FE20–FE2F, doar după o
  literă sau după alt semn acceptat, cel mult 4 la rând (orice `\p{M}` se numără, dar FE0E/FE0F și U+20E3 nu intră în contor); U+034F e respins explicit. Restul
  (selectoare de variație, Mongolian FVS, Khmer, U+16FE4, semne după cifră sau spațiu, `❤️` + semn) se respinge;
- keycap U+20E3: doar după `[0-9#*]` sau `[0-9#*]` + FE0F;
- U+FE0E și FE0F: după `[0-9#*]` doar înaintea keycap-ului, altfel doar după o pictogramă (`Extended_Pictographic`) sau
  un emoji din blocul 1F000–1FAFF; un FE0F urmat de un ton al pielii se scoate (`✌️🏽` devine `✌🏽`);
- ZWJ doar între emoji (👨‍💻, 🏳️‍🌈), în rest se scoate; modificatorii de ton 1F3FB–1F3FF doar după un emoji care îi acceptă;
- tot blocul U+1F000–1FAFF se acceptă, chiar dacă browserul îl vede ca nealocat (emoji noi pe browsere vechi);
- se resping explicit U+115F, 1160, 3164, FFA0 (litere care se afișează goale), 2800 (braille gol) și 1D159.

Limite cunoscute:
- drapelele Angliei, Scoției și Țării Galilor sunt secvențe de caractere tag și rămân respinse (`message_chars`);
- scrierile care folosesc alte semne combinate (thai, devanagari, arabă cu harakat, ebraică cu niqqud) sunt respinse;
  site-ul e RO/EN;
- semnele combinate fără bază (la început, după cifră sau după spațiu) sunt respinse;
- risc rezidual acceptat: code points nealocate din 1F000–1FAFF și U+FFFC se văd ca simboluri și nu ascund nimic.

Limitele numelui (120) și ale companiei (200) sunt în `lead-contract.js`; la depășire compania primește codul `company`.
`page` se validează și după decodare (`decodeURIComponent`): UTF-8 invalid sau overlong dă „-”, iar valoarea decodată
trebuie să fie o cale din litere, cifre și `. _ ~ / -` (fără `?`, `#`, `:`, `@`, spații, caractere de control sau bidi).
Validarea din browser vine dintr-o singură funcție, `validateLeadForm`, aceleași reguli ca serverul.

## Unde rămân datele

| Loc | Ce date | Cât rămân | Cine decide |
|---|---|---|---|
| Worker (memorie) | toată cererea | doar pe durata cererii | — |
| Workers Logs | doar logurile `console.*` ale codului (cod de răspuns, motiv de respingere, cod de eroare Turnstile), fără nume, email, mesaj sau IP. Invocation logs (care rețin IP-ul și antetele fiecărei cereri `/api/*`) sunt oprite în `wrangler.jsonc`: `observability.logs.invocation_logs: false`, în ambele blocuri; un test din `tests/wrangler-config.test.mjs` păzește setarea | retenția planului Cloudflare | echipa |
| Resend | emailurile trimise și jurnalul de livrare | retenția planului Resend (de verificat în M0) | SAS 360 SRL, ca operator |
| Inboxul firmei (Zoho) | notificările | politica firmei | SAS 360 SRL |
| GA4 | nu există la lansare (ADR-0015, înlocuiește ADR-0004); dacă revine, doar cu consimțământ | — | — |
| Cloudflare Web Analytics | statistici agregate; după Cloudflare, fără cookie-uri sau localStorage (de confirmat prin testul practic de la lansare) | retenția Cloudflare | — |

## Evenimente pregătite în `dataLayer` (ADR-0013; fără GA4 la lansare, ADR-0015)

Nu pleacă nicăieri la lansare: codul doar le pune în `dataLayer`, iar nimic nu le citește. Dacă revine o măsurare, va fi
doar cu consimțământ. Nu conțin date personale.

| Eveniment | Parametri |
|---|---|
| `generate_lead` | `interes`, `serviciu`, `pagina_sursa` |
| `cta_click` | `cta_id` (`solicita_oferta` \| `descopera_proiecte` \| `participa_educatie`), `cta_loc` (`hero` \| `impact` \| `calendar` \| `final`) |
| `contact_click` | `method` (`telefon` \| `email`) |

„Form interactions” din măsurarea îmbunătățită e oprit, ca să nu plece nimic din conținutul formularului.

## Cookie-uri și stocare în browser

| Nume (orientativ) | Al cui | Scop | Categorie | Acord |
|---|---|---|---|---|
| cookie-ul bannerului | site | ține minte alegerea, dacă există banner; la lansare nu există banner (varianta fără Google Analytics avizată de jurist, ADR-0015), deci nici cookie-ul | strict necesar | nu |
| `_ga`, `_ga_<id>` | Google | nu există la lansare (fără GA4, ADR-0015) | — | — |
| Cloudflare Web Analytics | Cloudflare | statistici | de confirmat în testul de la lansare | după Cloudflare, nu folosește cookie-uri sau localStorage |
| Turnstile | Cloudflare | verificare anti-bot | strict necesar | nu (de confirmat dacă scrie ceva în browser) |
| token-ul editorului (M4) | GitHub, în `localStorage`, doar la editori | sesiunea editorului | strict necesar | nu |

Nota de stare, 18.12.2026: juristul a avizat varianta scurtă a politicii de cookies, fără tabel (ADR-0015). Testul practic de la lansare (browser curat, DevTools → Application → Cookies și Local Storage) e condiție necesară, nu suficientă: ghidul EDPB 2/2023 include în art. 5(3) ePrivacy și accesul prin JS sau pixeli, nu doar cookie-urile.

## Retenție și temei legal

| Date | Temei (GDPR art. 6) | Retenție | Ștergere |
|---|---|---|---|
| cererea din formular | politica publicată (`src/lib/legal-ro.js`, secțiunea 3): (1)(a) acordul, pentru răspunsul la mesaj; (1)(b) demersuri înainte de un contract, doar pentru propunere sau contract; (1)(c) obligația legală, pentru facturi și documente cerute de lege; (1)(f) interes legitim, pentru protecția anti-robot | 12 luni de la ultimul mesaj, dacă nu duce la un contract (secțiunea 6); datele din contracte și facturi, cât timp cere legea | din inboxul Zoho, de firmă |
| e-mailurile procesate de Resend | politica publicată, secțiunile 3 și 6 | 30 de zile | de Resend, la expirare |
| IP-ul (Turnstile, limită de rată) | (1)(f) interes legitim: protecția formularului | tranzitoriu, nestocat de noi | — |
| statistici GA4 | nu există la lansare (ADR-0015); dacă revine: (1)(a) consimțământ | — | — |
| statistici Cloudflare Web Analytics | nota de stare, 18.12.2026: textul avizat nu pomenește Cloudflare Web Analytics; decizia proiectului e lansarea cu textul avizat neschimbat, iar completarea politicii se cere juristului după lansare (fără cookie-uri, după Cloudflare; de confirmat la lansare) | retenția Cloudflare | — |

## Acces

| Rol | Ce vede | Prin |
|---|---|---|
| Echipa SAS 360 | cererile | inboxul Zoho |
| Deep Logic (administrator) | logurile tehnice, statistici | Cloudflare (rol de administrator) |
| Agenții (Claude Code) | doar codul și conținutul | repo; niciun acces la inbox sau la cereri |

## Backup și restaurare

Nu există date de salvat pe site. Codul și conținutul: GitHub + clona locală. Cererile: în inboxul firmei,
cu backup-ul furnizorului de email. **Restaurare:** redeploy din `main` (testat o dată înainte de go-live).

## Dacă se adaugă D1 (ADR-0003, varianta B)

Fiecare tabel cu date personale primește aici: coloanele, retenția (ștergere programată), temeiul și
migrarea de întoarcere — înainte de primul `CREATE TABLE`, nu după.
