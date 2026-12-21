# Site SAS 360 (sas360.ro)

> Regulile de lucru ale repo-ului. Se încarcă la fiecare tură, deci rămân scurte; detaliile stau în `docs/`.
> Se schimbă când se schimbă o **decizie**, nu când se schimbă codul. Actualizat: 2026-12-14.
> Documentele interne (stare, echipă, materialele clientului, conturi) NU intră în repo: stau în `../sas360-intern/`.

## 1. Misiune

Cine caută servicii de arhitectură și topografie în Satu Mare, cu scanare 3D, relevee, măsurători GNSS și investigații de subsol găsește SAS 360 în Google și în răspunsurile
asistenților AI, înțelege în câteva secunde ce face firma și trimite o cerere care ajunge direct pe
emailul firmei. Site-ul costă 0 € pe lună (singurul cost recurent: reînnoirea domeniului).

Măsurăm: cererile din formular, paginile indexate, Core Web Vitals și apariția în răspunsurile AI (set fix de întrebări, lunar).

## 2. Ce NU facem

- Fără PHP, MySQL, WordPress sau server propriu: site static + un singur Worker pentru `/api/*`.
- Fără bază de date la lansare: cererile ajung doar pe email (ADR-0003).
- Fără cont de client, login public, plăți.
- Fără blog și calendar editorial la lansare (colecțiile permit adăugarea lor mai târziu).
- Fără engleză la lansare (harta de rute e pregătită, ADR-0010).
- Fără A/B testing, CRM, chat, newsletter.
- Fără embed-uri terțe (hartă interactivă, Calendly, video de pe alte platforme): link sau imagine statică.
- Fără GA4 la lansare (ADR-0015); fără pixeli de reclamă. Un GA ulterior vine doar cu consimțământ, printr-un ADR nou.
- Fără pagini „în curând”: o rută `planned` nu apare nicăieri (nici pagină, nici sitemap, nici meniu, nici link) (ADR-0012).
- Fără înscrieri individuale sau date despre copii prin formular (ADR-0013).
- Fără texte copiate de pe alte site-uri, inclusiv de pe site-urile existente ale clientului: din surse luăm fapte, formularea e nouă (altfel e conținut duplicat).
- Nicio afirmație despre firmă fără sursă (§11).
- Contractul nu e treaba echipei: recepția, procesele-verbale, rapoartele către client și campania le gestionează operatorul (Deep Logic) separat.

## 3. Stare

| | |
|---|---|
| **Fază** | planificare → M0 (fundația) |
| **Milestone curent** | M0 — repo, Worker, formular simulat, primul preview |
| **Decizii cerute operatorului** | niciuna deschisă; pe 2026-12-14 a decis: repo public, conturile pe firmă înainte de publicare, roboții de antrenare blocați, doar română (ADR-0006/0007/0008/0010) |
| **Structura site-ului** | D9 / ADR-0012: harta de rute după activitate, peste structura cu 7 secțiuni din manualul de brand aprobat de client; formularul unic cu interes: ADR-0013 |

## 4. Stack

| Strat | Alegere | Note |
|---|---|---|
| Runtime | Node 22.23.4 + pnpm 12.4.1 | `mise exec node@22.23.4 pnpm@12.4.1 -- <cmd>` (versiuni fixate, ca în proiectul-sursă intern) |
| Framework | Astro 7 static, Tailwind 4, TypeScript | pornit dintr-un cod intern existent, fără istoria lui (ADR-0001) |
| Mișcare | GSAP 3 + ScrollTrigger, Lenis, View Transitions native; sistem v2: jetoane `--t-*` / `--rise-*` / `--beat*` în `@theme`, oglindite în `MOTION` (`src/lib/motion-system.ts`), un declanșator pe secțiune (`planSection`, `top 96%`), hero static, fără durate sau curbe literale (garda `tests/motion-guard*`); poarta locală `pnpm build && pnpm test:motion` | ADR-0009, ADR-0025 |
| Găzduire | Cloudflare Workers cu static assets + Worker pe `/api/*` | ADR-0002, spike în M0 |
| Formular | Turnstile → Worker → Resend → inboxul firmei (Zoho) | ADR-0003 |
| Măsurare | Cloudflare Web Analytics (snippet manual, doar pe producție, `PUBLIC_CF_WEB_ANALYTICS_TOKEN`), fără GA4 | ADR-0015 (înlocuiește ADR-0004) |
| CMS (M4) | Decap 3.18.0, backend GitHub | ADR-0005 |
| CI | GitHub Actions: `ci`, `security`, `content-guard` + Lighthouse CI | model preluat din proiectul-sursă |

