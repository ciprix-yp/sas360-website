# Decizii (ADR) — Site SAS 360

Cea mai nouă sus. Un ADR există ca peste șase luni nimeni să nu redeschidă o întrebare închisă și nimeni
să nu încalce o decizie pe care n-o știa. Partea valoroasă e contextul și opțiunile respinse.
Un ADR nu se șterge: se înlocuiește cu altul, cu trimitere înapoi.

Stări: **acceptat** (decis), **propus** (recomandarea echipei; așteaptă decizia lui Ciprian sau un spike).

---

## ADR-0011 — Echipa de agenți: PM-ul își alege echipa și modelele; scribul scrie în creier

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** Ciprian

### Context
Proiectul se construiește în Claude Code, ca roi (`sef`, `pm-dev`, executanți, verificatori, experți,
`scrib`). Definițiile globale din dotfiles spun „nu le trece `model`”: fiecare agent rulează pe modelul din
definiția lui. Ciprian a cerut ca PM-ul să-și aleagă echipa, experții și modelul fiecărui agent, iar
scribul să documenteze produsul și să noteze greșelile, care trebuie să ajungă în Obsidian.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — modelele fixe din definiții | simplu, deja testat | aceeași putere pe task-uri ușoare și grele | nu răspunde cererii |
| B — PM-ul alege modelul, cu limite și cu tabelul echipei | cost potrivit riscului; diversitate la verificare | o regulă de proiect peste regula globală | **ales** |
| C — schimbarea regulii global, în dotfiles | o singură regulă peste tot | atinge toate proiectele; cere OK separat | rămâne propunere pentru Ciprian |

### Decizie
B. PM-ul trece explicit `model: "sonnet"` sau `"opus"`; Opus e maximul, Haiku doar cu OK-ul lui Ciprian;
cel puțin un verificator rulează pe alt model decât executantul. PM-ul poate porni `general-purpose` doar
pentru rolurile de specialist listate în `ECHIPA.md` (excepție de la `pm-dev.md` §0, doar pe acest proiect). Alegerea și motivul intră în tabelul
echipei din `STARE.md`. Scribul e obligatoriu: jurnalul greșelilor stă în creier (nota
`proiecte/Site SAS 360 - jurnal greseli.md`), documentația de produs în `docs/`. Detalii:
`../sas360-intern/ECHIPA.md`.

### Consecințe
**Costuri:** o excepție de proiect de ținut minte (CLAUDE.md §8). **Câștig:** jurnalul arată ce greșește
fiecare model, deci alegerile se corectează pe date. **Revenim dacă:** regula intră global în dotfiles.

---

## ADR-0010 — Doar română la lansare

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** Ciprian (2026-12-14)

### Context
Nicio cerință nu cere altă limbă. Engleza dublează textele și verificarea, într-un termen scurt.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — RO + EN de la început | clienți străini | dublează munca pe drumul critic | termenul |
| B — RO acum, harta de rute pregătită pentru EN | fără cost acum; EN se adaugă fără schimbarea URL-urilor RO | — | **ales** |

### Decizie
B. Harta de rute din ai17hub (`src/i18n/routes.ts`, stare `live`/`planned` pe limbă) rămâne; EN e `planned`.

### Consecințe
**Revenim dacă:** clientul are clienți sau parteneri străini care contează.

---

## ADR-0009 — Mișcarea: sistemul ai17hub, View Transitions native și metoda Cinematic Web pe scena-semnătură

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** echipa, pe cerința lui Ciprian („motion premium”)

### Context
Se cere un design premium, cu tranziții fluide. Mișcarea grea strică Core Web Vitals și accesibilitatea.
ai17hub are deja un sistem testat (GSAP + ScrollTrigger, standardul REVEAL, butonul de pauză WCAG 2.2.2,
reduced-motion tratat în JS). Cinematic Web (`~/Developer/Cinematic-website-builder`) adaugă un
`storyboard.json` care devine specificație de test și porți măsurate.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — doar sistemul ai17hub | testat, ieftin | fără o scenă-semnătură | prea puțin pentru „premium” |
| B — Cinematic Web pe tot site-ul | coregrafie peste tot | cost și risc de performanță pe fiecare pagină | termenul și CWV |
| C — ai17hub peste tot + View Transitions native între pagini + Cinematic Web doar pe scena de pe Acasă | premium unde contează, măsurabil | două metode de știut | **ales** |

