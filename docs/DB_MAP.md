# Harta datelor — Site SAS 360

> Contractul datelor. Se predă odată cu proiectul: oricine preia site-ul trebuie să înțeleagă din acest fișier
> ce date personale atinge, unde ajung și cât rămân. Actualizat: 2026-12-14 (plan).

## Pe scurt

Site-ul **nu are bază de date** la lansare (ADR-0003). Singurele date personale vin din formularul unic (ADR-0013)
și trec prin Worker spre email; nu se stochează pe site. Prin formular nu se primesc înscrieri
individuale și nici date despre copii; textul de ajutor din formular cere să nu se treacă astfel de date. Cookie-urile de măsurare (GA4) apar doar după acord.

**Motor:** niciunul. **Migrări:** nu există. **Medii:** local, preview, producție (în `CLAUDE.md` §12).

## Fluxul cererii

```mermaid
flowchart LR
    V[Vizitator] -->|"nume, email, telefon și firmă opționale,<br/>interes, serviciu, mesaj, pagina sursă, UTM"| W[Worker /api/lead]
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
| telefon | nu | format RO/internațional, normalizat E.164 | doar notificare |
| firmă (`company`) | nu | aceeași regulă de text ca la nume; caracterele interzise dau codul propriu `company` | doar notificare |
| interes (`interest`) | da | listă fixă: oferta, educatie, colaborare, altceva | notificare |
| serviciu (`service`) | nu; doar la interesul „oferta” | listă fixă: arhitectura, topografie, nu-stiu | notificare |
| mesaj (`message`) | da | cel mult 2000 de code points; text simplu: HTML-ul nu se filtrează, ajunge ca text (notificarea nu are corp `html`), iar fiecare rând începe cu `> `; se păstrează doar `\n`, invizibilele de copy-paste se scot, caracterele de control, bidi, tag și surogatele izolate se resping (`message_chars`) | notificare |
| acord GDPR (`gdpr`) | da | trebuie bifat | nicăieri |
| pagina sursă (`page`) | nu | cale validată, nu listă: începe cu un singur `/`, cel mult 200 de caractere, doar `[A-Za-z0-9_.~%/-]`, fără `//`, `..`, segment `.`, `%2e`, `%2f`, `%5c`; `%` doar urmat de 2 cifre hex, deci fără `%25` (dublă codare), `%c0`, `%c1` (overlong) și `%u`; orice altceva devine „-” și cererea nu se respinge | notificare |
| UTM (sursă, mediu, campanie) | nu | listă albă de caractere | notificare |
| câmp-capcană | — | trebuie gol | nicăieri |
| token Turnstile | da | verificat la Cloudflare | nicăieri după verificare |

Câmpurile exacte sunt cele din cod (`/api/lead`); lista de mai sus e aliniată la ele (M1, T12b). Contractul are o
singură sursă, `src/lib/lead-contract.js`, importată de server și de formular. Preselecția vine din `?interes=…&serviciu=…`; canonical
rămâne `/contact/`. Textul de ajutor de la mesaj cere să nu se treacă date despre copii.

Regula de text, în detaliu: ZWNJ se scoate mereu; ZWJ se păstrează doar între emoji (👨‍💻, 🏳️‍🌈), în rest se scoate;
selectorii de variație FE00–FE0F se acceptă cel mult unul, imediat după un caracter care nu e selector (❤️), iar
E0100–E01EF se resping (ascundere de text în spatele unui emoji); U+034F, U+115F, U+1160, U+3164, U+FFA0, U+2800 și U+2065
se resping explicit (nu cu `\p{Cn}`, care depinde de versiunea Unicode a browserului). Limită cunoscută: drapelele
Angliei, Scoției și Țării Galilor sunt secvențe de caractere tag și rămân respinse (`message_chars`).
Validarea din browser vine dintr-o singură funcție, `validateLeadForm`, aceleași reguli ca serverul.

## Unde rămân datele

| Loc | Ce date | Cât rămân | Cine decide |
|---|---|---|---|
| Worker (memorie) | toată cererea | doar pe durata cererii | — |
| Workers Logs | metadate tehnice (cod de răspuns, durată), fără nume, email sau mesaj | retenția planului Cloudflare | echipa |
| Resend | emailurile trimise și jurnalul de livrare | retenția planului Resend (de verificat în M0) | SAS 360 SRL, ca operator |
| Inboxul firmei (Zoho) | notificările | politica firmei | SAS 360 SRL |
| GA4 | evenimente de navigare și evenimentele de mai jos, doar cu acord | setarea de retenție din GA4 (propunere: 14 luni) | SAS 360 SRL |
| Cloudflare Web Analytics | statistici agregate, fără cookie-uri | retenția Cloudflare | — |

## Evenimente GA4 (ADR-0004, completat de ADR-0013)

Se trimit doar cu acord și nu conțin date personale.

| Eveniment | Parametri |
|---|---|
| `generate_lead` | `interes`, `serviciu`, `pagina_sursa` |
| `cta_click` | `cta_id` (`solicita_oferta` \| `descopera_proiecte` \| `participa_educatie`), `cta_loc` |
| `contact_click` | `method` (`telefon` \| `email`) |

„Form interactions” din măsurarea îmbunătățită e oprit, ca să nu plece nimic din conținutul formularului.

## Cookie-uri și stocare în browser

| Nume (orientativ) | Al cui | Scop | Categorie | Acord |
|---|---|---|---|---|
| cookie-ul bannerului | site | ține minte alegerea | strict necesar | nu |
| `_ga`, `_ga_<id>` | Google | statistici GA4 | statistică | da |
| Turnstile | Cloudflare | verificare anti-bot | strict necesar | nu (de confirmat dacă scrie ceva în browser) |
| starea butonului de pauză | site | nimic persistent | — | — |
| token-ul editorului (M4) | GitHub, în `localStorage`, doar la editori | sesiunea editorului | strict necesar | nu |

Tabelul final din politica de cookies se generează din configurația bannerului, ca să nu difere de realitate.

## Retenție și temei legal

| Date | Temei (GDPR art. 6) | Retenție | Ștergere |
|---|---|---|---|
| cererea din formular | (1)(b) demersuri înainte de un contract, la cererea persoanei | după politica firmei (de stabilit în politica de confidențialitate) | din inboxul Zoho, de firmă |
| IP-ul (Turnstile, limită de rată) | (1)(f) interes legitim: protecția formularului | tranzitoriu, nestocat de noi | — |
| statistici GA4 | (1)(a) consimțământ | setarea din GA4 | retragerea acordului oprește colectarea |

## Acces

| Rol | Ce vede | Prin |
|---|---|---|
| Echipa SAS 360 | cererile | inboxul Zoho |
| Deep Logic (administrator) | logurile tehnice, statistici | Cloudflare, GA4 (rol de administrator) |
| Agenții (Claude Code) | doar codul și conținutul | repo; niciun acces la inbox sau la cereri |

## Backup și restaurare

Nu există date de salvat pe site. Codul și conținutul: GitHub + clona locală. Cererile: în inboxul firmei,
cu backup-ul furnizorului de email. **Restaurare:** redeploy din `main` (testat o dată înainte de go-live).

## Dacă se adaugă D1 (ADR-0003, varianta B)

Fiecare tabel cu date personale primește aici: coloanele, retenția (ștergere programată), temeiul și
migrarea de întoarcere — înainte de primul `CREATE TABLE`, nu după.
