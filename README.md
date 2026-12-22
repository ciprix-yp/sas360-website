# sas360-website

Site-ul sas360.ro (arhitectură și topografie): Astro 7 static, Tailwind 4, TypeScript, mișcare cu GSAP și Lenis.
Formularul de contact trece prin Turnstile și Resend, fără bază de date. Regulile de lucru: `CLAUDE.md`; deciziile: `docs/DECISIONS.md`.

## Rulare

```sh
mise exec node@22.23.4 pnpm@12.29.0 -- pnpm install
mise exec node@22.23.4 pnpm@12.29.0 -- pnpm test
mise exec node@22.23.4 pnpm@12.29.0 -- pnpm astro check
PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA mise exec node@22.23.4 pnpm@12.29.0 -- pnpm build
```

Variabilele de mediu (doar numele) sunt în `.env.example`; valorile nu se comit. Dacă `CI` e setat local fără o platformă
cunoscută (Workers Builds, Pages, GitHub Actions), build-ul se oprește intenționat (fail-closed).

## Poarta de sincronizare a mișcării (locală)

```
pnpm build && pnpm test:motion
```

`scripts/motion-sync.mjs` servește `dist/` pe `127.0.0.1` (port liber ales automat) și deschide Chrome fără interfață
(din `CHROME_PATH`; implicit calea standard pe macOS și `google-chrome` pe Linux; `puppeteer-core` nu descarcă niciun browser).
Pe `/`, `/servicii/`, `/servicii/arhitectura/`, `/servicii/topografie/` și `/tehnologii/`, la 390×844 și 1440×900 (DPR 1), derulează cu
~500 px/s și iese cu cod ≠ 0 dacă nu se respectă:

- niciun text din ecran nu devine vizibil (opacitate ≥ 0,5) cu mai mult de 33 ms (două cadre) înaintea H2-ului secțiunii lui;
- elementele vizibile simultan pornesc la cel mult 300 ms unul de altul;
- golul „în ecran, dar invizibil” e cel mult 300 ms;
- cu `prefers-reduced-motion` nu rămâne nimic ascuns;
- 0 erori JS.

Rulează doar local (durează câteva minute); intră în CI după lansare. Decizia: ADR-0025.

## Licență

Codul este sub licență MIT (`LICENSE`). Textele, fotografiile și sigla site-ului sunt © SAS 360 SRL, toate drepturile
rezervate, și nu intră sub licența MIT. Fonturile Barlow din `public/fonts` au licența lor (SIL OFL 1.1, `public/fonts/OFL.v1.txt`).
