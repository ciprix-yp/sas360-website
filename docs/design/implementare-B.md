# Implementarea direcției B „Macheta”: specificația pentru M1

Specificația din care executorul de cod construiește M1: tokenii, șabloanele, componentele și scena-semnătură,
în Astro 7 + Tailwind 4, pe codul existent. Referința vizuală e macheta
[`directii/B.html`](directii/B.html); mișcarea e descrisă în [`storyboard-B.json`](storyboard-B.json);
deciziile și starea validărilor sunt în [`directie.md`](directie.md). Sursa de brand: Manual de brand SAS 360 v2.2
(concept pentru validare); CTA principal „Discută cu noi”, cu procesul consultativ din textele v2.

Unde macheta și specificația se contrazic, are dreptate specificația: macheta e un singur fișier static, cu ancore în
loc de rute și cu o notă de machetă deasupra antetului (nota și comutatorul de meniu nu se implementează).

## 0. Ce se schimbă în cod

| Fișier (din `sas360-website`) | Azi | În M1 |
|---|---|---|
| `src/styles/global.css` | Barlow, paletă gri pe fundal închis (`ink`, `charcoal`, `accent`…), `.btn-primary` gri, `--nav-h` 70 / 86 px | fonturile și tokenii de la §1, fundal deschis, butoanele de la §3.3, `--nav-h` 65 / 77 px |
| `src/layouts/BaseLayout.astro` | `theme-color` #1A1A1A, fără preload de fonturi, Lenis, `initMotion()` | `theme-color` #F5F7FA, preload pentru trei fonturi (ADR-0029), scriptul extern al scenei (§4.3); restul rămâne |
| `src/components/NavBar.astro` | un rând la toate lățimile, fundal închis la scroll, lista din `menuItems()` | antetul cu meniu de lungime variabilă (§3.1) |
| `src/i18n/menu.ts` | `MENU_KEYS` fără `funding` | neschimbat; `funding` se adaugă la final doar dacă ghidul finanțatorului cere link în meniu (§3.1) |
| `src/components/Footer.astro` | linkuri legale, datele firmei, email, telefon | subsolul-cartuș (§3.2), cu aceleași surse de date |
| `src/components/CaptureForm.astro`, `CaptureFormScript.astro` | secțiune `bg-charcoal`, câmpuri nume, email, telefon, interes, firmă, acord | stilul de la §3.4, cu câmpurile din ADR-0013 (`interest` cu patru valori, `service` doar la ofertă, `message`, `page`); implementarea câmpurilor e în T9 |
| `src/components/MotionToggle.astro` | buton fix jos, stil închis | scos (ADR-0014, decizia clientului din 16.12) |
| `src/pages/index.astro` | marcaje M0 | Acasă din macheta B (§3.7) |
| șabloane noi | — | pagina de text (§3.5), pagina de serviciu și hub-ul de servicii (§3.6), scena (§4) |
| `astro.config.mjs` | `vite.build.assetsInlineLimit: 0` | plus `build.inlineStylesheets: 'never'` (§4.6) |
| `lighthouserc.json` | 3 URL-uri, praguri pe categorii și CWV | bugetele de la §5 |

## 1. Tokeni

### 1.1 Culori pe roluri

Paleta din manual (p. 19), compoziția deschisă ca bază, cyanul electric doar pe grafit și nuanțele derivate
Titanium + White sunt abaterile lui B aprobate de client pe 14.12 (vezi `directie.md`).

| Token Tailwind | Valoare | Rol | Unde e permis |
|---|---|---|---|
| `--color-surface` | `#F5F7FA` (White) | fundalul paginii, fundalul câmpurilor | peste tot |
| `--color-surface-alt` | `#E5E9EE` (nuanța 1) | benzi (Despre), panouri, locuri rezervate | fundal pentru orice text din tabelul de la §2 |
| `--color-surface-inverse` | `#101820` (Graphite) | subsolul, butonul principal, opțiunea aleasă | — |
| `--color-fg` | `#101820` (Graphite) | titluri, text principal, valori | pe surface, surface-alt, nuanțe |
| `--color-fg-muted` | `#263746` (Steel) | text secundar, note, indicii, linkurile din meniu | pe surface, surface-alt, nuanțe |
| `--color-accent` | `#006D78` (cyan închis) | etichete mono, eyebrow, sublinieri, inelul de focus, conturul foilor, pictograme | text: doar pe surface, `#FFFFFF`, nuanțele 1–2; grafic: pe toate |
| `--color-line` | `#A4B3BF` (Titanium) | linii fine decorative (separatoare, chenarul notelor) | niciodată singura margine a unei componente |
| `--color-line-strong` | `#263746` (Steel) | marginile componentelor: câmpuri, opțiuni, butoane conturate, căsuța de bifat | — |
| `--color-rule` | `#101820` (Graphite) | riglele groase: tabelul de servicii, rigla procesului, linia de deasupra contactului | — |
| `--color-fg-inverse` | `#F5F7FA` | text pe grafit | — |
| `--color-fg-inverse-muted` | `#A4B3BF` | text secundar pe grafit | — |
| `--color-accent-inverse` | `#00D4E8` (Electric cyan) | accent pe grafit: eticheta de finanțare, pătratul opțiunii alese, focus în subsol | **doar** pe `#101820` |
| `--color-line-inverse` | `#263746` | liniile cartușului din subsol | — |
| `--color-tint-1` … `--color-tint-5` | `#E5E9EE`, `#DDE3E8`, `#D5DCE2`, `#CCD5DC`, `#C4CED7` | foile machetei (de sus în jos: White, 1, 2, 3, 4, 5) | 3–5: fără text normal pe ele (§2) |
| `--color-danger` | `#B42318` | erori de formular | text și margini pe surface; **nu e în manual**, de confirmat la review-ul final |

Reguli:

- Cyanul electric `#00D4E8` nu apare pe fundal deschis (1,69:1 pe White).
- Marginea care arată unde e un câmp sau un buton e Steel (11,39:1), nu Titanium (2,00:1): WCAG 1.4.11 cere 3:1.
- Starea nu se arată doar prin culoare: opțiunea aleasă e plină și are pătratul cyan, eroarea are text, linkul activ
  din meniu are subliniere.

```css
/* src/styles/global.css */
@theme {
  --color-*: initial; /* fără paleta implicită Tailwind: nicio culoare din afara manualului */
  --color-surface: #F5F7FA;
  --color-surface-alt: #E5E9EE;
  --color-surface-inverse: #101820;
  --color-fg: #101820;
  --color-fg-muted: #263746;
  --color-accent: #006D78;
  --color-line: #A4B3BF;
  --color-line-strong: #263746;
  --color-rule: #101820;
  --color-fg-inverse: #F5F7FA;
  --color-fg-inverse-muted: #A4B3BF;
  --color-accent-inverse: #00D4E8;
  --color-line-inverse: #263746;
  --color-tint-1: #E5E9EE;
  --color-tint-2: #DDE3E8;
  --color-tint-3: #D5DCE2;
  --color-tint-4: #CCD5DC;
  --color-tint-5: #C4CED7;
  --color-danger: #B42318;
}
```

### 1.2 Numele de azi

