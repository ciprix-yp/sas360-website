# Direcția vizuală: site SAS 360 (M1)

> Două direcții pentru pagina Acasă, ca să se aleagă una. Machetele statice: `directii/A.html` și
> `directii/B.html`. Storyboard-ul direcției recomandate: `storyboard.json`. Scris: 2026-12-14.
> Toate textele din machete sunt **text de lucru**: orientative, nevalidate de client, fără cifre și fără
> afirmații despre firmă.

## Punctul de plecare

**Ce știm.** SAS 360 S.R.L. face arhitectură și topografie. Publicul: oameni și firme care caută un arhitect
sau un topograf; vor să priceapă în câteva secunde ce face firma și să trimită o cerere (`CLAUDE.md` §1).
Sigla, culorile, textele și fotografiile clientului nu au sosit.

**Semnalele de brand (presupunere de validat: SAS 360 folosește brandul SAS de pe stebingar.ro).** Din
foaia de stil publică a temei de acolo am luat doar culorile, fonturile și forma, nu texte și nu imagini:

| Semnal | Ce se vede pe stebingar.ro | Ce facem cu el |
|---|---|---|
| Fundal | antracit `#2E2E2E` (variabila temei pentru fundalul principal), `#404040` pentru zonele mai închise | culoarea de bază (A) sau de text și de subsol (B) |
| Accent | ocru `#DAB63D`: titluri mici, butonul de trimitere, marcaje | singurul accent, în ambele direcții |
| Sigla | monocromă, `#F2F2F2`, pe fundal închis | culoarea textului pe închis |
| Font | Barlow (toate greutățile); un font de mână doar pentru o semnătură | Barlow, deja în repo (400, 600, 700) |
| Formă | colțuri drepte peste tot (`border-radius: 0`) | păstrăm colțurile drepte |
| Ton | „tu”, cald, direct | „tu” în textele de lucru |

**Ideea comună.** Firma face două lucruri care se leagă: măsoară terenul și proiectează clădirea de pe el.
Ambele direcții spun povestea „de la teren la clădire” cu desene de linie (curbe de nivel, puncte
de detaliu, plan), fără fotografii stock. Diferă prin lumină (întunecat sau deschis), prin unealta din
care vine metafora (instrumentul topografului sau macheta arhitectului) și prin tipul de mișcare (o
secvență scurtă la încărcare sau o scenă legată de scroll).

---

## Direcția A: „Stația”

**Ideea, într-o frază.** Site-ul e o stație totală pe teren: totul se măsoară dintr-un punct, pe 360 de
grade, iar din măsurători apare clădirea.

### Paleta

Fundalul brandului, textul în culoarea siglei, ocrul doar pentru ce e măsurat sau apăsabil.

| Token | Hex | Rol |
|---|---|---|
| `ground` | `#2E2E2E` | fundalul paginii |
| `ground-deep` | `#262626` | subsolul, benzile de contrast |
| `raised` | `#3A3A3A` | suprafețele ridicate (zona de contact) |
| `text` | `#F2F2F2` | textul principal |
| `text-2` | `#BDBDB8` | textul secundar |
| `text-3` | `#9A9A96` | note mici (date firmă, drepturi) |
| `ochre` | `#DAB63D` | punctele măsurate, butonul principal, inelul de focus |
| `line` | `#575755` | liniile de desen secundare (decor) |
| `line-strong` | `#8C8C88` | curbele principale, cercul gradat (grafic) |

Contrastele (WCAG 2.2, calculate cu formula de luminanță relativă):

| Pereche | Raport | Nivel |
|---|---|---|
| `text` pe `ground` | 12,13:1 | AAA |
| `text` pe `raised` | 10,16:1 | AAA |
| `text-2` pe `ground` | 7,20:1 | AAA |
| `text-2` pe `raised` | 6,03:1 | AA |
| `text-3` pe `ground` / `ground-deep` | 4,81:1 / 5,36:1 | AA |
| `ochre` (text, link) pe `ground` | 6,94:1 | AA |
| `ground` pe `ochre` (eticheta butonului) | 6,94:1 | AA |
| `ground` pe `#E6C65A` (butonul la hover) | 8,14:1 | AAA |
| `line-strong` pe `ground` | 4,02:1 | ≥ 3:1, grafic |
| `line` pe `ground` | 1,88:1 | doar decor, `aria-hidden`, fără rol de informație |