**Constrângeri ferme:** 0 €/lună; termenele din §14; conturile sunt ale firmei (ADR-0007); emailul firmei e pe
Zoho: MX, SPF și DKIM nu se modifică (la mutarea zonei se copiază identic și se verifică).

## 5. Arhitectură

Astro generează tot site-ul static în `dist/`. Cloudflare servește fișierele statice direct; doar
`/api/*` ajunge la Worker (`run_worker_first`). `POST /api/lead` verifică originea, câmpul-capcană,
câmpurile și Turnstile, apoi trimite prin Resend o notificare către inboxul firmei și o confirmare către
vizitator. Nu se stochează nimic. Conținutul stă în colecții Markdown din repo; din M4, editorul Decap
le modifică prin PR-uri, iar fiecare merge în `main` se publică prin Workers Builds.

- **Diagrame C4 (L1/L2):** `docs/ARCHITECTURE.md`
- **Date personale și retenție:** `docs/DB_MAP.md`
- **Decizii (ADR):** `docs/DECISIONS.md` — **citește-l înainte să propui o schimbare de arhitectură.**
- **Feature loop:** `docs/features/README.md`

## 6. Harta repo-ului (țintă după M0)

```
src/pages/        rutele; harta unică în src/i18n/routes.ts (rutele `live`/`planned`, ADR-0012)
src/i18n/         routes.ts și published-urls.json (registrul adreselor publicate: o adresă publicată nu dispare fără 301)
src/content/      colecțiile `pages`, `services` (`grupa`: arhitectura | topografie), `projects` — Markdown validat cu zod
src/components/   componente Astro; mișcarea în src/lib/motion-*.ts
src/lib/          seo.ts (JSON-LD), firm.js (datele firmei), contact.ts, i18n
server/           logica formularului, fără dependențe, testabilă în Node
worker/           intrarea Worker-ului (worker/index.js): /api/lead (POST) → server/, alte metode 405, restul /api/* 404, restul → ASSETS
wrangler.jsonc    configurația Worker-ului `sas360-site` (assets, vars, blocul `previews` cu variabilele de preview)
public/           _headers, robots.txt, llms.txt, fonturi, favicon (din simbolul siglei), img/ (OG v2, sigla pătrată 512)
src/assets/brand/ sigla (SVG-uri `.v1.`, `currentColor`), inline prin src/components/Logo.astro
scripts/          gărzile de build și deploy, verificarea conținutului, verificarea SEO
tests/            node:test (logică), teste de build, teste în browser
docs/             arhitectură, ADR, date, ghiduri de produs (docs/produs/)
cms/              editorul (M4), copiat în build doar pe mediul de editare
```

**Nu atinge fără decizie:** `src/i18n/routes.ts` și `src/i18n/published-urls.json` (un slug publicat și schimbat cere 301);
`public/_headers` fără `expert-securitate`; zona DNS sas360.ro.

## 7. Comenzi (se confirmă în M0)