Comentariul din `global.css` („numele culorilor rămân, doar valorile se schimbă”) nu mai ține: pe o temă deschisă,
`ink` (azi fundalul închis) și `sand` (azi textul deschis) ar ajunge să însemne invers. M1 rescrie șabloanele, deci
numele vechi se înlocuiesc, nu se reinterpretează. Comentariul se actualizează.

| Azi | Folosit pentru | În M1 |
|---|---|---|
| `ink` #1A1A1A | fundalul paginii, antetul la scroll | `surface` (pagina), `surface-inverse` (subsolul) |
| `charcoal` #2A2A2A | fundalul formularului | `surface` (formularul stă pe fundalul paginii) |
| `accent` #BDBDBD | butonul principal, focus | `surface-inverse` (butonul), `accent` (focus) |
| `sand`, `cream`, `warm` | text pe fundal închis | `fg` |
| `grey`, `grey-light` | text secundar | `fg-muted` |

### 1.3 Tipografie

Fonturile din manual (p. 20), licență SIL OFL 1.1, găzduite local (`font-src 'self'`), cu `OFL.v1.txt` lângă ele:
Space Grotesk 600 și 700 (titluri), Inter 400 și 500 (text), IBM Plex Mono 400 (date, etichete). Barlow și
„Barlow Fallback” ies din `global.css`.

- **Subset românesc.** Literele ă, â, î, ș, ț stau în fișierele `latin-ext`, deci azi orice pagină în română încarcă
  zece fișiere (≈ 197 KB). În M1: câte un fișier pe greutate, cu Latin de bază + diacriticele românești + ghilimelele
  „” și semnele uzuale (`pyftsubset` sau `glyphhanger`, `--flavor=woff2`, `--layout-features='*'`): țintă ≤ 110 KB
  în total. Un test verifică că fiecare fișier conține U+0218–U+021B (Ș ș Ț ț), U+0102–U+0103 (Ă ă), Â â Î î și „ ”.
  **Excepție: IBM Plex Mono.** Fontul are Reserved Font Name „Plex” (`Copyright © 2017 IBM Corp. with Reserved Font
  Name "Plex"`, depozitul IBM/plex); un subset e Versiune Modificată (OFL §3) și nu poate purta numele rezervat. Se
  livrează deci fișierele Fontsource nemodificate, `latin` și `latin-ext`, cu `unicode-range` în `@font-face` (latin-ext
  se descarcă doar când apare ș, ț sau ă). Total: **șase fișiere** (patru subseturi Space Grotesk / Inter + două Plex),
  ≈ 88 KB. Testul cere ș ț Ș Ț și ghilimelele pe reuniunea fișierelor Plex. Inter și Space Grotesk nu au Reserved Font
  Name și rămân subseturi. Sursele, comenzile și mențiunile de copyright: `public/fonts/OFL.v1.txt`.
- **Nume cu versiune.** Fișierele se numesc `*.v1.woff2` și se servesc cu cache de o oră (`/fonts/*` în `_headers`; fără `immutable`, ca un 404 să nu fie memorat un an); la
  schimbarea unui fișier se schimbă numele.
- **Preload** doar pentru Inter 400, Inter 500 și Space Grotesk 700 (textul, butoanele și titlul din primul ecran), toate cu
  `font-display: optional`, ca fontul să nu se schimbe după prima afișare (ADR-0029). Space Grotesk 600 și Plex: `swap`, fără preload.
- **Fonturi de rezervă cu metrici potrivite** (ca „Barlow Fallback” de azi): „Inter Fallback” = Arial cu
  `size-adjust: 106.2%` la 400 și `108.3%` la 500 (măsurate) plus `ascent-override` / `descent-override` măsurate; la fel „Space Grotesk
  Fallback”. Ținta: CLS 0 la schimbul de font.

Scara (în `@theme`, cu `--text-*--line-height`, `--text-*--letter-spacing`, `--text-*--font-weight`):

| Token | Font | Mărime (mobil → desktop) | Interlinie | Spațiere | Unde |
|---|---|---|---|---|---|
| `text-display` | Space Grotesk 700 | `clamp(2.375rem, 1.6rem + 3.2vw, 4rem)` 38 → 64 px | 1.04 | −0.02em | h1 pe Acasă |
| `text-h1` | Space Grotesk 700 | `clamp(2rem, 1.5rem + 2.2vw, 3.25rem)` 32 → 52 px | 1.08 | −0.02em | h1 pe paginile interioare |
| `text-h2` | Space Grotesk 600 | `clamp(1.875rem, 1.4rem + 2vw, 2.75rem)` 30 → 44 px | 1.1 | −0.015em | titlurile secțiunilor (contactul: 700) |
| `text-h3` | Space Grotesk 600 | `clamp(1.25rem, 1rem + 1vw, 1.75rem)` 20 → 28 px | 1.2 | 0 | serviciile, Academy, Impact (1.5rem) |
| `text-title-s` | Space Grotesk 600 | 1.125rem (18 px) | 1.3 | 0 | pașii riglei, meniul din panou; echipamentele 1.0625rem |
| `text-lead` | Inter 400 | `clamp(1.0625rem, 1rem + 0.25vw, 1.125rem)` 17 → 18 px | 1.5 | 0 | textul de sub h1 |
| `text-body` | Inter 400 | `clamp(1rem, 0.95rem + 0.25vw, 1.125rem)` 16 → 18 px | 1.5 | 0 | textul curent |
| `text-ui` | Inter 500 | 0.9375rem (15 px) | 1.4 | 0 | meniu, etichete de câmp, butonul mic |
| `text-btn` | Inter 500 | 1rem (16 px) | 1.2 | 0 | butoane |
| `text-small` | Inter 400 | 0.875rem (14 px) | 1.5 | 0 | note, indicii de câmp |
| `text-mono` | IBM Plex Mono 400 | 0.8125rem (13 px) | 1.45 | 0.01em | eyebrow, etichete, numerotare |
| `text-mono-xs` | IBM Plex Mono 400 | 0.75rem (12 px) | 1.45 | 0.01em | etichetele din subsol, locurile pentru sigle |

Manualul cere titluri de 40–64 px pe desktop și 30–40 px pe mobil, text de 16–18 px cu interlinia 1.5 și mono de
12–14 px: scara le respectă. Titlurile au `text-wrap: balance`, paragrafele `text-wrap: pretty`. Câmpurile de formular
au 16 px (iOS nu mărește pagina la focus). Eyebrow-ul nu mai e cu majuscule (azi `.eyebrow` are `uppercase`):
IBM Plex Mono în sentence case, ca în machetă.

### 1.4 Spațiere, grilă, praguri

| Ce | Valoare |
|---|---|
| Unitatea | 4 px (`--spacing: 0.25rem`, implicit în Tailwind 4) |
| Pași folosiți | 4, 8, 12, 16, 20, 24, 32, 40, 48, 56 px |
| Secțiune (sus și jos) | `--section`: 88 px, 136 px de la 960 px |
| Margini laterale | `--margin: clamp(20px, 5vw, 72px)` |
| Lățimea conținutului | 1280 px + 2 × margine (`.section-container` trece de la 1200 px / 1.5rem la aceste valori) |
| Grilă | 4 coloane sub 960 px, 12 de la 960 px; spațiu între coloane 16 px, 24 px de la 960 px |
| Rază | 4 px (butoane, câmpuri, grupul de opțiuni), 2 px (căsuța de bifat) |
| Înălțimi minime | butoane și câmpuri 48 px; butonul mic, linkurile din meniu și din subsol 44 px |