### Decizie
C. Animații doar pe `transform` și `opacity`; `data-scene`/`data-el` pe scenele cu storyboard;
reduced-motion tratat în JS; butonul de pauză păstrat. Porțile măsurate blochează (storyboard respectat,
LCP/INP/CLS, FPS la scroll, greutatea resurselor, overflow, erori în consolă); critica vizuală e consultativă.
View Transitions native între pagini, ca îmbunătățire progresivă (browserele fără suport navighează normal).

### Consecințe
**Costuri:** QA în browser pentru scena-semnătură. **Revenim dacă:** scena nu trece pragurile CWV după 2 runde → se simplifică.

---

## ADR-0008 — Roboții AI: căutarea și cererile utilizatorilor da, antrenarea nu

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** Ciprian (2026-12-14)

### Context
GEO cere ca asistenții AI să poată citi site-ul când un om întreabă. Antrenarea modelelor e altă întrebare.
Cloudflare are politici proprii pentru roboții AI și poate adăuga un robots.txt gestionat, care se combină
cu al nostru. ai17hub a ales „căutare da, antrenare nu” (2026-12-01).

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — totul permis | vizibilitate maximă | conținutul intră și în antrenare | decizia clientului |
| B — căutare și cereri ale utilizatorilor permise, antrenare blocată | citare în răspunsuri, control pe antrenare | listă de roboți de întreținut | **ales** |
| C — totul blocat | control total | zero GEO | contrazice cerința |

### Decizie
B: `public/robots.txt` din ai17hub, adaptat; politicile Cloudflare pentru roboți AI setate explicit să
corespundă; robots.txt gestionat de Cloudflare oprit, ca sursa să fie una. Se verifică cu `curl` după publicare.

### Consecințe
**Revenim dacă:** clientul vrea alt nivel de expunere.

---

## ADR-0007 — Conturile sunt ale SAS 360 SRL de la început; Deep Logic e administrator

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** Ciprian (2026-12-14)

### Context
Site-ul e al SAS 360 SRL, deci și conturile pe care rulează. Azi, zona sas360.ro e în contul Cloudflare al
lui Ciprian, comun cu alte zone; emailul firmei e pe Zoho. Domeniul e cumpărat și avem acces la registrar
(Ciprian, 2026-12-14). Mutarea zonei în alt cont cere schimbarea nameserverelor la registrar și refacerea
înregistrărilor DNS; o greșeală pe MX/SPF/DKIM oprește emailul firmei. Turnstile și Workers Builds sunt pe cont.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — conturile firmei acum, înainte de publicare | un singur setup; nimic de mutat după lansare | mutarea zonei cade în zilele dinaintea publicării | **ales** |
| B — publicăm pe contul actual, mutăm după lansare | publicare rapidă, fără risc pe email acum | Worker, Turnstile, Builds și DNS se refac a doua oară | fallback |
| C — clientul primește acces în contul comun | fără mutare | vede alte zone | respins |

### Decizie
A. Cont Cloudflare nou al firmei, cu Deep Logic administrator; zona se mută acolo înainte de publicare, după
runbook: export DNS, MX/SPF/DKIM notate înainte și verificate după, fereastră anunțată, nameserverele
schimbate la registrar. Worker, Turnstile și Workers Builds se creează direct pe contul firmei; Resend la fel
(ADR-0003). GitHub: repo pe `ciprix-yp`; transferul către firmă îl decide Ciprian. Google (GA4, Search Console,
Business): proprietar contul firmei, Deep Logic administrator. Fiecare cont creat și mutarea zonei cer OK-ul
lui Ciprian (`CLAUDE.md` §8). Lipsește adresa @sas360.ro care deține conturile (`MATERIALE.md`).

### Consecințe
**Costuri:** o fereastră de lucru pe DNS înainte de 22.12; spike-ul din M0 se reface pe contul firmei.
**Câștig:** nimic de mutat după lansare. **Revenim dacă:** zona nu e mutată până pe 18.12 → B, ca publicarea
să nu alunece.

---

