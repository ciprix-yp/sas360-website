# Direcția vizuală: site SAS 360 (M1)

> **Direcția aleasă: B „Macheta”** (14.12.2026). Macheta: `directii/B.html`. Mișcarea: `storyboard-B.json`.
> Specificația pentru implementare (tokeni, componente, scenă, buget, contrast): `implementare-B.md`.
> Capturile: `capturi/`. Alternativa respinsă, A „Traseul”, rămâne în `directii/A.html` și `storyboard.json`,
> doar ca referință.
> Stabilite: structura, serviciile (Arhitectură, Topografie), sloganul și direcția. **Text de lucru**: descrierile
> serviciilor, echipamentele asociate lor și restul textelor (preluate din manual și din datele firmei).

## Decizia

Clientul a ales direcția B, varianta deschisă la culoare. Aprobarea lui acoperă și cele trei abateri ale lui B de
la manual:

- **compoziția deschisă ca bază** (în manual, compozițiile închise sunt cele principale, p. 19);
- **cyanul electric redus**: apare doar pe grafit (subsolul); pe fundal deschis, accentul e `#006D78`;
- **nuanțele derivate** Titanium + White: `#C4CED7`, `#CCD5DC`, `#D5DCE2`, `#DDE3E8`, `#E5E9EE`.

Abaterile le vede și review-ul final al manualului de brand.

Alte decizii folosite în această rundă:

- **„Academy” rămâne nume propriu**, deși site-ul e doar în română (ADR-0010).
- **Echipa, pe pagina Despre, are doar roluri interne:** coordonare; scanare 3D și procesare; georadar;
  topografie (măsurători); educație. Fără nume de persoane.
- **Echipamentele de la workshopuri sunt dotarea proprie** a firmei.
- **`/proiecte/` e planificată la lansare**, pentru că nu există încă studii de caz. Din machetă au ieșit
  secțiunea Proiecte, linkul „Descoperă proiectele” și orice link spre proiecte.
- **Meniul se generează din rutele live** (`src/i18n/menu.ts`). Minimul de pe 22.12: Acasă, Servicii, Contact,
  plus Finanțare dacă ghidul finanțatorului o cere (decizia după ghid, până pe 16.12; până atunci, celula din
  subsol și `/finantare/`). Slug-urile și paginile live le stabilește arhitectul.
- **Acasă păstrează secțiunile** Despre, Tehnologii, Tehnologie pentru oameni (Educație și acces la tehnologie), chiar dacă paginile lor nu sunt live
  la lansare; meniul nu trimite spre pagini care nu există.
- **Formularul** are câmpurile din ADR-0013.

## Sursa

Linia de design este **Manualul de brand SAS 360 v2.2 (concept pentru validare)**, decembrie 2026; apelul la acțiune principal e „Discută cu noi” (parcurs consultativ, textele v2). Fiecare
regulă de mai jos are pagina din manual între paranteze, de forma (p. 19).

**Starea manualului.** Clientul a aprobat manualul: structura, serviciile și textul de prezentare. După aprobare,
proiectul a stabilit (14.12.2026):

- **Serviciile sunt Arhitectură și Topografie**, aliniate cu echipamentele firmei. În hero și în secțiunea
  Servicii, cele două servicii înlocuiesc cele patru direcții de activitate din manual (p. 5, p. 23). Robotica
  stă la Tehnologii; educația și comunitatea au secțiunea „Tehnologie pentru oameni” (Educație și acces la tehnologie; Oameni și comunitate).
- **Sloganul „Dincolo de vizibil.” e confirmat** (p. 11).
- **Sigla (actualizat 18.12.2026).** Orbital (p. 14–17) nu se folosește. Operatorul a dat logo-ul „Master Candidate v1.1”
  (simbol + wordmark, monocrom, cu variantă negativă); intră în antet, subsol, pictogramă și imaginea de distribuire
  (ADR-0018). Până atunci (14–17.12) a apărut doar cuvântul „SAS 360” în Space Grotesk 700, fără simbol.