Pragurile (în `@theme`, cu `--breakpoint-*: initial` ca să nu rămână cele implicite):

| Token | Lățime | Ce se schimbă |
|---|---|---|
| `xs` | 30rem (480 px) | meniul cu 2 elemente intră în rând |
| `sm` | 40rem (640 px) | antetul crește de la 64 la 76 px (`--nav-h` 65 → 77 px cu linia) |
| `md` | 45rem (720 px) | listele trec pe 2 coloane (servicii, echipamente) |
| `lg` | 60rem (960 px) | grila de 12 coloane, hero pe două coloane, subsolul pe patru coloane, etichetele din machetă |
| `xl` | 70rem (1120 px) | meniul cu 3–7 elemente intră în rând, echipamentele pe 4 coloane |

Praguri locale, în afara tokenilor (fiecare apare într-un singur component, ca `max-width` sau `width <`):

- `22.5rem` (360 px, `max-width`, antetul din `NavBar.astro`): „Discută cu noi” e mai lung decât fostul „Contact”, iar la 320 px
  sigla, „Servicii” și butonul nu încăpeau pe un rând; sub prag padding-ul și spațiile se strâng la 8 px.
- `23.4375rem` (375 px, `width <`, exclusiv, subsolul din `Footer.astro`): sub 375 px, două coloane lasă ~100 px
  pentru Contact, prea puțin pentru e-mail și telefon; sub prag Pagini și Contact stau pe rânduri separate. La 375 px și
  mai sus aspectul nu se schimbă.

### 1.5 Mișcare

| Token | Valoare | Folosire |
|---|---|---|
| `--ease-signature` | `cubic-bezier(0.22, 1, 0.36, 1)` | intrări, scena, hover |
| `--ease-exit` | `cubic-bezier(0.4, 0, 1, 1)` | ieșiri (antetul care se ascunde) |
| `--t-fast` | 180 ms | apăsare, culoarea chenarului |
| `--t-base` | 240 ms | hover, apariții scurte, antetul |
| REVEAL | 600 ms, `power4.out`, y 24 px titlul / 12 px restul, pauză 80 ms, start `top 96%` | secțiunile, prin `src/lib/motion-system.ts` (ADR-0009, modificat de ADR-0025) |
| Media | 900 ms (cortina și imaginea, se termină împreună) | fotografiile (ADR-0022, ADR-0025) |
| Demonstrația | buclă: 9,67 s (ciclul 1), 8,87 s (următoarele) | scena „Macheta” (§4, ADR-0021; excepție asumată de la WCAG 2.2.2, vezi ADR-0021) |

Manualul (p. 22) cere tranziții de 180–300 ms și demonstrații de 1–3 s. REVEAL-ul de 600 ms (650 ms până la ADR-0025) vine din ADR-0009 și nu e
nici una, nici alta; rămâne așa până la review-ul final al manualului.

## 2. Contrast WCAG AA

Toate perechile text / fundal din macheta B, măsurate în browser pe 1280 și 375 px (meniul complet, panoul deschis,
o opțiune bifată), plus perechile cerute explicit: `#006D78` pe nuanțele derivate și textul secundar Steel. Pragul:
4,5:1 pentru text normal, 3:1 pentru text mare (≥ 24 px sau ≥ 18,66 px bold) și pentru componente și grafice.

**Text din machetă (toate perechile găsite: 9 din 9 trec)**

| Text | Fundal | Raport | Exemple | Rezultat |
|---|---|---|---|---|
| `#006D78` | `#E5E9EE` | 4,98:1 | numerotarea riglei, domeniile echipamentelor (13 px) | trece |
| `#006D78` | `#F5F7FA` | 5,66:1 | eyebrow, etichete mono, numerotarea serviciilor (13 px) | trece |
| `#A4B3BF` | `#101820` | 8,33:1 | sloganul din subsol, etichetele celulelor (12–16 px) | trece |
| `#00D4E8` | `#101820` | 9,87:1 | „Loc rezervat: vizibilitatea finanțării” (13 px) | trece |
| `#263746` | `#E5E9EE` | 10,03:1 | textul din Despre, echipamentele (13–18 px) | trece |
| `#263746` | `#F5F7FA` | 11,39:1 | lead, note, indicii, linkurile din meniu (13–18 px) | trece |
| `#101820` | `#E5E9EE` | 14,68:1 | titlul Despre, pașii riglei | trece |
| `#101820` | `#F5F7FA` | 16,67:1 | titluri, text, etichete de câmp, valoarea din select | trece |
| `#F5F7FA` | `#101820` | 16,67:1 | butoanele principale, opțiunea aleasă, linkurile din subsol | trece |

**`#006D78`, Steel și Graphite pe nuanțele derivate**

| Fundal | `#006D78` | Steel `#263746` | Graphite `#101820` |
|---|---|---|---|
| `#E5E9EE` (nuanța 1) | 4,98:1, trece | 10,03:1, trece | 14,68:1, trece |
| `#DDE3E8` (nuanța 2) | 4,69:1, trece | 9,45:1, trece | 13,83:1, trece |
| `#D5DCE2` (nuanța 3) | **4,38:1, pică la text normal**; trece la text mare și grafice | 8,83:1, trece | 12,92:1, trece |
| `#CCD5DC` (nuanța 4) | **4,08:1, pică la text normal**; trece la text mare și grafice | 8,22:1, trece | 12,03:1, trece |
| `#C4CED7` (nuanța 5) | **3,80:1, pică la text normal**; trece la text mare și grafice | 7,66:1, trece | 11,21:1, trece |

Corecția: în machetă cyanul închis nu stă niciodată ca text pe nuanțele 3–5 (acolo e doar conturul foilor, un grafic
care cere 3:1). Regula intră în tokeni (§1.1): text cyan închis doar pe White, `#FFFFFF` și nuanțele 1–2. Steel și
Graphite trec pe toate nuanțele.

**Stări și culori funcționale**

| Pereche | Raport | Unde | Rezultat |
|---|---|---|---|
| `#F5F7FA` pe `#263746` | 11,39:1 | butonul principal la hover | trece |
| `#B42318` pe `#F5F7FA` | 6,13:1 | mesajul de eroare de sub câmp | trece |
| `#B42318` pe `#E5E9EE` | 5,39:1 | eroare într-un panou | trece |
| `#F5F7FA` pe `#B42318` | 6,13:1 | (rezervă, dacă e nevoie de o insignă) | trece |

**Componente și grafice (prag 3:1)**

| Element | Pereche | Raport | Rezultat |
|---|---|---|---|
| Chenarul câmpurilor, al opțiunilor, al căsuței, al butoanelor conturate | Steel pe `#F5F7FA` | 11,39:1 | trece |
| Inelul de focus pe fundal deschis | `#006D78` pe `#F5F7FA` | 5,66:1 | trece |
| Inelul de focus în subsol | `#00D4E8` pe `#101820` | 9,87:1 | trece |
| Pătratul opțiunii alese | `#00D4E8` pe `#101820` | 9,87:1 | trece |
| Conturul foilor | `#006D78` pe nuanța 5 (cea mai închisă) | 3,80:1 | trece |
| Locurile pentru sigle (linie întreruptă) | Titanium pe `#101820` | 8,33:1 | trece |
| Linii fine decorative | Titanium pe `#F5F7FA` / `#E5E9EE` | 2,00 / 1,76:1 | decor, nu e cerut; nu marchează componente |
| Liniile cartușului | Steel pe `#101820` | 1,46:1 | decor; linkurile au text, nu depind de linii |

