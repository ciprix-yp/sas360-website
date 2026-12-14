# Direcția vizuală: site SAS 360 (M1)

> Două direcții pentru pagina Acasă, ca să se aleagă una. Machetele statice: `directii/A.html` și
> `directii/B.html`. Storyboard-ul direcției recomandate: `storyboard.json`. Capturile: `capturi/`.
> Scris: 2026-12-14 (runda a doua; înlocuiește prima rundă, construită pe presupuneri). Actualizat în aceeași
> zi cu echipamentele firmei și cu serviciile stabilite.
> Stabilite: structura, serviciile (Arhitectură, Topografie) și sloganul. **Text de lucru**: descrierile
> serviciilor, echipamentele asociate lor și restul textelor (preluate din manual și din datele firmei).

## Sursa

Linia de design este **Manualul de brand SAS 360 v2.0 (concept pentru validare)**, decembrie 2026. Fiecare
regulă de mai jos are pagina din manual între paranteze, de forma (p. 19).

**Starea manualului.** Clientul a aprobat manualul: structura, serviciile și textul de prezentare. După
aprobare, proiectul a stabilit (decizie din 14.12.2026):

- **Serviciile sunt Arhitectură și Topografie**, aliniate cu echipamentele firmei. În hero și în secțiunea
  Servicii, cele două servicii înlocuiesc cele patru direcții de activitate din manual (p. 5, p. 23). Robotica
  stă la Tehnologii; educația și impactul social au secțiunile lor (Academy, Impact social).
- **Sloganul „Dincolo de vizibil.” e confirmat** (p. 11).
- **Sigla e în lucru.** Orbital (p. 14–17) nu se folosește; în machete apare doar cuvântul „SAS 360” în
  Space Grotesk 700, fără simbol, nici provizoriu.
- **Echipa apare ca roluri, nu ca persoane.** Pagina Acasă nu are secțiune de echipă; regula se aplică
  paginii Despre noi.

**Datele reale din machete.** Activitățile și echipamentele vin de la firmă (decembrie 2026): scanare 3D și
documentarea unui spațiu cu un scaner portabil SLAM; investigarea subsolului prin geoscanare, cu un sistem
montat pe cărucior; măsurarea poziției unui punct în teren cu GNSS RTK (receptor cu IMU, camere și distomat
laser); robotică, cu un robot patruped; workshopuri gratuite de scanare 3D, robotică și măsurători de teren.
În machete apare **doar tipul echipamentului**: fără producători, fără parteneri.

**Ce a căzut față de runda întâi.** Prima rundă pornea de la semnalele de pe stebingar.ro (antracit
`#2E2E2E`, ocru `#DAB63D`, Barlow, colțuri drepte). Toate sunt scoase; paleta și fonturile sunt cele din
manual. Serviciile Arhitectură și Topografie, presupuse în prima rundă, sunt acum decizie de proiect, legată
de echipamente, nu de site-ul vechi.

**Structura e hotărâtă.** Navigația are cele 7 secțiuni din manual: Despre noi, Servicii, Tehnologii,
Proiecte, Impact social, Academy, Contact (p. 23–24). Rutele (slug-urile) și paginile care sunt live pe 22.12
le stabilește arhitectul; machetele folosesc doar ancore în pagină (`#servicii`, `#proiecte` …), nu rute.

**Ce nu intră din manual.** Repo-ul e public. În machete, în acest document și în capturi nu intră cifrele
angajamentelor sociale, partenerii numiți, relațiile cu alte firme, numele persoanelor și statutul juridic.
Impactul social apare doar ca secțiune generică, cu loc rezervat. PDF-ul manualului nu e în repo.

## Regulile din manual și cum le aplică machetele