**Datele reale din machetă.** Activitățile și echipamentele vin de la firmă (decembrie 2026): scanare 3D și
documentarea unui spațiu cu un scaner portabil SLAM; investigarea subsolului prin geoscanare, cu un sistem montat
pe cărucior; măsurarea poziției unui punct în teren cu GNSS RTK (receptor cu IMU, camere și distomat laser);
robotică, cu un robot patruped; workshopuri gratuite de scanare 3D, robotică și măsurători de teren, cu
echipamentele din dotarea proprie. În machetă apare **doar tipul echipamentului**: fără producători, fără parteneri.

**Ce nu intră din manual.** Repo-ul e public. În machetă, în documentele de design și în capturi nu intră cifrele
angajamentelor sociale, partenerii numiți, relațiile cu alte firme, numele persoanelor și statutul juridic.
Impactul social apare doar ca secțiune generică, cu loc rezervat. PDF-ul manualului nu e în repo.

## Regulile din manual și cum le aplică B

| Regulă | Pagina | În B |
|---|---|---|
| Paleta: Graphite `#101820`, Steel `#263746`, Electric cyan `#00D4E8`, Titanium `#A4B3BF`, White `#F5F7FA` | p. 19 | tokenii (`implementare-B.md` §1.1) |
| Proporția orientativă: compozițiile închise sunt cele principale | p. 19 | B e varianta pe fundal deschis: abatere aprobată 14.12 |
| Pe alb: cyan închis `#006D78` pentru text și logo; cyanul electric nu e text pe alb | p. 19 | `#006D78` pentru etichete, linkuri, iconuri, focus; cyanul electric doar în subsolul grafit |
| Titluri: Space Grotesk 600–700, 40–64 px desktop, 30–40 px mobil | p. 20 | H1 38 → 64 px, H2 30 → 44 px |
| Text: Inter 400–500, 16–18 px, interlinie 1,5 | p. 20 | corp 16 → 18 px, interlinie 1,5 |
| Date și etichete: IBM Plex Mono 400, 12–14 px | p. 20 | etichete 13 px, subsolul 12 px |
| Fără majuscule excesive sau efecte decorative | p. 20 | nicio etichetă cu majuscule forțate, fără umbre, fără strălucire |
| Limbaj grafic: curbe topografice, nori de puncte, „fără artificii science-fiction”, grilă fină | p. 21 | scena cu curbe de nivel pe o grilă fină de 24 px |
| Fotografie: oameni și contexte reale, lumină naturală | p. 22 | loc rezervat „Fotografie: oameni în activități reale, cu acordul lor de imagine” |
| Date vizuale: simulările se etichetează explicit | p. 22 | scena poartă eticheta „Ilustrație conceptuală” (excepție la imaginile AI de pe /tehnologii/: vezi ADR-0023, „Modificat (19.12)”) |
| Iconuri: grilă de 24 px, contur 1,5–2 px, un singur stil | p. 22 | două iconuri proprii pentru servicii, 24 px, contur 1,5 px |
| Mișcare: „Trasează, scanează, reconstruiește. Tranziții de 180–300 ms, demonstrații 1–3 s; respectă preferința pentru mișcare redusă.” | p. 22 | tranziții 180–240 ms; demonstrația de 4,5 s (ADR-0020); reduced-motion: starea finală |
| Logo: Orbital e concept; wordmark-ul „SAS 360” | p. 14–17 | doar cuvântul „SAS 360” |
| Vocea: concretă, consultativă, „tu” | p. 12 | titlul de contact e exemplul consultativ din manual; formularul folosește „tu” |
| Slogan și apeluri la acțiune: „Dincolo de vizibil.”; „Discută cu noi. Descoperă serviciile. Descoperă proiectele (când sunt publicate). Participă la activitățile educaționale.” (v2.2, înlocuiește „Solicită o ofertă”) | p. 11 | H1, „Discută cu noi”; pe site, CTA-ul educațional e „Discută cu noi despre activitățile educaționale” (decizia editorială v2, nu manualul); „Descoperă proiectele” revine când există studii de caz |
| Mesajul de site, descrierea, mesajul de educație | p. 13 | hero, „Despre noi”, „Educație și acces la tehnologie” |
| Website, prima impresie: navigația cu 7 secțiuni, buton cyan, rază mică, „servicii și rezultate înaintea tehnologiilor” | p. 23 | meniul din rutele live; butonul principal grafit (cyanul nu stă pe alb), rază 4 px; serviciile imediat sub hero |
| Arhitectura site-ului: grupuri de pagini | p. 24 | rutele din `src/i18n/routes.ts`; în Acasă, secțiunile cu ancorele lor |
| Procesul: definirea nevoii, captare, procesare, control, livrare și interpretare | p. 6 | rigla gradată din „Despre noi” |
| Finanțare: zonă rezervată pentru sigle și mențiuni obligatorii; nu se inventează nimic | p. 27 | celula `#finantare` din subsol, fără conținut inventat |