| Ce | Comandă |
|---|---|
| Instalare | `mise exec node@22.23.4 pnpm@12.4.1 -- pnpm install` |
| Dev (site + Worker) | `pnpm build && pnpm wrangler dev --var TURNSTILE_SECRET_KEY:<secretul de test Turnstile>` (fără `.dev.vars`; `WRANGLER_SEND_METRICS=false`; nu rula `wrangler login/deploy/preview` local) |
| Teste | `pnpm test` |
| Typecheck | `pnpm astro check` |
| Build | `pnpm build` (gărzile rulează înainte) |
| Garda artefactului | `pnpm check:deploy`: rulează în Workers Builds după build (`pnpm build && pnpm check:deploy`); pe ținta `local` pică, un build local nu se certifică |
| Lighthouse | `pnpm lhci` |
| Publicare | automat: merge în `main` → Workers Builds; rollback: versiunea anterioară a Worker-ului |

## 8. Cum lucrăm

**Echipa.** Lucrăm ca roi: `sef` conduce și e singurul care vorbește cu operatorul; câte un `pm-dev` pe
flux își alege echipa, experții și **modelul fiecărui agent**; `scrib` scrie documentația și jurnalul
greșelilor, care ajunge în creier (Obsidian). Regulile complete: `../sas360-intern/ECHIPA.md`.
Pe acest repo, la cererea operatorului (2026-12-14), două reguli din dotfiles se schimbă (ADR-0011):
PM-ul trece explicit `model` (`sonnet` sau `opus`) și poate porni `general-purpose` doar pentru rolurile de
specialist din `ECHIPA.md`; fiecare alegere intră în tabelul echipei din `STARE.md`.

**Înainte de orice task — Definition of Ready:**
- [ ] Rezultatul e scris ca schimbare de comportament, nu ca fișier sau ecran.
- [ ] Criteriile de acceptare sunt scrise și fiecare poate deveni un test.
- [ ] Dependențele (conturi, chei, texte aprobate, decizii) există, nu „vedem”.
- [ ] Încape într-un ciclu; altfel se sparge întâi.
- [ ] Nu contrazice `docs/DECISIONS.md`.

**Feature loop** pentru orice e mai mare decât un PR mic: `spec.md` → `plan.md` → `tasks.md` →
implementare → converge făcut de un agent care n-a scris codul (`docs/features/README.md`). Pe
operator îl întrebăm doar despre scope, prioritate, reguli de business și UX; cum construim decide echipa.

**Git:** trunk-based (`main` + `feat/*`, `fix/*`); merge doar squash, legat de commit-ul verificat
(`--match-head-commit`), fără `--admin`. **PR:** maximum ~300 de linii fără fișiere generate.
**Paralel:** doar pe căi disjuncte, în worktree-uri; un singur scriitor pe director.

**Cer OK-ul operatorului (prin `sef`):**
- prima publicare pe sas360.ro;
- orice schimbare în zona DNS sas360.ro, mutarea zonei sau a conturilor (ADR-0007);
- conturi create pe numele clientului; orice cost (buget de reclame, serviciu plătit — costul se spune primul);
- orice mesaj către client; publicarea textelor legale;
- ștergeri de date reale și din Keychain (regula globală).

Restul (comenzi, commit-uri, PR-uri, merge și deploy după porți) îl face echipa, cu raport la final.

## 9. Testare

**Strategie:** `node:test` pe logică (formular, gărzi, harta de rute, validarea conținutului, JSON-LD);
teste de build pe `dist/` (meta, canonical, sitemap, pagini legale, fără `{{…}}`); teste în browser
(Playwright) pentru formular, mișcare cu `prefers-reduced-motion` și overflow orizontal la 320–1440 px;
Lighthouse CI pe fiecare tip de pagină; QA-ul Cinematic Web pe scena-semnătură (ADR-0009).
**Prag de acoperire:** 80% pe `server/` și `src/lib/` (`node --test --experimental-test-coverage`).
**Fără teste automate:** calitatea textelor (omul) și gustul vizual (critica e consultativă). Un test nou se verifică o dată prin mutație.

## 10. Definition of Done

