# Arhitectura — Site SAS 360

> Diagramele C4 stau aici, în Mermaid, ca să se schimbe în același PR cu codul care le-a invalidat.
> „Diagrame actualizate” e un punct din Definition of Done. Actualizat: 2026-12-14 (plan; codul nu există încă).

## Nivelul 1 — Contextul

*Ce e sistemul, cine îl folosește, de ce depinde.*

```mermaid
graph TB
    vizitator["👤 <b>Vizitator</b><br/><i>Persoană</i><br/>Caută servicii de arhitectură sau de topografie<br/>(relevee, scanare 3D, măsurători)"]
    echipa["👤 <b>Echipa SAS 360</b><br/><i>Persoană</i><br/>Primește cererile și răspunde"]
    editor["👤 <b>Editor de conținut</b><br/><i>Persoană, din M4</i><br/>Actualizează texte și proiecte"]

    site["<b>Site SAS 360</b><br/><i>Sistem software</i><br/>Prezintă firma și preia<br/>cereri de proiect"]

    cautare["<b>Motoare de căutare</b><br/><i>Sistem extern</i><br/>Google, Bing"]
    ai["<b>Asistenți AI</b><br/><i>Sistem extern</i><br/>Răspund cu citări din site"]
    email["<b>Email tranzacțional</b><br/><i>Sistem extern</i><br/>Livrează notificări și confirmări"]
    inbox["<b>Inboxul firmei</b><br/><i>Sistem extern</i><br/>Căsuța de email a SAS 360"]
    masurare["<b>Măsurare</b><br/><i>Sistem extern</i><br/>Statistici, indexare, profil local"]
    cod["<b>Găzduirea codului</b><br/><i>Sistem extern</i><br/>Cod și conținut versionate"]

    vizitator -->|"Citește, trimite o cerere [HTTPS]"| site
    editor -->|"Editează conținutul [HTTPS]"| site
    cautare -->|"Indexează paginile [HTTPS]"| site
    ai -->|"Citesc paginile la cerere [HTTPS]"| site
    site -->|"Cere trimiterea emailurilor [API]"| email
    email -->|"Livrează [SMTP]"| inbox
    echipa -->|"Citește cererile"| inbox
    vizitator -->|"Evenimente, doar cu acord [HTTPS]"| masurare
    site -->|"Se construiește din [git]"| cod

    style site fill:#2F4F4F,stroke:#2A3439,color:#fff
    style vizitator fill:#468984,stroke:#2A3439,color:#fff
    style echipa fill:#468984,stroke:#2A3439,color:#fff
    style editor fill:#468984,stroke:#2A3439,color:#fff
    style cautare fill:#E4E7E7,stroke:#2A3439,color:#2A3439
    style ai fill:#E4E7E7,stroke:#2A3439,color:#2A3439
    style email fill:#E4E7E7,stroke:#2A3439,color:#2A3439
    style inbox fill:#E4E7E7,stroke:#2A3439,color:#2A3439
    style masurare fill:#E4E7E7,stroke:#2A3439,color:#2A3439
    style cod fill:#E4E7E7,stroke:#2A3439,color:#2A3439
```

**Granița sistemului:** în sistem sunt paginile, formularul și editorul de conținut. În afara lui:
căutarea, asistenții AI, livrarea emailurilor, inboxul firmei, măsurarea și găzduirea codului.
Campania de reclame (conturile, bugetul) e în afara sistemului; sistemul doar o măsoară.

**Actori:**

| Actor | Ce face |
|---|---|
| Vizitator | citește paginile, trimite o cerere, acceptă sau refuză cookie-urile |
| Echipa SAS 360 | primește cererile pe email și răspunde |
| Editor de conținut | din M4, modifică textele și proiectele prin editor; publicarea trece prin porți |

**Sisteme externe:**

| Sistem | Direcție | Ce circulă | Dacă pică |
|---|---|---|---|
| Google, Bing | ei citesc site-ul | pagini, sitemap | site-ul merge; indexarea întârzie |
| Asistenți AI | ei citesc site-ul | pagini, `llms.txt` | site-ul merge; firma nu e citată |
| Resend | site-ul trimite | notificarea și confirmarea | cererea dă eroare; vizitatorul vede datele de contact |
| Zoho Mail (al firmei) | primește | emailurile | cererile nu ajung; problema e a contului de email |
| Cloudflare Web Analytics, Search Console, Google Business | browserul trimite / Google citește | statistici | doar măsurarea are goluri |
| GitHub | site-ul se construiește din el | cod și conținut | nu se pot publica versiuni noi; site-ul live merge |