### Tipografia

**Perechea: Barlow cu Barlow**, adică un singur font în două roluri. Titlurile mari stau în Barlow 400
(subțire la mărime mare, ca o gradație de instrument), titlurile de secțiune și butoanele în 600, textul în
400. Cifrele, unde apar în desen, au `tabular-nums`. Niciun octet de font în plus: 400 și 600 sunt deja în
`public/fonts`, iar 700 nu se folosește.

Scara clasică (14 · 17 · 24 · 36 · 48 · 72), cu `clamp()` între mobil și desktop:

| Rol | Mobil → desktop | Greutate | Interlinie | Spațiere |
|---|---|---|---|---|
| Display (titlul de pe Acasă, unul pe pagină) | 42 → 68 px | 400 | 1,02 | −0,03 em |
| H2 | 28 → 44 px | 600 | 1,1 | −0,02 em |
| H3 | 20 → 24 px | 600 | 1,25 | −0,01 em |
| Corp | 17 → 18 px | 400 | 1,6 | 0 |
| Mic | 14 px | 400 | 1,5 | +0,01 em |

Rânduri de 50–70 de caractere (`max-width: 34em` pe paragrafe), `text-wrap: balance` pe titluri,
`text-wrap: pretty` pe paragrafe. Fără majuscule pe etichete.

### Grila și ritmul

- 12 coloane pe desktop (lățime maximă 1280 px, spațiu între coloane 24 px), 4 coloane pe mobil (16 px);
  margini laterale `clamp(20px, 5vw, 72px)`.
- Compoziție asimetrică: textul pe coloanele 1–6, desenul pe 7–12.
  Rezoluția (îndemnul la contact) e centrată: „deschide asimetric, închide centrat”.
- Spațiere geometrică: 4, 8, 16, 24, 40, 64, 96, 160 px. Între secțiuni 96 px pe mobil și 160 px pe
  desktop; marginea de sus a unei secțiuni e mai mare decât cea de jos.
- Colțuri drepte peste tot. Fără umbre: adâncimea vine din tonul suprafeței (`ground` → `raised`).

### Limbajul de mișcare

| Ce | Durată | Easing | Proprietăți |
|---|---|---|---|
| Rotirea brațului de vizare (o singură dată) | 1100 ms | `linear` (instrumentul se rotește uniform) | `transform: rotate` |
| Aprinderea unui punct | 160 ms | `signature` `cubic-bezier(0.22, 1, 0.36, 1)` | `opacity` |
| Parcela, apoi clădirea | 400 ms / 500 ms | `signature` | `opacity`, `scale` 0,96 → 1 |
| Stingerea sectorului de vizare | 240 ms | `exit` `cubic-bezier(0.4, 0, 1, 1)` | `opacity` |
| Aparițiile din restul paginii | 650 ms, decalaj 80 ms | standardul REVEAL din `motion-system.ts` | `opacity`, `y` 28 → 0 |
| Hover, apăsare | 200 ms / 120 ms | `signature` | `opacity` (strat peste buton), `scale` 0,98 la apăsare |

**Ce nu se mișcă:** titlul, textul și butoanele din hero (sunt LCP-ul; apar la prima desenare), nimic în
buclă, nimic legat de scroll. După secvența de 1,8 s pagina stă liniștită. Culorile nu se animă (hover-ul
schimbă opacitatea unui strat, nu culoarea).

**Reduced-motion (tratat în JS):** scriptul citește `matchMedia('(prefers-reduced-motion: reduce)')` și nu
pornește secvența; desenul e direct în starea finală (`instant`).

### Scena-semnătură pe Acasă: „Vizarea”