| Regulă | Pagina | În machete |
|---|---|---|
| Paleta: Graphite `#101820` fundal principal, Steel `#263746` suprafețe, Electric cyan `#00D4E8` accent pe închis, Titanium `#A4B3BF` text secundar pe grafit, White `#F5F7FA` fundal deschis | p. 19 | tokenurile ambelor machete |
| Proporția orientativă: grafit ~55%, steel ~20%, titan ~12%, alb ~8%, cyan ~5%; compozițiile închise sunt cele principale | p. 19 | A o urmează; B e varianta pe fundal deschis (vezi costul lui B) |
| Pe alb: cyan închis `#006D78` pentru text și logo; cyanul electric e accent, nu text pe alb | p. 19 | B folosește `#006D78`; cyanul electric apare în B doar în subsolul grafit |
| Titluri: Space Grotesk 600–700, 40–64 px desktop, 30–40 px mobil | p. 20 | H1 38 → 64 px, H2 30 → 44 px |
| Text: Inter 400–500, 16–18 px, interlinie 1,5 | p. 20 | corp 16 → 18 px, interlinie 1,5 |
| Date și etichete: IBM Plex Mono 400, 12–14 px, pentru coordonate și parametri | p. 20 | etichete 13 px, etichetele din scenă 12 px |
| Fără majuscule excesive sau efecte decorative | p. 20 | nicio etichetă cu majuscule forțate, fără umbre, fără strălucire |
| Limbaj grafic: point cloud, curbe topografice, orbital/radar, „fără artificii science-fiction”; ilustrațiile stau pe cartele Steel, pe o grilă fină | p. 21 | A: nor de puncte și traseu pe teren; B: curbe de nivel; ambele: nor de puncte, secțiune de subsol și radar în imaginile proiectelor |
| Fotografie: oameni și contexte reale, lumină naturală | p. 22 | loc rezervat „Fotografie: oameni în activități reale, cu acordul lor de imagine” |
| Date vizuale: nori de puncte reali, cu permisiune; simulările se etichetează explicit | p. 22 | scenele poartă eticheta „Ilustrație conceptuală” și „Simulare” |
| Iconuri: grilă de 24 px, contur 1,5–2 px, capete consecvente, un singur stil | p. 22 | două iconuri proprii pentru servicii, 24 px, contur 1,5 px, capete rotunde |
| Mișcare: „Trasează, scanează, reconstruiește. Tranziții de 180–300 ms, demonstrații 1–3 s; respectă preferința pentru mișcare redusă.” | p. 22 | tranziții 180–300 ms; scene de 2,1 s (A) și 1,8 s (B); reduced-motion în JS |
| Logo: Orbital e concept; wordmark-ul „SAS 360” | p. 14–17 | sigla e în lucru: doar cuvântul „SAS 360” în Space Grotesk 700 |
| Vocea: concretă, transparentă, consultativă, accesibilă, empatică, responsabilă; „tu” | p. 12 | titlul de contact e chiar exemplul consultativ din manual |
| Slogan și apeluri la acțiune: „Dincolo de vizibil.”; „Solicită o ofertă. Descoperă proiectele. Participă la activitățile educaționale.” | p. 11 | H1 (slogan confirmat), butonul principal, linkurile secundare |
| Mesajul de site, descrierea, mesajul de educație, tiparul studiului de caz | p. 13 | hero, „Despre noi”, Academy, „Proiecte” |
| Website, prima impresie: navigația cu 7 secțiuni, buton cyan cu text închis, rază mică, cartele sub hero; „servicii și rezultate înaintea tehnologiilor” | p. 23 | antetul și hero-ul ambelor machete; sub hero, cele două servicii în locul celor patru direcții |
| Arhitectura site-ului: șase grupuri de pagini | p. 24 | secțiunile paginii Acasă, cu ancorele lor |
| Procesul: definirea nevoii, captare, procesare, control, livrare și interpretare | p. 6 | lista numerotată din „Despre noi” |
| Direcțiile de activitate, cu rezultatul fiecăreia | p. 5 | înlocuite de cele două servicii; „Rezultat” păstrează formularea direcțiilor corespunzătoare (scanare → Arhitectură, măsurători de teren → Topografie) |
| Finanțare: zonă rezervată pentru sigle și mențiuni obligatorii; nu se inventează embleme, formule sau dimensiuni | p. 27 | celulă rezervată în subsol, fără conținut inventat |

## Ce au în comun cele două direcții