- [ ] Build, `astro check` și testele trec; comportamentul nou are teste care pică fără el.
- [ ] Acoperirea ≥ 80% pe `server/` și `src/lib/`.
- [ ] Lighthouse mobil pe tipul de pagină atins: SEO 100, Accesibilitate ≥ 95, Performanță ≥ 90;
      CWV: LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1.
- [ ] Verificare independentă: `qa-verificator` PASS; `reviewer-cod` și, când se aplică,
      `expert-securitate` fără blocante; maximum 3 cicluri.
- [ ] Vizual: capturi pe telefon și desktop citite de `sef` și arătate operatorului înainte de publicare.
- [ ] `pre-commit` trece; nimic secret în diff.
- [ ] `docs/` actualizat; ADR nou dacă s-a luat o decizie.
- [ ] `scrib` a actualizat STARE.md, nota proiectului din creier și jurnalul greșelilor.
- [ ] Merge în `main` cu porțile verzi; versiunea live verificată cu smoke-ul din §13.

## 11. Securitate, date, conținut

**Secrete:** Keychain prin `secret` (proiectul `sas360-site`); în Cloudflare, ca secrete ale Worker-ului.
`.env.example` are doar nume. Niciun secret în GitHub Actions (deploy-ul îl face Workers Builds).
**Date personale:** doar din formular (nume, email, telefon și firmă opționale, interesul, mesaj, pagina sursă și sursa campaniei); IP-ul doar
tranzitoriu (Turnstile, limită de rată). Fără date despre copii prin formular. Detalii și retenție: `docs/DB_MAP.md`.
**Regim:** GDPR (operator: SAS 360 SRL); cookie-uri: la lansare fără banner și fără Google Analytics, ciorna juridică v1.2 avizată fără modificări, „varianta fără Google Analytics” (ADR-0015, nota de stare 18.12.2026; bannerul vine doar odată cu Google Analytics, cu text nou avizat); testul tehnic de la lansare (cookie-uri, storage) e condiție necesară, nu suficientă: ghidul EDPB 2/2023 include în art. 5(3) ePrivacy și accesul prin JS sau pixeli, nu doar cookie-urile.
**Suprafața de atac:** `POST /api/lead` (injecție în email, spam, epuizarea cotei Resend), CSP-ul cu
scripturile Cloudflare (Turnstile, Web Analytics), editorul CMS (M4). Până la mutarea în contul firmei (ADR-0007), contul Cloudflare e
comun cu alte proiecte: atingi DOAR resursele `sas360-*` și zona sas360.ro.
**Conținut:** fiecare fișier din `src/content/` are `sursa` (`client` = furnizat sau aprobat de client |
`derivat` = redactat de echipă din sursele clientului), `stare` (de-validat | aprobat) și `aprobatLa`
(dată ISO, obligatorie la `aprobat`); `services` au în plus `grupa` (arhitectura | topografie). Build-ul de producție pică pe orice `{{…}}` și pe conținut `de-validat` al unei rute `live`. Ciornele de servicii și proiecte nu se generează în producție (ADR-0012). Fără cifre,
premii sau afirmații pe care nu le avem dintr-o sursă.

## 12. Livrare

**Medii:** local (Worker cu email simulat, cheile de test Turnstile); preview (Workers Builds pe
branch-uri, email simulat, `X-Robots-Tag: noindex`); producție (sas360.ro; `www` → 301).
**Preview (ADR-0002, Worker Previews):** fiecare branch are un URL de preview stabil
(`<preview-name>-sas360-site.<sub>.workers.dev`, cu numele de preview derivat din branch); previews nu moștenesc setările producției, variabilele lor stau în `previews`
din `wrangler.jsonc`. Build-ul de preview încorporează mereu cheia Turnstile de test, oricare ar fi variabila de build
(`turnstileSiteKey`, `src/lib/site-stage.js`), iar `check:deploy` verifică asta. Site-ul integrat se vede pe branch-ul
permanent `previzualizare`, adus la zi cu `git push origin main:previzualizare` după fiecare merge în `main`; build-ul de pe
`main` pică intenționat până la aprobarea textelor.
**Pipeline:** PR → `ci` (teste, build, content-guard) + `security` (secrets, semgrep, semgrep-dist,
codeql, dependencies) + Lighthouse CI. Orice stare în afară de succes blochează merge-ul.
Merge în `main` → Workers Builds publică.