Tehnica: `css` (animații CSS declanșate din JS), fără scroll. Pornește când desenul e vizibil cel puțin
40% (pe mobil desenul e sub text).

1. **0 ms.** Titlul, textul și butoanele sunt deja pe loc. În dreapta: curbele de nivel ale unui deal în gri
   (curbele principale mai groase, ca pe un plan topografic real), cercul gradat al stației și stația
   (triunghi ocru) în mijloc.
2. **0–1100 ms.** Brațul de vizare, o linie ocru cu un sector translucid de 24°, face o rotație completă,
   în sensul acelor de ceasornic, pornind de la nord.
3. **În timpul rotirii.** Fiecare punct de detaliu (cruce ocru) se aprinde exact când brațul trece peste
   el: întârzierea fiecărui punct e calculată din azimutul lui.
4. **1100 ms.** Brațul se oprește la nord; sectorul se stinge (240 ms).
5. **1100–1500 ms.** Limita parcelei (linie întreruptă deschisă) apare peste puncte.
6. **1300–1800 ms.** Amprenta clădirii (hașurată, ca un plan de arhitectură) apare cu `scale` 0,96 → 1.
7. **Repaus.** Desenul rămâne static. Butonul „Reia scena” există doar în machetă, pentru evaluare.

Pe mobil: aceeași secvență, desen de cel mult 360 px, cercul gradat din 10 în 10 grade (nu din 5 în 5).

### Riscuri pentru performanță

- **Repaint în SVG.** Opacitatea punctelor din interiorul unui SVG inline se calculează pe firul principal,
  nu pe compositor. Cu 18 puncte și 1,8 s e neglijabil; peste ~60 de elemente animate se mută în strat HTML.
- **Sectorul care se rotește** stă într-un element separat, deasupra desenului, ca rotirea să rămână pe
  compositor; `will-change` se pune la pornire și se scoate la final.
- **Greutate:** desenul e SVG inline (sub 20 KB necomprimat), fără imagini, fără bibliotecă. JS-ul scenei:
  sub 2 KB. LCP-ul e textul, deci scena nu îl întârzie.
- **Risc de gust, nu de performanță:** cercul gradat poate fi citit ca „radar” (cliseu SF). Ținem gradația
  fină și fără strălucire.

---

## Direcția B: „Macheta”

**Ideea, într-o frază.** Site-ul e macheta de lucru a arhitectului: foile de carton tăiate după curbele de
nivel se ridică în relief, iar clădirea se așază pe teren.

### Paleta

Fundal deschis, ca un carton de machetă gri-deschis (rece, nu crem); antracitul brandului e textul și
subsolul; ocrul e material (foaia de sus, butonul), nu text pe fundal deschis.

| Token | Hex | Rol |
|---|---|---|
| `ground` | `#EBEBE7` | fundalul paginii (carton deschis) |
| `sheet` | `#F6F6F3` | suprafețele ridicate, fața de sus a clădirii |
| `board` | `#D9D8D2` | foile de carton gri, fețele clădirii |
| `ink` | `#2E2E2E` | textul, subsolul (antracitul brandului) |
| `ink-2` | `#565653` | textul secundar |
| `ochre` | `#DAB63D` | foaia de sus a machetei, butonul principal (doar ca fundal) |
| `ochre-ink` | `#7A5D0C` | linkuri și accente de text pe fundal deschis |
| `line` | `#A3A39C` | contururile foilor (decor) |
| `line-strong` | `#6B6B66` | liniile de cotă ale etichetelor (grafic) |

Contrastele:

| Pereche | Raport | Nivel |
|---|---|---|
| `ink` pe `ground` | 11,36:1 | AAA |
| `ink` pe `sheet` | 12,54:1 | AAA |
| `ink` pe `board` | 9,51:1 | AAA |
| `ink-2` pe `ground` / `sheet` / `board` | 6,16:1 / 6,80:1 / 5,16:1 | AA |
| `ink` pe `ochre` (eticheta butonului) | 6,94:1 | AA |
| `ochre-ink` pe `ground` / `sheet` | 5,17:1 / 5,71:1 | AA |
| `#F2F2F2` pe `ink` (subsolul) | 12,13:1 | AAA |
| `ochre` pe `ink` (subsolul) | 6,94:1 | AA |
| `line-strong` pe `ground` | 4,48:1 | ≥ 3:1, grafic |
| `ochre` pe `ground` | 1,64:1 | **interzis ca text sau linie cu sens**; ocrul pe deschis e doar suprafață cu text `ink` peste |
| `line` pe `ground` | 2,12:1 | doar decor, `aria-hidden` |

### Tipografia

**Perechea: Barlow 700 pentru titluri, Barlow 400 pentru text.** Titluri grele, strânse, „construite”, ca
literele de pe cartușul unei planșe; textul rămâne liniștit. 600 doar pe butoane și pe H3. Toate trei
greutățile sunt deja în repo; în hero se preîncarcă doar 700 (titlul) și 400 (textul).

| Rol | Mobil → desktop | Greutate | Interlinie | Spațiere |
|---|---|---|---|---|
| Display (titlul de pe Acasă) | 44 → 80 px | 700 | 0,98 | −0,035 em |
| H2 | 30 → 44 px | 700 | 1,05 | −0,025 em |
| H3 | 20 → 22 px | 600 | 1,25 | −0,01 em |
| Corp | 17 → 18 px | 400 | 1,6 | 0 |
| Mic, etichete de cotă | 14 px | 600 | 1,4 | +0,01 em |

### Grila și ritmul

- 12 coloane pe desktop (lățime maximă 1320 px, 24 px între coloane), 4 coloane pe mobil; margini
  `clamp(20px, 4vw, 56px)`.
- Hero: textul pe coloanele 1–5, macheta pe 6–12. Pe desktop, hero-ul e fixat cât timp derulezi un ecran
  (înălțimea secțiunii: 200 vh, deci cel mult două înălțimi de ecran).
- Aceeași scară de spațiere (4 … 160 px). Secțiunile alternează `ground` și `sheet`, fără umbre și fără
  carduri rotunjite.
- Subsolul e un **cartuș** (căsuța de titlu de pe o planșă): un tabel de celule cu linii subțiri, în care
  sigla, datele firmei, linkurile legale și **elementele de vizibilitate ale finanțării** au fiecare celula
  lor. Pe o planșă, siglele beneficiarului și ale finanțatorului stau exact acolo.

### Limbajul de mișcare

| Ce | Durată / distanță | Easing | Proprietăți |
|---|---|---|---|
| Ridicarea foilor (scena-semnătură) | legată de scroll: 0–55% din scenă | `linear` | `y` (în spațiul ecranului) |
| Așezarea clădirii | legată de scroll: 50–80% din scenă | `linear` | `y` −160 → 0, `opacity` |
| Etichetele de cotă | legate de scroll: 78–95% | `linear` | `opacity` |
| Aparițiile din restul paginii | 650 ms, decalaj 80 ms | standardul REVEAL | `opacity`, `y` 28 → 0 |
| Hover, apăsare | 200 ms / 120 ms | `signature` | `opacity` (strat), `scale` 0,98 |

**Ce nu se mișcă:** textul din hero (nu se animă cât e citit), unghiul axonometric (camera stă pe loc; nu
rotim macheta: am scos rotirea „plan → axonometrie” la testul de reducere, scena funcționa la fel fără ea),
culorile.

**Reduced-motion (tratat în JS):** fără fixare (secțiunea are înălțime normală), macheta e direct în
starea finală: foile ridicate, clădirea pe teren, etichetele vizibile (`instant`).

### Scena-semnătură pe Acasă: „Relieful”

Tehnica: `scroll-linked`, cu fixare pe desktop. Desenul e făcut din elemente HTML cu transformări 3D
(proiecție ortogonală, fără perspectivă: o axonometrie adevărată), fără canvas și fără WebGL.