**Conținutul paginii Acasă**, în ordine: hero (eticheta „Arhitectură / Topografie”, sloganul, mesajul de
site din p. 13), Servicii (cele două, fiecare cu descriere, echipament și rezultat), „Despre noi” cu procesul
(p. 6) și Tehnologii (cele patru echipamente), „Proiecte” cu tiparul studiului de caz (p. 13), „Impact social
și Academy” (mesajul de educație din p. 13, workshopurile gratuite, locul rezervat pentru impact), „Contact”,
subsolul cu zona de finanțare (p. 27). Navigația are toate cele 7 secțiuni; pe desktop (de la 1120 px) e
întreagă în antet, dedesubt e în meniu.

**Echipamentele, doar ca tip** (text de lucru):

| Echipament | Serviciul | Unde apare |
|---|---|---|
| Scaner portabil SLAM | Arhitectură | cartela serviciului, Tehnologii, scena din A |
| Receptor GNSS RTK cu IMU, camere și distomat laser | Topografie | cartela serviciului, Tehnologii, punctul GNSS din scena A |
| Sistem de geoscanare montat pe cărucior | Topografie | cartela serviciului, Tehnologii, secțiunea de subsol din studiul de caz 2 |
| Robot patruped | Tehnologii | Tehnologii, studiul de caz 3 |

**Tipografia** (p. 20), cu `clamp()` între mobil și desktop:

| Rol | Font | Mobil → desktop | Greutate | Interlinie | Spațiere |
|---|---|---|---|---|---|
| Display (H1, unul pe pagină) | Space Grotesk | 38 → 64 px | 700 | 1,04 | −0,02 em |
| H2 | Space Grotesk | 30 → 44 px | 600 (contact: 700) | 1,1 | −0,015 em |
| H3, titluri de servicii și cartele | Space Grotesk | 20 → 28 px | 600 | 1,2–1,3 | 0 |
| Corp | Inter | 16 → 18 px | 400 | 1,5 | 0 |
| Butoane, navigație | Inter | 15–16 px | 500 | 1,2 | 0 |
| Etichete, date | IBM Plex Mono | 13 px (12 px în scenă) | 400 | 1,45 | +0,01 em |

**Fonturile** sunt găzduite local, în `fonts/` (Fontsource, woff2, subseturile latin și latin-ext, licență
SIL OFL 1.1 în `fonts/OFL.txt`). Literele ă, ș, ț sunt în latin-ext, deci o pagină în română încarcă
ambele subseturi: 10 fișiere, ~197 KB. În implementare se face un subset propriu (latin plus ăâîșț și
majusculele lor), ca greutatea să scadă aproape la jumătate.

**Grila și formele.** 12 coloane pe desktop (lățime maximă 1280 px, 24 px între coloane), 4 pe mobil
(16 px); margini `clamp(20px, 5vw, 72px)`. Butoanele au raza de 4 px din macheta de site (p. 23), cartelele
6 px. Fără umbre: adâncimea vine din tonul suprafeței.

**Mișcarea** (p. 22):

| Ce | Durată | Easing | Proprietăți |
|---|---|---|---|
| Hover (strat peste buton, subliniere) | 240 ms | `signature` `cubic-bezier(0.22, 1, 0.36, 1)` | `opacity`, `transform: scaleX` |
| Apăsare | 180 ms | `signature` | `transform: scale(0.98)` |
| Demonstrația din hero | 1–3 s (A ≈ 2,1 s; B ≈ 1,8 s), o singură dată, când scena e vizibilă 40% | vezi fiecare direcție | `transform`, `opacity` |
| Aparițiile din restul paginii | doar în implementare: standardul REVEAL din `motion-system.ts` | — | `opacity`, `y` |

Nimic nu se mișcă în buclă, nimic nu e legat de scroll, culorile nu se animă. Titlul și textul din hero nu se
animă (sunt LCP-ul).

**Reduced-motion (tratat în JS).** Un script din `<head>` pune clasa `motion-ok` doar dacă
`prefers-reduced-motion` nu cere reducere. Stările de pornire ale scenelor există doar sub `motion-ok`; fără
ea (sau fără JS), scena e direct în starea finală, iar butonul „Reia demonstrația” nu apare.

## Contraste

Calculate cu formula de luminanță relativă din WCAG 2.2.

**Pe fundal închis (A, subsolul lui B):**