---

## Nivelul 2 — Containerele

```mermaid
graph TB
    vizitator["👤 Vizitator"]
    editor["👤 Editor (M4)"]

    subgraph cf["Cloudflare — contul clientului (ADR-0007)"]
        assets["<b>Site static</b><br/><i>Container: Astro 7 → Workers static assets</i><br/>HTML, CSS, JS, imagini; servite fără cod"]
        worker["<b>Worker API</b><br/><i>Container: Cloudflare Worker</i><br/>/api/lead; din M4 /api/cms/*"]
        turnstile["<b>Turnstile</b><br/><i>Serviciu Cloudflare</i><br/>Verificare anti-bot"]
        builds["<b>Workers Builds</b><br/><i>Container: CI Cloudflare</i><br/>Build și publicare la merge"]
    end

    subgraph gh["GitHub"]
        repo["<b>Repo</b><br/><i>Container: git</i><br/>Cod + conținut Markdown"]
        actions["<b>CI</b><br/><i>Container: GitHub Actions</i><br/>Teste, porți de securitate, Lighthouse"]
    end

    cms["<b>Editor Decap</b><br/><i>Container: SPA, mediu separat (M4)</i><br/>Creează PR-uri de conținut"]
    resend["<b>Resend</b><br/><i>Extern</i>"]
    zoho["<b>Zoho Mail</b><br/><i>Extern</i>"]
    analytics["<b>CF Web Analytics</b><br/><i>Extern</i>"]

    vizitator -->|"GET pagini [HTTPS]"| assets
    vizitator -->|"POST /api/lead [JSON/HTTPS]"| worker
    vizitator -->|"Statistici, fără cookie-uri [HTTPS]"| analytics
    worker -->|"siteverify [HTTPS]"| turnstile
    worker -->|"Trimite emailurile [REST/HTTPS]"| resend
    resend -->|"Livrează [SMTP]"| zoho
    editor -->|"Editează [HTTPS]"| cms
    cms -->|"Branch + PR [GitHub API]"| repo
    repo -->|"PR → verificări"| actions
    repo -->|"Merge în main → build"| builds
    builds -->|"Publică versiunea"| assets
    builds -->|"Publică versiunea"| worker

    style assets fill:#468984,stroke:#2A3439,color:#fff
    style worker fill:#468984,stroke:#2A3439,color:#fff
    style builds fill:#468984,stroke:#2A3439,color:#fff
    style cms fill:#468984,stroke:#2A3439,color:#fff
    style repo fill:#2F4F4F,stroke:#2A3439,color:#fff
    style actions fill:#2F4F4F,stroke:#2A3439,color:#fff
    style turnstile fill:#E4E7E7,stroke:#2A3439,color:#2A3439
    style resend fill:#E4E7E7,stroke:#2A3439,color:#2A3439
    style zoho fill:#E4E7E7,stroke:#2A3439,color:#2A3439
    style analytics fill:#E4E7E7,stroke:#2A3439,color:#2A3439
```

| Container | Tehnologie | Responsabilitate | Scalare / eșec |
|---|---|---|---|
| Site static | Astro 7 → Workers static assets | toate paginile | cererile statice nu consumă din cota Worker-ului; cache la margine |
| Worker API | Cloudflare Worker (`worker/` + `server/`) | `POST /api/lead`; din M4 OAuth pentru editor | plan gratuit; dacă pică, formularul arată datele de contact |
| Turnstile | Cloudflare | verifică vizitatorul | fără token valid, cererea e respinsă |
| Workers Builds | Cloudflare | build + publicare la merge în `main`; preview pe branch-uri | dacă pică, rămâne versiunea live anterioară |
| Repo | GitHub | sursa de adevăr pentru cod și conținut | — |
| CI | GitHub Actions | porțile de merge | merge blocat cât CI-ul nu e verde |
| Editor Decap | SPA pe mediu separat (M4) | editare fără cod | dacă pică, conținutul se editează prin PR |

