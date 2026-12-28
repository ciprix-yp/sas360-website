# Imaginea de distribuire și pictograma (SEO-04)

`og.html` (șablonul) și `og-image.mjs` (scriptul) sunt doar referință: nimic din build nu le rulează. `puppeteer-core` e
dependență tranzitivă, nu directă, de aceea scriptul stă aici, nu în `scripts/`.

Regenerare, după `pnpm install`: `mise exec node@22.23.4 -- node docs/design/og/og-image.mjs`
(Chrome local; altă cale cu `CHROME_PATH`). Scrie `public/img/og/sas360-og.v4.png`, `public/img/brand/sas360-logo-512.v1.png`
(sigla pătrată din JSON-LD), `public/favicon-96x96.png`, `public/apple-touch-icon.png` și `public/favicon.ico` (din
`public/favicon.svg`). La o imagine nouă schimbi versiunea din nume (`v4`) și constanta din `src/layouts/BaseLayout.astro`
(plus `tests/og-build.mjs`). `sas360-og.v3.png` rămâne servit: previzualizările deja distribuite îl cer. Cache: `public/_headers` interzice `immutable`, iar `/img/*` (deci și `/img/og/`) are `max-age=3600`. Versiunea din nume
asigură că un link nou primește imaginea nouă, dar nu invalidează imediat copiile ținute de terți (rețele sociale, Google).

Conținutul imaginii: sigla orizontală din `src/assets/brand/sas360-logo-orizontal.v1.svg` (logo „Master Candidate v1.1”,
primit de la operator pe 18.12.2026), `footer.slogan` din `src/i18n/ro.json` și macheta. Pictograma e simbolul siglei,
alb pe pătrat grafit, în `favicon.svg` (scris de mână, cu aceleași căi ca `sas360-simbol.v1.svg`; `tests/brand-svg.test.mjs`
verifică căile, cercul și scalarea). Scriptul generează doar PNG-urile și `.ico` din el.