| Pereche | Raport | Nivel |
|---|---|---|
| White pe Graphite (text) | 16,67:1 | AAA |
| Titanium pe Graphite (text secundar, etichete) | 8,33:1 | AAA |
| Electric cyan pe Graphite (etichete, ilustrații, focus) | 9,87:1 | AAA |
| White pe Steel (text pe cartele) | 11,39:1 | AAA |
| Titanium pe Steel (descrieri, eticheta „Echipament”) | 5,69:1 | AA |
| Electric cyan pe Steel (etichetele „Rezultat”) | 6,74:1 | AA |
| Graphite pe Electric cyan (eticheta butonului) | 9,87:1 | AAA |
| Graphite pe cyan cu stratul de hover (`#45DEED`) | 11,01:1 | AAA |
| Titanium pe Graphite, ca bordură de control (meniu, „Reia”) | 8,33:1 | ≥ 3:1, componentă |
| Steel pe Graphite (linii despărțitoare) | 1,46:1 | doar decor, fără rol de informație |

**Pe fundal deschis (B):**

| Pereche | Raport | Nivel |
|---|---|---|
| Graphite pe White (text) | 16,67:1 | AAA |
| Steel pe White (text secundar) | 11,39:1 | AAA |
| `#006D78` pe White (etichete, linkuri, iconuri) | 5,66:1 | AA |
| `#006D78` pe `#E5E9EE` (banda „Despre noi”, cu Tehnologii) | 4,98:1 | AA |
| Graphite / Steel pe `#E5E9EE` | 14,68:1 / 10,03:1 | AAA |
| White pe Graphite (butonul principal) / pe Steel (hover) | 16,67:1 / 11,39:1 | AAA |
| `#006D78` pe foaia de bază `#C4CED7` (curba de nivel) | 3,80:1 | ≥ 3:1, grafic |
| Electric cyan pe White | 1,69:1 | **interzis** ca text sau linie cu sens (p. 19) |
| Titanium pe White (linii despărțitoare) | 2,00:1 | doar decor |

---

## Direcția A: „Traseul” (în prima variantă a rundei: „Stația”)

**Ideea, în trei rânduri.** Prima impresie din manual (p. 23), dusă până la capăt: compoziție grafit,
cartele Steel, cyan doar ca semnal. În hero, echipamentele firmei fac ce face firma: scanerul portabil SLAM
parcurge traseul, fațadele devin nor de puncte, volumul se reconstruiește, iar un punct GNSS RTK îl leagă de
coordonate. Cele două servicii, Arhitectură și Topografie, într-o singură demonstrație de două secunde.

**De ce s-a schimbat scena.** Prima variantă avea o stație fixă cu un braț rotativ (radar). Firma lucrează
cu un scaner portabil SLAM, care scanează din mers, deci scena arată acum tipul de echipament folosit
efectiv. Direcția și-a schimbat numele odată cu scena: „Stația” → „Traseul”.

**Paleta, pe roluri.** Graphite: fundalul paginii și al scenei. Steel: cartelele serviciilor, cartela scenei,
banda de contact, banda de machetă. White: textul, jalonul GNSS. Titanium: textul secundar, punctele de teren,
grila terenului. Electric cyan: butonul principal, etichetele mono, traseul, scanerul, punctele de pe fațade,
muchiile volumului, focusul. Proporția vizibilă pe pagină urmează bara din p. 19.

**Compoziția.** Hero asimetric: textul pe coloanele 1–6, cartela scenei pe 7–12 (pe mobil, sub text). Sub
hero, cele două servicii ca două cartele Steel late, fiecare cu număr mono, icon, descriere, echipament și
„Rezultat”. „Despre noi”: textul în stânga, procesul ca listă numerotată cu marcaje cyan în dreapta, apoi
Tehnologii: cele patru echipamente pe un rând (pe desktop), fiecare cu domeniul, tipul și ce face. Proiectele:
trei cartele cu imagini conceptuale (nor de puncte, secțiune de subsol cu căruciorul de geoscanare, radar).

### Scena-semnătură: „Traseul”

Tehnica: `css` (animații CSS pornite din JS), fără scroll. Pornește o singură dată, când cartela e
vizibilă 40% (pe mobil e sub text). Desenul e un SVG de 600 × 470 în proiecție izometrică
(x = 300 + 0,866 (gx − gy), y = 330 + 0,5 (gx + gy) − z), calculat dintr-un plan al terenului.

