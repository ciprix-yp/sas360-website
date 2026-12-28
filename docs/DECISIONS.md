# Decizii (ADR) — Site SAS 360

Cea mai nouă sus. Un ADR există ca peste șase luni nimeni să nu redeschidă o întrebare închisă și nimeni
să nu încalce o decizie pe care n-o știa. Partea valoroasă e contextul și opțiunile respinse.
Un ADR nu se șterge: se înlocuiește cu altul, cu trimitere înapoi.

Stări: **înlocuit** (înlocuit de un ADR mai nou, indicat în stare; textul rămâne ca istoric), **acceptat** (decis), **propus** (recomandarea echipei; așteaptă decizia operatorului (Deep Logic) sau un spike).

---

## ADR-0032 — Pozele se reexportă curat, din original

**Data:** 2026-12-28 · **Stare:** acceptat (PR #67) · **A decis:** operatorul (poza `ws-receptor`, 28.12) · **Modifică:** ADR-0022 (lățimile pozelor înlocuite) și ADR-0026 (lățimile lui `top-subsol`, versiunea scanerului)

### Context
Cerința: toate imaginile să fie curate. 15 fotografii aveau defecte vizibile: la 10 cauza era compresia prea puternică, la
restul zgomotul și sursa mică.

### Decizie
- Pozele se reexportă din original, ca fișiere noi: `v2` în `public/img/foto/`, `v3` la scaner în `public/img/tehnologii/`.
  Versiunea e declarată per poză în `src/lib/foto.ts`; fișierele înlocuite se șterg (rămân în git).
- Reducere de zgomot doar unde era cazul. La `acasa-arh`, `arh-renovare`, `soc-cerc`, `ws-receptor` și scaner se face pe
  16 biți, cu dithering: varianta pe 8 biți lăsa trepte de ton.
- La `acasa-arh` cerul e netezit cu un model calculat din pixelii lui reali.
- Calitatea de compresie e aleasă per poză (la `top-subsol` mai mică, din cauza greutății).
- `ws-receptor` e alt cadru real de la același workshop („Receptorul întreg”), cu lățimile 640, 1280 și 1920. L-a ales
  proprietarul pe 28.12.2026, știind că aceeași fotografie apare și pe `/tehnologii/`, cu alt cadru.
- `top-subsol` are lățimile 640, 1280 și 1440.
- Poza scanerului are un retuș peste sigla de pe carcasă.
- La `arh-renovare`, zece pete rotunde de pe pereți (prezente și în original) sunt acoperite cu o umplere netedă calculată
  din peretele din jur, fără AI generativ; la lățimea 1280 fără dithering pe culoare, fiindcă lăsa dungi fine.
- Fără AI generativ.
- De acum, orice reexport se privește la 100 % și pe zonele netede, înainte de integrare.

### Opțiuni respinse
Mărirea fișierelor existente (nu recuperează detaliul pierdut la compresie).

### Consecințe
**Costuri:** fișiere mai grele; cel mai mare salt e la `top-subsol` (variantele mari, încărcate lazy). **Câștig:** poze fără
artefacte de compresie vizibile.

---

## ADR-0031 — Pe desktop, pozele din secțiuni stau în grila paginii

**Data:** 2026-12-28 · **Stare:** acceptat (PR #66) · **A decis:** operatorul (a cerut marginile tuturor paginilor sincronizate cu Acasă pe desktop) · **Modifică:** ADR-0026, doar de la 60rem în sus

### Context
Un audit al designerului pe site-ul live (Chrome headless, la 960, 1280, 1440, 1880 și 2560 px) a găsit margini diferite de cele de pe Acasă:
- 18 panouri cu poză ieșeau din grilă până la marginea ecranului: cu 300 px la 1880, cu poza de 1036×760. Pe pagini: 2 pe `/servicii/`,
  3 pe arhitectură, 3 pe topografie, 4 pe `/tehnologii/`, 3 pe `/workshopuri/`, 3 pe `/implicare-sociala/`;
- coloana paginilor legale și a paginii 404 era centrată (+304 px față de grilă);
- formularul avea 112/112 px în loc de 136/136;
- riglele `.svc-rows-plain` se opreau cu 197 px înainte de muchia dreaptă;
- legenda pozelor din dreapta nu pornea de la muchia vizibilă.

### Decizie (doar de la 60rem în sus)
- **Poza:** muchia exterioară stă pe muchia grilei; raport 4:3; lățimea rezultată este `min(716px, 49.5vw + 12px)`; înălțime de cel mult
  `100svh − antet − 48px`; `sticky` la antet + 24 px.
- **Panoul:** decupajul `min(4.5vw, 64px)` rămâne; panoul începe la cel puțin 112 px sub vârful pozei.
- **Alternanța** stânga/dreapta rămâne.
- **Restul paginilor:** paginile legale și 404 se aliniază la stânga grilei; formularul are 136/136; riglele ajung până la muchie, iar textul
  lor se oprește la 40em.
- **`panelSizes`** (atributul `sizes`, pentru o poză 4:3; la pozele mai late valorile cresc proporțional): `716px` de la 89rem,
  `calc(50vw + 12px)` între 60 și 89rem (49,5 rotunjit în sus), `100vw` sub 60rem.

Sub 60rem nu se schimbă nimic: poza rămâne până la marginea ecranului.

Față de ADR-0026, de la 60rem în sus, poza nu mai pornește din marginea ecranului. În CSS (`src/styles/photo-panel.css`) lățimea ei
nu e scrisă în `vw`: e 100% din coloană + 24 px + `--notch`. `vw` apare doar în `--notch` și `--inset`; prin `--notch`, o mică parte din
lățimea pozei depinde de ecran. `49.5vw + 12px` e lățimea randată; `sizes` emite `calc(50vw + 12px)`.

### La implementare (PR #66)
- Contractul de ancore (`tests/anchor-offset-contract.test.mjs`) are o bandă nouă `lg` (de la 960 px), cu limita golului de 5rem.
- Padding-ul paginilor legale și al paginii 404 a trecut din `style` inline în clase.
- De la 60rem s-au schimbat și valorile: sus, legal 100 → 149 px și 404 140 → 149 px; jos, 80 → 136 px la ambele.

### Consecințe și limite
- Măsurat pe build la 960–2560 px: abatere maximă 0,016 px. Sub 60rem (390, 768, 959 px): 0 elemente diferite față de site-ul live.
  Limitele de mai jos sunt de pe prototip sau calculate.
- Neverificat în Safari și Firefox.
- La ferestre sub aproximativ 620 px înălțime și peste 1424 px lățime, decupajul poate atinge vârful ghidonului georadarului (~3 px, calculat).
- `#educatie` păstrează cel mai mare gol deasupra titlului, fiindcă panoul are doar titlu: la 1880 px, de la vârful pozei la textul
  titlului sunt 449 px (înainte: 635 px).

---

## ADR-0030 — Clădirea „Bucla” înlocuiește „Spirala” în scena Macheta

**Data:** 2026-12-23 · **Stare:** acceptat; publicarea așteaptă aprobarea · **A decis:** operatorul (alegerea conceptului) · **Schimbă:** ADR-0020 (clădirea) · **Precizează:** ADR-0021 (ce se construiește în buclă)

### Context
„Spirala” este înlocuită pentru o amprentă la sol mai mare și o compoziție orizontală. Dintre trei concepte (Bucla,
Straturile, Relieful) a fost ales Bucla, cu brațul lung scurtat.

### Decizie
- **Clădirea:** o singură aripă care pornește din teren, urcă în jurul unei curți și se termină într-un braț în consolă.
  Contur 472 × 352 unități (1 unitate = 1/1000 din lățimea machetei), aripă lată de 102, cota maximă 84; consola are 90 de
  unități. Geometria sunt 17 corpuri convexe (8 de sticlă, 8 plăci de acoperiș, placa de sub consolă), 56 de fețe desenabile (fără tavanul sticlei)
  (`BUILDING` și `building()` din `src/lib/macheta-geometry.js`).
- **Terenul:** o parcelă cu laturi drepte și șase foi; curbele de nivel taie un singur versant (`src/lib/macheta-terrain.js`,
  rulează doar la build). Ridicarea dintre foi e de 15 unități pe ecran (1,5cqw), aceeași pe telefon și desktop; muchia, 7.
  Axa orbitei e centrul foii.
- **Desen:** o singură funcție, `paint()` din `src/lib/macheta-paint.js`, pentru SVG-ul din pagină, poster și canvas (ordinea
  corpurilor, umbre, clase de culoare legate de tokeni; `t0…t5` pentru acoperișurile înclinate).
- **Umbre:** umbra urmează partea construită a fiecărui corp, deci crește și se stinge odată cu el; umbrele unui apel se umplu o
  singură dată (fără cumulare). Cât clădirea e neterminată, umbra de sol cade doar în afara pereților; pereții de pe teren o
  aruncă de la aceeași cotă, iar plăcile de acoperiș o lărgesc de pe fața de sus a pereților abia după ce aceștia sunt întregi
  (altfel streașina lasă pete desprinse).
- **Posterul:** `public/img/macheta.v3.svg` (nume nou, din cauza cache-ului). `macheta.v2.svg` rămâne pentru paginile aflate în
  cache; se poate șterge la o livrare ulterioară.
- **Imaginea de distribuire:** `public/img/og/sas360-og.v4.png`, cu clădirea nouă (`og:image` în `BaseLayout.astro`).
  `sas360-og.v3.png` rămâne servit, pentru previzualizările deja distribuite.

### Ce rămâne din 0020 și 0021
Cronologia (`END` 4800 ms, ciclul 1 = 9670 ms, următoarele 8870 ms, unghiul de hero la 6150 ms), bucla, orbita (4°/s plus cel
mult 40° din scroll), poarta de mișcare, plasele de siguranță, reduced-motion și excepția de la WCAG 2.2.2.

### Nașterea
Inițial: 19 trepte de opacitate pe corp întreg. Înlocuite (tot 23.12) fiindcă suprafața apărea înaintea punctelor, în salturi și
cu pauze. Acum fiecare loc al clădirii are un moment `T` în [0, 1] (`GROW`, `growAt`), liniar pe fiecare corp și continuu la
îmbinările acoperișului; un singur parametru, `tau`, parcurge câmpul:
- opacitatea locală = `clamp((tau − T) / BAND)`, pe canvas un gradient liniar pe fiecare față;
- punctul din loc aterizează înaintea suprafeței (cel puțin `EARLY` în unități de `tau`, cel mult încă `LEAD` ms);
- pereții cresc de jos în sus pe toată amprenta, acoperișul pornește de pe pereții de afară și se închide spre curte, consola
  crește odată cu aripa ei;
- ritmul (`PACE`) e calibrat ca aria să crească uniform: cel mult 4% din total la 40 ms;
- suprafața crește între `GROW0` 1400 ms și `GROW1` 4350 ms; punctele se termină la 4650 ms, ca înainte;
- dizolvarea e același câmp, parcurs invers (`DPRE` 60 + `DFRONT` 1540 + `DRISE` 320 = 1920 ms, ca înainte);
- punctele sunt pe toate fețele (și cele din spate) și se desenează imediat după corpul lor; cât clădirea e neterminată se văd
  și fețele interioare ale pereților.

Raza scanerului parcurge continuu clădirea și se stinge între 2000 și 2400 ms (`T_BEAM1`, `BEAM_D`): trepiedul și raza
stau în curte și se sting pe măsură ce pereții cresc în fața lor.

Respinse: tăierea orizontală (acoperișul, aproape plat, ar apărea dintr-odată) și frontul unic de-a lungul buclei (silueta
parțială nu se citește ca o clădire).

### Scenă mică (sub 360 px lățime a scenei)
Hașura acoperișului nu se desenează. Conturul: pe canvas, minimum 1 px fizic (`SMALL_SCENE` în
`src/scripts/macheta-tower.js`); pe SVG, 0,6 px CSS (`@container` în `src/styles/macheta.css`), adică 1,2 px fizici la dpr 2
și 0,6 la dpr 1.

### Invariante (păzite în `tests/macheta-building.test.mjs` și `tests/macheta-poster.test.mjs`)
| Invariantă | Prag |
|---|---|
| Clădirea rămâne în conturul terenului **pe ecran**, la 360 de unghiuri | marjă ≥ 4 unități |
| Lățimea vizibilă / (cota maximă a clădirii · sin 56°), la 360 de unghiuri | ≥ 2 |
| Ordinea de desen: sortare topologică pe perechi | 0 cicluri, 0 corpuri întrepătrunse; verificată și prin adâncime |
| Suprafața crește și se dizolvă continuu, la 24 de unghiuri, cu și fără pereții din spate | salt ≤ 4% la 40 ms; la naștere, fără pauze |
| Fiecare punct aterizează înaintea suprafeței din locul lui (`tests/macheta-nor.test.mjs`) | toate fețele |
| Scena nu e tăiată | în 1000 × 900 |
| Posterul arată culorile canvasului la 0° (pe puncte eșantionate) | 0 diferențe |
| Plafonul posterului | ≤ 16.384 B (neschimbat) |

La `9b5ce97`, scribul a recalculat din cod: marja minimă 4,67 (la 40°), raportul minim 5,07 (la 130°; specificația de design
dădea 4,9).

La `7c9781e`, QA a confirmat: 1362 de teste, `test:screen` 893 de verificări cu 0 căderi, chunk-ul `MachetaScene` 22.008 B.

După corecturile de la QA, review și design (măsurat de executant): 1368 de teste, din care 36 de geometrie, poster și
cronologie; `test:screen` 893 de verificări, 0 căderi; chunk-ul `MachetaScene` 22.759 B (10.258 B gzip; plafoane 25.600 și
11.392); posterul 16.028 B; CLS 0,0000 și LCP 1476–1480 ms, emulat.

Cu nașterea continuă (măsurat de executant): 1383 de teste; chunk-ul `MachetaScene` 24.604 B (11.124 B gzip; aceleași
plafoane); posterul neschimbat (16.028 B). Salt maxim la 40 ms, pe toate cele 360 de unghiuri, la pas de 1 ms, cu și fără
pereții din spate: 2,47% la naștere și 3,88% la dizolvare. Măsura e suma arie × opacitate a fețelor văzute de cameră, fără
ocluzie, ca procent din totalul lor la același unghi.

### Opțiuni respinse
| Opțiune | De ce nu |
|---|---|
| „Spirala” (turnul din ADR-0020) | înlocuită: amprentă la sol mai mică și compoziție verticală |
| „Straturile”, „Relieful” | neales |

### Limite cunoscute
- Neprobat pe Safari, Firefox și telefoane reale.
- Conturul foilor are 1,25, ca înainte; posterul de referință al designului are 2.

---

## ADR-0029 — Hero-ul și CTA-ul încap în primul ecran pe telefon și tabletă, pe toate paginile

**Data:** 2026-12-22 · **Stare:** acceptat · **A decis:** operatorul (cerința și direcția); detaliile sunt ale echipei · **Modifică:** ADR-0021 (așezarea de pe mobil și raza minimă a orbitei)

### Context
Macheta avea înălțimea dată doar de lățime (10:9, 112% din ecran). La toate mărimile verificate sub 960 px butonul „Discută cu noi”
era mult sub primul ecran (de ex. baza lui la 880 px pe un ecran vizibil de 659 px). Subpaginile aveau aceeași problemă.

### Regula (sub 60rem, pe toate paginile cu CTA în hero)
- Baza CTA-ului principal (pe Contact, rândul telefonului) stă în primul ecran, cu cel puțin 12 px rezervă.
- Spațiile și H1 din hero au un singur loc, `src/styles/global.css`: `--hero-gap`, `--hero-pad`, `--hero-h1`. `hero.css` și
  `servicii.css` doar le citesc.
- Excepții: paginile legale și 404 (nu au CTA în hero).
- Poarta: `pnpm test:screen` (`scripts/first-screen.mjs`), rulată și în CI.

### Acasă (`src/styles/hero.css`, doar CSS)
- Primul ecran = `100svh − --nav-h − 1rem` (rezervă `vh`). `svh` (nu `dvh`): mărimea nu se schimbă când barele browserului se ascund.
- Macheta stă tot sus și primește ce rămâne după etichetă, H1, textul de intrare și CTA: cel puțin 150 px, cel mult 112% din lățimea
  ecranului (mărimea de dinainte). Înălțimea o dă un pseudo-element al grilei, deci fără JS și fără salt de aspect.
- Al doilea paragraf stă vizual sub CTA la toate mărimile de sub 60rem. Ordinea din DOM, de citire și de focus nu se schimbă.
- Scena mai îngustă decât ecranul nu se decupează lateral: `.model` nu mai taie pe laturi, decupajul e la marginea ecranului, iar
  grila de fundal stă pe `.hero-media`.
- Orizontală (înălțime ≤ 32rem): text și machetă alături, H1 de 2rem. Grila de fundal stă doar în coloana machetei, până la
  marginea ecranului. Pe orizontală mică (sub 45rem lățime, de ex. 667×325) sau foarte joasă (sub 50rem lățime și cel mult
  22.5rem înălțime; sub 60rem și cel mult 20.625rem) textul ia toată lățimea, macheta trece sub el, grila pe toată lățimea.
- Portret scund (≤ 32.5rem): macheta trece sub CTA.
- H1 coboară la 2rem la înălțimi ≤ 36rem și la 1.5rem pe orizontală mică sau foarte joasă și pe portret îngust și scund
  (≤ 24.499rem lățime, ≤ 34rem înălțime). Pe orizontală foarte joasă introducerile subpaginilor au line-height 1.4.
- Fără unități `cqh` (Safari < 16) mărimea machetei vine din `--w`, calculată din `svh` (rezervă `vh`), deci CTA-ul rămâne în
  primul ecran și tabla nu se revarsă în secțiunea următoare.

### Subpaginile (`src/styles/servicii.css`, fără schimbări de markup)
Spațiile din hero se strâng după aceiași jetoane. Pe orizontală textul ia toată lățimea; H1 are mărimea din `--hero-h1`. Pe
Topografie poza de sub hero a ajuns în primul ecran și e elementul LCP: e `eager` și are o variantă de 960 px (LCP local
2854 ms → 2178 ms, limita 2500).

### Fonturile din hero (fără salt de aspect)
Inter 400, Inter 500 și Space Grotesk 700 au `font-display: optional` și preload; Space Grotesk 600 și Plex rămân `swap`. Dacă un font
din hero nu ajunge până la prima afișare, pagina rămâne cu rezerva la acea vizită și fontul intră din cache la pagina următoare.
Motivul: cu `swap`, butoanele din hero treceau de pe un rând pe două la schimbarea fontului și micșorau macheta (CLS 0,21 la
356×553). Costul: un preload în plus (18,7 KB). Safari și Firefox așază textul cu rezerva și în primele ~100 ms,
deci „Inter Fallback” 500 are `size-adjust: 108.3%`: pe telefon rândul butoanelor se rupe la aceeași lățime cu ambele fonturi.

Compromisuri și limite:
- Metricile rezervei: „Inter Fallback” a trecut de la 105,8% la 106,2% (400) și are 108,3% (500).
- `optional`: la o primă vizită foarte lentă, pagina rămâne cu fontul de rezervă până la pagina următoare.
- La rotirea telefonului pot apărea cadre goale în scenă (D2): cauza nu e stabilită și nu e tratată aici.
- Fonturile au cache de o oră, apoi se revalidează: pe o rețea lentă, un vizitator care revine poate vedea iar fontul de rezervă.
- Costul LCP la prima vizită pe Acasă (măsurat local): 4G rapid 276 → 308 ms, 4G lent 1324 → 1416 ms, 3G 4656 → 5060 ms.
- Firefox cu Arial instalat, fereastră îngustă și rețea lentă: rândul butoanelor poate sări de la 48 la 106 px.

### Abateri de la specificația de design (acceptate de șeful de design)
| Abatere | Motivul |
|---|---|
| `--hero-h1: 2rem` și la lățime ≤ 21rem cu înălțime ≤ 38rem | la 320 px butonul ieșea din ecran între 576 și 608 px înălțime |
| Pragul de portret scund: 32.5rem, plus (≤ 21rem și ≤ 34rem) | la 481–577 px înălțime CTA-ul ieșea sau pierdea rezerva |
| Orizontală foarte joasă (≤ 22.5rem sub 50rem lățime; ≤ 20.625rem sub 60rem): o coloană, macheta sub text, `--hero-gap` de la .125rem, H1 1.5rem | între praguri CTA-ul ieșea din ecran |
| Pe orizontală tabla are `89cqw`, nu toată coloana | altfel apare derulare orizontală |
| Regula de padding pentru butoane înguste țintește `.btn-primary` | butoanele secundare rămân cu padding-ul lor |

### Limite cunoscute (acceptate)
Plaja susținută (lățime sub 960): portret de la 320 lățime și 480 înălțime; orizontală: 480–567 de la 360 înălțime,
568–739 de la 320, 740–959 de la 300.

În afara ei CTA-ul poate trece de limită (lățime × înălțimi, orizontală):

| Pagina | Lățime × înălțimi | Depășire |
|---|---|---|
| Implicare socială | 480–523 × 300–356 | până la 38 px |
| Implicare socială | 524–540 × 300–315 | până la 16 px |
| Tehnologii | 480–507 × 300–353 | 36 px |
| Tehnologii | 508–612 × 300–313 | 13 px |
| Tehnologii | 640–729 × 300–302 | 3 px |
| Servicii | 480–586 × 300–315 | până la 16 px |
| Acasă | 480–482 × 300–307 | până la 8 px |
| Arhitectură | 480–561 × 300–302 | 2,5 px |

### Opțiuni respinse
| Opțiune | De ce nu |
|---|---|
| Mărimea scenei calculată în JS | salt de aspect și încă un ascultător; CSS-ul ajunge |
| `dvh` | scena ar sări când se ascund barele browserului |
| Text mai mic sau paragraf ascuns | niciun text nu se micșorează și nu dispare |
| CTA lipit jos | alt element pe ecran; cerința e ca hero-ul să încapă |

### Consecințe
- Pe ecranele scunde macheta e mică (150–200 px la 360×560 și 375×553).
- Raza minimă a orbitei e 240 px sub 60rem (400 de la 60rem): scena e mai mică, iar cu 400 px nu se mai vedeau cele 40°.
  Orbita vizibilă: 40° când scena are cel puțin 240 px; aproximativ 25–33° la 150–200 px; panta maximă ~0,17°/px,
  plafonată la 90°/s. Scena se remăsoară la `ResizeObserver` și `document.fonts.ready`.
- Verificat doar în Chrome headless cu mărimi estimate ale zonei vizibile, nu pe Safari sau pe telefoane reale.

---

## ADR-0028 — Emailurile formularului: designul E2 (antet grafit), HTML și pentru notificare, cu text ca plasă de siguranță

**Data:** 2026-12-21 · **Stare:** acceptat · **A decis:** operatorul, varianta „E2, antet grafit” dintre două machete (E1 antet deschis, E2 antet grafit).

### Context
Emailurile (confirmarea către vizitator, notificarea către echipă) erau text sau HTML fără brand. Site-ul și formularul sunt live: o cerere pierdută e cel mai grav defect, deci orice schimbare trebuie să lase notificarea să plece chiar dacă HTML-ul nu se poate genera.

### Decizie
- **Design E2:** antet grafit cu logo (PNG 1200×256 afișat la 600×128, `public/img/email/email-antet-grafit.v1.png`, adresa absolută dintr-o singură constantă, `EMAIL_HEADER_IMG` în `server/email-html.js`), card de 600 px, mod întunecat pentru clientele care citesc `prefers-color-scheme`. Singura imagine permisă e antetul; fără fonturi web, pixeli, parametri în adrese sau resurse de la terți.
- **Confirmarea:** textul aprobat, subiectul și varianta text rămân identice (teste litera cu litera). Adăugat doar în HTML: emailul și telefonul firmei în subsol, din `src/lib/contact.ts`; adresa din text devine link.
- **Notificarea:** HTML nou (telefon și email apăsabile, mesajul într-un panou), plus textul simplu exact ca înainte. Etichetele de interes și serviciu vin din `src/i18n/ro.json` (aceleași ca în formular). Rândurile fără valoare la serviciu și companie lipsesc din HTML și rămân cu „-” în text. Workshopul apare cu dată românească și id; o valoare invalidă rămâne marcajul fix.
- **Module:** `server/email-html.js` (cadru, `esc`, `mailHref`, `telHref`, `safeHtml`), `server/confirm-email.js`, `server/notify-email.js`; `server/lead.js` nu primește șablon.
- **Siguranță:** un singur helper de escapare (text și atribute, scoate și caractere bidi/zero-width); `mailto:`/`tel:` doar din valori validate, cu partea locală codificată; fără telefon valid nu există link.
- **Plasă de siguranță:** dacă generarea HTML aruncă, emailul pleacă ca text simplu, iar eroarea se loghează doar cu numele ei, fără date personale (`safeHtml`).
- **Respingerea HTML-ului de către Resend:** la notificare, dacă Resend răspunde 400 sau 422 chiar la prima încercare (corp respins sigur, nu a plecat nimic) și corpul avea `html`, se retrimite O SINGURĂ dată doar ca text, cu cheia `lead-notify-<id>-text` (aceeași cheie cu alt corp ar da 409). Niciodată la timeout, 5xx, 401, 403, 409 sau 429; după o reîncercare la timeout/5xx nu se mai retrimite. Retrimiterea text are O SINGURĂ încercare (`maxAttempts` 1 în `sendEmail`), fără reîncercarea internă: cel mult 2 trimiteri ale notificării. Timpul maxim, din constantele din cod (`FETCH_TIMEOUT_MS` 8 s, `RETRY_DELAY_MS` 1 s): siteverify 8 s + max(prima trimitere cu două încercări 8 + 1 + 8 = 17 s; prima încercare 8 s + retrimitere text 8 s = 16 s) = 25 s, sub cele 30 s la care renunță clientul (`src/lib/lead-form.js`); testat cu ceas simulat pe 7 secvențe. Compromis: dacă varianta text primește 5xx sau expiră după un 422, cererea dă eroare vizibilă (500), fără a treia încercare, deși HTML-ul fusese respins deja. Se loghează doar statusul. Confirmarea nu primește retrimitere.
- **Taiere pe code points:** previzualizarea și subiectul se taie pe code points (nu unități UTF-16), iar `safeHtml` aplică `toWellFormed()`: un surogat izolat în corpul JSON ar putea fi respins de Resend și cererea s-ar pierde.
- **Anti-phishing în HTML:** eticheta „Nume” deasupra numelui din titlu, iar „Mesajul vizitatorului:” deasupra panoului (textul simplu rămâne cu „Mesaj:”), ca un nume sau un mesaj să nu poată imita titlul cererii.
- **Imaginea antetului nu se șterge niciodată:** emailurile deja trimise o încarcă de pe site. O schimbare de imagine = fișier nou (`.v2.png`), `.v1` rămâne în `public/img/email/`.
- **Idempotența Resend:** cheia notificării e `lead-notify-<id cerere>` și id-ul e unic per cerere: după deploy, o notificare nu poate primi 409 din cauza corpului nou. Confirmarea are cheie pe casuță, 24 h: o casuță care a primit o confirmare cu corpul vechi în ultimele 24 h și trimite din nou după deploy primește 409 `invalid_idempotent_request`, tratat deja silențios (confirmarea se omite, cererea rămâne 200).

### Opțiuni respinse
- Antet deschis (E1): neales de operator.
- Imagini de la terți sau SVG: nesuportate de clientele de email.
- HTML în `lead.js`: ar fi mărit modulul de validare; șabloanele stau separat.

### Consecințe
HTML-ul are cca. 7–10 KB (sub 40 KB chiar la mesajul maxim). `server/notify-email.js` importă `src/i18n/ro.json` (cca. 15 KB în Worker); `server/confirm-email.js` importă `src/lib/contact.ts`.

---

## ADR-0027 — Pagina Workshopuri: calendar cronologic, grupare la build corectată în browser, adrese noi pentru Workshopuri și Implicare socială

**Data:** 2026-12-21 · **Stare:** acceptat; publicat 2026-12-21 (ambele pagini live, textele aprobate; vezi „Stare la publicare”) · **A decis:** cererea operatorului („încă două pagini acolo sus”: Workshopuri cu calendar și înscriere, Implicare socială); interpretările echipei sunt marcate mai jos · **Modifică:** ADR-0012 (adresele `education` și `socialImpact`), ADR-0024 (re-măsurarea antetului)

### Context
Meniul are acum două elemente (Servicii, Tehnologii). Cererea adaugă încă două: Workshopuri (cheia `education`) și Implicare socială (cheia `socialImpact`). Adresele vechi (`/educatie/`, `/impact-social/`) nu fuseseră publicate, deci nu cer redirect.
Singurul workshop real e cel din 11.12.2026 (trecut); nu există workshopuri viitoare, iar ora lui rămâne nepublicată, fiindcă ora nu e confirmată.

### Decizie
- **Rute:** `education` → `/workshopuri/` (`live`), `socialImpact` → `/implicare-sociala/` (`live`). Etichete: „Workshopuri”, „Implicare socială”. Ordinea meniului: …, Workshopuri, Implicare socială (`MENU_KEYS`: `education` înaintea lui `socialImpact`).
- **Date:** colecția `workshops` (câte un fișier per workshop, schemă strictă: titlu, dată, oră de început/sfârșit opționale, loc, localitate, pentru cine, `inscrieri` = `deschis` | `complet`, rezumat, plus `stare` editorială). Câmpul de înscrieri nu se numește `stare`, ca să nu se confunde cu poarta editorială.
  Ciornele `workshops` nu se listează în producție, dar o listă goală NU oprește build-ul (spre deosebire de `services`/`projects`): calendarul fără evenimente viitoare e o stare normală (`FILTERED_COLLECTIONS` în `content-gate.ts`). Textul paginii (`pages/education.ro.md`) trece prin aceeași poartă D9 și e `aprobat` (2026-12-21).
- **Calendar:** listă cronologică, nu grilă de lună (puține evenimente, citit ușor pe telefon); data e elementul grafic dominant. Două grupe: „Ce urmează” și „Au avut loc”; cu zero evenimente viitoare apare un mesaj cu îndemnul de înscriere.
- **Grupare:** site-ul e static, deci un workshop trece în trecut fără build nou. Gruparea se face la build și se corectează în browser cu aceeași funcție (`src/lib/workshops.ts`), după ziua din Europe/Bucharest (nu UTC, nu fusul vizitatorului). Granularitatea e ziua: workshopul din ziua curentă rămâne „ce urmează” până la sfârșitul zilei (interpretare a echipei: ora e opțională și nu mută un eveniment în trecut). Fără JS, pagina rămâne corectă ca la build.
- **Înscriere:** formularul din pagină (`#inscriere`, varianta `workshop` a formularului comun, ADR-0013); butoanele preselectează workshopul prin `?workshop=`, iar „Anunță-mă când stabiliți data” duce la opțiunea fără dată. Butonul din hero duce la primul workshop încă deschis. Măsurare: `cta_id` `participa_educatie` (existent), `cta_loc` nou `calendar`.
- **SEO:** `Event` JSON-LD (`event()` în `seo.ts`) doar pentru workshopuri viitoare cu toate câmpurile cerute (nume, descriere, dată, loc, localitate); fără stradă (ADR-0016).
- **Antet:** cu 3 și cu 4 elemente (al 4-lea simulat) meniul stă în rând de la 1120 px; măsurat în Chrome la 1120, 1280 și 1440 px: fără depășire, fără rupere de rând, cu 227 px liberi între siglă și meniu la 4 elemente și 1120 px. Pragul rămâne 1120 px. Sub prag, planșa Cortina (390, 768, 1119 px) se deschide și se închide cu 3 și 4 elemente.
- **Mișcare:** același schelet ca Tehnologii/Servicii (hero static, secțiuni, `data-reveal`, `data-reveal-stagger`, tokenii v2); `/workshopuri/` intră în lista paginilor din `pnpm test:motion`.

### Consecințe
- Un workshop mutat în trecut în browser nu primește animație de apariție (primește direct `is-revealed`).
- Textul paginii e cel aprobat (fără oră și fără denumirea „Academy”; partenerul evenimentului din 11 decembrie, Skygrid, e numit în secțiunea workshopului din `education.ro.md`).
- Ziua din Europe/Bucharest se calculează cu `Intl` (fus orar IANA); un browser fără ICU de fusuri ar cădea pe gruparea de la build.

### Completare (lotul 3a, 2026-12-21)
- **Rută:** `socialImpact` (RO) trece pe `live`; pagina `/implicare-sociala/` apare în meniu după Workshopuri, în sitemap și în `pnpm test:motion`. Textul: `pages/socialImpact.ro.md` (doar varianta fără nume a ciornei; numele instituțiilor beneficiare nu intră în repo-ul public). Cheia rutei e camelCase, deci `keyFromFilePath` acceptă camelCase (nu și majusculă la început).
- **Proiecte:** colecția `implicare` (un fișier per proiect, `src/content/implicare/`), componenta `ProjectBlock.astro` cu aceleași clase ca rândul din calendar (`workshopuri.css`). Un câmp opțional fără valoare nu se afișează (`src/lib/implicare.ts`, schema respinge și șirurile goale). Starea (Planificat, În desfășurare, Scanare realizată, Încheiat) e text în chenar. Ciornele nu se listează în producție, iar pagina live fără nicio intrare aprobată oprește build-ul (`PAGE_COLLECTIONS`).
- **Workshopuri:** textul paginii, microtextele calendarului (etichete, „Locuri ocupate”, „Încheiat”, „Vezi ce am prezentat”, numele accesibil al butonului) și titlul/descrierea Google vin din ciorna finală; câmp nou `participare` (și `detalii`, opțional) în colecția `workshops`.

### Stare la publicare (2026-12-21)
- Ambele pagini și intrările lor (`pages/education`, `pages/socialImpact`, cele 3 proiecte `implicare`, workshopul din 11.12) sunt `stare: aprobat`, `aprobatLa: 2026-12-21`, la cererea operatorului.
- Pozele (ADR-0026, „Panoul”) stau, pe `/implicare-sociala/`, în secțiunile `#educatie`, `#cladiri` și `#ce-ne-propunem`, iar pe `/workshopuri/` în trei secțiuni (`#workshop-11-decembrie-2026`, `#ce-inveti`, `#pentru-cine`); adresele `/workshopuri/` și `/implicare-sociala/` sunt în registrul `published-urls.json` (acum fiecare pagină live e înghețată) și în Lighthouse CI.
- Formatorii `Intl` din `workshops.ts` se creează la prima folosire; corecția din browser rămâne pe starea de la build dacă ziua nu se poate calcula. Ordinea la aceeași dată: `oraStart`, apoi id, identică la build și în browser. `startDate` din JSON-LD poartă offset-ul Europe/Bucharest, iar descrierea evenimentului e rezumatul afișat în pagină.
---

## ADR-0026 — „Panoul”: același cadru pentru toate pozele

**Data:** 2026-12-21 · **Stare:** acceptat (lansare 21.12); de la 60rem în sus, modificat de ADR-0031 (PR #66); lățimile lui `top-subsol` și versiunea scanerului, modificate de ADR-0032 (PR #67) · **A decis:** operatorul („B, Panoul”, din trei direcții prototipate) · **Modifică:** ADR-0022 (tiparele A, B și D, colțurile rotunjite) · **Completează:** ADR-0025

### Context
Pozele stăteau în coloana de text, fiecare cu alt tipar (bandă, lateral, pereche), cu colțuri rotunjite și lățimi diferite. Operatorul a respins
integrarea lor cu textul și a cerut un singur cadru vizual, pe toate paginile cu poze.

### Decizie
- **Panoul:** poza pornește din marginea ecranului, iar textul stă pe un panou de culoarea paginii care îi decupează colțul. Fără umbre, chenare sau colțuri rotunjite.
- **Alternanța** (stânga, dreapta) vine din ordinea secțiunilor cu poză (`panelClasses`), nu din hartă. Harta `PLACEMENTS` spune doar ce poză are o secțiune.
- **Geometria** (`src/styles/photo-panel.css`): coloane de grilă, fără lățimi în `vw`, ca bara de derulare vizibilă să nu producă derulare orizontală.
  De la 60rem poza rămâne lipită (`position: sticky`) cât se citește textul secțiunii; sub 60rem stă deasupra textului.
- **Panoul e un pseudo-element static:** titlul se mișcă la intrare (ADR-0025), decupajul nu.
- **Acasă:** perechea de servicii are poza sus, iar panoul cu numărul și pictograma îi decupează colțul din stânga jos.
- **/tehnologii/:** echipamentele stau în același cadru, cu legendele și `alt`-urile neschimbate (legenda sub poză; pe telefon, primul rând din panou);
  tripticul ocupă toată grila paginii. Poza scanerului e un decupaj nou (`scaner-slam-01.v2`), fără scaune și masă, cu literele de pe carcasă estompate.
- **Punctul de interes** al fiecărei poze stă în CSS (`global.css`, pe `data-foto`; echipamentele în `tehnologii.css`), fiindcă CSP nu permite stiluri inline.
- **`sizes`** se calculează din geometria panoului și din raportul pozei (`panelSizes`): de la 60rem, o poză mai lată decât cadrul se desenează mai lată
  decât el. Sub 60rem rămâne `100vw`, ca un telefon cu DPR 3 să ia varianta de 1280, nu pe cea de 1920.
- **Trei lățimi** (640 / 1280 / 1920, respectiv 640 / 960 / 1440) la pozele din panouri; `top-subsol` rămâne la două (sursa nu are mai multă claritate).

### Opțiuni respinse
- **A și C** din prototip (`proto/cadre-foto`, doar ca referință).
- **Păstrarea tiparelor pe secțiune:** fiecare poză nouă ar fi cerut o decizie de așezare.

### Consecințe
- O poză nouă înseamnă un rând în `PLACEMENTS` și, dacă e nevoie, un punct de interes.
- Nu s-a verificat în Safari și nici pe un iPhone real (doar Chrome headless).

---

## ADR-0025 — Sistemul de mișcare v2: un singur set de jetoane, coregrafie pe secțiune, hero static

**Data:** 2026-12-19 · **Stare:** acceptat (lansare 22.12) · **A decis:** operatorul a aprobat planul din audit („Aplică tot, cu recomandările”); interpretările echipei sunt marcate mai jos · **Modifică:** ADR-0009 (standardul REVEAL), ADR-0021 (orbita), ADR-0022 (durata imaginii, tripticul la încărcare) · **Completează:** ADR-0014, ADR-0024

### Context
Auditul de mișcare (baza `c75c8ca`, Chrome headless, DPR 1, rotiță ~500 px/s, 6 pagini la 390 și 1440 px) a găsit:
- **Două curbe și trei durate** pentru aceeași intrare (REVEAL 650 ms `power3.out`, imaginea 1,2 s, cortina 0,9 s), deci cortina și imaginea se terminau separat.
- **Elemente „în ecran, dar invizibile”** 350–500 ms la 1440 px și 350–400 ms la 390 px: declanșatorul la `top 88%` (valoarea veche, `git show c75c8ca:src/lib/motion-system.ts`) lăsa titlul ~270 ms în ecran înaintea pornirii,
  iar elementele aceleiași secțiuni porneau fiecare de la declanșatorul lui, fără ordine (titlu, text, listă).
- **Hero animat de două ori** (`pageEnter` și REVEAL), cu clipiri la încărcare.
- **Tripticul C de pe /tehnologii/** pornea după încărcarea modulului: 22 de cadre în care imaginea se vedea și apoi era acoperită de cortină.
- **Orbita machetei:** 60° pe o rază de ~200 px (390) / ~400 px (1440), până la 164,7 °/s cu rotița și ~470 °/s la salturi, plus două netezirii suprapuse (Lenis și τ propriu).
- **Valori literale** de durată și curbă răspândite în CSS și JS, fără paritate verificată.

### Decizie
- **Jetoane** în `@theme` (`src/styles/global.css`), oglindite în `MOTION` (`src/lib/motion-system.ts`), cu test de paritate (`tests/motion-tokens.test.mjs`):
  `--ease-signature` = `power4.out`, `--t-enter` 600 ms, `--t-media` 900 ms, `--rise-lead` 24 px, `--rise-support` 12 px, `--beat` 80 ms,
  `--beat-list-1..3` 60 / 50 / 40 ms, plus `--t-sheet-*` pentru meniu (durata meniului din ADR-0024 nu se schimbă).
- **O singură curbă de intrare.** Media (cortina și imaginea) ține 0,9 s și cele două se termină împreună.
- **Hero static** pe toate paginile: `pageEnter` a fost scos.
- **Coregrafie pe secțiune** (`planSection`): un singur declanșator pe secțiune, la `top 96%`, pe blocul cu `at` minim din primul ecran
  (35% din viewport); ordinea titlu 0 → text și media +80 ms → listă +160 ms, cu pauze 60 / 50 / 40 ms; dedesubt, loturile urmează planul secțiunii (`planBatch`, aceleași roluri și `riseFor`), pornite de la 0, total ≤ 310 ms (0 / 80 / 160 / 220 / 270 / 310).
- **Tripticul C la încărcare:** o poartă în `<head>` (`public/js/macheta.v1.js` pune `motion-ok`) ține cortinele peste imagini de la primul cadru;
  plasa CSS `curtain-failsafe` le retrage singură dacă modulul nu rulează, la ~1,1 s DE LA PORNIREA ANIMAȚIEI CSS (nu de la încărcarea paginii: animația
  pornește după TTFB și parsare). Decizia modulului vine din ceasul animației, nu din `performance.now()` (`failsafeState`): fără progres și `currentTime`
  sub `--t-media` (900 ms) = plasa n-a pornit, tripticul se animă; fade în curs = se așteaptă `finished`, apoi `is-revealed` și `js-motion` (fără salt de opacitate);
  terminată (`progress` 1) = grupul e marcat `is-revealed` fără animație. Timpul paginii rămâne rezervă doar dacă nu există nicio animație a plasei.
- **Orbita machetei:** 40° când scena are cel puțin 240 px; aproximativ 25–33° la 150–200 px; panta maximă ~0,17°/px, plafonată la 90°/s (R = min(ieșirea hero-ului, ieșirea scenei), minim 240 px sub 60rem și 400 px de la 60rem, ADR-0029), o singură netezire (`slewOrbit`).
- **Lenis:** ticker-ul GSAP conduce Lenis; `window.lenis` rămâne expus pentru meniu.
- **Garda de literale:** `tests/motion-guard*` respinge duratele, curbele și decalajele literale în CSS, JS și clase Tailwind (inclusiv `duration-[…]`, `delay-[…]`
  și `duration:` / `delay:` / `stagger:` numerice în cod). Excepții, fiecare legată de fișier: `src/styles/macheta.css` și `src/scripts/macheta-*.js` (categoria
  separată, ADR-0014/0021), `new Lenis({ duration })` doar în `src/layouts/BaseLayout.astro`, obiectele sursă `MOTION` / `CHOREO` / `REVEAL` / `MEDIA` doar în `src/lib/motion-system.ts`.
- **Decis de echipă:** `/contact/` rămâne static (formularul se folosește imediat; planul nu-l menționa).
- **Interpretări ale echipei (de confirmat de operator):** „40° vizibili” legat de ieșirea scenei, nu doar a hero-ului;
  pragul `top 96%` (ales prin măsurare: la 92% primul rând al unei liste lipite de titlu ajungea la 367 ms).

### Consecințe
- Golul „în ecran, dar invizibil” rămâne de ~100–250 ms la ~500 px/s (măsurat 183–250 ms; pragul e 300 ms).
- Primul ecran al secțiunii se calculează o dată, la inițializare; după o redimensionare mare sau o schimbare de layout planul nu se recalculează.
- `macheta.v1.js` e folosit și de /tehnologii/ (poarta `motion-ok`); redenumirea lui rămâne pentru după lansare.
- Poarta e2e de sincronizare (`pnpm test:motion`, `scripts/motion-sync.mjs`) e locală, nu în CI; intră în CI după lansare.
- Nu s-a verificat pe un iPhone real și nici în Safari (doar Chrome headless).

---

## ADR-0024 — Meniul de pe mobil: cortina pe tot ecranul; „Discută cu noi” doar în hero sub prag

**Data:** 2026-12-19 · **Stare:** acceptat · **A decis:** operatorul („A, Cortina”; „Rămân doar la hero!”) · **Completează:** ADR-0014 (durata mișcării), ADR-0022 (linia de scanare)

### Context
Pe mobil, antetul avea sigla, butonul „Meniu” și „Discută cu noi”, înghesuite la 320 px, iar panoul se urca peste hero fără o direcție clară.
Din prototipul `proto/meniu` (commit `7b6c40f`) s-au comparat trei variante de deschidere.

### Decizie
- **Antet pe mobil:** sub pragul la care apare butonul „Meniu” (480 px cu 2 elemente, 1120 px cu 3–7), „Discută cu noi” (`.nav-cta`)
  dispare din antet. Apelul rămâne doar în hero-ul paginilor; nu se mută în panou. Desktopul nu se schimbă.
- **Deschiderea, varianta A „Cortina”:** o planșă `surface` coboară din muchia de jos a antetului pe tot ecranul (380 ms), cu o linie de
  scanare `accent` de 1 px pe muchia ei, care se stinge la capăt. Linkurile intră de sus în jos, cu decalaje descrescătoare; la
  închidere pleacă toate odată (200 ms). Doar `transform` și `opacity`; întreruptibilă (tranziții CSS, fără stare de animație în JS).
- **Focus și pagina din spate:** cortina acoperă pagina, deci când focusul iese din antet (Tab după ultimul link) panoul se închide;
  cât e deschisă, `main` și subsolul sunt `inert`, iar derularea paginii e oprită (Lenis `stop()`, plus `overflow: hidden` pe `html`).

### Alternative respinse
- **B „Sertarul”:** panou din dreapta, cu pagina din spate estompată; cere un strat de clic pentru închidere și atinge Layout la start.
- **C „Din buton”:** planșă grafit care crește din buton; cere măsurarea butonului în JS și are mai mult lucru pe firul principal la deschidere (6,5 ms față de 0,1 ms la A).

### Consecințe
- Paginile fără CTA în hero (legale, 404) nu au apel în primul ecran pe mobil.
- Fără JS, sub prag, antetul rămâne doar cu sigla (fără „Meniu” și fără CTA); linkurile sunt în lista „Pagini” din subsol.
- La navigarea cu meniul deschis, planșa dispare instant, nu animat (măsurat; acceptat de echipă, de confirmat de operator).
- Focusul care pleacă din document (`relatedTarget` nul: bara browserului, altă fereastră) nu închide planșa, ca la orice planșă modală;
  focusul pe un element real din afara antetului (de exemplu un skip-link) o închide. `html` are `scrollbar-gutter: stable`, ca blocarea
  derulării să nu mute pagina cu lățimea barei.
- Cu 2 elemente planșa are mult spațiu gol; rămâne sobră (opțional, ulterior: e-mailul și telefonul din subsol, nu CTA).
- De verificat pe iPhone: View Transitions la navigare (panoul e în `#navbar`, cu `view-transition-name`), blocarea derulării sub planșă, `100dvh` (iOS 15.4+).
- Safari < 16.4 ignoră `width <`: CTA-ul rămâne în antet (degradare sigură).

---

## ADR-0023 — Pagina Tehnologii: robotul și georadarul, imagini generate cu AI, cu legenda „Imagine generată cu AI”

**Data:** 2026-12-19 · **Stare:** acceptat, modificat 19.12 (fără legendă vizibilă; vezi «Modificat») · **A decis:** operatorul (a generat imaginile și a cerut înlocuirea ilustrațiilor) · **Completează:** ADR-0022 (regula că fotografiile generice nu poartă mențiune nu se aplică aici: imaginile sunt informative, nu decorative) · **Înlocuiește parțial:** ADR-0019 (garda `ill-draw-helpers`)

### Context
Robotul patruped Unitree Go2 și georadarul VIY5-300 pe Cart-46 nu apar în nicio fotografie a firmei. Până acum aveau ilustrații
tehnice SVG izometrice („Ilustrație: SAS 360”). Operatorul a generat două imagini realiste cu AI (PNG 1672×941, 16:9), cu manifest
C2PA al generatorului, care arată echipamentele în context: robotul cu norul de puncte colorat al scanării, georadarul pe un pavaj
de piatră lângă ruine.

### Decizie
- **Imaginile generate cu AI înlocuiesc ilustrațiile** la robot și la georadar. Scanerul SLAM și receptorul GNSS rămân fotografii
  de la workshop („Foto: SAS 360”).
- **Etichetă vizibilă „Imagine generată cu AI”**, ca legendă (`figcaption`) sub fiecare dintre cele două imagini. Motivul:
  Regulamentul (UE) 2024/1689 privind IA, art. 50(4) (transparența pentru conținutul de tip deep fake, definit la art. 3 pct. 60),
  aplicabil din 2 august 2026 (art. 113). Marcăm vizibil ambele imagini, din prudență. Legenda e un tip nou (`ai`) în `CAPTIONS` din `src/lib/technologies.ts`, același mecanism ca
  pentru fotografii; nu se scrie de mână în slot.
- **Informative, nu decorative:** `alt` descriptiv în română, cu diacritice corecte, spre deosebire de fotografiile din ADR-0022.
- **Prelucrare:** WebP fără metadate, 640×360 și 1280×720, plafoane 70 KiB / 180 KiB (`<img>` simplu, `srcset`, `width`/`height` din
  antetul fișierului, fără CLS). Fotografiile de pe pagină (din telefon) n-au primit niciun tratament de culoare, deci imaginile AI
  au doar o reducere ușoară de saturație (×0,85), ca să nu iasă în evidență: portocaliul georadarului și curcubeul norului de
  puncte rămân recognoscibile. Imaginea robotului, cu textură densă de puncte, a cerut și o estompare mică (0,6 px) ca să încapă în plafon.
- **Originalele cu C2PA** (PNG-urile de 1672×941) stau în afara git-ului: copia locală a operatorului și contul în care au fost
  generate. Depășesc pragul hook-ului de fișiere mari, iar o recomprimare ar invalida semnătura C2PA. Sumele SHA-256 care le
  identifică sunt în registrul de licențe din repo-ul intern. WebP-urile publice n-au metadate, deci manifestul nu călătorește
  cu ele, iar marcarea o face legenda vizibilă.
- **Înlocuit și șters (cod mort):** componentele `RobotIllustration.astro` și `GeoradarIllustration.astro`, geometria
  `src/lib/iso.ts`, regulile CSS `.ill` și animația de desenare a liniilor (`ill-draw`, `ill-show`), ramura `ilustratie` din
  `technologies.ts`, `tests/ill-draw*.mjs` și testele izometriei. Textul paginii nu s-a schimbat.

### Consecințe
- Dacă ajunge o fotografie reală a robotului sau a georadarului, slotul trece la `kind: 'foto'` și legenda se schimbă odată cu el.
- Orice imagine nouă generată cu AI și realistă se adaugă tot ca `kind: 'ai'` (cu `alt` care începe cu „Imagine generată cu AI: ”).

### Modificat (19.12)
- **Fără legendă vizibilă.** La decizia explicită a operatorului („Fără nimic vizibil”), luată informat, imaginile `ai` nu mai au
  `figcaption`: tipul `ai` a ieșit din `CAPTIONS`, iar imaginea stă într-un `div`, nu într-un `figure` fără legendă.
- **Mențiunea rămâne în textul alternativ**: `alt` începe cu „Imagine generată cu AI: ”, urmat de descriere, pentru cititoarele de ecran.
- **Riscul e asumat de operator** și trece pe lista de întrebări pentru jurist. Trimiterile juridice de mai sus rămân valabile:
  definiția deep fake din art. 3 pct. 60 include și obiecte, art. 50(4) se aplică din 2 august 2026, iar art. 50(5) cere informarea
  „clară și distinctă”; fără etichetă vizibilă, conformitatea nu e garantată.
- **Declanșator de reevaluare:** avizul juristului. Dacă cere marcare, se reintroduce legenda prin `CAPTIONS.ai`.
- Fotografiile reale („Foto: SAS 360”) rămân neschimbate.
- **Manualul de brand v2.2** (p. 22, „simulările se etichetează explicit”, citat în `docs/design/directie.md:75`) cere etichetă; pentru aceste două imagini operatorul a decis altfel, iar avizul juristului (R16) decide dacă se revine.

---

## ADR-0022 — Fotografii generice de atmosferă: decorative, fără mențiune pe site, cu două tipare de mișcare

**Data:** 2026-12-19 · **Stare:** acceptat, modificat 19.12 de ADR-0025 (imaginea 0,9 s, tripticul la încărcare) și 21.12 de ADR-0026 (cadrul pozelor: „Panoul”) · **A decis:** operatorul („Aprob, integrează”) · **Completează:** ADR-0014 (durata mișcării)

### Context
Paginile aprobate (Acasă, servicii, tehnologii) sunt text pe fond deschis. Operatorul a ales 11 fotografii generice de atmosferă
(clădiri, teren, subsol, plan tehnic), nu fotografii cu oameni sau cu lucrări ale firmei. Slotul „Cum lucrăm” de pe Acasă a rămas
fără poză: fotografia propusă avea sigla unei firme și nu a putut fi decupată.

### Decizie
- **Licență și evidență:** doar fotografii cu licență liberă, fără obligația de atribuire. Pe site și în repo-ul public nu apare
  nicio mențiune (credit, sursă, autor, identificatori); registrul licențelor stă în repo-ul intern.
- **Tratament de culoare:** saturație 45–75 %, negru ridicat la grafit, alb rece, contrast moderat, ca fotografiile să stea lângă
  paleta manualului; WebP fără metadate, în două lățimi (640 și 960, 1152 sau 1280).
- **Excepție (21.12): `soc-scoala`.** Ilustrația proprie de pe „Implicare socială” (nor de puncte → releveu al unei școli) spune ceva,
  deci poartă text alternativ (`foto.alt.socScoala`), nu `alt=""`; se randează prin `PanelPhoto.astro`, restul rămân decorative.
- **Decorative:** `alt=""` pe toate, cu excepția de mai sus. Sunt fotografii de atmosferă; sensul îl poartă textul din jur (W3C WAI, „Decorative images”),
  iar un text alternativ descriptiv ar încărca cititoarele de ecran fără să spună ceva despre serviciu. Învelișul e `<div class="photo …">`,
  nu `<figure>` (o `figure` fără legendă și fără text alternativ e anunțată goală), fără `figcaption`; cortina și linia de scanare sunt `aria-hidden`.
- **Textul paginilor nu se schimbă.** Pozele se pun din șablon, după harta din `src/lib/foto.ts` (pagină → id de secțiune →
  poziție). Un id din hartă fără secțiune oprește build-ul. Pe paginile de serviciu s-au adăugat chei `{#id}` titlurilor secțiunilor
  cu poză (nu schimbă textul vizibil).
- **Mișcare, doar două tipare, în `initMotion()` și `global.css` (niciun fișier nou):**
  A, baleiajul (`data-reveal-media`): cortina culorii paginii scaleY 1→0 în 0,9 s (`power4.out`), o linie de 1 px care o însoțește,
  imaginea scale 1,06→1 în 0,9 s (inițial 1,2 s; ADR-0025: se termină odată cu cortina). C, tripticul de pe /tehnologii/
  (`data-reveal-media-group`): trei panouri decalate 0 / 110 / 190 ms, un singur declanșator, care rulează la încărcare (ADR-0025). Coperțile din cardurile de pe Acasă nu au tween propriu (intră cu cardul). Fără paralaxă, fără zoom la hover,
  fără legende animate (nu au fost demonstrate). Doar `transform` și `opacity`; ≤ 0,9 s (inițial 1,2 s), fără buclă; reduced-motion și fără JS = imaginea
  direct în starea finală. Garda WCAG 2.2.2 (ADR-0014) rămâne neschimbată.
- **Încărcarea:** `lazy` + `decoding="async"` peste tot; doar fotografiile care intră în primul ecran (măsurate) primesc
  `eager` + `fetchpriority="high"`: cele marcate `eager` în `PLACEMENTS` (`src/lib/foto.ts`) și tripticul. Pe /tehnologii/, prima
  poză de echipament e și ea `eager`, fără `fetchpriority`. `eager` controlează doar încărcarea:
  hook-ul de mișcare și cortinele rămân, iar regula „deja în ecran” a rulării (is-revealed înainte de `html.js-motion`) le pune direct
  în starea finală; pe ecrane unde tripticul e sub pliu, tiparul C rulează.

### Opțiuni respinse
Fotografii cu oameni ai firmei (nu există încă materiale aprobate); alt descriptiv pe fiecare poză (zgomot pentru cititoarele de ecran);
paralaxă pe banda 16:9 (nedemonstrată, neverificată pe Safari); `clip-path` pentru dezvăluire (repictează imaginea la fiecare cadru).

### Consecințe
**Costuri:** 22 de fișiere WebP (~0,9 MB), încărcate lazy. **Câștig:** pagini mai puțin „text pe fond gol”, fără risc de licență sau
de text alternativ înșelător. Înlocuirea unei poze = același nume + variantă nouă (`v2`) și dimensiunile în `src/lib/foto.ts`.

---

## ADR-0021 — Bucla „dronă”: scena Macheta rulează în buclă, cu cameră care orbitează turnul

**Data:** 2026-12-19 · **Stare:** acceptat, cu excepție asumată de la WCAG 2.2.2; orbita la scroll modificată 19.12 de ADR-0025; clădirea din buclă e „Bucla” (ADR-0030), deci „turnul” de mai jos e istoric · **A decis:** operatorul · **Schimbă:** ADR-0020
(cronologia 4,5 → 4,8 s, turnul live, scena curată) și ADR-0014 (durata și rularea unică)

### Context
Operatorul vrea ca turnul să se nască vizibil din norul de puncte, mai lent, cu o mișcare de dronă în jurul clădirii, scena
curată (fără explicații) și rulare în buclă, fără buton de reluare. Pe mobil, imaginea trebuie să atragă atenția întâi, apoi
se citește hero-ul.

### Decizie
- **Cronologia (sursă unică: `src/lib/macheta-timeline.js`):** ciclul 1 = 9670 ms (naștere 0–4650 cu scanarea terenului, stare
  finală 3000, dizolvare 1920, pe același câmp ca nașterea, parcurs invers (ADR-0030), pauză 100); ciclurile 2+ = 8870 ms (naștere 3850 fără teren). `END` = 4800 ms =
  durata lui `macheta-hold`; `animationend` pe `.bplane` rămâne semnalul porții (`is-done`), apoi bucla continuă în JS.
- **Camera:** θ = −40° + 4°/s · (lt − 6150)/1000 + orb, unde orb = 40° · clamp(scrollY/R, 0, 1), cu viteza unghiulară plafonată la 90°/s (o singură netezire: Lenis pe rotiță,
  plafonul pe derulare nativă; fără τ propriu); R = min(scroll-ul la care hero-ul iese de sub meniu, scroll-ul la care partea de jos a scenei ajunge sub
  meniu; „ieșire” = sus + înălțime − `--nav-h`), minimum 240 px sub 60rem și 400 px de la 60rem (ADR-0029). Bucla se oprește când scena nu mai e vizibilă,
  deci R din hero singur lăsa pe mobil doar ~22° vizibili; cu min(...) se văd 40° când scena are cel puțin 240 px; aproximativ 25–33° la 150–200 px; panta maximă ~0,17°/px, plafonată la 90°/s (C13, ADR-0029). Decizia de amplitudine și plafon: Ciprian, 19.12 (sistemul de mișcare v2, C10; R din scenă, C13). Ceasul `lt` avansează doar cu scena în ecran și tab-ul vizibil
  (cel mult 50 ms pe cadru), deci unghiul nu face salt între cicluri. Excepție: în ciclul 1, până la END, ceasul urmează
  timpul de perete al animațiilor CSS, ca să rămână sincron cu ele. După o absență se oprește la END (`Math.min(tw, END)`);
  la revenire camera poate face un singur pas, de 4°/s × (END − momentul plecării), cât scena n-a fost vizibilă.
- **Randare:** turnul e desenat live pe canvas (`src/scripts/macheta-tower.js`), foile se rotesc prin CSS 3D (`--orb`); `live-on`
  ascunde SVG-ul `.bld` de la primul cadru. Fără etichete, notă, legendă sau buton vizibile; descrierea e în `figcaption.sr-only`.
- **Mobil (așezarea a):** macheta sus, pe toată lățimea (112%), apoi eticheta, H1, textul și CTA-urile; H1 e în primul ecran.
- **Protecții:** `prefers-reduced-motion` = imagine statică, fără canvas, fără `--orb`; scena în afara ecranului sau tabul ascuns
  = 0 rAF; orice eroare (`die()`) sau chunk blocat = macheta completă și statică în ≤ 800 ms, cu SVG-ul.

### Excepție de la WCAG 2.2.2 (nivel A)
Bucla încalcă WCAG 2.2.2 (nivel A): mișcare pornită automat, mai lungă de 5 s, fără control de pauză. E o excepție asumată
informat de operator, pe 19.12.2026, după ce i s-a explicat regula. Măsurile compensatoare sunt cele de mai sus (reduced-motion
static, pauză în afara ecranului și cu tabul ascuns, plasa la orice eroare). La o evaluare formală, pagina este neconformă pe
2.2.2. Orbita la scroll este pornită de utilizator, iar reduced-motion o oprește (WCAG 2.3.3).

### Opțiuni respinse
| Opțiune | De ce nu |
|---|---|
| Rulare unică ≤ 5 s cu buton „Reia” | respinsă de operator: scenă curată, în buclă |
| Buton de pauză | respins de operator (scena rămâne curată) |

### Consecințe
Chunk-ul scriptului crește; mărimea măsurată și plafoanele sunt în `tests/nor-build.mjs` (sursa unică). Cronologia se schimbă
într-un singur loc.

### Raportul cu ADR-0014 și reevaluarea
- **Excepția de la ADR-0014:** macheta este excepția de la regula „o buclă cere control de pauză” (ADR-0014); restul site-ului
  rămâne sub ADR-0014 (fără animații infinite, fără buton global de pauză).
- **Declanșator de reevaluare:** un client din sectorul public, un audit de accesibilitate sau o cerință a finanțatorului.
  La oricare dintre ele se revine la rularea unică ≤ 5 s (varianta din ADR-0020) sau se adaugă un control de pauză.
- **Garda:** garda `infinite` din `tests/motion-system.test.mjs` caută doar `infinite` în CSS/sursă și nu poate prinde o buclă
  JS (rAF); bucla e acoperită de testele din `tests/macheta-nor.test.mjs` (oprire în afara ecranului și cu tabul ascuns, 0 rAF,
  oprire la eroare, ceasul și camera fără salt, inclusiv după o absență lungă în ciclul 1).

---

## ADR-0020 — Clădirea „Spirala” și cronologia de 4,5 s: terenul și turnul se construiesc din puncte

**Data:** 2026-12-18 · **Stare:** parțial înlocuit de ADR-0021 (cronologia, canvasurile, etichetele, rularea unică); clădirea înlocuită de ADR-0030 · **A decis:** Ciprian (clădirea „Spirala”; norul mai lung, clădirea creată din puncte, apoi rezultatul) · **Schimbă:** ADR-0019 (durata 2,8 s și cutiile)

### Context
Cele două cutii din ADR-0019 erau prea simple pentru o scenă-semnătură. Ciprian cere o clădire modernă, futuristă, și o
animație mai lungă în care punctele construiesc clădirea, iar rezultatul apare abia apoi.

### Decizie
- **Clădirea:** turn de 17 etaje din plăci octogonale albe, fiecare rotită cu 3,4° față de cea de dedesubt (54° în total), cu
  sticla retrasă, pe un podium de sticlă; specificația (`TOWER`, `towerFaces()`) e în `src/lib/macheta-geometry.js`, iar SVG-ul
  (`buildingSvg()`, doar la build) în `src/lib/macheta-building.js`. Scena (`<svg class="bld">`) și posterul `macheta.v2.svg`
  folosesc aceeași funcție, deci ies identice prin construcție. Culorile: clase legate de tokeni; tokeni noi `glass-1…4` (hex fix,
  formula `mix(a, b, t)` în comentariu, verificată în `tests/macheta-poster.test.mjs`); rama din mijloc = `tint-3`.
- **Cronologia (END = 4500 ms, o singură rulare):** scanerul 150 ms; raza face o tură și punctele desenează terenul (150–1350);
  turnul se ridică etaj cu etaj din puncte (1150–~3150, 19 trepte: podium, 17 etaje, coroană; pași 115 → 55 ms); muchiile,
  montanții și lamelele se îndesesc cu ~0,65 s în urma fiecărui etaj; raza se stinge 3150–3450, norul 3350–3950; apoi foile
  de la 3300 ms, clădirea SVG la 3450 (+450), etichetele la 3950 și 4030.
- **Garda:** END ≤ 4800 < 5000 (ADR-0014, WCAG 2.2.2, fără buton de pauză); `macheta-hold` = END = 4500 ms.
- **Canvas 2D pe 2 canvasuri:** `nor-bake` (punctele așezate, coapte o singură dată) și `nor-live` (cele în mișcare, ≤ ~1,5k, și
  raza). Curbele de nivel se aplatizează direct din atributul `d` (fără `getPointAtLength`, care forța layout-ul: sarcină lungă
  de 160–270 ms în prototip).
- **Plasa de siguranță de 750 ms:** fără `nor-on` (script picat, pornire târzie, eroare) foile apar la k × 50 ms, clădirea la
  300 + 450 ms, etichetele ~500 ms: totul gata în ≤ 800 ms. Pornirea târzie doar dacă `an.pending || !an.currentTime`; `try/catch`
  în `frame()`; reduced-motion și fără JS: macheta statică, cu clădirea nouă.

### Opțiuni respinse
| Opțiune | De ce nu |
|---|---|
| „Consola” (bare suprapuse în cruce) | mai puțin memorabilă; siluetă fără ritm vertical, deci construcția etaj cu etaj nu se citește |
| „Lentila” (turn curb cu diagrid) | seamănă cu Gherkin (Londra) |
| WebGL | context GPU și bibliotecă pentru un efect de 4,5 s; măsurat cu CPU încetinit de 4×, Canvas 2D are p95 ≤ 1,2 ms pe cadru, fără sarcini lungi |
| three.js | dependență nouă și bundle mult mai mare, fără câștig față de Canvas 2D pentru puncte plate |

### Consecințe
Chunk-ul norului: 11.717 B minificat, 5.576 B gzip (plafoane 13.312 / 6.336 în `tests/nor-build.mjs`, formula în comentariu). Posterul:
14.739 B (plafon 16.384). **Revenim dacă:** o poartă (performanță, CI, accesibilitate) pică pe produs.

---

## ADR-0019 — Macheta se naște dintr-un nor de puncte: canvas desenat cu rAF, 2,8 s, o singură rulare

**Data:** 2026-12-18 · **Stare:** parțial înlocuit de ADR-0021 (rularea unică ≤ 5 s) și de ADR-0023 (garda `tests/ill-draw-helpers.mjs`, ștearsă odată cu ilustrațiile) · **A decis:** Ciprian (opțiunea „Macheta se naște din nor”, „încercăm până marți, cu plasă”) · **Schimbă:** ADR-0009 (excepție), ADR-0014 (durata)

### Context
Demonstrația din scena „Macheta” (foi care se ridică, clădirea care coboară) era corectă, dar generică. Prototipul „Macheta se
naște din nor” spune ce face SAS 360: un scaner face o tură de 360°, 3.050 de puncte apar pe suprafețele machetei pe măsură ce trece
raza, apoi apar foile pline, fețele clădirii și etichetele. Starea finală e identică cu cea de azi; animația intră la lansare doar
dacă trece toate porțile. Plasa de siguranță: dacă norul nu rulează (script picat, culoare ilizibilă, fără `Path2D`, pornire
târzie, schimbare de prag), macheta apare imediat din CSS, în ≈ 750 ms, ca înainte, nu după 1,8 s.

### Decizie
- Norul e un `<canvas class="nor">` desenat cu `requestAnimationFrame`, în `src/scripts/macheta-nor.js` (modul inclus de
  `MachetaScene.astro`, extern și minificat de Astro; CSP `script-src 'self'` respectat). Constantele vin din
  `src/lib/macheta-geometry.js` (sursa unică); căile foilor se citesc din DOM și nu intră în bundle.
- **Excepție de la ADR-0009** („doar transform și opacity”): canvasul rulează doar în cele 2,8 s ale demonstrației, o singură
  rulare, fără buclă. Nu se cere rAF cât tabla nu se vede și niciunul după final: la 2,8 s canvasul se golește, bitmap-ul se
  eliberează (`width = 0`) și rAF se oprește. Restul rămâne CSS pe `opacity`.
- Legătura cu poarta `public/js/macheta.v1.js`, **neschimbată** (inclusiv limita de 2.048 B): ordinea `is-playing` →
  `animationend` pe planul clădirii → `is-done`. Norul pornește la `is-playing` (MutationObserver, ceasul
  `document.timeline.currentTime`) și se oprește la `is-done`, la scoaterea clasei, la 2800 ms sau la schimbarea pragului de 960 px.
  „Reia demonstrația” și `pageshow` persisted merg ca înainte.
- CSS: foile stau de la început în poza finală, cu opacitate 0 sub `.motion-ok:not(.is-done)`; pe `.bplane`, `macheta-hold`
  (2800 ms, transform identic la capete) e semnalul de final (`animationend`). Dispar `macheta-assemble` și `macheta-land`,
  deci și `--drop` și constantele `DROP_CQW` / `START_RISE_CQW`.
- Generarea punctelor (raster de ID-uri 300 × 270, mulberry32 cu seed 360) se face pe 10 bucăți, una pe cadru, nu la încărcarea
  scriptului (fără sarcini lungi). Culorile vin din tokeni (`--color-accent`, `--color-fg-muted`, `--color-fg`), parsate robust
  (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`, `rgb()`/`rgba()`); dacă un token nu poate fi citit, norul nu rulează.
- **Cu nor vs fără nor.** Cât rulează norul, scriptul pune clasa `nor-on` pe `.macheta-stage`, iar CSS-ul folosește întârzierile
  coregrafiei (foi 1800+, fețe 2150, etichete 2450). Fără `nor-on` (norul nu pornește sau s-a oprit) întârzierile sunt scurte
  (foi `k × 50 ms`, fețe 300 ms, etichete 500 ms; totul gata în ≤ 750 ms): macheta apare imediat. Între moduri se schimbă doar
  `animation-delay`, niciodată `animation-name` (ar reporni animația). `macheta-hold` rămâne 2800 ms în ambele moduri, deci
  contractul porții nu se schimbă. Norul rulează doar dacă modulul ajunge înainte ca apariția CSS să înceapă (animația planului
  clădirii încă „pending” sau la 0); orice pornire mai târzie lasă macheta în modul fără nor, altfel `nor-on` ar muta întârzierile
  la 1800+ ms în mijlocul apariției și macheta ar dispărea și ar reapărea. O excepție în generare sau desen oprește norul definitiv
  și scoate `nor-on`. Garduri: `tests/nor-build.mjs` (≤ 800 ms fără nor; max(întârziere + durată) ≤ `END` în ambele moduri).
- Fără `motion-ok` (reduced-motion) sau fără JS: niciun canvas, foile au opacitate 1. Fără `Path2D` (sau `matchMedia` fără
  `addEventListener`): scriptul nu face nimic, iar macheta apare imediat, în modul fără nor.

### Opțiuni respinse
| Opțiune | De ce nu |
|---|---|
| Conul razei (un con de lumină care mătură macheta) | semăna a radar; raza fină cu gradient spune „scaner laser” |
| WebGL | bibliotecă și context GPU pentru 3.050 de puncte care se desenează 2,8 s; canvas 2D încape în buget |
| Scriptul în `public/js` | ocolește bundler-ul (fără minificare, fără import din geometrie, sursă dublă); poarta rămâne singurul fișier de acolo |
| Generarea punctelor la încărcare | sarcină lungă (TBT); pe bucăți, câte una pe cadru, sub 10 ms fiecare cu CPU 4× |

### Consecințe
**Costuri:** un chunk JS de ≈ 7 KB (≈ 3,6 KB gzip) doar pe Acasă; plafoane în `tests/nor-build.mjs` (≤ 7.168 B minificat, ≤ 3.840 B
gzip). **Garduri:** `tests/macheta-nor.test.mjs` (logica, cu DOM fals), concordanța `END` ↔ `macheta-hold` în `tests/nor-build.mjs`.
`tests/ill-draw-helpers.mjs` scanează acum doar regulile ilustrațiilor din /tehnologii/, ca o altă regulă `animation:` din
același chunk CSS (`macheta-hold`) să nu dea fals eșec. **Revenim dacă:** o poartă (performanță, CI, accesibilitate) pică: se scoate
`import` din `MachetaScene.astro`: fără script nu există `nor-on`, deci CSS-ul rămâne în modul fără nor, adică macheta apare
imediat (≈ 750 ms), ca înainte de nor. Asta rămâne adevărat și e păzit de testele din `tests/nor-build.mjs`.

---

## ADR-0018 — Sigla „Master Candidate v1.1” pe site: antet, subsol, pictogramă, imagine de distribuire, `LocalBusiness.logo`

**Data:** 2026-12-18 · **Stare:** acceptat · **Schimbă:** ADR-0017 (`logo` în JSON-LD nu mai e interzis pe `LocalBusiness`) și `docs/design/directie.md` („sigla e în lucru”)

### Context
Pe 18.12.2026 operatorul (aprobatorul clientului) a dat logo-ul: „Master Candidate v1.1”, vectorizat, cu simbol, wordmark, variante
orizontală și verticală, monocrom, cu variantă negativă. Sursa canonică: `SAS360_Master_Logo/` din folderul planului (5 fișiere).
Până atunci site-ul avea doar cuvântul „SAS 360” și o pictogramă „360” provizorie. Sigla e „candidat pentru validare”: clientul
n-a confirmat-o încă ca identitate finală.

### Decizie
- SVG-urile stau în `src/assets/brand/` cu nume `.v1.`, fără `<desc>` de lucru, cu `fill="currentColor"` (culoarea o dă textul
  părintelui: `text-fg` în antet, `text-fg-inverse` în subsol, deci varianta negativă fără fișier separat). Doar `svg`, `g`, `path`,
  `circle`, `title`; garda: `tests/brand-svg.test.mjs` (cu self-test pe SVG-uri rele).
- Inline, prin `Logo.astro`, cu `aria-hidden`, fără `<title>` și fără `id`-uri duplicate; numele accesibil al linkului spre Acasă rămâne
  „SAS 360” (text `sr-only`). Înălțime fixă + `aspect-ratio`: fără CLS. Sub 640 px doar simbolul (sigla întreagă nu încape lângă
  meniu și buton), de la 640 px simbol + cuvânt.
- Pictograma (`favicon.svg`, `.ico`, PNG 96, apple-touch-icon) vine din simbol, alb pe pătrat grafit (fundal plin: rămâne vizibilă pe
  teme deschise și închise, deci fără `@media (prefers-color-scheme)` în SVG și fără `<style>`).
- Imaginea de distribuire `sas360-og.v3.png` (1200 × 630, ≤ 200 KB; înlocuită de v4 prin ADR-0030) are sigla în locul numelui scris; v1 nu mai e folosită. Operatorul
  o vede înainte de publicare (v1 fusese aprobată pe 17.12). Pe 18.12: v3 = clădirea Spirala (ADR-0020); v2 (clădirea veche, două cutii)
  nu mai e folosită.
- JSON-LD: `LocalBusiness.logo` = URL absolut spre `public/img/brand/sas360-logo-512.v1.png` (PNG pătrat 512 × 512, simbol grafit pe White),
  cum recomandă Google. `logo` rămâne interzis pe celelalte noduri (`Service` etc.); `areaServed`, `sameAs`, `image` rămân interzise.

### Opțiuni respinse
- **`<img>` în loc de SVG inline:** un SVG încărcat prin `<img>` nu citește `currentColor` din pagină (ar fi negru fix, deci două fișiere
  pentru negativ), costă o cerere în plus și apare după HTML, cu risc de salt de aspect. Inline: zero cereri, culoare din text, CLS 0.
- **Fișier separat pentru varianta negativă:** dublează căile (șase fișiere în loc de trei) și se poate desincroniza; cu `currentColor`
  negativul e doar `text-fg-inverse` pe părinte.
- **SVG ca `logo` în JSON-LD:** Google recomandă o imagine raster (PNG, JPG, WebP) pentru `logo`; un SVG poate fi ignorat. De aceea PNG 512 × 512.

### Consecințe
Dacă clientul schimbă sigla: fișiere noi `.v2.`, regenerare cu `docs/design/og/og-image.mjs` și nume noi (`.v2.`), ca URL-urile din
`og:image` și JSON-LD să nu rămână la fișierul vechi. `public/_headers` interzice `immutable` (un 404 prins la un deploy ar rămâne un an
în cache): toate imaginile, inclusiv `/img/og/` și `/img/brand/`, au `max-age=3600` prin regula unică `/img/*`. Versiunea
din nume nu garantează deci invalidarea imediată în cache-urile terților (rețele sociale, Google). Cu 3–7 elemente de meniu live, lățimea antetului se re-măsoară (nota din `src/lib/nav-layout.js`): sigla întreagă e cu ~130 px mai
lată decât fostul cuvânt scris.

---

## ADR-0017 — Date structurate: afacerea cu `@id` pe fiecare pagină, WebSite pe Acasă, Service și BreadcrumbList pe paginile comerciale

**Data:** 2026-12-17 · **Stare:** acceptat · **Precizează:** ADR-0016 (fără identificare legală în JSON-LD) · **Schimbă:** comportamentul din `localBusiness()` („`@id` doar cu EN deschis”, care nu fusese niciodată ADR)

### Context
Fiecare pagină emitea doar `LocalBusiness`, iar `@id` apărea numai când engleza era deschisă. Constructorii `organization()`,
`webSite()`, `service()` și `breadcrumbList()` existau, dar nu erau folosiți. Fără `@id` stabil, nodurile din alte scripturi
nu pot trimite spre afacere.

### Decizie
- `LocalBusiness` are mereu `@id` (`https://sas360.ro/#business`), exact o dată pe pagină, cu EN deschis sau închis.
- `WebSite` doar pe Acasă; `publisher` trimite la `{ "@id": … #business }`.
- `Service` pe `/servicii/arhitectura/` și `/servicii/topografie/`: `name` = H1-ul vizibil, `description` = meta description,
  `url` = canonicalul, `provider` = afacerea prin `@id`. Aceleași pagini au `BreadcrumbList` Acasă → Servicii → pagina;
  `/servicii/` și `/contact/` au `BreadcrumbList` Acasă → pagina. Numele sunt etichetele vizibile, adresele canonicele absolute.
- Fără `taxID`, fără CUI, Reg. Com. sau stradă pe nicio pagină (ADR-0016). `vatID` dispare: firma nu e plătitoare de TVA.
  `address` rămâne localitate, județ, țară. Fără `areaServed`, `sameAs`, `logo`, `image`, recenzii, certificări, `openingHours`.
- Forma: câte un `<script type="application/ld+json">` pe nod (LocalBusiness din `BaseLayout`, restul prin proprietatea
  `jsonLd`), nu un `@graph`; orice `@id` referit are nodul pe aceeași pagină. Serializarea rămâne `serializeJsonLd`.
- `organization()` și `ORGANIZATION_ID` se șterg (nefolosite; operatorul juridic rămâne `parentOrganization`, doar cu denumirea).
- Garda: `tests/jsonld-build.mjs` (importat din `capture-form.test.mjs`) verifică dist-ul (JSON valid, un singur LocalBusiness cu `@id`, referințe rezolvate, chei
  interzise, Service/BreadcrumbList/WebSite exact pe paginile de mai sus); `tests/seo.test.mjs` verifică constructorii.

### Consecințe
Fără `streetAddress` și `postalCode`, Rich Results Test dă avertismente pe `LocalBusiness`. E asumat prin ADR-0016 (adresa nu
apare pe site) și nu se „repară”.

### Opțiuni respinse
| Opțiune | De ce nu |
|---|---|
| Un `@graph` unic | bloc mare de modificat la fiecare pagină; scripturi separate se compun mai simplu |
| `Organization` separat cu CUI/`vatID` | identificarea legală apare doar în politica de confidențialitate (ADR-0016) |
| `@id` doar cu EN deschis | Service și WebSite au nevoie de o țintă stabilă și pe site-ul doar în română |

---

## ADR-0016 — Subsolul: finanțarea redusă la titlu și cod SMIS, fără adresa sediului, cu creditul Deep Logic

**Data:** 2026-12-16 · **Stare:** acceptat · **A decis:** Ciprian (client) · **Precizează:** ADR-0012 (pagina `/finantare/`)

### Context
Până acum subsolul avea un loc rezervat pentru finanțare (program, mențiune, link, sigle, în așteptarea ghidului finanțatorului)
și un rând cu datele firmei (denumire, sediu, Reg. Com., CUI, capital). Pe 16.12 clientul a spus ce trebuie pus în subsol de
finanțare: „atât”, adică titlul proiectului și codul SMIS. Tot atunci a cerut să iasă adresa sediului din site, fiindcă firma
nu e la sediul din ANAF.

### Decizie
- **Finanțarea:** celula din subsol are titlul „Finanțare” și două rânduri: „Titlul proiectului: RISE UP - Revigorarea
  comunităților urbane prin implicare socială” și „Cod SMIS: 308922”. Fără sigle, link sau mențiune. Apare pe toate paginile,
  inclusiv pe preview. Pagina `/finantare/` din ADR-0012 nu mai e cerută; ruta rămâne `planned`. Datele stau în
  `src/lib/funding.js` (`{ project, smis }`), iar build-ul de producție pică dacă lipsesc (`scripts/guard-build.mjs`).
- **Adresa sediului nu apare pe site:** nu în subsol, nu în pagina Contact, nu în JSON-LD (`Organization` fără `address`;
  `LocalBusiness` doar localitate, județ, țară), nu în emailul de confirmare. Valorile rămân în `src/lib/firm.js` pentru textul
  legal. Identificarea legală (denumire, sediul social, Reg. Com., CUI) apare doar în politica de confidențialitate, cum cere
  Legea 365/2002. Garda: `check:deploy` cere identificarea în textul vizibil al politicii (pe producție) și pică pe orice țintă
  dacă strada apare în alte pagini; un test face aceeași verificare pe emailul de confirmare.
- **Creditul:** ultima celulă a subsolului, după copyright, arată „Site gândit și construit de Deep Logic”, cu link spre
  `https://deeplogic.ro/` în același tab; pe desktop la dreapta pe același rând, pe mobil sub copyright.

### Opțiuni respinse
| Opțiune | De ce nu |
|---|---|
| Păstrăm sigle, mențiune și link în celula de finanțare | clientul a cerut doar titlul și codul SMIS |
| Păstrăm rândul cu datele firmei în subsol | include adresa sediului, care nu mai apare pe site |
| Scoatem și valorile din `firm.js` | le folosește textul legal; identificarea în politică rămâne obligatorie |

### Consecințe
Politica de confidențialitate nu mai poate rămâne placeholder la lansare: `check:deploy` pică pe producție până când textul
juridic aduce cele patru câmpuri `{FIRMA_*}` (la fel cum pică deja paginile `de-validat`).

---

## ADR-0015 — Măsurarea: Cloudflare Web Analytics, fără GA4 la lansare

**Data:** 2026-12-16 · **Stare:** acceptat · **A decis:** Ciprian (client) · **Înlocuiește:** ADR-0004

### Context
ADR-0004 alesese GA4 cu acord (Consent Mode v2) plus banner de cookies. Pe 16.12 s-a decis ca la lansare să rămână doar
Cloudflare Web Analytics. După documentația Cloudflare, serviciul nu folosește cookie-uri sau localStorage. Afirmația nu e
încă verificată pe site-ul nostru: o confirmă testul practic de la lansare.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — GA4 cu acord + banner (ADR-0004) | conversii pentru campanii | banner, cont Google, CSP mai larg | amânat |
| B — Cloudflare Web Analytics, snippet manual | fără cookie-uri (de confirmat), 0 €, banner: decizia juristului (ADR-0015) | doar totaluri, fără conversii | **ales** |
| C — Cloudflare Web Analytics prin „automatic setup” | fără cod | netestabil în `dist/`, ar dubla numărătoarea cu snippetul | respins |

### Decizie
B. Snippet-ul manual Cloudflare, randat în `BaseLayout.astro` o dată pe fiecare pagină, doar pe ținta `production` și doar cu
token valid.
- Tokenul vine din variabila de build `PUBLIC_CF_WEB_ANALYTICS_TOKEN` (`src/lib/web-analytics.js`): exact 32 de caractere
  hexa, litere mici. Lipsă: fără snippet. Invalidă: build-ul pică.
- Garda de build (`scripts/guard-build.mjs`) cere tokenul pe production; `scripts/check-deploy.mjs` verifică în `dist/` exact
  un snippet pe pagină, cu tokenul din mediu.
- CSP: `static.cloudflareinsights.com` în `script-src`, `cloudflareinsights.com` în `connect-src`; fără `unsafe-inline`.
- La lansare NU se pornește „automatic setup” în Cloudflare, ca vizitele să nu fie numărate de două ori.
- Decizia despre banner o ia juristul. Testul practic de la lansare (browser curat, DevTools → Application → Cookies și Local
  Storage, după încărcare) e condiție necesară, nu suficientă: ghidul EDPB 2/2023 include în art. 5(3) ePrivacy și accesul prin
  JS sau pixeli, nu doar cookie-urile. Fără banner doar dacă și juristul confirmă.
- **Nota de stare, 18.12.2026:** decizia despre banner e luată. La lansare: **fără banner, fără link „Setări cookies” și fără
  Google Analytics**; juristul a avizat ciorna v1.2 fără modificări, iar paginile publică „varianta fără Google Analytics”
  (politica de cookies = varianta scurtă; textul stă în `src/lib/legal-ro.js`, data publicării 22.12.2026). Testul practic de
  la lansare rămâne verificare, nu decizie. Bannerul vine doar odată cu Google Analytics, cu text nou avizat și dată nouă.
- Beacon-ul trimite `location.search`: formularul de captare are `method="post" action="/api/lead"`, ca fără JS datele să nu
  ajungă într-un URL cu GET.

### Consecințe
**Costuri:** fără evenimente de conversie (`generate_lead`, `cta_click`): codul le pune doar în `dataLayer`, iar nimic nu le
citește la lansare. Fără cont Google GA4 la lansare. **Revenim dacă:** o campanie cere conversii; GA poate fi reevaluat
ulterior, doar cu consimțământ (banner conform legii), printr-un ADR nou.

---

## ADR-0014 — Fără butonul „Pauză animații”

**Data:** 2026-12-16 · **Stare:** parțial înlocuit de ADR-0021 (rularea unică ≤ 5 s) · **A decis:** Ciprian (client) · **Înlocuiește:** partea „butonul de pauză păstrat” din ADR-0009 și decizia internă D13 („butonul de pauză rămâne comutator cu etichetă fixă”)

### Context
Clientul a cerut: „aș vrea să scoateți acel buton de pauză animații… animațiile merg și gata”. Butonul exista
pentru WCAG 2.2.2 (Pause, Stop, Hide), care cere control doar pentru mișcare automată care durează peste 5 secunde.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — păstrăm butonul | acoperă și animații infinite viitoare | încarcă pagina, clientul nu-l vrea | respins de client |
| B — scoatem butonul și tot mecanismul de pauză | pagină mai curată, cod mai puțin | o animație infinită nouă ar cere iar un control | **ales** |

### Decizie
B. Dispar componenta `MotionToggle`, `src/lib/motion-pause.js`, clasa `motion-paused`, evenimentul
`sas360:motion-pause` și cheia `pause.label`. Rămân neschimbate `prefers-reduced-motion` (fără animații, macheta
desenată direct în starea finală), „Reia demonstrația”, starea finală a machetei fără JS, `.hero-enter` și aparițiile la scroll.
Justificare WCAG 2.2.2: nu mai există animații CSS infinite (`git grep -i infinite -- src public` nu găsește nimic) și macheta
rulează o singură dată, în 4,5 s (ADR-0020; înainte 2,8 s, inițial 1,8 s), sub pragul de 5 s. **Actualizare (ADR-0021, 19.12.2026):**
macheta rulează acum în buclă, deci această justificare nu mai e valabilă; excepția de la 2.2.2 e asumată în ADR-0021.

### Consecințe
**Regulă nouă:** o animație care rulează peste 5 s sau în buclă reintroduce nevoia unui control de pauză; ea se
adaugă împreună cu controlul, într-un ADR nou.

---

## ADR-0013 — Formularul unic cu interes

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** operatorul · **Completează:** ADR-0003, ADR-0004

### Context
Site-ul are acum mai multe intenții de contact: ofertă, educație, colaborare. Manualul de brand aprobat
cere o structură cu 7 secțiuni, iar fiecare are un apel la acțiune propriu. Un formular pe secțiune ar
multiplica codul, validarea și suprafața de abuz.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — un formular pe secțiune | mesaje potrivite fiecărei pagini | cod și teste multiplicate, mai multe endpoint-uri | întreținere |
| B — un formular, un endpoint, câmp `interest` | un singur flux testat; preselecție din link | câmpuri condiționate | **ales** |
| C — doar email și telefon, fără formular | zero cod | pierde măsurarea și triajul | respins |

### Decizie
B. Un singur formular, endpoint `/api/lead`. Documentele care spun `/api/contact` greșesc.
- Obligatorii: `name`, `email`, `gdpr`, `interest` (`oferta` | `educatie` | `colaborare` | `altceva`) și `message` (maximum ~2000 de caractere, aceleași reguli de caractere de control ca până acum).
- Opționale: `phone`, `company`; `service` (`arhitectura` | `topografie` | `nu-stiu`), doar la ofertă.
- `page` poartă pagina sursă.
- Stocare: zero, ca în ADR-0003.
- Fără înscrieri individuale și fără date despre copii prin formular la lansare; textul de ajutor cere să nu se treacă date despre copii.
- Preselecție prin `?interes=…&serviciu=…`; canonical rămâne `/contact/`.
- Implementarea vine în M1 (formularul).

**Măsurare (completează ADR-0004):**
- `generate_lead`, cu parametrii `interes`, `serviciu`, `pagina_sursa` (fără date personale);
- `cta_click`, cu `cta_id` (`solicita_oferta` | `descopera_proiecte` | `participa_educatie`) și `cta_loc`;
- `contact_click`, cu `method` (`telefon` | `email`);
- „Form interactions” din măsurarea îmbunătățită e oprit.

### Consecințe
**Costuri:** validare cu câmp condiționat (`service`). **Câștig:** un singur flux de testat, cereri
triate după interes. **Revenim dacă:** educația cere înscrieri individuale (atunci ADR nou, cu analiza
datelor minorilor) sau volumul cere stocare (ADR-0003, varianta B).

---

## ADR-0012 — Harta de rute după activitate

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** operatorul · **Înlocuiește:** D8 (decizia veche despre rute, care exista doar în repo-ul privat). În planul proiectului, decizia nouă are numărul D9.

### Context
Manualul de brand aprobat de client definește SAS 360 ca firmă de servicii de scanare 3D, măsurători și
digitalizare a mediului construit, cu inovație aplicată și o componentă educațională și socială, într-o
structură cu 7 secțiuni: Despre noi, Servicii, Tehnologii, Proiecte, Impact social, Academy, Contact.
Serviciile firmei, clarificate ulterior de operator (2026-12-14), sunt servicii de arhitectură și servicii de
topografie, aliniate cu echipamentele: scanare 3D portabilă SLAM, geoscanare a subsolului, GNSS RTK și robotică
pentru demonstrații și cercetare. CAEN-ul principal al firmei e 7111, activități de arhitectură.
Adresele trebuie să se potrivească cu ce
caută vizitatorul și să nu se schimbe după lansare.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — slug-uri din numele de brand | ușor de ținut minte | adresa nu descrie activitatea; nu ajută căutarea | respins |
| B — slug-uri după activitate | se potrivesc cu căutările; stabile la schimbarea brandului | un tabel de rute de ținut | **ales** |
| C — arhitectura și topografia ca rute de prim nivel | nicio schimbare | contrazice structura cu 7 secțiuni din manualul de brand | respins; arhitectura și topografia rămân ca pagini de serviciu sub `/servicii/`, nu ca rute de prim nivel |

### Decizie
B. Rutele RO, cu EN `planned` în paralel (ADR-0010):
- `/`, `/despre/`;
- `/servicii/` (hub), `/servicii/arhitectura/` și `/servicii/topografie/`; direcțiile sunt grupări în hub, cu ancorele `#arhitectura` și `#topografie`. Serviciile concrete (de exemplu releveul 3D sau ridicarea topografică) sunt secțiuni în aceste pagini; pot deveni pagini separate în M3 (SEO), fără să schimbe adresele existente;
- `/tehnologii/`;
- `/proiecte/` și `/proiecte/{slug}/`;
- `/impact-social/`;
- `/educatie/` (eticheta din meniu: „Academy”);
- `/contact/`;
- `/finantare/` (descrierea proiectului finanțat, dacă ghidul de vizibilitate o cere);
- `/legal/confidentialitate/`, `/legal/cookies/`, `/404`.

Reguli:
- Rutele `planned` nu apar nicăieri: nu au pagină, nu intră în sitemap, nu sunt în meniu și nu au linkuri spre ele. Fără pagini „în curând”.
- Meniul se generează din hartă, doar din rutele `live`.
- Minimul pe 22.12: `/`, `/servicii/`, `/contact/`, paginile legale, `/404`, plus `/finantare/` dacă e cerută. De dorit: `/despre/`, `/servicii/arhitectura/` și `/servicii/topografie/` (la lansare există ambele), `/proiecte/` cu un studiu de caz. Ce nu e aprobat până pe 20.12 seara rămâne `planned`.
- O rută trece în `live` printr-un PR cu conținut `stare: aprobat`, `sursa` și `aprobatLa`. Dovada aprobării stă în repo-ul privat, nu aici.

Poarta de aprobare (una singură: `src/lib/content-gate.ts`, rulată în producție de `scripts/check-content.mjs`):
- Aprobarea unei pagini = `stare: aprobat` plus `aprobatLa: AAAA-LL-ZZ` în fișierul ei din `src/content/pages/<cheie-rută>.<limbă>.md`, după confirmarea scrisă a clientului (dovada stă în repo-ul privat).
- În producție, fiecare rută `live` cere fișierul `pages/<cheie>.<limbă>.md`; lipsa lui oprește build-ul și mesajul numește fișierul. Fac excepție doar rutele de detaliu (`service`, `project`), a căror pagină vine dintr-o intrare a colecției. Listele (`services`, `projects`) cer fișierul lor ca orice pagină, pe lângă cel puțin o intrare aprobată în colecție. Fișierele paginilor noi se creează cu `stare: de-validat`.
- Titlul, descrierea și `noindex` ale fiecărei pagini vin din fișierul ei (`pageMeta`); `404.ro.md` e singura sursă pentru `noindex` pe 404. `meta.title` și `meta.description` din `ro.json` sunt doar rezervă (pagină fără fișier, ex. EN planned); `og:*` și `twitter:*` repetă titlul și descrierea paginii. `image` din schema `pages` nu e conectat încă (imaginea Open Graph vine odată cu fotografiile).
- `stare: aprobat` fără `aprobatLa` e respins de schema colecției (`approvalRule` din `src/lib/content-schemas.ts`, testat în `tests/content-d9.test.mjs`) la `astro build`; `scripts/check-content.mjs` verifică doar starea și potrivirea cu harta de rute.
- `pnpm build` rulează `guard-build`, apoi `check-content`, apoi `astro build`: paginile `de-validat` apar în eroare abia după ce trece `guard-build` (câmpurile firmei).
- Textele din `ro.json` se aprobă pe prefixe de chei, odată cu pagina care le folosește: `home.md` acoperă `home.*`, `scene.*`, `services.*`, `about.*`, `impact.*`; `services.md` (hub-ul serviciilor, care aprobă și paginile din colecția `services`) acoperă doar `servicesPage.*` (numele accesibile ale butoanelor „Discută cu noi”, „Ce primești” și trimiterile dintre servicii); cheile `services.*` sunt folosite și pe Acasă, deci rămân aprobate prin `home.md`; `privacy.md`, `cookies.md` și `404.md` acoperă cheile paginilor respective; `contact.md` acoperă `contactPage.*` (etichetele și programul din lista datelor de contact) și textele formularului: etichete, opțiuni, ajutoare, indicii, erori, Companie, succes (`form.*`, cu excepțiile de mai jos). Excepții în `form.*`: `form.eyebrow`, `form.title`, `form.intro`, `form.introDirect` și `form.directTitle` se aprobă prin `home.md` (apar pe Acasă; pe `/contact/` sunt ascunse de `compact`, cu excepția titlului); `form.gdprConsent` și `form.gdprPolicy*` se aprobă prin `privacy.md` (aprobarea juridică o impune poarta paginii `privacy`, live). Cheile comune (header, footer) se aprobă împreună cu Acasă.

Gărzi:
1. Build-ul de producție pică dacă o pagină `live` are conținut `de-validat` sau îi lipsește fișierul de conținut. Serviciile și proiectele `de-validat` nu se generează în producție, iar un hub `live` fără nicio intrare aprobată oprește build-ul.
2. Un test pe `dist/` pică la orice link intern spre o pagină care nu există, deci și spre rute `planned`.
3. Registrul adreselor publicate (`src/i18n/published-urls.json`): o adresă publicată nu dispare fără 301.

Scheme de conținut (implementate în T8):
- Câmpuri comune: `sursa` (`client` = furnizat sau aprobat de client | `derivat` = redactat de echipă din sursele clientului), `stare` (`de-validat` | `aprobat`), `aprobatLa` (dată ISO, obligatorie la `aprobat`).
- Colecții: `pages`; `services` (`grupa`: arhitectura | topografie, `ordine`, `problema`, `livrabile`, `limite`); `projects` (`context`, `nevoie`, `metoda`, `livrabile`, `limite`, `rezultate`, `permisiune`, obligatoriu `true` la `aprobat`, `beneficiar` opțional și doar cu permisiune, `image`).

Corpul paginilor de servicii: `src/lib/md-lite.js` randează un subset Markdown intenționat restrâns (titlu `#`, secțiuni `##` cu `{#id}` opțional, paragrafe, liste `-` și `1.`, `**îngroșat**`, linkuri interne) și oprește build-ul, cu fișierul și rândul, pe orice altă sintaxă (italic, `###`, cod, HTML, tabele, linkuri externe etc.), ca textul aprobat să nu se degradeze în tăcere. `{#cum-lucram}` e obligatoriu pe paginile de serviciu; „Ce primești” se inserează înaintea `{#de-ce-depinde-costul}` dacă există (care trebuie să stea înaintea lui `{#cum-lucram}`), altfel înaintea `{#cum-lucram}`. Înainte de CMS (M4) se decide între md-lite și un parser CommonMark; randatorii `MdInline`, `RichText` și `LegalInline` rămân separați intenționat și se reevaluează odată cu alegerea parserului. Indiferent de alegere, aprobarea (`stare`, `aprobatLa`) nu trebuie să fie editabilă din CMS. Cum se impune în M4 (precondiții pe care le configurează operatorul înainte de CMS, nu cod din acest repo): Decap cu `publish_mode: editorial_workflow` (orice modificare trece printr-un PR); protecție pe `main` cu review obligatoriu; `CODEOWNERS` pe `src/content/**`, cu aprobatorul ca owner; un check în CI care pică dacă `stare` trece pe `aprobat` (sau `aprobatLa` se schimbă) fără aprobarea owner-ului. Fără ele, CMS-ul nu se activează.

### Consecințe
**Costuri:** un registru de adrese de ținut la zi; trei gărzi de întreținut. **Câștig:** nicio pagină
neaprobată în producție, niciun link rupt spre rute nepublicate. **Revenim dacă:** clientul schimbă
structura celor 7 secțiuni.

---

## ADR-0011 — Echipa de agenți: PM-ul își alege echipa și modelele; scribul scrie în creier

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** operatorul

### Context
Proiectul se construiește în Claude Code, ca roi (`sef`, `pm-dev`, executanți, verificatori, experți,
`scrib`). Definițiile globale din dotfiles spun „nu le trece `model`”: fiecare agent rulează pe modelul din
definiția lui. Operatorul a cerut ca PM-ul să-și aleagă echipa, experții și modelul fiecărui agent, iar
scribul să documenteze produsul și să noteze greșelile, care trebuie să ajungă în Obsidian.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — modelele fixe din definiții | simplu, deja testat | aceeași putere pe task-uri ușoare și grele | nu răspunde cererii |
| B — PM-ul alege modelul, cu limite și cu tabelul echipei | cost potrivit riscului; diversitate la verificare | o regulă de proiect peste regula globală | **ales** |
| C — schimbarea regulii global, în dotfiles | o singură regulă peste tot | atinge toate proiectele; cere OK separat | rămâne propunere pentru operator |

### Decizie
B. PM-ul trece explicit `model: "sonnet"` sau `"opus"`; Opus e maximul, Haiku doar cu OK-ul operatorului;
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

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** operatorul (2026-12-14)

### Context
Nicio cerință nu cere altă limbă. Engleza dublează textele și verificarea, într-un termen scurt.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — RO + EN de la început | clienți străini | dublează munca pe drumul critic | termenul |
| B — RO acum, harta de rute pregătită pentru EN | fără cost acum; EN se adaugă fără schimbarea URL-urilor RO | — | **ales** |

### Decizie
B. Harta de rute din proiectul-sursă intern (`src/i18n/routes.ts`, stare `live`/`planned` pe limbă) rămâne; EN e `planned`. Conținutul hărții: ADR-0012.

### Consecințe
**Revenim dacă:** clientul are clienți sau parteneri străini care contează.

---

## ADR-0009 — Mișcarea: sistemul din proiectul-sursă, View Transitions native și metoda Cinematic Web pe scena-semnătură

**Data:** 2026-12-14 · **Stare:** acceptat, standardul REVEAL modificat 19.12 de ADR-0025 · **A decis:** echipa, pe cerința operatorului („motion premium”)

### Context
Se cere un design premium, cu tranziții fluide. Mișcarea grea strică Core Web Vitals și accesibilitatea.
Proiectul-sursă intern are deja un sistem testat (GSAP + ScrollTrigger, standardul REVEAL, butonul de pauză WCAG 2.2.2,
reduced-motion tratat în JS). Cinematic Web (`~/Developer/Cinematic-website-builder`) adaugă un
`storyboard.json` care devine specificație de test și porți măsurate.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — doar sistemul din proiectul-sursă | testat, ieftin | fără o scenă-semnătură | prea puțin pentru „premium” |
| B — Cinematic Web pe tot site-ul | coregrafie peste tot | cost și risc de performanță pe fiecare pagină | termenul și CWV |
| C — sistemul din proiectul-sursă peste tot + View Transitions native între pagini + Cinematic Web doar pe scena de pe Acasă | premium unde contează, măsurabil | două metode de știut | **ales** |

### Decizie
C. Animații doar pe `transform` și `opacity`; `data-scene`/`data-el` pe scenele cu storyboard;
reduced-motion tratat în JS; butonul de pauză a fost păstrat la acea dată, înlocuit de ADR-0014. Porțile măsurate blochează (storyboard respectat,
LCP/INP/CLS, FPS la scroll, greutatea resurselor, overflow, erori în consolă); critica vizuală e consultativă.
View Transitions native între pagini, ca îmbunătățire progresivă (browserele fără suport navighează normal).

### Consecințe
**Costuri:** QA în browser pentru scena-semnătură. **Revenim dacă:** scena nu trece pragurile CWV după 2 runde → se simplifică.

---

## ADR-0008 — Roboții AI: căutarea și cererile utilizatorilor da, antrenarea nu

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** operatorul (2026-12-14)

### Context
GEO cere ca asistenții AI să poată citi site-ul când un om întreabă. Antrenarea modelelor e altă întrebare.
Cloudflare are politici proprii pentru roboții AI și poate adăuga un robots.txt gestionat, care se combină
cu al nostru. Proiectul-sursă intern a ales „căutare da, antrenare nu” (2026-12-01).

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — totul permis | vizibilitate maximă | conținutul intră și în antrenare | decizia clientului |
| B — căutare și cereri ale utilizatorilor permise, antrenare blocată | citare în răspunsuri, control pe antrenare | listă de roboți de întreținut | **ales** |
| C — totul blocat | control total | zero GEO | contrazice cerința |

### Decizie
B: `public/robots.txt` din proiectul-sursă, adaptat; politicile Cloudflare pentru roboți AI setate explicit să
corespundă; robots.txt gestionat de Cloudflare oprit, ca sursa să fie una. Se verifică cu `curl` după publicare.

### Consecințe
**Revenim dacă:** clientul vrea alt nivel de expunere.

---

## ADR-0007 — Conturile sunt ale SAS 360 SRL de la început; Deep Logic e administrator

**Data:** 2026-12-14 · **Stare:** acceptat; la lansare se aplică varianta B (17.12) · **A decis:** operatorul (2026-12-14); varianta B: clientul (2026-12-17)

### Context
Site-ul e al SAS 360 SRL, deci și conturile pe care rulează. Azi, zona sas360.ro e în contul Cloudflare al
operatorului, comun cu alte zone; emailul firmei e pe Zoho. Domeniul e cumpărat și avem acces la registrar
(operatorul, 2026-12-14). Mutarea zonei în alt cont cere schimbarea nameserverelor la registrar și refacerea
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
schimbate la registrar. Worker, Turnstile și Workers Builds se creează direct pe contul firmei (excepție: previzualizarea, temporar pe contul operatorului; vezi Consecințe); Resend la fel
(ADR-0003). GitHub: repo pe `ciprix-yp`; transferul către firmă îl decide operatorul. Google (Search Console, Business; GA4 nu
mai e la lansare, ADR-0015): proprietar contul firmei, Deep Logic administrator. Fiecare cont creat și mutarea zonei cer OK-ul
operatorului (`CLAUDE.md` §8). Lipsește adresa @sas360.ro care deține conturile (`MATERIALE.md`).

### Consecințe
Previzualizarea (M2) rulează temporar pe contul operatorului; mutarea pe contul firmei se face la lansare, odată cu zona
(decizia operatorului, 15.12). Operatorul păstrează pe contul firmei rolul cu toate drepturile, cu 2FA.
**Costuri:** o fereastră de lucru pe DNS înainte de 22.12; spike-ul din M0 se reface pe contul firmei.
**Câștig:** nimic de mutat după lansare. **Revenim dacă:** zona nu e mutată până pe 18.12 → B, ca publicarea
să nu alunece.

**Notă de stare, 17.12:** clientul a ales varianta B pentru lansare. Site-ul se publică pe contul Cloudflare al operatorului,
unde sunt deja zona și Worker-ul; mutarea pe contul firmei (zonă, Worker, Turnstile, Workers Builds) se face în ianuarie,
după runbook-ul de mai sus. Resend e pe contul firmei încă de la lansare. Decizia de mai sus rămâne ca istoric; până la
mutare, operatorul rămâne cel care administrează contul Cloudflare.

---

## ADR-0006 — Repo public cu documente neutre; internul în `sas360-intern` (privat)

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** operatorul (2026-12-14)

### Context
Editorul CMS (M4) e sigur doar cu rulesets aplicate pe GitHub (garda `content-guard`, scrierea restricționată).
Pe planul gratuit, rulesets-urile se aplică pe repo-uri publice, nu pe cele private. Proiectul-sursă intern a ales public,
cu documente neutre, pentru același motiv.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — public, documente neutre | rulesets gratuite; editorul protejat | codul se vede (fără secrete) | **ales** |
| B — privat pe planul gratuit | nimic nu se vede | fără rulesets: un editor cu drept de scriere poate împinge orice | risc la CMS |
| C — privat pe plan plătit | ambele | cost lunar | contrazice 0 €/lună |

### Decizie
A. În repo: cod, `CLAUDE.md`, `docs/` neutre. În `sas360-intern` (repo privat): starea, echipa, materialele
clientului, conturile. Nimic din istoria sau din conținutul proiectului-sursă și nimic intern nu intră în repo-ul public.

### Consecințe
**Costuri:** disciplina separării; `content-guard` și politica Actions refăcute după modelul din proiectul-sursă.
**Revenim dacă:** clientul refuză codul public → B, cu CMS-ul amânat sau cu alt mecanism de protecție.

---

## ADR-0005 — CMS-ul: Decap, ca în proiectul-sursă, livrat în M4

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** echipa (cerința: firma își administrează singură site-ul)

### Context
Firma trebuie să-și poată schimba singură textele și portofoliul, fără programator.
Proiectul-sursă are Decap 3.18.0 cu backend GitHub, proxy OAuth, CSP separat, `content-guard` și lecțiile din
decembrie (Safari, validare, rulesets). Publicarea site-ului nu depinde de CMS.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — Decap, refolosit din proiectul-sursă | testat pe același stack | defectele cunoscute de acolo | **ales** |
| B — Sveltia CMS | interfață mai nouă | nou pentru echipă; de verificat editorial workflow | rezervă |
| C — CMS headless pe API | editare comodă | lock-in, cost | respins |

### Decizie
A, în M4, nu pe drumul critic. Conținutul stă în colecții Markdown de la M0, deci editorul se pune peste
ce există. Editorul rulează pe un mediu separat, cu secretul OAuth doar acolo.

### Consecințe
**Revenim dacă:** probele cu editorul eșuează repetat → B.

---

## ADR-0004 — Măsurarea: GA4 cu acord (Consent Mode v2, mod de bază) + Cloudflare Web Analytics

**Data:** 2026-12-14 · **Stare:** înlocuit de ADR-0015 (16.12) · **A decis:** echipa (cerința: Google Analytics)

### Context
Cerințele includ Google Analytics, iar o campanie are nevoie de conversii. GA4 pune cookie-uri, deci
cere acordul vizitatorului înainte de încărcare. Proiectul-sursă a ales analytics fără cookie-uri și fără banner;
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
verificate și cere MX-ul Cloudflare, deci nu poate trimite confirmarea către vizitator și s-ar bate cu Zoho. Proiectul-sursă are deja fluxul testat: Turnstile, câmp-capcană,
verificarea originii, validare, Resend cu o reîncercare și cheie de idempotență, confirmare în fundal.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — Resend, fără stocare (ca în proiectul-sursă) | testat; 0 € la volumul unei firme mici | dacă emailul pică, cererea se pierde (vizitatorul vede eroarea) | **ales** |
| B — Resend + jurnal în D1 (UE) | nicio cerere pierdută | date personale stocate, retenție de gestionat | mai târziu, dacă e nevoie |
| C — serviciu de formulare terț | zero cod | date la terți, branding, limite | respins |

### Decizie
A. Contul Resend e al clientului (plan gratuit), cu domeniul sas360.ro verificat pe un subdomeniu de
trimitere; MX-ul Zoho rămâne neatins. Pe preview și local, trimiterea e simulată.

### Consecințe
**Revenim dacă:** apare un incident cu cereri pierdute sau clientul cere istoric → B.

---

## ADR-0002 — Găzduirea: Cloudflare Workers cu static assets, nu Pages

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** echipa

### Context
Pentru proiecte noi, Cloudflare recomandă Workers cu static assets; Pages merge în continuare, dar
funcțiile noi apar pe Workers. Proiectul-sursă e pe Pages + Functions.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — Pages + Functions, exact ca în proiectul-sursă | testat; `_headers` sigur | platforma în care nu mai investește furnizorul | fallback |
| B — Workers static assets + Worker pe `/api/*` | recomandarea actuală; un singur deploy; Workers Logs | intrarea Worker-ului se scrie (~30 de linii); `_headers` de verificat | **propus** |
| C — alt furnizor | — | contrazice cerința și 0 €/lună | respins |

### Decizie
B, cu spike în M0: `_headers` și `_redirects` aplicate (`curl -I`), endpoint-ul formularului prin Worker (azi `/api/lead`, ADR-0013), preview pe
branch prin Workers Builds, fără secrete în GitHub Actions. Dacă spike-ul pică, A (costul întoarcerii e mic).

### Rezultat (acceptat)
- Un singur Worker, `sas360-site`, cu **Worker Previews**: `main` publică în producție, iar branch-urile non-producție rulează
  `wrangler preview`. Previews NU moștenesc setările producției: variabilele lor stau în blocul `previews` din `wrangler.jsonc`.
- `workers_dev: false` și `preview_urls: true`.
- Din cauza `preview_urls` există URL-uri `*.workers.dev` care nu sunt domeniul producției. Nu le marcăm noindex în
  `_headers`: paginile au canonical spre sas360.ro și adresele nu se ghicesc. Se revede dacă apar în indexare. Cum le tratează formularul:
  - Previewul se recunoaște după flagul `SITE_ENV: "preview"`, pus doar în `previews.vars`, plus forma hostului
    `<prefix>-sas360-site.<eticheta>.workers.dev` (https, fără port, patru etichete). Subdomeniul contului nu se verifică și nu
    apare în repo (e public): din afara contului, o cerere ajunge la Worker-ul nostru doar pe hosturile lui (un `Host` fals duce la
    alt deployment). Un apelant din același cont (Service Bindings, Workers for Platforms) poate trimite orice URL; în producție, fără
    `SITE_ENV`, orice host workers.dev primește 403, iar secretul real rămâne obligatoriu. Deci verificarea n-ar adăuga protecție. Un flag de preview pe `sas360.ro` e refuzat.
  - Version URL-urile producției primesc 403 `origin`, pentru că `vars` (producția) nu are `SITE_ENV` și nu acceptă niciun host `workers.dev`.
  - Deployment URL-urile din Previews au forma `<id>-sas360-site.<cont>.workers.dev`, aceeași cu a unui preview, și sunt tratate ca
    preview: email simulat, doar secretul de test. Previews acceptă formularul (simulat) imediat, fără setare de cont, iar mutarea
    pe contul firmei nu cere cod.
  - Documentația Cloudflare spune că URL-ul `workers.dev` al unui Preview „includes an `X-Robots-Tag: noindex` response header”:
    https://developers.cloudflare.com/workers/previews/ (nu am verificat același lucru pentru Version URL-urile producției).
- Formularul acceptă doar hosturile cunoscute (producție, preview-ul Worker-ului, local), vezi `docs/ARCHITECTURE.md`.
- Documentație Cloudflare:
  - https://developers.cloudflare.com/workers/previews/configuration/
  - https://developers.cloudflare.com/workers/previews/custom-domains/
  - https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/

### Consecințe
**Câștig:** proiectul-sursă poate folosi proba pentru propria mutare. **Revenim dacă:** previzualizarea pe Worker Previews nu merge
la primul preview real (atunci varianta A, Pages + Functions).
**Risc acceptat temporar:** `/api/lead` pe hosturile `workers.dev` nu are WAF și rate limiting de zonă (acestea se aplică pe zona
sas360.ro), iar un flood ar consuma limita zilnică de cereri a contului. Mitigarea vine înainte de go-live: binding `ratelimits`
în Worker sau Cloudflare Access pe previews.

---

## ADR-0001 — Pornim dintr-un cod intern existent, fără istoria lui, plus o metodă internă de conținut și SEO

**Data:** 2026-12-14 · **Stare:** acceptat · **A decis:** echipa, pe cerința operatorului (refolosirea modulelor)

### Context
Un cod intern existent (proiectul-sursă) are stack-ul cerut: Astro 7, Tailwind 4, GSAP + Lenis, formularul
Turnstile + Resend, JSON-LD, `llms.txt`, robots.txt pentru roboți AI, CSP strict, CI cu porți de securitate,
Decap. Istoria lui git nu e potrivită pentru un repo public. Un proiect anterior are o metodă internă de
conținut și SEO (harta cuvintelor-cheie, ghidul de conținut), regulile frontend și garda shift-left din `.claude/`.

### Opțiuni
| Opțiune | Pentru | Contra | De ce nu |
|---|---|---|---|
| A — de la zero | curat | reface ce există și e testat | termenul |
| B — fork cu istoria proiectului-sursă | simplu | istorie străină într-un repo public | respins |
| C — copie dintr-un commit al proiectului-sursă, istorie nouă, curățată | refolosire, fără bagaj | se sincronizează manual fixurile (ex. CMS) | **ales** |

### Decizie
C. Se păstrează porțile, testele generice, mișcarea, formularul, JSON-LD, harta de rute, gărzile de build.
Se scot conținutul, textele, datele firmei, resursele vizuale și orice referință la proiectul-sursă.

### Consecințe
**Costuri:** fixurile ulterioare din proiectul-sursă se aduc manual, prin decizie. **Câștig:** M0 în ~o zi, nu o săptămână.
**Licențe:** codul preluat e MIT, titular `ciprix-yp`; `LICENSE` rămâne pentru cod, iar fonturile reluate își
păstrează `OFL.v1.txt`. Textele, fotografiile și sigla clientului nu intră sub MIT: `LICENSE` și README spun
explicit că sunt © SAS 360 SRL, toate drepturile rezervate. Fără mențiune, licența repo-ului ar putea fi
citită ca acoperind și materialele clientului, pe care nu avem dreptul să le licențiem.