## ADR-0006 — Repo public cu documente neutre; internul în `sas360-intern` (privat)

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** Ciprian (2026-12-14)

### Context
Editorul CMS (M4) e sigur doar cu rulesets aplicate pe GitHub (garda `content-guard`, scrierea restricționată).
Pe planul gratuit, rulesets-urile se aplică pe repo-uri publice, nu pe cele private. ai17hub a ales public, cu
documente neutre, pentru același motiv.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — public, documente neutre | rulesets gratuite; editorul protejat | codul se vede (fără secrete) | **ales** |
| B — privat pe planul gratuit | nimic nu se vede | fără rulesets: un editor cu drept de scriere poate împinge orice | risc la CMS |
| C — privat pe plan plătit | ambele | cost lunar | contrazice 0 €/lună |

### Decizie
A. În repo: cod, `CLAUDE.md`, `docs/` neutre. În `sas360-intern` (repo privat): starea, echipa, materialele
clientului, conturile. Nimic din AI17 și nimic intern nu intră în repo-ul public.

### Consecințe
**Costuri:** disciplina separării; `content-guard` și politica Actions refăcute ca la ai17hub.
**Revenim dacă:** clientul refuză codul public → B, cu CMS-ul amânat sau cu alt mecanism de protecție.

---

## ADR-0005 — CMS-ul: Decap, ca la ai17hub, livrat în M4

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** echipa (cerința: firma își administrează singură site-ul)

### Context
Firma trebuie să-și poată schimba singură textele și portofoliul, fără programator.
ai17hub are Decap 3.18.0 cu backend GitHub, proxy OAuth, CSP separat, `content-guard` și lecțiile din
decembrie (Safari, validare, rulesets). Publicarea site-ului nu depinde de CMS.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — Decap, refolosit din ai17hub | testat pe același stack | defectele cunoscute de acolo | **ales** |
| B — Sveltia CMS | interfață mai nouă | nou pentru echipă; de verificat editorial workflow | rezervă |
| C — CMS headless pe API | editare comodă | lock-in, cost | respins |

### Decizie
A, în M4, nu pe drumul critic. Conținutul stă în colecții Markdown de la M0, deci editorul se pune peste
ce există. Editorul rulează pe un mediu separat, cu secretul OAuth doar acolo.

### Consecințe
**Revenim dacă:** probele cu editorul eșuează repetat → B.

---

## ADR-0004 — Măsurarea: GA4 cu acord (Consent Mode v2, mod de bază) + Cloudflare Web Analytics

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** echipa (cerința: Google Analytics)

### Context
Cerințele includ Google Analytics, iar o campanie are nevoie de conversii. GA4 pune cookie-uri, deci
cere acordul vizitatorului înainte de încărcare. ai17hub a ales analytics fără cookie-uri și fără banner;
aici nu se poate.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — GA4 fără banner | simplu | ilegal fără acord | respins |
| B — GA4 în mod avansat (semnale fără acord) | mai multe date | trimite date înainte de acord | risc GDPR |
| C — GA4 în mod de bază (nimic înainte de acord) + banner open source găzduit de noi + Cloudflare Web Analytics fără cookie-uri | legal, 0 €, totaluri complete | două surse de cifre | **ales** |
| D — CMP comercial | conformitate „la cheie” | cost lunar | 0 €/lună |

### Decizie
C. Banner open source găzduit de noi (de exemplu `vanilla-cookieconsent`, licență MIT; alegerea finală o
face echipa), fără CDN, compatibil cu CSP-ul. Eveniment GA4 `generate_lead` la trimiterea reușită, doar
cu acord. UTM-urile intră în emailul de notificare. Tabelul de cookie-uri din politică se generează din
configurația bannerului.

### Consecințe
**Costuri:** CSP-ul se lărgește pentru domeniile Google (review `expert-securitate`). **Revenim dacă:** campania cere
remarketing — atunci intră categoria „marketing” în banner, tot cu acord.

---

## ADR-0003 — Formularul: email prin Resend, fără stocare

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** echipa (cerința: „formular legat direct la mail”)