## Direcția B: „Macheta”

**Ideea.** Varianta pe fundal deschis a manualului: o pagină ca o planșă tehnică, White cu text grafit și accente
`#006D78`. În hero, harta cu curbe de nivel se ridică într-o machetă în trepte, iar pe platou se așază volumul
reconstruit: „de la teren la model”, adică de la Topografie la Arhitectură, într-un singur gest.

**Paleta, pe roluri.** White: fundalul. Graphite: textul, butonul principal, opțiunea aleasă, subsolul. Steel:
textul secundar și marginile componentelor. `#006D78`: etichetele mono, linkurile, iconurile, curbele de nivel,
focusul. Titanium: liniile fine și grosimea foilor. Nuanțele derivate: foile machetei și banda „Despre noi”.
Cyanul electric: doar în subsolul grafit. Tabelul complet, cu reguli: `implementare-B.md` §1.1.

**Compoziția paginii Acasă**, în ordine:

1. **Hero** asimetric: eticheta „Arhitectură și topografie”, sloganul, mesajul de site (p. 13), „Discută cu noi”
   și „Descoperă serviciile”; macheta pe coloanele 7–12 (pe mobil, sub text).
2. **Servicii**: un tabel tehnic cu rigle, două coloane (Arhitectură, Topografie), fiecare cu număr mono, icon,
   descriere, echipament și „Rezultat”.
3. **Despre noi** (banda `#E5E9EE`): textul, procesul ca riglă gradată cu cinci diviziuni (p. 6), apoi
   Tehnologii: cele patru echipamente din dotarea proprie.
4. **Tehnologie pentru oameni**: educație și acces la tehnologie (mesajul de educație, workshopul gratuit,
   „Discută cu noi despre activitățile educaționale”) și oameni și comunitate (intenții, fără cifre).
5. **Contact**: textul consultativ în stânga, formularul în dreapta.
6. **Subsolul-cartuș** grafit.

**Antetul cu meniu de lungime variabilă.** Sigla (Acasă) în stânga; în dreapta, meniul și butonul „Discută cu noi”, vizibil
doar peste prag. Un element de meniu stă în rând la orice lățime, două de la 480 px, trei până la șapte de la 1120 px;
sub prag intră în panoul „Meniu”, iar pe mobil antetul are doar sigla și „Meniu”: „Discută cu noi” rămâne în hero (19.12,
ADR-0024). Panoul „Cortina”: o planșă coboară din muchia de jos a antetului pe tot ecranul (380 ms), cu o linie de scanare
`accent` de 1 px pe muchia ei; linkurile intră de sus în jos, iar la închidere pleacă toate odată (200 ms). La lansare, antetul are „Servicii” și „Contact”; cu Finanțare, două elemente;
cu toate rutele (fără Proiecte), șase. Comutatorul din nota de machetă arată cele trei stări; în implementare nu
există, pentru că antetul primește doar rutele live.