1. **0 ms.** Textul și butoanele sunt deja pe loc. În cartelă: grila fină, terenul (o grilă izometrică de
   40 de unități, decupată la un disc), scanerul (un punct cyan cu raza lui de captare, o elipsă pe teren)
   la începutul traseului, la vest de clădire. Eticheta „Simulare”.
2. **0–1300 ms. Trasează și scanează.** Scanerul merge uniform (`linear`) de-a lungul fațadei de sud, apoi
   al celei de est (cotul la 54,1% din timp, adică 200 din 370 de unități). Traseul rămâne în urma lui ca linie
   cyan punctată, în 12 bucăți (180 ms fiecare). Punctele apar când scanerul trece la cel mult 75 de unități
   de ele: 25 de grupuri de câte 50 ms, 184 de puncte pe fațade (cyan) și 120 pe teren (titan). Golurile din
   fațade sunt ferestrele; spatele clădirii rămâne nescanat, iar acoperișul nu se vede de la sol.
3. **1300 ms.** Scanerul se stinge (240 ms, `exit`).
4. **1350–1900 ms. Reconstruiește.** Norul coboară la 40% (300 ms); fațada de sud (1400 ms), apoi cea de est
   (1500 ms) apar peste puncte (260 ms, `y` 8 → 0), acoperișul coboară la locul lui (1620 ms, 280 ms,
   `y` −12 → 0). Ferestrele rămân goluri în volum, ca în nor.
5. **1720–2060 ms. Georeferențiază.** Apare punctul GNSS RTK (reperul de la sol, jalonul cu receptorul, o
   linie punctată spre etichetă), apoi eticheta „Punct GNSS RTK / X 47,79 / Y 22,88 / Z 124,35”, cu valori
   evident ilustrative.
6. **Repaus.** Rămân traseul, norul la 40%, volumul și punctul GNSS. Sub desen: „Trasează, scanează,
   reconstruiește.” (p. 22), „Scanerul portabil SLAM parcurge traseul, fațadele devin nor de puncte, iar din
   puncte se reconstruiește volumul.” și eticheta „Ilustrație conceptuală, date simulate”. „Reia
   demonstrația” există doar în machetă, pentru evaluare.

Pe mobil: aceeași secvență; cartela e mai înaltă (600 × 570), cu desenul jos, ca eticheta de coordonate să
nu atingă acoperișul.

Scanerul e un strat SVG separat (la nivel HTML), mutat cu `transform: translate()` în procente din propria
cutie (28,87% / 21,28% la cot, 53,4% / 3,19% la final), deci urmărește desenul la orice lățime și rulează pe
compositor. Restul sunt opacități în SVG.

### Riscuri și cost

- **Elemente animate:** un strat pe compositor (scanerul), 12 bucăți de traseu, 25 de grupuri de puncte (nu
  304 puncte), norul, trei fețe, punctul GNSS și eticheta. Măsurat: FPS median 120, p5 108, cel mai lung
  cadru 10 ms, pe desktop și pe mobil emulat.
- **Greutate:** scena e SVG inline (~10,6 KB necomprimat), fără imagini, fără bibliotecă; JS-ul scenei
  ~1 KB.
- **Gust:** traseul și raza scanerului sunt linii subțiri pe teren, fără strălucire și fără zgomot (p. 21).
- **Credibilitate:** scena arată tipurile de echipament pe care firma le folosește, dar datele sunt simulate
  și etichetate ca atare. Un nor real, cu permisiune (p. 22), o poate înlocui fără să schimbe coregrafia.
- **Textele lungi pe grafit** obosesc mai repede. Pentru paginile lungi (studii de caz, Academy) A poate
  folosi secțiuni White cu `#006D78`, cum face B; manualul lasă ~8% alb în compoziție (p. 19).
- **Ce costă A:** cel mai puțin din cele două. O scenă SVG + CSS, fără 3D, care merge pe orice telefon;
  stilul e cel din manual, deci aprobarea nu cere reinterpretări.

---

## Direcția B: „Macheta”