**Înainte de prima publicare:**
- [ ] Nu vineri după-amiază și nu în ajun de sărbătoare (fără 24.12).
- [ ] Rollback exersat o dată pe preview.
- [ ] Zona e în contul firmei (ADR-0007); MX, SPF și DKIM notate înainte de mutare și verificate după.
- [ ] Domeniul verificat în Resend; widgetul Turnstile are hostname-urile sas360.ro și www.sas360.ro.
- [ ] Secretele și variabilele citite de cod există în producție (verificat pe listă).
- [ ] În producție nu există `SITE_ENV` (nici variabilă, nici secret în dashboard).
- [ ] `sas360.ro` atașat ca Custom Domain din dashboard (`workers_dev: false`, fără rute în config). `www` NU e Custom Domain:
      e o înregistrare DNS proxied plus o Redirect Rule 301 către `https://sas360.ro`, cu calea și query string-ul păstrate.
      Motivul: Worker-ul nu redirecționează, deci `www` ca Custom Domain ar servi același conținut pe două adrese (conținut duplicat).
- [ ] Adresele de preview (`*.workers.dev`) rămân publice și după lansare, cu `noindex`; se revede la mutarea pe contul firmei, în
      ianuarie (Cloudflare Access).
- [ ] Monitorizarea e pornită: variabila de repo `SITE_LIVE` = `true` (Settings → Secrets and variables → Actions → Variables),
      pusă abia după ce `sas360.ro` răspunde; până atunci `monitor.yml` nu rulează verificările. Se pornește o rulare manuală
      (`workflow_dispatch`) și se verifică că e verde.
- [ ] Workers Builds verificat: build command `pnpm build && pnpm check:deploy` (fără `guard-build` separat; un `astro build` direct ar sări
      peste `guard-build`: cheia, marcajele din `server/`, consimțământul, finanțarea), preview command `npx wrangler preview` (Worker Previews, NU `versions upload`), Base config al previews fără
      secretele producției.
- [ ] Aplicația GitHub „Cloudflare Workers and Pages” are acces la acest repo: dacă instalarea e pe „Only select repositories”, repo-ul
      trebuie să fie în listă; altfel Workers Builds arată „This project is disconnected from your Git account” și nu pornește build-uri.
      Se reface la mutarea pe contul Cloudflare al firmei.
- [ ] /api/lead pe workers.dev protejat: binding ratelimits în Worker sau Cloudflare Access pe previews (ADR-0002, risc acceptat temporar).
- [ ] `LEAD_FROM` pe domeniul verificat în Resend (în `wrangler.jsonc` e provizoriu, ADR-0003).
- [ ] Cookie-uri (la GL, pe producție): în browser curat, după încărcare, nicio cookie și nimic în localStorage de la `cloudflareinsights` sau altul neesențial; în HTML, `beacon.min.js` o singură dată. E condiție necesară, nu suficientă: la lansare nu există banner, varianta fără Google Analytics fiind avizată (ADR-0015; EDPB 2/2023 acoperă și accesul prin JS sau pixeli).
- [ ] `robots.txt`, politica Cloudflare pentru roboți AI, `sitemap-index.xml`, `llms.txt` verificate cu `curl`.
- [ ] Smoke-ul din §13 scris dinainte și OK-ul operatorului.

## 13. Operare