**Subsolul-cartuș.** Celule fixe, ca un cartuș de planșă: sigla și sloganul; „Pagini” (Acasă, rutele live,
Contact); „Contact” (email, telefon); „Legal”; celula de finanțare pe toată lățimea; datele firmei. Doar lista de
pagini își schimbă lungimea.

**Formularul** urmează ADR-0013: nume și prenume, email, telefon (opțional), „Mă interesează” (Ofertă, Educație,
Colaborare, Altceva), „Serviciul” (opțional, doar la ofertă: Arhitectură, Topografie, Nu știu încă), mesaj
(obligatoriu, cel mult 2000 de caractere, fără date despre copii), acord. Interesul și serviciul se pot preselecta
din link (`?interes=…&serviciu=…`); macheta arată starea „Ofertă”.

### Scena-semnătură: „Macheta”

Tehnica: `css`, cu transformări 3D pe elemente HTML (proiecție ortogonală, fără perspectivă), fără bibliotecă; din
ADR-0019 și ADR-0021, norul de puncte și clădirea „Bucla” (ADR-0030) sunt desenate pe un canvas 2D (excepție limitată). O demonstrație în buclă (ADR-0021: 9,67 s, apoi 8,87 s pe ciclu; excepție asumată de la WCAG 2.2.2), pornită când macheta e vizibilă 40%, oprită când iese din ecran sau tabul e ascuns; orbita camerei urmează scroll-ul, dar nu e legată de el și
nu se fixează (varianta pe scroll din prima rundă nu respecta „demonstrații 1–3 s” și amâna serviciile).

(Momentele exacte ale pașilor 1–3 sunt în `src/lib/macheta-timeline.js`, sursa unică; aici nu se repetă cifre.)

1. **Scanează.** Un pătrat cyan (scanerul) apare pe platou, în curtea clădirii; apoi o rază fină cu gradient face o tură de
   360°.
2. **Trasează terenul.** Raza face o tură și punctele sclipesc cyan, apoi iau culoarea finală din tokeni
   (`--color-accent`, `--color-fg-muted`, `--color-fg`): suprafețele foilor (care se umplu din CSS, după `SHEET_FILL`) și curbele
   de nivel.
3. **Ridică clădirea „Bucla” (ADR-0030).** O singură aripă pornește din teren, urcă în jurul unei curți și se termină în
   consolă. Raza țintește corpul care se naște; punctele se așază pe trepte: întâi colțul `c3`; apoi, deodată, aripile `w2`
   și `w3` cu colțurile `c2` și `c4`; cu o treaptă mai târziu aripile `w1` și `w4`; la sfârșit consola. Raza se stinge la
   ≈ 2,1–2,45 s, pe măsură ce aripa din față capătă suprafață, iar consola (≈ 3,4 s) se naște fără rază, ca accent final.
4. **Rezultatul și bucla (ADR-0021).** Foile pline apar din CSS (de la 650 ms), clădirea se naște din nor până la ~4650 ms, stă
   3 s, se dizolvă de sus în jos (1920 ms) și renaște; camera se rotește 4°/s în jurul axei machetei. Fără etichete, notă sau buton.
   **Fără nor** (script picat, culoare ilizibilă, fără `Path2D`): foile și clădirea apar din opacitate imediat, cel mult în
   ≈ 750 ms (ADR-0019). Planul tehnic: `implementare-B.md` §4.2.
5. **Repaus.** Cu `prefers-reduced-motion` macheta rămâne în axonometrie, statică, fără canvas.