**Ideea, în trei rânduri.** Varianta pe fundal deschis a manualului: o pagină ca o planșă tehnică, White cu
text grafit și accente `#006D78`. În hero, harta cu curbe de nivel se ridică într-o machetă în trepte, iar
pe platou se așază volumul reconstruit. Spune „de la teren la model”, adică de la Topografie la Arhitectură,
cu un singur gest.

**Paleta, pe roluri.** White: fundalul. Graphite: textul, butonul principal, subsolul. Steel: textul secundar,
bordurile de control. `#006D78`: etichetele mono, linkurile, iconurile, curbele de nivel. Titanium: liniile
despărțitoare și grosimea foilor. Nuanțe derivate (Titanium amestecat cu White): `#C4CED7`, `#CCD5DC`,
`#D5DCE2`, `#DDE3E8`, `#E5E9EE` pentru foile machetei, banda „Despre noi” și fundalul imaginilor. Ele **nu
sunt în manual** și cer aprobare. Cyanul electric apare doar în subsolul grafit.

**Compoziția.** Hero asimetric, macheta pe o grilă fină, fără cartelă. Serviciile sunt un tabel tehnic cu
rigle, în două coloane, nu cartele. Procesul din „Despre noi” e o riglă gradată cu cinci diviziuni, urmată de
Tehnologii. Subsolul e un cartuș de planșă (tabel de celule), cu zona de finanțare într-o celulă proprie.
Conținutul (servicii, echipamente, Academy, proiecte) e același ca în A.

### Scena pe scroll din prima rundă nu respecta „demonstrații 1–3 s”

În prima rundă, B avea un hero fixat 200 vh, cu foile ridicate de scroll. Față de manual (p. 22):

- **Durata o dicta scroll-ul, nu demonstrația.** Pe desktop, scena consuma un ecran întreg de scroll (~800 px):
  cine citește încet o vedea 5–10 s, cine derulează repede, sub o secundă. „Demonstrații 1–3 s” cere o
  durată fixă, scurtă.
- **Fixarea amâna serviciile.** Prima impresie din manual pune „servicii și rezultate înaintea
  tehnologiilor” (p. 23); un ecran de scroll blocat pe o ilustrație face invers.
- **Cost de QA:** fixarea cerea verificări pe iOS Safari (`100dvh`, bara de adresă) și un handler de scroll.

**Ajustarea:** scena e acum o demonstrație de 1,8 s, pornită când macheta e vizibilă, fără fixare și fără
legătură cu scroll-ul. Rotirea „plan → axonometrie”, scoasă în prima rundă, revine: acum e chiar pasul
„reconstruiește”, pentru că starea de pornire este harta plană (pasul „trasează”).

### Scena-semnătură: „Macheta”

Tehnica: `css`, cu transformări 3D pe elemente HTML (proiecție ortogonală, fără perspectivă), fără canvas.

1. **0–300 ms. Trasează.** Șase foi suprapuse, văzute de sus: o hartă cu curbe de nivel `#006D78` pe
   nuanțe de titan, platoul alb în mijloc.
2. **300–1550 ms. Reconstruiește.** Fiecare foaie se înclină în axonometrie (`rotateX` 56°, `rotateZ` −40°)
   și se ridică la nivelul ei (22 px pe desktop, 10 px pe mobil), cu 50 ms decalaj de la o foaie la alta,
   1000 ms fiecare, `signature`. Grosimea foilor apare de la 650 ms (240 ms).
3. **1350–1800 ms.** Volumul (două corpuri: acoperiș Titanium, fețe Steel și Graphite) coboară pe platou
   (`y` −110 → 0 pe desktop, −48 → 0 pe mobil, 450 ms) și fețele apar în 240 ms.
4. **1560–1800 ms.** Etichetele mono „Curbe de nivel” și „Volum reconstruit” apar (pe desktop); pe mobil,
   o legendă sub machetă, mereu vizibilă.
5. **Repaus.** Macheta rămâne în axonometrie. Eticheta „Ilustrație conceptuală”.

Două detalii din prima rundă, păstrate:

- **Opacitatea stă pe fețele clădirii, nu pe volum.** Opacitatea sub 1 pe un element `preserve-3d` îl turtește.
- **`overflow: clip` pe machetă.** Cutiile pătrate ale foilor, rotite, sunt mai late decât macheta; fără clip,
  pagina se lățea pe mobil. Aceeași regulă e și în A, pe stratul scanerului, care se deplasează spre dreapta.