**Sigla (ADR-0018).** Logo „Master Candidate v1.1”, primit de la operator pe 18.12.2026. Sursele SVG sunt în
`src/assets/brand/` (nume `.v1.`, doar `svg`/`g`/`path`/`circle`/`title`, culoare `currentColor`; testul: `tests/brand-svg.test.mjs`);
sursa canonică a clientului: `SAS360_Master_Logo/` din folderul planului (4 SVG + planșa PNG de prezentare; în repo sunt doar cele 4 SVG).
`Logo.astro` le pune inline în antet (simbol sub 640 px, simbol + cuvânt de la 640 px) și în subsol (varianta negativă vine din
`text-fg-inverse`). `public/favicon.svg` e scris de mână și ținut sincron cu simbolul de testul din `tests/brand-svg.test.mjs`
(căi, cerc, scalare). `docs/design/og/og-image.mjs` generează din el PNG-urile și `.ico` (PNG 96, apple-touch-icon 180, 16/32/48), plus sigla
pătrată 512 × 512 din JSON-LD (`LocalBusiness.logo`, `public/img/brand/`) și imaginea de distribuire `sas360-og.v3.png`.

**Comunicare:**

| De la | La | Protocol | Sincron | Reîncercare |
|---|---|---|---|---|
| Browser | Worker | JSON/HTTPS | da | nu; vizitatorul vede eroarea și datele de contact |
| Worker | Turnstile | HTTPS | da | nu |
| Worker | Resend | REST/HTTPS | da (notificarea); confirmarea în fundal (`waitUntil`) | o reîncercare la timeout sau 5xx, cu cheie de idempotență |
| Editor | GitHub | GitHub API | da | — |
| GitHub | Workers Builds | webhook | nu | Cloudflare |

**Rutarea în Worker (`worker/index.js`):** cu `assets.run_worker_first: ["/api/*"]`, doar cererile `/api/*` ajung la cod;
paginile statice se servesc direct din `dist/`, iar căile inexistente primesc pagina 404 din assets (status 404), fără
invocarea Worker-ului. În Worker:

| Cale | Răspuns |
|---|---|
| `/api/lead`, metoda `POST` | `handleLead` (`server/lead.js`), cu `ctx.waitUntil` pentru confirmarea către vizitator |
| `/api/lead`, orice altă metodă | 405 JSON, `Allow: POST` |
| orice altă cale `/api/*` (inclusiv `/api/lead/`) | 404 JSON |
| orice altceva | `env.ASSETS.fetch(request)` |

**Clasificarea hosturilor (`environmentOf` în `server/lead.js`)**, pe URL-ul parsat, nu pe șiruri:

| Mediu | Host | Efect |
|---|---|---|
| production | `https://sas360.ro`, `https://www.sas360.ro` (fără port; `www` e acceptat inofensiv, deoarece `www` redirecționează înainte de Worker) | secret real Turnstile, email real prin Resend |
| preview | `env.SITE_ENV === 'preview'` (doar în `previews.vars` din `wrangler.jsonc`) ȘI `https://<prefix>-sas360-site.<eticheta>.workers.dev` (fără port; exact patru etichete; eticheta contului nu se verifică) | doar secretul de test, nimic nu pleacă pe email (`simulated: true`) |
| local | `localhost`, `127.0.0.1`, `[::1]` (indiferent de `SITE_ENV`) | ca preview |
| refuz | orice alt host; `<WORKER>.<cont>.workers.dev` fără prefix; host `workers.dev` fără `SITE_ENV=preview` (de ex. Version URL-urile producției); `SITE_ENV=preview` pe `sas360.ro` | 403 `origin`, înainte de citirea corpului |

Din afara contului, o cerere ajunge la acest Worker doar pe hosturile lui (un `Host` fals duce la alt deployment). Un apelant
din același cont (Service Bindings, Workers for Platforms) poate trimite orice URL; în producție, fără `SITE_ENV`, orice host
workers.dev primește 403, iar secretul real rămâne obligatoriu. Deci verificarea subdomeniului contului n-ar adăuga protecție; separarea producție/preview se sprijină pe faptul că `SITE_ENV` există doar în
`previews.vars`. Previewul merge pe orice cont, deci mutarea pe contul firmei nu cere cod.