Sub `prefers-reduced-motion`, macheta e desenată direct în starea finală, fără canvas. Planul
tehnic pentru implementare (straturi, `will-change`, poarta compatibilă cu CSP, poster static, iOS Safari):
`implementare-B.md` §4.

### Riscuri

- **3D pe iOS Safari:** `preserve-3d`, `backface-visibility`, `overflow: clip` și `cqw` cer verificare pe
  dispozitiv real; posterul static acoperă browserele fără suport.
- **Memoria GPU:** ≈ 19 straturi compuse în timpul demonstrației (estimare); `will-change` doar cât rulează.
- **Echipamentele nu apar în scenă:** B arată rezultatul (teren → volum), nu cum se obține; echipamentele stau în
  Servicii și Tehnologii.

## Echipamentele, doar ca tip

Text de lucru; toate sunt dotarea proprie a firmei.

| Echipament | Serviciul | Unde apare |
|---|---|---|
| Scaner portabil SLAM | Arhitectură | rândul serviciului, Tehnologii |
| Receptor GNSS RTK cu IMU, camere și distomat laser | Topografie | rândul serviciului, Tehnologii |
| Sistem de geoscanare montat pe cărucior | Topografie | rândul serviciului, Tehnologii |
| Robot patruped | Tehnologii | Tehnologii |

## Fotografii de atmosferă

Unsprezece fotografii generice (ADR-0022), pe cinci pagini; toate decorative, deci fără text alternativ, legendă sau credit.
Culoarea e trasă spre paleta manualului: saturație moderată, negru ridicat la grafit, alb rece.

| Pagina | Unde | Mișcare |
|---|---|---|
| Acasă | coperta cardurilor 01 și 02, deasupra titlului | intră cu cardul |
| /servicii/ | sub titlul grupării (Arhitectură, Topografie) | baleiaj (A) |
| /servicii/arhitectura/ | după primul paragraf din „De la clădirea existentă la date pentru proiectare”; în „Releveu…”, înaintea paragrafului „util atunci când”; în coloana titlului la „limite” | baleiaj (A) |
| /servicii/topografie/ | bandă 16:9 pe ambele coloane sub „Cunoaște terenul”; la GNSS RTK; la georadar | baleiaj (A) |
| /tehnologii/ | triptic 4:5 în introducere | triptic (C) |

Poziția fiecărei poze e în `src/lib/foto.ts`. Baleiajul: cortina culorii paginii se ridică, o linie de 1 px o însoțește, imaginea se
așază (≤ 1,2 s, o singură dată). Fără paralaxă, fără zoom la hover. Secțiunea „Cum lucrăm” de pe Acasă rămâne fără poză.

## Tipografie, grilă, mișcare, fonturi

Scara tipografică, grila, spațierea, pragurile și tokenii de mișcare sunt în `implementare-B.md` §1. Pe scurt:
Space Grotesk 600–700 pentru titluri, Inter 400–500 pentru text, IBM Plex Mono 400 pentru etichete; 12 coloane
pe desktop (max 1280 px), 4 pe mobil; margini `clamp(20px, 5vw, 72px)`; secțiuni de 88 / 136 px; rază 4 px;
fără umbre.

Fonturile sunt găzduite local, în `fonts/` (Fontsource, woff2, licență SIL OFL 1.1 în `fonts/OFL.txt`). Literele
ă, ș, ț sunt în latin-ext, deci azi o pagină în română încarcă zece fișiere (≈ 197 KB); în implementare se face un
subset propriu, cinci fișiere, ≤ 110 KB.

## Contrast

Tabelul complet: `implementare-B.md` §2. Rezumat:

- **Text din machetă:** 9 perechi text / fundal, măsurate în browser pe 1280 și 375 px; **toate trec AA**
  (de la 4,98:1, `#006D78` pe `#E5E9EE`, la 16,67:1).