**Loguri:** Workers Logs, fără date personale. **Trafic:** Cloudflare Web Analytics, Search Console.
**Alertă:** `.github/workflows/monitor.yml`, zilnic (cron în Actions) și manual, doar cu `vars.SITE_LIVE == 'true'`:
`GET https://sas360.ro/` → 200 fără `x-robots-tag`, `GET https://sas360.ro/api/lead` → 405 (certificatul valid e implicit:
`curl` refuză un certificat invalid); plus `GET https://www.sas360.ro/servicii/?x=1` → 301 către `https://sas360.ro/servicii/?x=1`; fiecare verificare are 3 încercări
la 20 s; eșecul face job-ul roșu, iar GitHub trimite emailul. GitHub oprește workflow-urile programate după 60 de zile fără
activitate în repo: repornirea se face din tab-ul Actions, iar verificarea că monitorul încă rulează intră în controlul lunar.
**Smoke după publicare:** `/`, `/servicii/`, o pagină de serviciu (dacă e `live`), `/contact/` (trimitere reală, anunțată), subsolul cu titlul proiectului și codul SMIS (ADR-0016),
`/robots.txt`, `/sitemap-index.xml`, antetele de securitate (`curl -I`).
**Backup:** sursa de adevăr e git; nu există bază de date. Restaurare = redeploy din `main`.
**Incident:** formular căzut peste o oră = critic → post-mortem fără vinovați, în jurnalul greșelilor.

## 14. Milestones

| # | Milestone | Livrează | Verificat prin | Țintă |
|---|---|---|---|---|
| M0 | Fundația | repo fără istoria proiectului-sursă, Worker + static assets pe preview, CI și porți, rute înghețate, colecții, `firm.js`, formular simulat | preview live; CI verde; `curl -I`; teste | 15.12 |
| M1 | Macheta | direcția B „Macheta”, după `docs/design/implementare-B.md`: tokeni și fonturi, butoane, antet cu meniu din rutele `live` (inclusiv pe mobil), subsol-cartuș, formularul unic (ADR-0013), șabloanele de text și de serviciu, Acasă cu scena-semnătură (storyboard B) | 3 runde de design; Lighthouse; capturi la operator | 17.12 |
| M2 | Site complet pe preview | toate rutele `live` din hartă, formular, politici (GA4: fără obiect; banner: nu la lansare, varianta fără Google Analytics avizată, ADR-0015), SEO de bază, GEO, texte aprobate; zona și conturile pe firmă | tabelul din §15; QA pe telefon și desktop | 21.12 |
| GL | Publicare | sas360.ro live; Search Console, Bing, Cloudflare Web Analytics cu tokenul pus (GA4: fără obiect, ADR-0015), sitemap trimis | smoke §13; OK operator | 22.12 |
| M3 | SEO după lansare | profil Google Business, indexarea verificată în Search Console, remedierile, primul set de întrebări AI (conversia „cerere trimisă” în GA4: fără obiect, ADR-0015) | capturi din conturi | 23.12–15.01 |
| M4 | Editorul de conținut | editorul CMS + ghidul editorului; `CONTURI.md` la zi | sesiune de probă cu editorul | 29.01 |

Prima felie (M0) trece prin toate straturile: build → Worker → Turnstile de test → email simulat → test.

## 15. Trasabilitate

| Cerință | M | Cum se verifică |
|---|---|---|
| Pagini: rutele `live` din `routes.ts` (minimul: `/`, `/servicii/`, `/servicii/arhitectura/`, `/servicii/topografie/`, `/contact/`, legal; `/finantare/` nu mai e cerută, ADR-0016) | M1–M2 | test de build: fiecare rută `live` din hartă există; niciun link spre rute inexistente |
| Formular → emailul firmei + confirmare | M0–M2 | teste `server/` + o trimitere reală după publicare |
| Adaptat pentru mobil | M2 | teste în browser la 320–1440 px; capturi |
| Politici de confidențialitate și cookies | M2 | test de build; testul practic de cookies se face la GL, nu la M2 (snippetul există doar pe production): checklist-ul din §12 |
| Cuvinte-cheie, titluri, descrieri | M2 | verificarea SEO din `dist/` |
| Sitemap, Search Console, Cloudflare Web Analytics, Google Business (GA4: fără obiect) | GL–M3 | `curl` pe sitemap; capturi din conturi |
| Viteză | M2 | Lighthouse CI (pragurile din §10) |
| Publicat pe domeniu | GL | smoke §13 |
| GEO: JSON-LD, `llms.txt`, roboți AI | M2 | validator schema.org; `curl`; setul de întrebări AI |
| Mișcare premium + accesibilitate | M1–M2 | QA pe storyboard; reduced-motion; nicio animație peste 5 s sau în buclă (ADR-0014) |
| Administrarea site-ului (CMS) | M4 | sesiune de probă cu editorul |
| Conturile sunt ale firmei | M2 | `CONTURI.md`; zona activă în contul firmei |
| 0 €/lună | M0–M4 | niciun plan plătit activ în conturi |