**De verificat de operator în dashboard (nu stau în repo):**
- `sas360.ro` atașat ca Custom Domain (`workers_dev: false`, fără rute în `wrangler.jsonc`); `www` NU e Custom Domain: e o
  înregistrare DNS proxied plus o Redirect Rule 301 către `https://sas360.ro`, cu calea și query string-ul păstrate (Worker-ul nu
  redirecționează, deci `www` Custom Domain ar servi conținut duplicat);
- Workers Builds: build command `pnpm build && pnpm check:deploy`, preview command `npx wrangler preview` (Worker Previews, nu
  `versions upload`), Base config al previews fără secretele producției;
- aplicația GitHub „Cloudflare Workers and Pages” are acces la repo (pe „Only select repositories”, repo-ul trebuie să fie în listă);
  altfel Workers Builds arată „disconnected from your Git account” și nu pornește build-uri. Se reface la mutarea pe contul firmei;
- `LEAD_FROM` pe domeniul verificat în Resend (în `wrangler.jsonc` e provizoriu).

**Limită de rată pe `/api/lead` (Workers Rate Limiting):** binding-ul `LEAD_RATE_LIMITER` (`ratelimits` în `wrangler.jsonc`,
`namespace_id` `"57302914"`, număr distinctiv: Worker-ele cu același `namespace_id` din cont împart contoarele, iar `1001` e
valoarea din exemplul Cloudflare; `simple: { limit: 5, period: 60 }`, adică 5 cereri / 60 s per IPv4 sau per prefix IPv6 /64, cu
IP-ul din `CF-Connecting-IP`; `rateKey` în `server/lead.js`: IPv4-mapped devine IPv4, IPv6 devine primele 4 grupuri, ca un
atacator cu un /64 întreg să nu scape rotind adresa; la siteverify merge adresa completă). Perioada acceptată
de Cloudflare e doar 10 sau 60 s; 5/60 s lasă un vizitator să retrimită de câteva ori după o greșeală, dar nu lasă un script să
golească cota Resend. Contorul e aproximativ și separat pe fiecare locație Cloudflare (nu o limită globală strictă); Turnstile
rămâne bariera principală. În `handleLead` (`server/lead.js`, `enforceRateLimit`) limita rulează după verificarea hostului/Origin și
înainte de citirea corpului, Turnstile și Resend. Peste limită: 429 `{ ok: false, error: "rate" }` cu `Retry-After: 60` (clientul îl
tratează deja, `form.errorRate`). IP-ul nu se loghează.
- Binding lipsă în **producție**: eroare de configurare, 500 `server` cu un `console.error` care numește binding-ul; `check:deploy`
  (ținta production) cere binding-ul `LEAD_RATE_LIMITER` cu `simple.limit` ≥ 1 și `period` 60, deci lansarea pică înainte.
- Binding lipsă în **preview/local**: fără limită (nu pleacă emailuri reale).
- `limit()` care aruncă: cererea trece (Turnstile rămâne), cu eroare în log.
- Cerere fără IP valid: cheie comună `no-ip` (limitată, nu liberă).
- Documentația Cloudflare nu enumeră costul sau planul pentru binding și nu pomenește `workers.dev`/Worker Previews: **de verificat
  la primul deploy** (vezi mai jos). Binding-ul e declarat doar la nivel de Worker, nu în `previews`.

**După lansare (de verificat):** deploy-ul trece (binding-ul e acceptat pe plan); cererile rapide de pe același IP spre `/api/lead`
din `sas360.ro` încep să dea 429 după 5 (contorul e aproximativ, deci în jur de a 6-a–a 8-a); dacă nici după ~15 cereri nu apare
429, e o problemă; în Workers Logs nu apare „binding-ul LEAD_RATE_LIMITER lipseste”;
un preview cu `wrangler preview` pornește (dacă respinge `ratelimits`, se scoate din config-ul de preview, fără alt efect).
Binding-ul nu apare în dashboard („Rate limiting bindings are not currently visible in the Cloudflare dashboard”,
https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/); monitorizarea se face din Workers Logs.