- **`#006D78` pe nuanțele derivate:** trece pe `#E5E9EE` (4,98:1) și `#DDE3E8` (4,69:1); **pică la text normal**
  pe `#D5DCE2` (4,38:1), `#CCD5DC` (4,08:1) și `#C4CED7` (3,80:1), unde trece doar ca grafic sau text mare.
  Corecția: în B cyanul închis nu e text pe acele nuanțe (acolo e doar conturul foilor); regula e în tokeni.
- **Steel și Graphite** trec pe toate nuanțele (Steel: de la 7,66:1 la 10,03:1).
- **Componentele** au margini Steel (11,39:1); liniile Titanium (2,00:1) sunt doar decor.
- **Culoarea de eroare** `#B42318` (6,13:1 pe White) e funcțională și nu e în manual: de confirmat.

## Imagini de echipament pe /tehnologii/

Scanerul SLAM și receptorul GNSS au fotografii de la workshop („Foto: SAS 360”). Robotul și georadarul au imagini generate cu AI
(ADR-0023), 16:9, fără legendă vizibilă (decizia operatorului din 19.12, cu riscul asumat; mențiunea „Imagine generată cu AI: ” e doar în textul alternativ); ilustrațiile SVG de dinainte au fost șterse.

## Alternativa respinsă: A „Traseul”

A era prima impresie din manual, dusă până la capăt: compoziție grafit, cartele Steel, cyan electric ca semnal.
Scena ei, de 2,1 s, arăta echipamentele la lucru: scanerul portabil SLAM parcurgea un traseu, fațadele deveneau
nor de puncte, volumul se reconstruia, iar un punct GNSS RTK îl lega de coordonate. Era recomandarea din runda a
doua, pentru că urma manualul cel mai fidel și costa cel mai puțin. Clientul a preferat pagina deschisă. Rămân
utile din A, dacă e nevoie: norul de puncte și traseul ca ilustrație pentru pagina de Arhitectură.

## Storyboard-ul

`storyboard-B.json` descrie pagina Acasă în direcția B, în același format ca `storyboard.json`: scena „macheta”
(fiecare element, cu timpii, starea de start și starea finală, pe desktop și pe mobil) și reveal-urile din restul
paginii (Servicii, Despre și Tehnologii, Tehnologie pentru oameni, Contact și formularul), după standardul REVEAL din
`src/lib/motion-system.ts`. `reducedMotion` e `instant` peste tot: starea finală, statică. Granițele scenelor sunt
măsurate pe macheta B; `meta.url` e adresa implementării. Bugetele din `budgets` sunt cele din
`implementare-B.md` §5. `storyboard.json` (direcția A) rămâne ca referință.

## Verificarea machetei B

Rulată pe macheta finală, servită local, la 375 × 812 și 1280 × 800.

| Verificare | Rezultat |
|---|---|
| ui-verify, cu mișcare redusă și cu mișcare (3 s după încărcare) | fără overflow orizontal; ținte tactile sub 24 / 44 px: 0 / 0; text sub 12 px: 0; axe: nicio încălcare WCAG A/AA; consolă, erori de pagină, cereri eșuate: 0 |
| Antetul, în cele trei stări de meniu, la 320, 375, 480, 639, 640, 768, 1024, 1119, 1120 și 1280 px | fără suprapuneri, fără overflow; înălțimea rândului: 64 px sub 640 px, 76 px de la 640 px, la orice număr de elemente |
| Demonstrația, verificată în timp, pe elementele din `storyboard-B.json` | PASS, 17 verificări: 1767 ms desktop, 1733 ms mobil; FPS median 120, p5 109 / 108 |
| Overflow orizontal în timpul demonstrației | 0 px la 375 și la 1280 |
| perf-budget (Cinematic Web), cu bugetele din `storyboard-B.json` | PASS: LCP 52 / 28 ms, CLS 0, 252 KB în total, cel mai mare fișier 35 KB, fără JS extern, FPS median 120 |
| motion-a11y (Cinematic Web) | PASS pe ambele lățimi |
| verify-storyboard, structura (`--schema-only --strict`) | PASS (`storyboard-B.json`) |
| Contrast, toate perechile text / fundal din pagină | 9 din 9 trec AA |

