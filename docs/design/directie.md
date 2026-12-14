# Direcția vizuală: site SAS 360 (M1)

> Două direcții pentru pagina Acasă, ca să se aleagă una. Machetele statice: `directii/A.html` și
> `directii/B.html`. Storyboard-ul direcției recomandate: `storyboard.json`. Capturile: `capturi/`.
> Scris: 2026-12-14 (runda a doua; înlocuiește prima rundă, construită pe presupuneri).
> Textele din machete sunt **text de lucru**, preluate din manual; nu sunt validate de client.

## Sursa

Linia de design este **Manualul de brand SAS 360 v2.0 (concept pentru validare)**, decembrie 2026. Fiecare
regulă de mai jos are pagina din manual între paranteze, de forma (p. 19). Manualul însuși e un concept:
paleta, fonturile, sigla și sloganul sunt propuneri de aprobat (p. 2, p. 30). Machetele le aplică așa cum
sunt scrise; dacă clientul schimbă ceva la aprobare, se schimbă tokenurile, nu structura.

**Ce a căzut față de runda întâi.** Prima rundă pornea de la semnalele de pe stebingar.ro (antracit
`#2E2E2E`, ocru `#DAB63D`, Barlow, colțuri drepte) și de la presupunerea că SAS 360 face „arhitectură și
topografie”. Toate acestea sunt scoase. Activitatea vine acum din cele patru direcții din manual (p. 5).

**Structura e hotărâtă.** Site-ul are structura completă din manual: 7 secțiuni în navigație (Despre noi,
Servicii, Tehnologii, Proiecte, Impact social, Academy, Contact; p. 23–24) și cele 4 direcții de activitate
(p. 5). Denumirile rămân propuneri nevalidate de client, deci în machete sunt marcate „text de lucru”.
Rutele (slug-urile) și paginile care sunt live pe 22.12 le stabilește arhitectul; machetele folosesc doar
ancore în pagină (`#servicii`, `#proiecte` …), nu rute.

**Ce nu intră din manual.** Repo-ul e public. În machete, în acest document și în capturi nu intră cifrele
angajamentelor sociale, partenerii numiți, relațiile cu alte firme, numele persoanelor și statutul juridic.
Impactul social apare doar ca secțiune generică, cu loc rezervat. PDF-ul manualului nu e în repo.

## Regulile din manual și cum le aplică machetele

| Regulă din manual | Pagina | În machete |
|---|---|---|
| Paleta: Graphite `#101820` fundal principal, Steel `#263746` suprafețe, Electric cyan `#00D4E8` accent pe închis, Titanium `#A4B3BF` text secundar pe grafit, White `#F5F7FA` fundal deschis | p. 19 | tokenurile ambelor machete |
| Proporția orientativă: grafit ~55%, steel ~20%, titan ~12%, alb ~8%, cyan ~5%; compozițiile închise sunt cele principale | p. 19 | A o urmează; B e varianta pe fundal deschis (vezi costul lui B) |
| Pe alb: cyan închis `#006D78` pentru text și logo; cyanul electric e accent, nu text pe alb | p. 19 | B folosește `#006D78`; cyanul electric apare în B doar în subsolul grafit |
| Titluri: Space Grotesk 600–700, 40–64 px desktop, 30–40 px mobil | p. 20 | H1 38 → 64 px, H2 30 → 44 px |
| Text: Inter 400–500, 16–18 px, interlinie 1,5 | p. 20 | corp 16 → 18 px, interlinie 1,5 |
| Date și etichete: IBM Plex Mono 400, 12–14 px, pentru coordonate și parametri | p. 20 | etichete 13 px, eticheta din scenă 12 px |
| Fără majuscule excesive sau efecte decorative | p. 20 | nicio etichetă cu majuscule forțate, fără umbre, fără strălucire |
| Limbaj grafic: point cloud, curbe topografice, orbital/radar, „fără artificii science-fiction”; ilustrațiile stau pe cartele Steel, pe o grilă fină | p. 21 | A: toate trei motivele în scenă; B: curbele de nivel; ambele: cele trei motive în imaginile proiectelor |
| Fotografie: oameni și contexte reale, lumină naturală | p. 22 | loc rezervat „Fotografie: oameni în activități reale, cu acordul lor de imagine” |
| Date vizuale: nori de puncte reali, cu permisiune; simulările se etichetează explicit | p. 22 | scenele poartă eticheta „Ilustrație conceptuală” și „Simulare” |
| Iconuri: grilă de 24 px, contur 1,5–2 px, capete consecvente, un singur stil | p. 22 | patru iconuri proprii, 24 px, contur 1,5 px, capete rotunde |
| Mișcare: „Trasează, scanează, reconstruiește. Tranziții de 180–300 ms, demonstrații 1–3 s; respectă preferința pentru mișcare redusă.” | p. 22 | tranziții 180–240 ms; scene de 2,1 s (A) și 1,8 s (B); reduced-motion în JS |
| Logo: Orbital e concept recomandat, nevalidat; wordmark-ul „SAS 360” | p. 14–17 | doar cuvântul „SAS 360” în Space Grotesk 700; niciun simbol, nici provizoriu |
| Vocea: concretă, transparentă, consultativă, accesibilă, empatică, responsabilă; „tu” | p. 12 | titlul de contact e chiar exemplul consultativ din manual |
| Slogan și apeluri la acțiune: „Dincolo de vizibil.”; „Solicită o ofertă. Descoperă proiectele. Participă la activitățile educaționale.” | p. 11 | H1, butonul principal, linkurile secundare |
| Mesajul de site, descrierea, mesajul de educație, tiparul studiului de caz | p. 13 | hero, „Despre noi”, Academy, „Proiecte” |
| Website, prima impresie: navigația cu 7 secțiuni, buton cyan cu text închis, rază mică, patru cartele sub hero; „servicii și rezultate înaintea tehnologiilor” | p. 23 | antetul și hero-ul ambelor machete; în A, cele patru cartele Steel |
| Arhitectura site-ului: șase grupuri de pagini | p. 24 | secțiunile paginii Acasă, cu ancorele lor |
| Procesul: definirea nevoii, captare, procesare, control, livrare și interpretare | p. 6 | lista numerotată din „Despre noi” |
| Direcțiile de activitate, cu rezultatul fiecăreia | p. 5 | cele patru direcții, cu „Rezultat” |
| Finanțare: zonă rezervată pentru sigle și mențiuni obligatorii; nu se inventează embleme, formule sau dimensiuni | p. 27 | celulă rezervată în subsol, fără conținut inventat |