**Ce corectează implementarea față de codul de azi**: eticheta de câmp `#888888` pe `#2A2A2A` (4,05:1) și eroarea
`#FF5050` pe `#2A2A2A` (4,45:1) din `CaptureForm.astro` pică la text de 13–14 px; în M1 devin `fg` pe `surface`
(16,67:1) și `danger` pe `surface` (6,13:1).

## 3. Componente

### 3.1 Antetul: `src/components/NavBar.astro`

Meniul vine din `menuItems(ROUTES, lang)` (`src/i18n/menu.ts`), deci are între 0 și 7 elemente, în ordinea din
`MENU_KEYS`. La lansare (22.12) minimul e Acasă (sigla), Servicii și Contact (butonul), plus Finanțare dacă ghidul
finanțatorului o cere. `/proiecte/` e planificată, deci Proiecte nu apare.

Structura (macheta: `header.site-header`):

```astro
<header class="site-header" data-nav-count={items.length}>
  <a class="skip-link" href="#main-content">{t(lang, 'nav.skipLink')}</a>
  <div class="header-row">
    <a class="wordmark" href={homeHref}>SAS 360</a>              <!-- numele accesibil conține textul vizibil -->
    {items.length >= 2 && <button class="menu-button" aria-expanded="false" aria-controls="nav-principal">Meniu</button>}
    {items.length > 0 && <nav id="nav-principal" aria-label={t(lang, 'nav.mainAria')}><ul>…</ul></nav>}
    <a class="btn btn-primary btn-small" href={contactHref(...)}>{t(lang, 'cta.discuss')}</a>
  </div>
</header>
```

- **Ordinea:** sigla în stânga (`margin-inline-end: auto`), apoi grupul din dreapta: meniul, butonul „Meniu” (când
  există) și butonul Contact. Butonul Contact e vizibil doar peste prag: sub el (cât se vede „Meniu”) pleacă din antet,
  iar apelul rămâne în hero (decizia din 19.12, ADR-0024). Pagini fără CTA în hero (legal, 404): pe mobil nu au CTA în primul ecran.
- **Când stă meniul în rând** (CSS, după `data-nav-count`): 1 element la orice lățime; 2 elemente de la 480 px;
  3–7 elemente de la 1120 px. Sub prag, meniul intră în panoul „Meniu”. Măsurat în machetă la 320, 375, 480, 768,
  1024, 1120 și 1280 px, cu 1, 2 și 6 elemente: fără suprapuneri, fără overflow, înălțimea rândului neschimbată.
  Cu 7 elemente (dacă se adaugă Proiecte) rândul ar trebui să încapă de la 1120 px (estimat: ≈ 870 px din 1008
  disponibili); se măsoară când ruta devine live.
- **Panoul „Cortina”:** sub antet (`position: absolute; top: 100%`, `100dvh − --nav-h`), fundal `surface`; elementele în
  Space Grotesk 600 / 24 px, rânduri de 52 px despărțite de linii fine. Sub prag stă mereu în pagină (clasa `is-sheet`),
  ascuns cu `visibility`; `is-open` pornește tranzițiile CSS pe `transform` și `opacity`, deci un tap în timpul animației o
  întoarce din poziția curentă (fără temporizatoare în JS). Deschiderea: planșa coboară (`scaleY`, 380 ms, `ease-signature`),
  linia de scanare `accent` de 1 px merge pe muchia ei și se stinge la capăt, linkurile intră de sus în jos (fade + 8 px,
  decalaje care se scurtează). Închiderea: toate odată, 200 ms (`ease-exit`). Mișcare redusă: doar opacitate, 120 ms.
  Se închide cu Escape (focusul revine pe buton), la clic în afară, la alegerea unui link, când focusul iese din antet
  (Tab după ultimul link) și când antetul se ascunde la scroll.
- **Linkurile:** Inter 500 / 15 px, `fg-muted`; la hover și pe pagina curentă `fg`, cu linia `accent` de 1 px
  (scaleX 0 → 1, 240 ms). Pagina curentă are `aria-current="page"`.
- **Înălțimea:** 64 px sub 640 px, 76 px de la 640 px, plus linia de 1 px: `--nav-h` devine 65 px / 77 px.
  Pragul rămâne 640 px, deci `tests/anchor-offset-contract.test.mjs` se schimbă doar la valori.
- **Antetul fix:** păstrează comportamentul de azi (se ascunde la scroll în jos după 80 px, revine la scroll în sus),
  doar cu `transform`, 240 ms (`ease-exit` la ascundere, `ease-signature` la revenire). Fundalul la scroll devine
  `surface` plin cu linia `line`, fără `backdrop-filter` (costă pe mobil și nu adaugă nimic pe fundal deschis).
- **Sigla în antet (18.12):** linkul spre Acasă conține textul „SAS 360” ascuns vizual (`sr-only`) și SVG-uri `aria-hidden`;
  sub 640 px doar simbolul (40 px înălțime), de la 640 px simbol + cuvânt (44 px). Înălțime fixă și `aspect-ratio`, deci fără CLS.
- **Etichete accesibile (istoric, 14.12):** azi sigla are `aria-label="Acasă"`, care nu conține textul vizibil „SAS 360” (WCAG 2.5.3,
  Label in Name), iar butonul are „Mergi la formularul de contact”, cu textul vizibil la final. În M1 numele
  accesibil începe cu textul vizibil („SAS 360, Acasă”) sau nu există `aria-label`. Butonul „Discută cu noi” (`cta.discuss`) nu are `aria-label`: numele
  accesibil e textul vizibil.
- **Finanțare:** nu e în `MENU_KEYS`. Dacă ghidul cere link în meniu, arhitectul adaugă `funding` la final; antetul
  nu se schimbă. Altfel, celula de finanțare din subsol (§3.2) e locul ei.

### 3.2 Subsolul-cartuș: `src/components/Footer.astro`

Subsolul grafit e un cartuș de planșă: celule fixe, cu linii Steel, pe 2 coloane sub 960 px și pe 4 coloane
(4fr 3fr 3fr 2fr) de la 960 px.

| Celulă | Conținut | Sursa |
|---|---|---|
| Sigla | „SAS 360” (22 px) și sloganul „Dincolo de vizibil.” | text |
| Pagini | Acasă, rutele din `menuItems()`, Contact (și Finanțare, dacă e live) | `src/i18n/menu.ts`, `contactHref()` |
| Contact | email, telefon și rețelele sociale (Facebook, Instagram, LinkedIn: text, aceeași filă; pe un rând sub 412 px, listă de la 412 px) | `src/lib/contact.ts`, `src/lib/social.ts` |
| Legal | Politica de confidențialitate, Politica de cookies | `legalLink` (ca azi) |
| Finanțare (`id="finantare"`, pe toată lățimea, pe toate paginile) | titlul „Finanțare” și două rânduri: „Titlul proiectului: …” și „Cod SMIS: …”; fără sigle, link sau mențiune (ADR-0016) | `FUNDING` din `src/lib/funding.js` |
| Copyright și credit (pe toată lățimea) | © anul; apoi „Site gândit și construit de Deep Logic” (link spre deeplogic.ro, același tab), la dreapta pe desktop și sub copyright pe mobil; mono mic, estompat | `footer.copyright`, `footer.credit` din `ro.json` |