Un detaliu nou: hero-ul e o grilă, iar `.wrap` din el are margini auto; macheta are `container-type`, deci
lățime intrinsecă zero, și `.wrap` se strângea. Regula `.hero > .wrap { width: 100% }` e în ambele machete.

### Riscuri și cost

- **Memoria GPU:** 6 foi și clădirea sunt straturi 3D proprii (~7 straturi cât scena), mai mult decât A.
  În implementare: cutia fiecărei foi = cutia conturului ei, `will-change` doar cât rulează scena.
- **3D pe iOS Safari:** `preserve-3d` și `backface-visibility` cer verificare pe dispozitiv real.
- **Abatere de la manual:** compoziția deschisă e secundară în manual (p. 19), cyanul, semnalul brandului,
  aproape dispare, iar nuanțele foilor sunt derivate. Toate trei cer acordul clientului.
- **Echipamentele nu apar în scenă:** B arată rezultatul (teren → volum), nu cum se obține.
- **Ce costă B:** mai mult decât A la dezvoltare (3D, unități `cqw`) și la QA (iOS, memorie), plus o rundă de
  aprobare pentru abaterile de paletă.

---

## Recomandarea: direcția A, „Traseul”

1. **E prima impresie din manual.** Compozițiile închise sunt cele principale (p. 19), macheta de site e
   grafit cu buton cyan și cartele Steel (p. 23), ilustrațiile stau pe Steel (p. 21). A interpretează cel mai
   puțin, deci are cel mai mic risc la aprobare.
2. **Păstrează semnalul brandului.** Cyanul electric trăiește doar pe închis (p. 19). În B dispare din pagină
   și trebuie înlocuit cu `#006D78` și cu nuanțe derivate care nu sunt în manual.
3. **Scena arată echipamentele firmei și ambele servicii.** Scanerul SLAM și norul de puncte sunt
   Arhitectura, punctul GNSS RTK e Topografia, iar firul e „Trasează, scanează, reconstruiește” (p. 22). B
   leagă și ea cele două servicii (curbe de nivel → volum), dar ca abstracție, fără echipament.
4. **E mai ieftină și mai robustă.** SVG și CSS, un singur strat pe compositor, fără 3D; aceeași demonstrație
   pe orice telefon.

**Ce ia A de la B:** secțiunile White cu `#006D78` pentru paginile cu text lung (studii de caz, Academy),
în limita părții de alb din manual, și harta cu curbe de nivel ca ilustrație pentru pagina de Topografie.
Dacă clientul preferă totuși pagina deschisă, B e gata și verificată; scena ei rămâne o demonstrație de
1,8 s, nu una pe scroll.

## Storyboard-ul

`storyboard.json` descrie pagina Acasă în direcția A: scena „scanare” (demonstrația „Traseul”, cu fiecare
element, timpii și starea de pornire și de final) și scenele de apariție din restul paginii, care există doar
în implementare (standardul REVEAL). Granițele scenelor sunt măsurate pe macheta A (momentul în care
marginea de sus a secțiunii trece de mijlocul ecranului). `meta.url` e adresa implementării, nu a machetei.

## Verificarea machetelor

Rulată pe machetele finale, servite local, la 375 × 812 și 1280 × 800.

| Verificare | A „Traseul” | B „Macheta” |
|---|---|---|
| ui-verify, cu mișcare redusă și cu mișcare (3 s după încărcare) | fără overflow orizontal; ținte tactile sub 24 / 44 px: 0 / 0; text sub 12 px: 0; axe: nicio încălcare WCAG A/AA; consolă, erori de pagină, cereri eșuate: 0 | la fel |
| Demonstrația, verificată în timp, pe elementele din storyboard | PASS, 26 de verificări: 2042 ms desktop, 2033 ms mobil; FPS median 120, p5 108 | PASS, 17 verificări: 1767 ms desktop, 1725 ms mobil; FPS median 120, p5 108 |
| perf-budget (Cinematic Web) | PASS: LCP 36 / 20 ms, CLS 0, 248 KB în total, cel mai mare fișier 35 KB, fără JS extern | PASS: LCP 24 / 28 ms, CLS 0, 244 KB, cel mai mare fișier 35 KB |
| motion-a11y (Cinematic Web) | PASS pe ambele lățimi | PASS pe ambele lățimi |
| Overflow orizontal în timpul demonstrației | 0 px la 375 și la 1280 | 0 px la 375 și la 1280 |
| verify-storyboard, structura (`--schema-only --strict`) | PASS (`storyboard.json`) | — |
| verify-storyboard, conformitatea pe scroll | FAIL 18 / 18, artefact de măsurare (mai jos) | FAIL 9 / 9, același artefact |