## Ce au în comun cele două direcții

**Conținutul paginii Acasă**, în ordine: hero (mesajul de site, p. 13), cele patru direcții (p. 5), „Despre
noi” cu procesul (p. 6) și tehnologiile, „Proiecte” cu tiparul studiului de caz (p. 13), „Impact social și
Academy” (mesajul de educație, p. 13, și locul rezervat pentru impact), „Contact”, subsolul cu zona de
finanțare (p. 27). Navigația are toate cele 7 secțiuni; pe desktop (de la 1120 px) e întreagă în antet,
dedesubt e în meniu.

**Tipografia** (p. 20), cu `clamp()` între mobil și desktop:

| Rol | Font | Mobil → desktop | Greutate | Interlinie | Spațiere |
|---|---|---|---|---|---|
| Display (H1, unul pe pagină) | Space Grotesk | 38 → 64 px | 700 | 1,04 | −0,02 em |
| H2 | Space Grotesk | 30 → 44 px | 600 (contact: 700) | 1,1 | −0,015 em |
| H3, titluri de cartelă | Space Grotesk | 20 → 24 px | 600 | 1,2–1,3 | 0 |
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
| Demonstrația din hero | 1–3 s (A 2,1 s; B 1,8 s), o singură dată, când scena e vizibilă 40% | vezi fiecare direcție | `transform`, `opacity` |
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
| Titanium pe Steel | 5,69:1 | AA |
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
| `#006D78` pe `#E5E9EE` (banda „Despre noi”) | 4,98:1 | AA |
| Graphite / Steel pe `#E5E9EE` | 14,68:1 / 10,03:1 | AAA |
| White pe Graphite (butonul principal) / pe Steel (hover) | 16,67:1 / 11,39:1 | AAA |
| `#006D78` pe foaia de bază `#C4CED7` (curba de nivel) | 3,80:1 | ≥ 3:1, grafic |
| Electric cyan pe White | 1,69:1 | **interzis** ca text sau linie cu sens (p. 19) |
| Titanium pe White (linii despărțitoare) | 2,00:1 | doar decor |

---

## Direcția A: „Stația”

**Ideea, în trei rânduri.** Prima impresie din manual (p. 23), dusă până la capăt: compoziție grafit,
cartele Steel, cyan doar ca semnal. În hero, o stație de scanare face exact ce face firma: scanează, din
puncte apare clădirea. Cele trei motive grafice din manual (radar, nor de puncte, volum) devin o singură poveste.

**Paleta, pe roluri.** Graphite: fundalul paginii și al scenei. Steel: cartelele direcțiilor, cartela scenei,
banda de contact, banda de machetă. White: textul. Titanium: textul secundar, punctele de teren, inelele.
Electric cyan: butonul principal, etichetele mono, punctele de pe fațade, muchiile volumului, focusul.
Proporția vizibilă pe pagină urmează bara din p. 19.