**Loguri:** `observability` e pornit, dar invocation logs sunt oprite (`logs.invocation_logs: false`, în ambele blocuri): ele
rețin IP-ul și antetele fiecărei cereri `/api/*`, iar politica de confidențialitate nu le menționează. Rămân logurile `console.*`,
fără date personale (vezi `docs/DB_MAP.md`).

**Cheia Turnstile din build:** pe ținta `preview` și `local`, build-ul încorporează mereu cheia publică de test
(`turnstileSiteKey` în `src/lib/site-stage.js`, pusă prin `astro.config.mjs`), oricare ar fi variabila de build; pe `production` rămâne
cheia reală, cerută de garda de build. `check:deploy` pe preview verifică că `dist/_astro` are cheia de test și nicio alta.

### Statistici: Cloudflare Web Analytics

Decizia de la lansare: statisticile sunt Cloudflare Web Analytics, fără Google Analytics. Cloudflare spune că serviciul nu
folosește cookies sau localStorage. Se pune **snippet-ul manual** (`<script defer src=".../beacon.min.js" data-cf-beacon='{"token": "…"}'>`),
nu injectarea automată („automatic setup”): snippet-ul e determinist, se poate testa în `dist/` și merge pe orice host.
Pe site-ul publicat NU se pornește „automatic setup”, ca vizitele să nu fie numărate de două ori.

- **Variabila de build:** `PUBLIC_CF_WEB_ANALYTICS_TOKEN`, citită într-un singur loc (`src/lib/web-analytics.js`, pusă prin
  `astro.config.mjs`, ca `PUBLIC_TURNSTILE_SITE_KEY`). Valoare validă: exact 32 de caractere hexazecimale, litere mici (după `trim`).
  Lipsă sau goală: fără snippet. Prezentă dar invalidă: build-ul pică, pe orice țintă, cu un mesaj care nu afișează valoarea.
- **Unde apare:** în `<head>` din `BaseLayout.astro`, deci o dată pe fiecare pagină (inclusiv 404 și legale), doar pe ținta
  `production` și doar cu token valid. Pe `preview` și `local` nu apare nimic, chiar dacă variabila e setată. JSON-ul din
  `data-cf-beacon` se construiește cu `JSON.stringify`.
- **CSP** (`public/_headers`): `https://static.cloudflareinsights.com` în `script-src` și `https://cloudflareinsights.com` în
  `connect-src`; fără `unsafe-inline`. Scriptul extern nu poate avea SRI (Cloudflare îl actualizează la sursă); semgrep-dist nu-l
  vede, fiindcă CI-ul construiește pe ținta `preview`, unde snippet-ul lipsește.
- **Garda de lansare** (`scripts/guard-build.mjs`): pe `production`, lipsa tokenului oprește build-ul (statisticile sunt decise
  pentru lansare, nu le uităm). Pe `preview` și `local` garda nu cere tokenul. `check:deploy` pe `production` verifică și
  artefactul: tokenul din mediu e valid, iar fiecare HTML din `dist/` are exact un snippet cu tokenul acela.
- **Garda adresei sediului** (ADR-0016): `check:deploy`, pe orice țintă, pică dacă strada (`FIRMA_STRADA`) apare în vreo pagină
  HTML din `dist/` în afara politicii de confidențialitate (text sau JSON-LD); `tests/lead-confirm.test.mjs` face aceeași verificare
  pe emailul de confirmare (RO și EN). Pe `production`, politica trebuie să arate în textul vizibil denumirea, sediul, Reg. Com. și
  CUI (identificarea cerută de Legea 365/2002, adusă de textul juridic prin câmpurile `{FIRMA_*}`). Subsolul nu mai are datele firmei;
  `guard-build` cere în producție `FUNDING` complet (titlul proiectului și codul SMIS, `src/lib/funding.js`).
- **Tokenul la lansare:** Cloudflare (contul firmei) → Web Analytics → Add a site → manual (JS snippet) → se copiază `token` din
  snippet. Se pune în Workers Builds: Settings → Build → Build variables and secrets, ca `PUBLIC_CF_WEB_ANALYTICS_TOKEN`.
  Tokenul e public (ajunge în HTML), deci nu e secret.