**Conformitatea pe scroll nu se rulează pe machetă.** `verify-storyboard` citește starea elementelor la poziții de
scroll. Demonstrația e în timp, nu pe scroll, deci la acele poziții e fie la început, fie gata; în runda a doua
ieșea FAIL din acest motiv, nu din cauza paginii. Reveal-urile există doar în implementare (macheta arată
secțiunile statice). De aceea demonstrația se verifică în timp (praguri: cel mult 15% din drum la pornire, cel
puțin 85% la final, durata între 1 și 3 s, fără buclă), iar conformitatea pe scroll se rulează pe implementare.

### Capturile

În `capturi/`, ca WebP fără pierderi (capturile pe toată pagina în PNG depășeau limita de 500 KB a verificării
pre-commit pentru fișiere mari):

| Fișier | Ce arată |
|---|---|
| `B-mobil-375.webp`, `B-desktop-1280.webp` | macheta B, toată pagina, în starea finală, cu meniul de la lansare |
| `B-scena-1-plan-desktop.webp` | scena la 250 ms: harta plană |
| `B-scena-2-relief-desktop.webp` | scena la 900 ms: foile ridicate, fără clădire |
| `B-scena-3-cladire-desktop.webp` | scena la 2000 ms: macheta cu volumul |
| `A-mobil-375.webp`, `A-desktop-1280.webp`, `A-scena-traseu-1100ms-desktop.webp` | alternativa respinsă A, ca referință |

## Ce rămâne de validat

- [x] Direcția: B „Macheta”, aleasă de client pe 14.12.
- [x] Abaterile lui B (compoziția deschisă ca bază, cyanul redus, nuanțele derivate `#C4CED7`, `#CCD5DC`,
      `#D5DCE2`, `#DDE3E8`, `#E5E9EE`): aprobate de client pe 14.12; le vede și review-ul final al manualului.
- [x] „Academy” rămâne nume propriu.
- [x] Rolurile echipei pentru pagina Despre: coordonare; scanare 3D și procesare; georadar; topografie
      (măsurători); educație. Fără nume de persoane.
- [x] Echipamentele de la workshopuri sunt dotarea proprie.
- [x] Proiecte: planificată la lansare; scoasă din machetă.
- [ ] Sigla, în lucru; până atunci doar cuvântul „SAS 360” (Orbital nu se folosește).
- [ ] Descrierile celor două servicii și asocierea echipament–serviciu (text de lucru).
- [x] Câmpurile formularului: decise în ADR-0013 (`interest`, `service` doar la ofertă, `message`, `page`);
      implementarea în M1 (formularul).
- [x] Secțiunile Despre, Tehnologii, Tehnologie pentru oameni (Educație și acces la tehnologie) rămân pe Acasă și la lansare.
- [ ] Finanțare: decizia după ghidul finanțatorului (așteptat până pe 16.12). Până atunci: celula din subsol și
      pagina `/finantare/`, fără link în meniu.
- [ ] Culoarea de eroare `#B42318` și durata REVEAL de 600 ms (650 ms până la ADR-0025), la review-ul final al manualului.
- [ ] Nori de puncte reali, cu permisiune și metadate (p. 22), și fotografii cu oameni reali, cu acord de imagine.
- [ ] Conținutul secțiunii Impact social, doar după validare (p. 24, p. 30).
- [ ] Datele firmei din subsol.
- [x] Documentele proiectului: presupunerea despre brand din `CLAUDE.md` §16 e aliniată la manualul SAS 360 și la
      direcția B.
- [ ] Harta paginilor din `CLAUDE.md` față de rutele din `src/i18n/routes.ts`: de verificat de cine deține documentul.