1. **0%.** Titlul, textul și butoanele în stânga. În dreapta: șase foi de carton suprapuse, văzute în
   axonometrie: un plan cu curbe de nivel, în tonuri de gri, cu foaia de sus în ocru.
2. **0–30%.** Primele trei foi se ridică pe rând, fiecare cu 22 px mai sus decât cea de dedesubt.
3. **25–55%.** Ultimele trei foi le urmează; relieful e complet: un deal în trepte, cu un platou sus.
4. **50–80%.** Clădirea (două volume albe, cu fețele umbrite din aceeași direcție de lumină) coboară pe
   platou și se așază (`y` −160 → 0, `opacity` 0 → 1).
5. **78–95%.** Apar două etichete cu linie de cotă: „Topografie” spre teren, „Arhitectură” spre clădire.
6. **100%.** Scena se eliberează; secțiunea „Servicii” urcă normal, cu aceleași două cuvinte ca titluri.

Pe mobil: fără fixare. Macheta stă sub titlu, la 45% din amplitudine (foi la 10 px una de alta, clădirea
coboară 72 px). Scena pornește de la poziția de încărcare și se termină când centrul machetei ajunge la 35% din
înălțimea ecranului (~400 px de scroll); etichetele sunt text normal sub machetă, mereu vizibil.

Două detalii aflate la construcția machetei, valabile și în implementare:

- **Opacitatea stă pe fețele clădirii, nu pe volum.** Opacitatea sub 1 pe un element `preserve-3d` îl
  turtește. Fețele ajung opace în primele 40% din coborâre, ca să nu se vadă una prin alta.
- **`overflow: clip` pe machetă.** Cutiile pătrate ale foilor, rotite la 40°, sunt de 1,34 ori mai late
  decât macheta (conturul vizibil nu e). Fără clip, pagina se lățea cu 37 px pe mobil. Aceeași regulă
  se aplică în A, pe stratul brațului de vizare.

### Riscuri pentru performanță

- **Memoria GPU.** Fiecare foaie cu transformare 3D devine un strat propriu. În machetă, foile sunt cât
  toată scena: pe desktop ~600 px la densitate 2, adică ~6 × 5,8 MB ≈ 35 MB; pe mobil ~320 px la 3×,
  adică ~6 × 3,6 MB ≈ 22 MB. Mitigare în implementare: cutia fiecărei foi = cutia conturului ei (foile de
  sus sunt mult mai mici), maxim 6 foi, `will-change` doar cât e scena activă.
- **Fixarea pe iOS Safari** (`position: sticky` + bara de adresă care schimbă `100vh`): `100dvh` și
  înălțimea măsurată la încărcare, nu recalculată la scroll.
- **Handlerul de scroll** citește doar `scrollY`; pozițiile secțiunii se măsoară la încărcare și la
  redimensionare. În producție, GSAP ScrollTrigger (deja în stack), nu un handler scris de mână.
- **JS:** GSAP + ScrollTrigger ~50 KB gz, deja plătiți de sistemul de mișcare; scena în sine sub 3 KB.
- **CLS:** scena are dimensiuni fixe (`aspect-ratio`), deci nimic nu se mută la încărcare.
- **Dacă scena nu trece pragurile după 2 runde (ADR-0009):** se scoate fixarea și rămâne macheta statică,
  în starea finală, care spune singură aceeași poveste.

---

## Recomandarea: direcția B, „Macheta”

1. **Spune ambele servicii într-o singură imagine.** Relieful e topografia, clădirea e arhitectura, iar
   așezarea clădirii pe teren e chiar oferta firmei. A spune mai ales topografie; arhitectura apare doar ca
   amprentă.
2. **E o scenă de scroll, deci se poate verifica.** Metoda Cinematic Web (ADR-0009) cere un storyboard
   care devine test; scena din B are stări măsurabile la fiecare procent de scroll (`y`, `opacity`). A e o
   secvență de 1,8 s la încărcare, pe care storyboard-ul o descrie mai slab.
3. **Fundalul deschis duce mai bine textele lungi și, mai târziu, fotografiile proiectelor.** Paginile de
   servicii vor avea liste și paragrafe; pe antracit ele obosesc mai repede.