**De ce conformitatea pe scroll iese FAIL.** `verify-storyboard` citește starea elementelor la poziții de
scroll (derulează, așteaptă două cadre și 120 ms, apoi citește). O demonstrație în timp, pornită o singură
dată, e la acele momente fie la început, fie gata: traseul și primele puncte se aprind la 0–25 ms, deci par
„deja în starea finală la 0%”, iar fațadele sunt încă la 0% când se citește poziția de 8–10%. Instrumentul
nu are un mod pentru demonstrații în timp. De aceea demonstrațiile au fost verificate cu un verificator în
timp, construit pentru această rundă, cu aceleași praguri ca `verify-storyboard` (cel mult 15% din drum la
pornire, cel puțin 85% la final) plus regula din manual (durata între 1 și 3 s, fără buclă). Propunere pentru
Cinematic Web: un mod „în timp” pentru scenele de tip demonstrație.

**Contrastele** sunt cele din tabelele de mai sus, calculate pe culorile din tokenuri.

### Capturile

În `capturi/`, ca WebP fără pierderi (aceiași pixeli ca PNG-ul; capturile pe toată pagina în PNG depășeau
limita de 500 KB a verificării pre-commit pentru fișiere mari):

| Fișier | Ce arată |
|---|---|
| `A-mobil-375.webp`, `A-desktop-1280.webp` | macheta A, toată pagina, în starea finală |
| `B-mobil-375.webp`, `B-desktop-1280.webp` | macheta B, toată pagina, în starea finală |
| `A-scena-traseu-1100ms-desktop.webp` | scena A la 1100 ms: scanerul pe fațada de est, traseul și norul pe jumătate |
| `B-scena-1-plan-desktop.webp` | scena B la 250 ms: harta plană |
| `B-scena-2-relief-desktop.webp` | scena B la 900 ms: foile ridicate, fără clădire |
| `B-scena-3-cladire-desktop.webp` | scena B la 2000 ms: macheta cu volumul |

## Ce rămâne de validat

- [ ] Paleta și fonturile: confirmare explicită că intră în aprobarea manualului.
- [ ] Sigla, în lucru; până atunci doar cuvântul „SAS 360” (Orbital nu se folosește).
- [ ] Descrierile celor două servicii și asocierea echipament–serviciu (text de lucru).
- [ ] „Academy” e un cuvânt englezesc, iar site-ul e doar în română (ADR-0010): rămâne nume propriu sau se
      traduce?
- [ ] Nuanțele derivate din B, dacă se alege B sau secțiunile deschise din A.
- [ ] Nori de puncte reali, cu permisiune și metadate (p. 22), în locul simulării din scenă.
- [ ] Fotografii cu oameni și contexte reale, cu acord de imagine (p. 22).
- [ ] Rolurile echipei, pentru pagina Despre noi (fără nume de persoane).
- [ ] Conținutul secțiunii Impact social, doar după validare (p. 24, p. 30).
- [ ] Elementele de vizibilitate ale finanțării (p. 27): dacă ghidul cere siglele deasupra pliului, se adaugă
      o bandă în antet.
- [ ] Datele firmei din subsol.
- [ ] Documentele proiectului: serviciile din `CLAUDE.md`, `docs/ARCHITECTURE.md` și câmpul `serviciu` din
      `docs/DB_MAP.md` (arhitectură, topografie) sunt în acord cu decizia; rămân de actualizat de cei care le
      dețin presupunerea „SAS 360 folosește brandul SAS (sigla de pe stebingar.ro)” din `CLAUDE.md` (brandul
      e acum manualul SAS 360) și harta paginilor din `CLAUDE.md` (5 pagini) față de cele 7 secțiuni alese.
