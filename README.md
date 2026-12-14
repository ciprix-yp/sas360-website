# sas360-website

Site-ul sas360.ro (arhitectură și topografie): Astro 7 static, Tailwind 4, TypeScript, mișcare cu GSAP și Lenis.
Formularul de contact trece prin Turnstile și Resend, fără bază de date. Regulile de lucru: `CLAUDE.md`; deciziile: `docs/DECISIONS.md`.

## Rulare

```sh
mise exec node@22.23.4 pnpm@12.4.1 -- pnpm install
mise exec node@22.23.4 pnpm@12.4.1 -- pnpm test
mise exec node@22.23.4 pnpm@12.4.1 -- pnpm astro check
PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA mise exec node@22.23.4 pnpm@12.4.1 -- pnpm build
```

Variabilele de mediu (doar numele) sunt în `.env.example`; valorile nu se comit. Dacă `CI` e setat local fără o platformă
cunoscută (Workers Builds, Pages, GitHub Actions), build-ul se oprește intenționat (fail-closed).

## Licență

Codul este sub licență MIT (`LICENSE`). Textele, fotografiile și sigla site-ului sunt © SAS 360 SRL, toate drepturile
rezervate, și nu intră sub licența MIT. Fonturile Barlow din `public/fonts` au licența lor (SIL OFL 1.1, `public/fonts/OFL.v1.txt`).