**Compoziția.** Hero asimetric: textul pe coloanele 1–6, cartela scenei pe 7–12 (pe mobil, sub text). Sub
hero, cele patru direcții ca patru cartele Steel (p. 23), fiecare cu număr mono, icon, descriere și
„Rezultat”. „Despre noi”: textul în stânga, procesul ca listă numerotată cu marcaje cyan în dreapta,
tehnologiile ca etichete mono. Proiectele: trei cartele cu imagini conceptuale (nor de puncte, curbe, radar).

### Scena-semnătură: „Scanarea”

Tehnica: `css` (animații CSS pornite din JS), fără scroll. Pornește o singură dată, când cartela e
vizibilă 40% (pe mobil e sub text). Desenul e un SVG de 600 × 470 în proiecție izometrică: planul terenului
e scalat 1,2247 × 0,7071 după o rotire de 45°.

1. **0 ms.** Textul și butoanele sunt deja pe loc. În cartelă: grila fină, trei orbite ale stației (elipse,
   pentru că stau pe teren), gradații din 10 în 10 grade, axele, stația cyan în centru. Eticheta „Simulare”.
2. **0–1200 ms. Scanează.** Brațul (o linie cyan cu un sector translucid de 24°) face o rotație completă,
   uniform (`linear`), pornind de la nord.
3. **În timpul rotirii.** Norul de puncte apare sector cu sector, exact când trece brațul (24 de sectoare de
   15°, aprindere 180 ms): punctele de teren în titan, punctele de pe fațade în cyan. Fațadele sunt lovite
   ultimele (azimut 300–350°), deci clădirea apare din puncte spre finalul rotirii. Golurile din fațade sunt
   ferestrele; zona goală din spatele clădirii e umbra de scanare, ca la un scaner real.
4. **1200 ms.** Brațul se stinge (240 ms, `exit`).
5. **1250–1800 ms. Reconstruiește.** Norul coboară la 40% (300 ms); fațada de sud, apoi cea de est apar
   peste puncte (260 ms, `y` 8 → 0), acoperișul coboară la locul lui (280 ms, `y` −12 → 0). Ferestrele
   rămân goluri în volum, ca în nor.
6. **1820–2060 ms.** Apare eticheta de date: „Model reconstruit / X 47,79 / Y 22,88 / Z 124” (valorile sunt
   cele din specimenul tipografic al manualului, p. 20, deci evident ilustrative).
7. **Repaus.** Desenul rămâne static. Sub el: „Trasează, scanează, reconstruiește.” (p. 22) și eticheta
   „Ilustrație conceptuală, date simulate”. „Reia demonstrația” există doar în machetă, pentru evaluare.

Pe mobil: aceeași secvență; cartela e mai înaltă (600 × 540), cu desenul jos, ca etichetele de sus să nu
atingă clădirea.

### Riscuri și cost

- **Elemente animate:** 24 de grupuri de puncte (nu 291 de puncte), norul, trei fețe, eticheta și brațul.
  Brațul e un strat HTML separat, rotit pe compositor; opacitățile din SVG se calculează pe firul principal,
  ceea ce la 30 de elemente și 2 s e neglijabil.
- **Greutate:** scena e SVG inline (~9 KB necomprimat), fără imagini, fără bibliotecă; JS-ul scenei ~1 KB,
  cu tot cu comentarii.
- **Gust:** radarul e un cliseu SF dacă strălucește. Aici e linie subțire, fără glow, fără zgomot, iar
  orbitele sunt pe teren, nu pe ecran (p. 21).
- **Textele lungi pe grafit** obosesc mai repede. Pentru paginile lungi (studii de caz, Academy) A poate
  folosi secțiuni White cu `#006D78`, cum face B; manualul lasă ~8% alb în compoziție (p. 19).
- **Ce costă A:** cel mai puțin din cele două. O scenă SVG + CSS, fără 3D, care merge pe orice telefon;
  stilul e cel din manual, deci aprobarea nu cere reinterpretări.

---

## Direcția B: „Macheta”

**Ideea, în trei rânduri.** Varianta pe fundal deschis a manualului: o pagină ca o planșă tehnică, White cu
text grafit și accente `#006D78`. În hero, harta cu curbe de nivel se ridică într-o machetă în trepte, iar
pe platou se așază volumul reconstruit. Spune „de la teren la model” cu un singur gest.

**Paleta, pe roluri.** White: fundalul. Graphite: textul, butonul principal, subsolul. Steel: textul secundar,
bordurile de control. `#006D78`: etichetele mono, linkurile, iconurile, curbele de nivel. Titanium: liniile
despărțitoare și grosimea foilor. Nuanțe derivate (Titanium amestecat cu White): `#C4CED7`, `#CCD5DC`,
`#D5DCE2`, `#DDE3E8`, `#E5E9EE` pentru foile machetei, banda „Despre noi” și fundalul imaginilor. Ele **nu
sunt în manual** și cer aprobare. Cyanul electric apare doar în subsolul grafit.