## 16. Presupuneri (2026-12-14)

| Presupunere | Se validează prin | Stare |
|---|---|---|
| Linia de design e manualul de brand v2.2 (PDF-ul nu e în repo); apelul la acțiune e „Discută cu noi”, pe parcursul consultativ (înțelegem proiectul, definim soluția și propunerea comercială, măsurăm și prelucrăm, verificăm, livrăm și explicăm); structura, serviciile și textul de prezentare sunt aprobate de client; direcția aleasă e B „Macheta” (`docs/design/directie.md`); sloganul e confirmat; sigla e logo „Master Candidate v1.1”, primit de la operator pe 18.12.2026 (ADR-0018; sursa clientului: `SAS360_Master_Logo/` din folderul planului; în repo: `src/assets/brand/`) | confirmarea clientului pentru siglă (varianta finală, dacă diferă) | închisă pentru M2; „candidat”, nu identitate finală |
| Există studii de caz publicabile, cu permisiune | confirmarea clientului | deschisă |
| Finanțarea cere o pagină de descriere a proiectului | ghidul de vizibilitate | închisă: nu (ADR-0016, doar titlul și codul SMIS în subsol) |
| Inboxul firmei e pe Zoho (MX-ul e Zoho); adresa e contact@sas360.ro (clientul, 14.12) | clientul | adresa închisă; Zoho rămâne de confirmat |
| `_headers` și `_redirects` funcționează pe Workers static assets | spike M0 (`curl -I`) | confirmată local cu `wrangler dev` + `curl -I`; pe Cloudflare se confirmă la primul preview |
| Go-live pe 22.12 e posibil dacă materialele vin până la 17.12 | STARE.md | deschisă |

## 17. Întrebări deschise

- [ ] Materialele clientului (`../sas360-intern/MATERIALE.md`) — blochează: M1–M2.
- [ ] Datele firmei (sediu, Registrul Comerțului, email și telefon publice) — blochează: publicarea.
- [ ] Adresa care deține conturile firmei — blochează: contul Cloudflare al firmei (ADR-0007).
- [ ] Contul Google al firmei (Search Console, Business; GA4 fără obiect la lansare, ADR-0015) — blochează: M3.
- [ ] Tokenul Cloudflare Web Analytics (`PUBLIC_CF_WEB_ANALYTICS_TOKEN`, din contul Cloudflare al firmei) — blochează: GL (garda de build).
- [ ] Elementele de afișat cerute de o finanțare, dacă există (le dă operatorul); pictogramele ANPC — de verificat juridic.
- [x] Ghidul de vizibilitate al finanțării — rezolvat prin ADR-0016 (decizia clientului: în subsol doar titlul proiectului și codul SMIS; `/finantare/` nu mai e cerută).
- [ ] Confirmarea clientului că „Master Candidate v1.1” e sigla finală (în site din 18.12.2026, ADR-0018) — nu blochează; imaginea de distribuire v2 (cu sigla) se arată operatorului înainte de publicare.

<!-- Context intern: există doar pe mașina operatorului; în alte clone importul lipsește. -->
@../sas360-intern/CLAUDE.intern.md