### Context
Emailul firmei e pe Zoho. Trimiterea nativă Cloudflare (Email Routing) livrează doar către adrese
verificate și cere MX-ul Cloudflare, deci nu poate trimite confirmarea către vizitator și s-ar bate cu Zoho. ai17hub are deja fluxul testat: Turnstile, câmp-capcană,
verificarea originii, validare, Resend cu o reîncercare și cheie de idempotență, confirmare în fundal.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — Resend, fără stocare (ca ai17hub) | testat; 0 € la volumul unei firme mici | dacă emailul pică, cererea se pierde (vizitatorul vede eroarea) | **ales** |
| B — Resend + jurnal în D1 (UE) | nicio cerere pierdută | date personale stocate, retenție de gestionat | mai târziu, dacă e nevoie |
| C — serviciu de formulare terț | zero cod | date la terți, branding, limite | respins |

### Decizie
A. Contul Resend e al clientului (plan gratuit), cu domeniul sas360.ro verificat pe un subdomeniu de
trimitere; MX-ul Zoho rămâne neatins. Pe preview și local, trimiterea e simulată.

### Consecințe
**Revenim dacă:** apare un incident cu cereri pierdute sau clientul cere istoric → B.

---

## ADR-0002 — Găzduirea: Cloudflare Workers cu static assets, nu Pages

**Data:** 2026-12-14 · **Stare:** propus (se confirmă în spike-ul din M0) · **A decis:** echipa

### Context
Pentru proiecte noi, Cloudflare recomandă Workers cu static assets; Pages merge în continuare, dar
funcțiile noi apar pe Workers. ai17hub e pe Pages + Functions.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — Pages + Functions, exact ca ai17hub | testat; `_headers` sigur | platforma în care nu mai investește furnizorul | fallback |
| B — Workers static assets + Worker pe `/api/*` | recomandarea actuală; un singur deploy; Workers Logs | intrarea Worker-ului se scrie (~30 de linii); `_headers` de verificat | **propus** |
| C — alt furnizor | — | contrazice cerința și 0 €/lună | respins |

### Decizie
B, cu spike în M0: `_headers` și `_redirects` aplicate (`curl -I`), `/api/contact` prin Worker, preview pe
branch prin Workers Builds, fără secrete în GitHub Actions. Dacă spike-ul pică, A (costul întoarcerii e mic).

### Consecințe
**Câștig:** ai17hub poate folosi proba pentru propria mutare. **Revenim dacă:** spike-ul pică.

---

## ADR-0001 — Pornim din codul ai17hub, fără istoria lui, plus metoda You Protect

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** echipa, pe cerința lui Ciprian (refolosirea modulelor)

### Context
ai17hub.ro are stack-ul cerut: Astro 7, Tailwind 4, GSAP + Lenis, formularul Turnstile + Resend, JSON-LD,
`llms.txt`, robots.txt pentru roboți AI, CSP strict, CI cu porți de securitate, Decap. Istoria lui git
conține detalii comerciale ale altui client. You Protect are metoda de conținut și SEO (harta
cuvintelor-cheie, ghidul de conținut), regulile frontend și garda shift-left din `.claude/`.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — de la zero | curat | reface ce există și e testat | termenul |
| B — fork cu istoria AI17 | simplu | istorie străină, detalii comerciale în alt repo public | respins |
| C — copie la commit `d254d69`, istorie nouă, curățată de AI17 | refolosire, fără bagaj | se sincronizează manual fixurile (ex. CMS) | **ales** |

### Decizie
C. Se păstrează porțile, testele generice, mișcarea, formularul, JSON-LD, harta de rute, gărzile de build.
Se scot conținutul, textele, datele firmei, resursele vizuale și orice referință AI17.

### Consecințe
**Costuri:** fixurile ulterioare din ai17hub se aduc manual, prin decizie. **Câștig:** M0 în ~o zi, nu o săptămână.
**Licențe:** codul preluat e MIT, titular `ciprix-yp`; `LICENSE` rămâne pentru cod, iar fonturile reluate își
păstrează `OFL.txt`. Textele, fotografiile și sigla clientului nu intră sub MIT: `LICENSE` și README spun
explicit că sunt © SAS 360 SRL, toate drepturile rezervate. Fără mențiune, licența repo-ului ar putea fi
citită ca acoperind și materialele clientului, pe care nu avem dreptul să le licențiem.