**Compoziția.** Hero asimetric, macheta pe o grilă fină, fără cartelă. Direcțiile sunt un tabel tehnic cu
rigle (patru coloane pe desktop), nu cartele. Procesul din „Despre noi” e o riglă gradată cu cinci diviziuni.
Subsolul e un cartuș de planșă (tabel de celule), cu zona de finanțare într-o celulă proprie.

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
  pagina se lățea pe mobil. Aceeași regulă e și în A, pe stratul brațului (scalat 1,22× pe orizontală).

Un detaliu nou: hero-ul e o grilă, iar `.wrap` din el are margini auto; macheta are `container-type`, deci
lățime intrinsecă zero, și `.wrap` se strângea. Regula `.hero > .wrap { width: 100% }` e în ambele machete.

### Riscuri și cost

- **Memoria GPU:** 6 foi și clădirea sunt straturi 3D proprii (~7 straturi cât scena), mai mult decât A.
  În implementare: cutia fiecărei foi = cutia conturului ei, `will-change` doar cât rulează scena.
- **3D pe iOS Safari:** `preserve-3d` și `backface-visibility` cer verificare pe dispozitiv real.
- **Abatere de la manual:** compoziția deschisă e secundară în manual (p. 19), cyanul, semnalul brandului,
  aproape dispare, iar nuanțele foilor sunt derivate. Toate trei cer acordul clientului.
- **Ce costă B:** mai mult decât A la dezvoltare (3D, unități `cqw`) și la QA (iOS, memorie), plus o rundă de
  aprobare pentru abaterile de paletă.

---

## Recomandarea: direcția A, „Stația”

1. **E prima impresie din manual.** Compozițiile închise sunt cele principale (p. 19), macheta de site e
   grafit cu buton cyan și cartele Steel (p. 23), ilustrațiile stau pe Steel (p. 21). A interpretează cel mai
   puțin, deci are cel mai mic risc la aprobare.
2. **Păstrează semnalul brandului.** Cyanul electric trăiește doar pe închis (p. 19). În B dispare din pagină
   și trebuie înlocuit cu `#006D78` și cu nuanțe derivate care nu sunt în manual.
3. **Scena spune ce face firma.** Scanare → nor de puncte → volum e „Trasează, scanează, reconstruiește”
   (p. 22) și prima direcție de activitate, Reality Capture (p. 5). B spune „teren → volum”, mai aproape de
   măsurători și proiectare decât de scanare.
4. **E mai ieftină și mai robustă.** SVG și CSS, un singur strat pe compositor, fără 3D; aceeași demonstrație
   pe orice telefon.

**Ce ia A de la B:** secțiunile White cu `#006D78` pentru paginile cu text lung (studii de caz, Academy),
în limita părții de alb din manual. Dacă clientul preferă totuși pagina deschisă, B e gata și verificată;
scena ei rămâne o demonstrație de 1,8 s, nu una pe scroll.

## Verificarea machetelor

Rezultatele rundei a doua sunt în secțiunea următoare, completată după rularea verificărilor.

## Ce rămâne de validat cu clientul

- [ ] Paleta, fonturile, sloganul și wordmark-ul: manualul e concept pentru validare (p. 29–30).
- [ ] Simbolul: Orbital e nevalidat (p. 14–17); până atunci, doar cuvântul „SAS 360”.
- [ ] Denumirile direcțiilor și „Academy” sunt în engleză, iar site-ul e doar în română (ADR-0010):
      rămân așa sau primesc denumiri românești?
- [ ] Nuanțele derivate din B, dacă se alege B sau secțiunile deschise din A.
- [ ] Nori de puncte reali, cu permisiune și metadate (p. 22), în locul simulării din scenă.
- [ ] Fotografii cu oameni și contexte reale, cu acord de imagine (p. 22).
- [ ] Conținutul secțiunii Impact social, doar după validare (p. 24, p. 30).
- [ ] Elementele de vizibilitate ale finanțării (p. 27): dacă ghidul cere siglele deasupra pliului, se adaugă
      o bandă în antet.
- [ ] Datele firmei din subsol.
- [ ] Documentele proiectului încă descriu „arhitectură și topografie” și brandul de pe stebingar.ro
      (`CLAUDE.md` §1, harta paginilor și presupunerile; `docs/ARCHITECTURE.md`; câmpul `serviciu` din
      `docs/DB_MAP.md`). Se actualizează de cei care le dețin, după structura din manual.