4. **Riscul are o plasă.** Starea finală a machetei, fără mișcare, spune aceeași poveste (a trecut testul
   de reducere), deci varianta simplificată din ADR-0009 nu pierde mesajul.

**Ce costă B față de A:** e mai departe de aspectul întunecat al stebingar.ro și cere mai mult QA (fixare,
iOS, memorie). Dacă clientul vrea neapărat fundalul închis al SAS, scena din B merge pe paleta din A:
ambele folosesc aceleași tokenuri de brand (antracit, ocru, Barlow, colțuri drepte).

## Verificarea machetelor (2026-12-14)

Machetele au fost servite local (`http://127.0.0.1`, cu `public/fonts` din branch-ul M0) și verificate cu
`ui-verify` (Chromium, 375×812 și 1280×800) și cu scripturile QA din Cinematic Web.

| Verificare | A „Stația” | B „Macheta” |
|---|---|---|
| Overflow orizontal, 375 și 1280 px, cu și fără mișcare | 0 px (și pe toată secvența de 2,4 s) | 0 px |
| Erori în consolă, erori JS, cereri eșuate | 0 | 0 |
| axe-core (WCAG 2.0–2.2 A/AA), inclusiv contrastul randat | nicio încălcare | nicio încălcare |
| Ținte tactile < 44 px pe mobil | 0 | 0 |
| Text sub 12 px | 0 | 0 |
| Storyboard (`verify-storyboard`), scenele 1–2 | nu se aplică | PASS, 13 verificări, 0 eșecuri |
| Bugete (`perf-budget`): FPS p5, LCP, CLS, greutate | nu se aplică | PASS (FPS p5 110, CLS 0, 116 KB) |
| Reduced-motion în JS (`motion-a11y`) | secvența nu pornește | PASS |

Capturile stau în `capturi/`: paginile întregi (`A-mobil-375.png`, `A-desktop-1280.png`,
`B-mobil-375.png`, `B-desktop-1280.png`, în starea finală) și cadrele scenelor (`A-scena-vizare-650ms-desktop.png`,
`B-scena-1-plan-desktop.png`, `B-scena-2-relief-desktop.png`, `B-scena-3-cladire-desktop.png`).

**Despre `storyboard.json`.** Intervalele de scroll sunt măsurate pe macheta B (1280×800 și 375×812); pe
pagina implementată în Astro se recalculează, pentru că depind de lungimea textelor. Scenele 1–2 (scena-semnătură)
sunt implementate în machetă și verificate. Scenele 3–5 descriu aparițiile standard REVEAL din
`motion-system.ts`: ele există doar în implementare, macheta le arată statice. `meta.url` indică Worker-ul
local (`pnpm wrangler dev`, portul 8787).

## Ce rămâne de validat cu materialele clientului

- [ ] SAS 360 folosește brandul SAS (sigla, `#2E2E2E`, `#DAB63D`, Barlow)? Dacă nu, paleta se reface; grila,
      scara și scena rămân.
- [ ] Sigla vectorială: dimensiunea minimă și zona de protecție (antetul are 64 px pe mobil).
- [ ] „Tu” sau „dumneavoastră” (stebingar.ro folosește „tu”; clienții firme pot cere „dumneavoastră”).
- [ ] Lista exactă a serviciilor de arhitectură și de topografie și ordinea lor pe Acasă (machetele pun
      topografia prima, pentru povestea „de la teren la clădire”).
- [ ] Proiectele din portofoliu, cu imaginile și dreptul de folosire (machetele au doar locuri rezervate).
- [ ] Elementele de vizibilitate ale finanțării (sigle, mențiune, ghidul de identitate al programului): unele
      programe cer siglele **deasupra pliului** sau o dimensiune minimă; dacă da, locul din subsol nu ajunge
      și se adaugă o bandă în antet.
- [ ] Datele firmei din subsol (sediu, Registrul Comerțului, CUI, email, telefon).
