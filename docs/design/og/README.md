# Imaginea de distribuire și pictograma (SEO-04)

`og.html` (șablonul) și `og-image.mjs` (scriptul) sunt doar referință: nimic din build nu le rulează. `puppeteer-core` e
dependență tranzitivă, nu directă, de aceea scriptul stă aici, nu în `scripts/`.

Regenerare, după `pnpm install`: `mise exec node@22.23.4 -- node docs/design/og/og-image.mjs`
(Chrome local; altă cale cu `CHROME_PATH`). Scrie `public/img/og/sas360-og.v1.png`, `public/favicon-96x96.png`,
`public/apple-touch-icon.png` și `public/favicon.ico` (din `public/favicon.svg`). La o imagine nouă schimbi versiunea din
nume (`v2`) și constanta din `src/layouts/BaseLayout.astro`, fiindcă fișierul e cache-uit imutabil.

Textul de pe imagine: „SAS 360” și `footer.slogan` din `src/i18n/ro.json`. Pictograma e provizorie și neutră (nu e logo):
„360” în Space Grotesk 700, transformat în căi în `favicon.svg`, pe pătrat grafit.