Datele firmei (denumire, sediu, Reg. Com., CUI, capital) nu mai apar în subsol, iar adresa sediului nu apare nicăieri în site:
identificarea legală stă doar în politica de confidențialitate (ADR-0016).

- Doar lista de pagini își schimbă lungimea; celulele rămân. La lansare lista are 3 elemente (Acasă, Servicii,
  Contact).
- Linkurile: alb pe grafit, 15 px, minim 44 × 44 px; la hover, subliniere `accent-inverse`. Focus `accent-inverse`.
- Subsolul nu mai rezervă spațiu jos pentru un buton fix (butonul de pauză a fost scos, ADR-0014).

### 3.3 Butoane și linkuri: `src/styles/global.css`

| Clasă | Aspect | Stări |
|---|---|---|
| `.btn` | min 48 px înălțime, padding 12 / 22 px, rază 4 px, Inter 500 / 16 px | hover: strat `::before` cu opacitate 0 → 1 (240 ms); apăsare: `scale(0.98)` (180 ms); focus: inel 2 px `accent`, offset 3 px |
| `.btn-primary` | fundal `surface-inverse`, text `fg-inverse` | hover: stratul Steel; înlocuiește `.btn-primary` gri de azi |
| `.btn-small` | min 44 px, padding 10 / 16 px, 15 px | butonul Contact din antet |
| `.btn-outline` | fără fundal, chenar `line-strong`, text `fg`, 15 px | hover: chenar `accent`; „Meniu” |
| `.link` | Inter 500, `fg`, linia `accent` de 1 px sub text | linia crește de la 40% la 100% la hover (240 ms); apăsare: `translateY(1px)` |
| dezactivat | `aria-disabled="true"`, opacitate 0,5, `cursor: not-allowed` | doar butonul de trimitere, cât timp rulează cererea („Se trimite…”) |

Butonul de pauză (`MotionToggle.astro`) a fost scos (ADR-0014, decizia clientului din 16.12).

### 3.4 Formularul: `src/components/CaptureForm.astro`

Câmpurile și valorile sunt cele din **ADR-0013** (`docs/DECISIONS.md`): un singur formular, endpoint `/api/lead`,
implementarea în M1 (formularul). Secțiunea de contact: textul în coloanele 1–5, formularul în 7–12 de la 960 px; pe mobil, unul
sub altul. Fundalul e `surface` (nu mai e `bg-charcoal`).

| Câmp | Element | Obligatoriu | Detalii |
|---|---|---|---|
| `name` | `input type=text`, `autocomplete=name` | da | eticheta „Nume și prenume” (azi „Prenume și Nume”: sentence case, ordinea obișnuită) |
| `email` | `input type=email`, `autocomplete=email` | da | |
| `phone` | `input type=tel`, `inputmode=tel`, `autocomplete=tel` | nu | indiciul `form.phoneHelp` („De exemplu, 0722 123 456 sau +40 722 123 456. Acceptăm și numere internaționale.”) sub câmp, legat cu `aria-describedby` |
| `interest` | `fieldset` + `legend` „Ce te interesează?”, 4 radio, fiecare cu text de ajutor legat prin `aria-describedby` (se vede doar pentru opțiunea aleasă) | da | Un proiect sau o nevoie tehnică, Activități educaționale, Colaborare, Altă întrebare (`oferta` \| `educatie` \| `colaborare` \| `altceva`); grup de câmpuri lipite de 48 px, 2 × 2 sub 480 px, 4 pe un rând de la 480 px; opțiunea aleasă: fundal grafit, text deschis, pătrat cyan de 8 px |
| `service` | `fieldset` + `legend` „Domeniul proiectului (opțional)”, 3 radio | nu | Arhitectură, Topografie, Nu știu încă sau am nevoie de mai multe servicii (`arhitectura` \| `topografie` \| `nu-stiu`), același grup de câmpuri, pe 3 coloane. **Doar la `interest=oferta`**: la celelalte interese grupul e ascuns (`hidden`) și dezactivat (`disabled`), deci valoarea nu pleacă |
| `message` | `textarea`, 5 rânduri, `maxlength=2000` | da | limita în etichetă („Mesaj (maximum 2.000 de caractere)”); ajutor în două paragrafe, ambele mereu vizibile, legate prin `aria-describedby`: `form.messageHelpProject` („Spune-ne pe scurt ce vrei să realizezi sau ce problemă întâmpini. Dacă le cunoști deja, menționează localitatea, documentele existente și termenul dorit. Dacă ai cerințe tehnice definite, le poți descrie aici. Nu este necesar să ai toate detaliile.”) și `form.messageHelpEducation` („Pentru activitățile educaționale sunt suficiente numărul aproximativ de participanți și intervalul de vârstă. **Nu include nume sau alte date personale ale copiilor.**”) |
| `company` | `input type=text`, `autocomplete=organization` | nu | câmpul de azi, același stil |
| `page` | `input type=hidden` | — | pagina sursă (ADR-0013) |
| `gdpr` | `checkbox`, nebifat | da | textul de azi (`form.gdprConsent`) cu linkul spre politică; căsuță de 24 px, eticheta întreagă e ținta (≥ 44 px) |
| Turnstile | widget `interaction-only` | da | ca azi: scriptul se încarcă doar la trimitere, iar widgetul apare deasupra butonului numai dacă cere o bifă; deplasarea vine după acțiunea vizitatorului, deci nu intră în CLS |
| capcana `hp_x7` | ascuns | — | neschimbată |

Stil:

- Etichete deasupra câmpurilor, Inter 500 / 15 px `fg`; „(opțional)” în `fg-muted`, normal. Fără placeholder în loc
  de etichetă.
- Câmpuri: 48 px, padding 11 / 14 px, fundal `surface`, chenar 1 px `line-strong`, rază 4 px, 16 px; hover chenar
  `fg`; focus inel 2 px `accent` + chenar `accent`.
- Grupurile de opțiuni: câmpurile sunt lipite, iar liniile dintre ele sunt fundalul `line-strong` care se vede prin
  spațiul de 1 px (merge la 2 × 2 și la un rând fără reguli pe poziție). Focusul din tastatură: inel `accent` în
  interiorul câmpului (`accent-inverse` pe opțiunea aleasă).
- Apariția grupului „Serviciul” la alegerea ofertei e instantanee (fără animație de înălțime): nu mută brusc
  câmpurile de sub cursor, pentru că apare sub grupul pe care vizitatorul tocmai l-a folosit.
- Eroare pe câmp: `aria-invalid="true"`, chenar 2 px `danger`, mesajul sub câmp în `danger` (14 px), legat prin
  `aria-describedby`; la trimitere, focusul merge pe primul câmp greșit. Textele de eroare de azi din `ro.json` rămân.