- **Verificare după lansare:** în HTML-ul de producție apare o singură dată `beacon.min.js` (vezi sursa paginii); în DevTools →
  Application → Cookies și Local Storage, după încărcare, nu există nimic de la `cloudflareinsights`. Testul tehnic e condiție
  necesară, nu suficientă: la lansare nu există banner (juristul a avizat varianta fără Google Analytics, 18.12.2026; ADR-0015); ghidul EDPB 2/2023 include în art. 5(3) ePrivacy și
  accesul prin JS sau pixeli, nu doar cookie-urile.
- **Date personale în URL:** beacon-ul trimite și `location.search`. De aceea formularul de captare are `method="post"
  action="/api/lead"`: fără JS, trimiterea nativă nu face un GET cu datele în URL (testat pe `dist/`).

---

## Nivelul 3 — Componente

Nedesenat: niciun container nu are complexitate internă care să-l justifice. Worker-ul are o singură
rută la lansare; logica lui (validare, Turnstile, Resend) e descrisă în `server/` și în teste.

## Nivelul 4 — Cod

Nu se întreține de mână.

---

## Teme transversale

| Temă | Abordare |
|---|---|
| Autentificare | niciuna pe site; editorul (M4) prin GitHub App (OAuth), ca în proiectul-sursă |
| Autorizare | publicarea trece doar prin PR + porți; editorul atinge doar `src/content/**` și imaginile (content-guard) |
| Configurare și secrete | `wrangler.jsonc` pentru variabile publice; secretele ca secrete ale Worker-ului; local în Keychain (`secret`) |
| Tratarea erorilor | formularul întoarce coduri JSON clare; la eroare, pagina arată emailul și telefonul firmei |
| Loguri | Workers Logs; fără nume, email sau mesaj în loguri |
| Cache | resursele cu hash sau versiune în nume: o oră, fără `immutable` (regulile din `_headers` se aplică și unui 404 din prefix; un 404 nu trebuie memorat un an); HTML: cache scurt la margine |
| Limitarea abuzului | Turnstile, câmp-capcană, verificarea originii, limită de corp; regula WAF de rată dacă planul gratuit o permite |
| Lucru în fundal | confirmarea către vizitator prin `waitUntil`, după ce notificarea a reușit |
| Emailuri | notificarea și confirmarea au text simplu + HTML (design E2, ADR-0028); șabloane în `server/email-html.js`, `notify-email.js`, `confirm-email.js`; dacă HTML-ul nu se generează, emailul pleacă ca text |
| Mișcare și accesibilitate | animații doar pe `transform`/`opacity`; reduced-motion tratat în JS; fără buton de pauză (ADR-0014: nicio animație nu rulează peste 5 s, WCAG 2.2.2) |

## Slăbiciuni acceptate

| Slăbiciune | De ce o acceptăm | Când revenim |
|---|---|---|
| Fără stocarea cererilor: dacă emailul pică, cererea se pierde (vizitatorul vede eroarea) | 0 €, fără date personale stocate, ca în proiectul-sursă | primul incident sau cererea clientului → D1 (UE) |
| Fără urmărirea conversiilor (nu există GA4 la lansare); Cloudflare Web Analytics dă doar totalurile | decizia din 16.12: statistici fără cookie-uri | măsurarea unei campanii cere mai mult; GA poate fi reevaluat, cu consimțământ |
| Planul gratuit Resend are o limită zilnică | volumul de cereri al unei firme de servicii de nișă e, probabil, mic [neverificat: nu avem o estimare de la client] | apropierea de limită în loguri |
| Volumul cererilor poate crește peste așteptări (campanie de reclame, educație, colaborări), iar fără stocare cererile peste limită se pierd | un singur formular (`/api/lead`, ADR-0013) și 0 € la lansare | prima apropiere de limita Resend sau prima cerere pierdută → jurnal în D1 (ADR-0003, varianta B) |
| Editorul depinde de GitHub | fără server și fără cost | clientul cere alt mod de editare |
| Spike-ul din M0 rulează pe contul Cloudflare comun | M0 nu așteaptă contul firmei | contul firmei e creat (ADR-0007) |
