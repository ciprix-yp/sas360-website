# Harta datelor — Site SAS 360

> Contractul datelor. Se predă odată cu proiectul: oricine preia site-ul trebuie să înțeleagă din acest fișier
> ce date personale atinge, unde ajung și cât rămân. Actualizat: 2026-12-14 (plan).

## Pe scurt

Site-ul **nu are bază de date** la lansare (ADR-0003). Singurele date personale vin din formularul de contact
și trec prin Worker spre email; nu se stochează pe site. Cookie-urile de măsurare (GA4) apar doar după acord.

**Motor:** niciunul. **Migrări:** nu există. **Medii:** local, preview, producție (în `CLAUDE.md` §12).

## Fluxul cererii de contact

```mermaid
flowchart LR
    V[Vizitator] -->|"nume, email, telefon opțional,<br/>serviciu, mesaj, UTM"| W[Worker /api/contact]
    W -->|"token"| T[Turnstile]
    W -->|"notificare"| R[Resend]
    W -.->|"confirmare, în fundal"| R
    R -->|SMTP| Z[(Inboxul firmei, Zoho)]
    R -->|SMTP| VI[(Inboxul vizitatorului)]
```

## Câmpurile formularului

| Câmp | Obligatoriu | Validare | Unde ajunge |
|---|---|---|---|
| nume | da | text, fără caractere de control | notificare |
| email | da | format valid, normalizat | notificare; destinatarul confirmării |
| telefon | nu | format RO/internațional, normalizat E.164 (ca la ai17hub) | doar notificare |
| serviciu | da | listă fixă: arhitectură, topografie, altceva | notificare |
| mesaj | da | lungime maximă, fără HTML | notificare |
| UTM (sursă, mediu, campanie) | nu | listă albă de caractere | notificare |
| câmp-capcană | — | trebuie gol | nicăieri |
| token Turnstile | da | verificat la Cloudflare | nicăieri după verificare |

Câmpurile exacte se îngheață în M0, împreună cu testele de contract dintre formular și server.

## Unde rămân datele

| Loc | Ce date | Cât rămân | Cine decide |
|---|---|---|---|
| Worker (memorie) | toată cererea | doar pe durata cererii | — |
| Workers Logs | metadate tehnice (cod de răspuns, durată), fără nume, email sau mesaj | retenția planului Cloudflare | echipa |
| Resend | emailurile trimise și jurnalul de livrare | retenția planului Resend (de verificat în M0) | SAS 360 SRL, ca operator |
| Inboxul firmei (Zoho) | notificările | politica firmei | SAS 360 SRL |
| GA4 | evenimente de navigare și `generate_lead`, doar cu acord | setarea de retenție din GA4 (propunere: 14 luni) | SAS 360 SRL |
| Cloudflare Web Analytics | statistici agregate, fără cookie-uri | retenția Cloudflare | — |

## Cookie-uri și stocare în browser

| Nume (orientativ) | Al cui | Scop | Categorie | Acord |
|---|---|---|---|---|
| cookie-ul bannerului | site | ține minte alegerea | strict necesar | nu |
| `_ga`, `_ga_<id>` | Google | statistici GA4 | statistică | da |
| Turnstile | Cloudflare | verificare anti-bot | strict necesar | nu (de confirmat dacă scrie ceva în browser) |
| starea butonului de pauză | site | nimic persistent (ca la ai17hub) | — | — |
| token-ul editorului (M4) | GitHub, în `localStorage`, doar la editori | sesiunea editorului | strict necesar | nu |

Tabelul final din politica de cookies se generează din configurația bannerului, ca să nu difere de realitate.

## Retenție și temei legal

| Date | Temei (GDPR art. 6) | Retenție | Ștergere |
|---|---|---|---|
| cererea de contact | (1)(b) demersuri înainte de un contract, la cererea persoanei | după politica firmei (de stabilit în politica de confidențialitate) | din inboxul Zoho, de firmă |
| IP-ul (Turnstile, limită de rată) | (1)(f) interes legitim: protecția formularului | tranzitoriu, nestocat de noi | — |
| statistici GA4 | (1)(a) consimțământ | setarea din GA4 | retragerea acordului oprește colectarea |

## Acces

| Rol | Ce vede | Prin |
|---|---|---|
| Echipa SAS 360 | cererile | inboxul Zoho |
| Deep Logic (administrator) | logurile tehnice, statistici | Cloudflare, GA4 (rol de administrator) |
| Agenții (Claude Code) | doar codul și conținutul | repo; niciun acces la inbox sau la cereri |

## Backup și restaurare

Nu există date de salvat pe site. Codul și conținutul: GitHub + clona locală. Cererile: în inboxul firmei,
cu backup-ul furnizorului de email. **Restaurare:** redeploy din `main` (testat o dată înainte de go-live).

## Dacă se adaugă D1 (ADR-0003, varianta B)

Fiecare tabel cu date personale primește aici: coloanele, retenția (ștergere programată), temeiul și
migrarea de întoarcere — înainte de primul `CREATE TABLE`, nu după.