- Eroarea generală (`#form-error`): panou cu linie stângă de 3 px `danger`, text `fg`. Succesul (`#form-success`):
  panou `surface-alt` cu linie stângă `accent`, titlu „Mesajul a fost trimis.” în Space Grotesk 600, urmat de „Îți răspundem în cel mult două zile lucrătoare, pe adresa de email pe care ne-ai dat-o.” Culorile inline de azi (`#ff5050`,
  `#ff8080`) dispar.
- Butonul: „Trimite mesajul” (`.btn-primary`); în timpul cererii „Se trimite…” și `aria-disabled`.

Contractul (ADR-0013, implementat în M1 odată cu formularul; aici doar ce atinge șablonul):

- Implementat (T12b): formularul și `server/lead.js` au `interest` = `oferta` | `educatie` | `colaborare` | `altceva`,
  `service`, `message` (obligatoriu, cel mult 2000 de code points, doar `\n` ca să nu fie caractere de control) și `page`
  (cale relativă pe site, pusă la build din `Astro.url.pathname`; serverul o înlocuiește cu „-” dacă nu e o cale validă, fără
  să respingă cererea). Listele sunt în `src/lib/lead-form.js` și `server/lead.js`, iar `tests/lead-contract.test.mjs` le
  compară. Notificarea trece toate valorile ca text simplu și, din ADR-0028, în plus ca HTML (valori escapate, panou pentru mesaj).
- Serverul primește `service` doar la `interest=oferta` și doar cu una din cele trei valori; altfel îl ignoră.
- **Preselecția din URL** (`?interes=…&serviciu=…`, canonical `/contact/`) e intrare din afară: scriptul bifează
  radio-ul care are exact acea valoare, dacă există, și nu scrie niciodată parametrul în DOM sau în text. Fără
  parametru, nimic nu e preselectat (macheta arată starea „Ofertă”, în care ajungi din „Discută cu noi”).
- Apelurile la acțiune duc la formular cu interesul lor: „Discută cu noi” → `?interes=oferta`, „Discută cu noi despre
  activitățile educaționale” → `?interes=educatie`; măsurarea (`cta_click`, `generate_lead`) e cea din ADR-0013.
  `generate_lead` (cu `interes`, `serviciu`, `pagina_sursa`) se pune în `dataLayer` la succes (T12b), fără date personale și
  fără să încarce vreun script; `cta_click` vine odată cu butoanele (T13).

### 3.5 Șablonul de pagină de text

Pentru Despre, Tehnologii, Impact social, Academy, Finanțare și paginile legale (colecția `pages`: `title`,
`description`, `image`, `noindex`). Folosește `BaseLayout.astro`, `NavBar.astro`, `Footer.astro`, iar corpul trece
prin `RichText.astro` (paginile legale prin `LegalDoc.astro`, restilizat la fel).

- **Capul paginii:** eyebrow mono `accent` (numele secțiunii), h1 `text-h1`, lead `fg-muted` pe cel mult 36em; sub
  el, linia `rule`. Fără animație de intrare la h1 (e în primul ecran).
- **Corpul:** coloanele 1–8 de la 960 px (≈ 68 de caractere pe rând), coloanele 10–12 pentru un rezumat lipicios
  (`position: sticky`) cu etichete mono: „Pe pagină” (titlurile h2) și, unde e cazul, butonul Contact.
- **Text bogat:** h2 `text-h3` cu 48 px deasupra; paragrafe `text-body`; liste cu pătrate `accent` de 8 px (ca
  etichetele machetei); linkuri subliniate cu linia `accent`; citat cu linie stângă `rule`.
- **Imaginea** (`image`): raport 16:9, `width`/`height` declarate, legendă mono `fg-muted`; fotografiile cu oameni
  doar cu acordul lor de imagine.
- **Echipa (doar pe Despre):** roluri, fără nume și fără cifre, ca rigla procesului din Acasă: o listă cu linii
  `rule` între rânduri, fiecare rând cu un număr mono `accent` și rolul în `text-title-s`: Coordonare; Scanare 3D și
  procesare; Georadar; Topografie (măsurători); Educație.
- **Locuri rezervate** (Impact social, Finanțare): chenar întrerupt Steel, eticheta mono „Loc rezervat” și textul
  care spune ce vine și după ce validare. Nimic inventat.

### 3.6 Șablonul de pagină de serviciu

Rutele `/servicii/` (hub) și `/servicii/{slug}/` (`src/i18n/routes.ts`), din colecția `services`
(`src/lib/content-schemas.ts`): `title`, `description`, `grupa`, `ordine`, `problema`, `livrabile`, `limite`.
Se publică doar ce trece poarta de conținut existentă (`src/lib/content-gate.ts`).

**Hub-ul `/servicii/`:** capul paginii (§3.5), apoi tabelul cu rigle din Acasă (`.rows` în machetă), câte un bloc pe
`grupa` (Arhitectură, Topografie), serviciile ordonate după `ordine`. Fiecare rând: numărul mono, h3, `description`,
linkul „Detalii” spre pagina serviciului.

**Pagina serviciului** (o fișă tehnică):

| Zonă | Conținut | Stil |
|---|---|---|
| Capul | eyebrow mono: grupa („Arhitectură” / „Topografie”); h1 = `title`; lead = `description` | §3.5 |
| Problema | eticheta mono „Problema” + `problema` | coloanele 1–8, `text-body`, `fg` |
| Livrabile | eticheta mono „Ce primești” + `livrabile` (cel puțin unul) | listă-riglă: linie `rule` între rânduri, număr mono `accent` 01, 02…, text `fg` |
| Limite | eticheta mono „Limitele metodei” + `limite` | panou `surface-alt`, listă cu pătrate `accent`, text `fg-muted`; dacă lista e goală, zona lipsește |
| Rezumatul (coloanele 10–12, lipicios) | grupa, numărul de livrabile, butonul „Discută cu noi” | butonul duce la formular cu `?interes=oferta&serviciu=<grupa>` (`arhitectura` sau `topografie`; pe `/contact/` dacă e live, altfel pe formularul din Acasă) |

Pe mobil, rezumatul devine un bloc după capul paginii, cu butonul pe toată lățimea.

### 3.7 Acasă: `src/pages/index.astro`

În ordinea din machetă: hero (titlul „Dincolo de vizibil.”, lead, „Discută cu noi” și linkul „Descoperă serviciile”,
scena în coloanele 7–12 de la 960 px), Servicii (tabelul cu rigle, două rânduri), Despre (banda `surface-alt`,
rigla procesului, echipamentele din dotarea proprie), Tehnologie pentru oameni (educație și comunitate), Contact (§3.4). Secțiunea Proiecte
nu există la lansare.

- Hero-ul de la 960 px: `min-height: calc(100dvh - var(--nav-h))`, conținutul centrat vertical.
- Hero-ul sub 960 px (ADR-0029, `src/styles/hero.css`): macheta, eticheta, H1, textul de intrare și „Discută cu noi” încap în
  `100svh - var(--nav-h) - 1rem`, cu barele browserului vizibile; macheta primește spațiul rămas (minim 150 px, maxim 112% din
  ecran), iar al doilea paragraf stă vizual sub CTA (DOM-ul rămâne). Telefon pe orizontală: text și machetă alături (sub 720 px
  lățime, macheta sub text; la fel sub 800 px lățime cu cel mult 360 px înălțime și sub 960 px cu cel mult 330 px, cu H1
  1.5rem). Portret de cel mult 520 px înălțime: macheta sub CTA. Plaja susținută e în ADR-0029. Aceeași regulă („CTA în primul ecran, cu 12 px
  rezervă”) e valabilă pe toate paginile cu CTA în hero, cu jetoanele `--hero-gap/-pad/-h1` din `global.css`; fac excepție
  paginile legale și 404. Poarta: `pnpm test:screen`. Scena mai îngustă decât ecranul nu se taie lateral
  (decupajul e la marginea ecranului, grila de fundal pe toată lățimea). Orice text nou în hero se măsoară la 375×553 și 393×659.
- Linkurile din Acasă respectă rutele live: „Descoperă serviciile” duce la `/servicii/` dacă ruta e live, altfel la
  `#servicii`; „Discută cu noi” și „Discută cu noi despre activitățile educaționale” duc la formular cu interesul lor
  (§3.4).
- Reveal-urile (`data-reveal`, `data-reveal-stagger`, `data-reveal-item`) urmează `storyboard-B.json`.

## 4. Scena „Macheta”: planul tehnic

### 4.1 Straturile

Componentă nouă `src/components/MachetaScene.astro`, cu marcajul din machetă (`figure[data-scene="macheta"]`):

| Strat | Elemente | Transformare | Animat |
|---|---|---|---|
| Macheta | `.model`: raport 10:9, `container-type: inline-size`, `overflow: clip`, grila de 24 px ca `background-image` | — | nu |
| Foile 0–5 | `.sheet` (div cu un SVG: fața cu contur `accent`), `--k` în `style`; lift 1,5cqw (ADR-0030) | `translateY(−k × lift) rotateX(56°) rotateZ(−40°) rotateZ(--orb)`, fără perspectivă | `opacity`; `transform` la orbită |
| Muchiile | `.sheet-edge`, strat separat sub fiecare foaie | ca foaia, coborâtă cu 0,7cqw | odată cu foaia |
| Clădirea | SVG `.bld`; `.bplane` gol | `.bld`: niciuna; planul: `translateY(−5 × lift)` + rotații | `opacity` |
| Descrierea scenei | `figcaption.sr-only` (ADR-0021: fără etichete, legendă sau buton vizibile) | — | nu |

- Clădirea „Bucla” (ADR-0030) e un strat SVG `.bld` (`buildingSvg()`, aceeași funcție ca posterul `macheta.v3.svg`); `.bplane`
  rămâne gol și poartă doar `macheta-hold`, deci nu există corpuri HTML cu `preserve-3d`.
- Date: clădirea în `src/lib/macheta-geometry.js`, terenul în `src/lib/macheta-terrain.js` (doar la build), desenul în
  `src/lib/macheta-paint.js` (comun pentru SVG, poster și canvas).
- Stratul `.bld` e în coordonatele machetei, fără deplasare proprie pe mobil. Scena se scalează cu lățimea fără JS.
- Doar `transform` și `opacity`; nicio citire de layout în timpul demonstrației.

### 4.2 Pornirea și `will-change`

- Pornește o singură dată, când macheta e vizibilă 40% (`IntersectionObserver`, `threshold: 0.4`), după două
  `requestAnimationFrame` (ca starea de start să fie desenată înainte de animație).
- În timpul demonstrației scena are clasa `is-playing`; `will-change: opacity` stă doar pe `.is-playing .sheet`.
  La `animationend` pe planul clădirii (cu `event.target === building`, fețele au și ele `animationend`), clasa
  devine `is-done` și `will-change` dispare.
- Timpii (sursa unică: `src/lib/macheta-timeline.js`, ADR-0021): ciclul 1 = 9670 ms: naștere 0–4650 (scanarea terenului 60–1010,
  clădirea corp cu corp de la 950 ms), stare finală 3000, dizolvare de sus în jos 1920, pauză 100. Ciclurile 2+ = 8870 ms (naștere
  3850, fără teren). Foile pline din CSS de la 650 ms (pași 0, 74, 136, 186, 224, 250 ms, 500 ms fiecare); `macheta-hold`
  (4800 ms = END) e semnalul porții (`is-done`), apoi bucla continuă în JS, pe un singur canvas care desenează și clădirea live.
- Camera de dronă: θ = −40° + 4°/s · (lt − 6150)/1000 + 40° · clamp(scrollY/R, 0, 1), cu viteza plafonată la 90°/s
  (`CAMERA` din `macheta-timeline.js`; ADR-0021, ADR-0025); foile se rotesc prin CSS 3D (`--orb`). Ceasul buclei avansează doar cu scena în ecran și tabul vizibil. Fără buton „Reia”. La revenirea din
  back/forward cache (`pageshow` cu `persisted`) scena rămâne în starea finală.
- Bucla încalcă WCAG 2.2.2, excepție asumată de operator (ADR-0021, înlocuiește „o singură rulare, ≤ 5 s” din ADR-0014).

### 4.3 Poarta de mișcare și CSP

CSP-ul din `public/_headers` are `script-src 'self'` și `style-src 'self'`, deci scriptul din `<head>` al machetei
(care pune `motion-ok` înainte de prima desenare) nu poate fi inline.

- **Recomandat:** un fișier mic, extern și sincron, `public/js/macheta.js` (sub 2 KB), încărcat în `<head>` doar pe
  paginile cu scena: pune `motion-ok` pe `<html>` dacă `prefers-reduced-motion` nu e `reduce`, apoi, la
  `DOMContentLoaded`, leagă observatorul și butonul de reluare. Starea de start se aplică doar sub
  `.motion-ok [data-scene="macheta"]:not(.is-done)`, deci fără scriptul ăsta macheta e desenată direct în starea
  finală (nu rămâne niciodată plată).
- Fișierul din `public/` nu primește hash: numele are versiune (`macheta.v1.js`) sau `_headers` îi dă
  revalidare.
- **Respins:** poarta după încărcarea bundle-ului (ca `js-motion` din `motion-system.ts`): scena e în primul ecran,
  deci ar apărea întâi finală, apoi ar sări în starea de start.

### 4.4 Stări statice

| Situație | Ce vede vizitatorul |
|---|---|
| `prefers-reduced-motion: reduce` | starea finală, desenată direct; fără canvas, fără orbită, 0 rAF |
| Fără JS sau scriptul nu s-a încărcat | starea finală (lipsește `motion-ok`) |
| `@supports not (transform-style: preserve-3d)` sau `@supports not (width: 1cqw)` | imaginea statică a stării finale (`.model` ascuns, posterul afișat) |

Posterul: un SVG static (`public/img/macheta.v3.svg`), generat de `scripts/macheta-poster.mjs` din aceleași căi. Fără
perspectivă, rotațiile sunt o transformare afină: X = 500 + x·cos θ − y·sin θ, Y = 450 + cos φ·(x·sin θ + y·cos θ) − z·sin φ,
cu θ = −40°, φ = 56°; foaia k (0 jos, 5 sus) coboară cu (5 − k) × 15 unități, muchia ei cu încă 7.
Plafon: ≤ 16.384 B (`tests/macheta-poster.test.mjs`).

### 4.5 Verificarea pe iOS Safari (pe dispozitiv, nu doar în emulator)

1. iPhone cu iOS 17 sau 18 (Safari) și, dacă există, unul cu iOS 16: fețele clădirii se văd corect (fără fețe
   lipsă din `backface-visibility`, fără pâlpâiri la muchii), relieful nu se turtește din cauza `overflow: clip`.
2. Macheta se scalează corect (`cqw`, iOS ≥ 16); sub iOS 16 apare posterul.
3. Hero-ul cu `100dvh` nu sare când apare sau dispare bara Safari.
4. Web Inspector, Timelines: fără cadre > 50 ms în demonstrație; Layers: `will-change` dispare după `is-done`.
5. Low Power Mode: demonstrația se termină (eventual la 30 fps), starea finală e corectă.
6. Reduce Motion (Settings › Accessibility › Motion): starea finală direct, fără butonul de reluare.
7. Rotirea telefonului în timpul demonstrației: fără salt, fără overflow orizontal.
8. Scroll în timpul demonstrației (cu Lenis pe desktop, nativ pe iOS): fără sacadare.
9. Înapoi / înainte în istoric: scena rămâne finală.

### 4.6 Verificări automate pentru executor

- `astro.config.mjs`: `build.inlineStylesheets: 'never'`. Astro pune implicit în HTML (`<style>`) foile de stil mici,
  iar `style-src 'self'` le blochează; stilurile scenei sunt exact genul ăsta de fișier mic. Un test pe `dist/`
  (lângă `src/lib/dist-guard.js`) verifică: niciun `<style>`, niciun `<script>` fără `src` în afară de JSON-LD.
- Rulează pe build: `time-verify` pe scena „macheta” (sau echivalentul din Cinematic Web), `perf-budget`,
  `motion-a11y`, cu `storyboard-B.json` și `--url` spre previzualizarea locală.
- Lighthouse: auditul `non-composited-animations` fără intrări pe Acasă.

## 5. Bugetul de performanță (Lighthouse CI)

Pragurile de azi din `lighthouserc.json` rămân (SEO 1, accesibilitate ≥ 0,95, performanță ≥ 0,9, LCP ≤ 2500 ms,
CLS ≤ 0,1, TBT ≤ 200 ms). Se adaugă bugete pe resurse și avertismente mai strânse:

| Aserțiune | Nivel | Valoare | De ce |
|---|---|---|---|
| `largest-contentful-paint` | error / warn | ≤ 2500 / ≤ 2000 ms | elementul LCP e h1 (text), nu scena |
| `cumulative-layout-shift` | error / warn | ≤ 0,1 / ≤ 0,05 | fonturi cu metrici potrivite, dimensiuni declarate pentru imagini |
| `total-blocking-time` | error | ≤ 200 ms | INP nu se măsoară în laborator; TBT e aproximarea |
| `resource-summary:font:size` | error | ≤ 112640 (110 KB) | patru subseturi + două fișiere Plex Mono nemodificate (§1.3) |
| `resource-summary:font:count` | error | ≤ 6 | Plex Mono are Reserved Font Name: nu se subsetează, deci latin + latin-ext (§1.3) |
| `resource-summary:script:size` | error | ≤ 92160 (90 KB) | GSAP + ScrollTrigger + Lenis + codul propriu; Turnstile se încarcă doar la trimitere (`CaptureFormScript.astro`), deci nu intră în buget |
| `resource-summary:image:size` | warn | ≤ 307200 (300 KB) | fotografiile vin în M2 |
| `total-byte-weight` | error | ≤ 512000 (500 KB) | |
| `dom-size` | warn | ≤ 1200 noduri | scena are ≈ 40 de noduri |
| `non-composited-animations` | error | 0 | scena și reveal-urile doar pe `transform` / `opacity` |

URL-uri: `/index.html` (cu scena) și paginile legale, ca azi; plus `/servicii/index.html` și o pagină de serviciu,
din momentul în care rutele devin live. Același buget e în `storyboard-B.json` (`budgets`), pentru `perf-budget`.

Măsurat pe macheta B (servită local, fără CDN): LCP 52 ms desktop / 28 ms mobil, CLS 0, 252 KB în total (fonturile
nesubsetate), cel mai mare fișier 35 KB, FPS median 120 în demonstrație, fără cadre lungi.

## 6. Ordinea de lucru

Fiecare pas se termină cu testele existente verzi, `pre-commit` curat și o captură comparată cu macheta.

1. Tokenii și fonturile (§1): `global.css`, subsetul, fonturile de rezervă, `--nav-h` 65 / 77 px. `--color-*: initial`
   scoate și culorile vechi, deci toate fișierele care le folosesc (`bg-ink`, `text-sand`, `bg-charcoal`…) se
   migrează în același pas. Criteriu: testul de ancore trece; `git grep` după numele vechi nu mai găsește nimic;
   nicio culoare în afara `@theme`.
2. Butoanele și linkurile (§3.3).
3. Antetul (§3.1) și subsolul (§3.2). Criteriu: 0, 1, 2 și 6 elemente de meniu fără suprapuneri la 320–1280 px;
   panoul se închide cu Escape; Label in Name corect.
4. Formularul (§3.4): întâi stilul pe câmpurile existente, apoi câmpurile din ADR-0013, odată cu schimbarea serverului.
5. Acasă (§3.7) cu scena (§4). Criteriu: verificările de la §4.6 și lista iOS de la §4.5.
6. Șabloanele de text și de serviciu (§3.5, §3.6), pe măsură ce rutele devin live.
7. `lighthouserc.json` (§5).

## 7. Riscuri tehnice

- **iOS Safari și 3D-ul CSS:** fețele cu `backface-visibility`, `overflow: clip` (Safari ≥ 16) și `cqw` (Safari ≥ 16)
  sunt punctele fragile; posterul acoperă browserele vechi, dar nu și randările greșite pe browsere noi. Se
  verifică pe dispozitiv (§4.5) înainte de lansare.
- **Memoria straturilor** pe telefoane slabe (≈ 19 straturi, ≈ 10 MB, estimare): de măsurat; dacă depășește, foile
  se pot uni într-un singur SVG după demonstrație.
- **CSP și stilurile inline ale lui Astro** (§4.6): fără `inlineStylesheets: 'never'`, stilurile mici dispar în
  producție fără nicio eroare de build.
- **Scriptul sincron din `<head>`** adaugă o cerere pe calea critică (mică, același domeniu, cache); alternativa
  fără el arată scena finală, apoi o resetează.
- **Câmpurile din ADR-0013** (`interest` cu valori noi, `service` condiționat, `message`, `page`) schimbă contractul
  formular–server și ating date personale (mesajul poate conține orice): validare pe server, text simplu în email,
  preselecția din URL fără reflectarea parametrului. Șablonul și schimbarea serverului trebuie livrate împreună, altfel formularul
  trimite valori pe care serverul de azi le respinge.
- **Fonturile:** fără subset, Acasă încarcă zece fișiere de font (≈ 197 KB); bugetul de la §5 pică.
- **REVEAL de 600 ms** (650 ms până la ADR-0025) e în afara intervalelor din manual (§1.5); dacă review-ul final cere 300 ms, se schimbă
  jetonul `--t-enter` și oglinda lui `MOTION.enter` (testul de paritate le ține la fel).
