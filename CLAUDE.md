# CLAUDE.md — Mina v1

> Ultima actualizare: 1 decembrie 2026
> Proiect activ: `/Users/daniellapadus/Desktop/mina-v1`
> Legacy/backup istoric (neatins): `fotolio`

---

## ⛔ REGULI CRITICE — NU ÎNCĂLCA NICIODATĂ

### Fișiere protejate — nu modifica fără aprobare explicită:
- `src/components/ClientGallery.jsx` — galeria clientului, FUNCȚIONAL, TESTAT
- `src/hooks/useUserSubscription.js` — FUNCȚIONAL, TESTAT
- `src/firebase.js` — FUNCȚIONAL, TESTAT
- `src/r2.js` — FUNCȚIONAL, TESTAT
- `src/components/LandingPage.jsx` + `.css` (+ `LandingPageLight.css`) — FUNCȚIONAL, TESTAT
- `src/components/PhotographerSite.jsx` + `.css` — FUNCȚIONAL, ascuns la lansare
- `src/components/Register.jsx` — FUNCȚIONAL, TESTAT
- `src/components/SiteEditor.jsx` — FUNCȚIONAL, ascuns la lansare
- `src/App.jsx` — NU atinge routing-ul sau rutele existente
- `src/main.jsx` — NU atinge

### Reguli de workflow:
1. **Creează branch nou din `origin/main`** înainte de orice modificare: `git checkout -b feature/nume-feature origin/main`
2. **Creează fișiere NOI** ori de câte ori e posibil, în loc să editezi existente
3. **Nu șterge și nu redenumi** funcții, componente, props sau variabile de state existente
4. **Nu schimba** import path-uri în fișiere pe care nu le-ai creat tu
5. **Rulează `npm run build` și `npm test`** după fiecare modificare
6. **Dacă build-ul sau testele pică**, repară înainte de orice altă modificare
7. **Întreabă userul** înainte să modifici orice fișier care nu e specificat explicit în task
8. **`main` = ce rulează live.** Orice schimbare de cod intră în `main` (prin PR) doar odată cu publicarea ei
9. **Fiecare deploy cere „publică/deploy” explicit de la Daniel** în chat
10. **Notează în `WORKLOG.md`** ce s-a publicat (commit + verificare)
11. **Ține la zi ghidul butonului „Ajutor”.** Când se schimbă ceva vizibil pentru fotografi sau clienți (meniuri, prețuri, funcții noi, pași), actualizează `MINA_KNOWLEDGE` din `functions/src/services/mina-assistant.service.js` și publică funcția: `npx firebase-tools deploy --only functions:askMinaAssistant --project mina-v1-aea51`. Asistentul (OpenAI) știe doar ce scrie în ghid; nu vede codul.

---

## 🧠 CE ESTE MINA

Mina este o platformă SaaS pentru fotografii de eveniment: galerii online pentru clienți, livrare profesională a fotografiilor și abonamente.

**Problema rezolvată:** Fotografii livrau poze prin WeTransfer sau Google Drive — fără branding, fără control, fără estetică. Mina oferă galerii elegante, cu parolă, selecții de favorite și descărcare.

**Target:** fotografi de eveniment din România, apoi global. Din 1 decembrie 2026 Mina e disponibilă și în engleză, cu prețuri în EUR. Ținta: 1000 de abonați plătitori.

**Firma:** LAPADUS S.R.L. (CUI 41893743), datele apar în Termeni, Confidențialitate și footer.

**Live:** `https://cloudbymina.com` (și `https://mina-v1-aea51.web.app`)

---

## 🛠 STACK TEHNIC

### Frontend
- React `^19.2` + Vite `^7.3`
- React Router DOM `^7.18`
- Firebase Web SDK `^12.17` (Auth, Firestore, Functions, Analytics)
- `lucide-react`, `react-masonry-css`, `yet-another-react-lightbox`
- `browser-image-compression` (medium 2048px / q0.90, thumbnail 800px / q0.92 — aceleași setări în Dashboard, GallerySettingsModal și AdminGalleryForm)
- `fflate` — arhive ZIP la descărcare în galeria clientului

### Backend / Serverless
- Firebase Functions (Node 22), `firebase-admin ^13`, `firebase-functions ^7`
- `stripe ^18.5` (API version fixată `2024-06-20`)
- `resend` — emailuri tranzacționale
- `@aws-sdk/client-s3` — acces direct la Backblaze B2 (ștergere, reconciliere)

### Storage / Media
- Cloudflare Worker (`worker/r2-worker.js`, `wrangler.toml`) + Backblaze B2
- Worker live: `mina-v1-r2-worker.lapadusdaniel.workers.dev`
- Firestore pentru date business

### Billing
- Stripe Checkout (prețuri trimise inline, catalog în `src/modules/billing/pricing.config.js` și `functions/src/services/plan-catalog.service.js`, ținute sincron de un test)
- SmartBill — factură emisă la prima plată și la fiecare reînnoire (`invoice.paid`), seria MINA, marcată încasată „Card online”, trimisă automat în SPV după 24 h (RON în română, EUR în engleză); LAPADUS nu e plătitoare de TVA

### Analiză și marketing
- Google Analytics 4: proprietatea `mina-v1-aea51` (`G-08G8W36T7M`), pornește doar după consimțământ (banner cookies)
- Google Search Console: `https://cloudbymina.com/` confirmat prin `public/google2f23b49a9a18126a.html` (NU șterge fișierul); `sitemap.xml` trimis
- Google Ads: cont separat „Mina” (962-027-3984), activ, legat de GA4; campania e în `docs/google-ads-mina/` (încărcare în masă: `mina-cautare-ro-fara-negative.csv`; negativele se adaugă din interfață, `mina-cuvinte-negative.txt`). Contul „Body Art Gym” e al proiectului MadaFit, NU al Mina

### QA / Tooling
- ESLint 9, teste node native (`npm test`, 158 de teste la 8 dec 2026)
- Scripturi: `qa:public`, `qa:auth`, `qa:worker`, `qa:guards`, `qa:contact`, `smoke`, `preflight`, `check:env`

### Deploy (manual, NU există deploy automat din GitHub)
- Hosting: `npm run build` apoi `npx firebase-tools deploy --only hosting --project mina-v1-aea51`
- Functions / rules: `--only functions` / `--only firestore:rules`
- Worker: `npm run deploy:worker`
- După deploy: verifică live, apoi unește PR-ul în `main`

---

## 📁 STRUCTURA PROIECTULUI

```
mina-v1/
├── src/                         # Aplicația React (ce rulează live)
│   ├── core/bootstrap/          # Inițializare runtime + service container + validare env
│   ├── i18n/                    # Română/engleză: dictionaries/ro.js, en.js, locale.js
│   ├── modules/                 # Logică pe domenii
│   │   ├── auth/ galleries/ media/ billing/ sites/ admin/
│   │   └── galleries/zip-download.js, download-queue.js
│   ├── components/
│   │   ├── Dashboard.jsx        # Dashboard fotograf: Galerii / Brand / Cont
│   │   ├── ClientGallery.jsx    # ⛔ Galeria clientului
│   │   ├── LandingPage.jsx      # ⛔ Landing (temă light)
│   │   ├── SubscriptionSection.jsx, AdminGalleryTable.jsx, GalleryDetailView.jsx …
│   │   └── AnalyticsConsent.jsx # Banner cookies + GA4
│   ├── pages/                   # Termeni, Confidențialitate, Refund (+ legal-en.jsx)
│   ├── services/analytics.js
│   └── r2.js                    # Client frontend → Worker
├── functions/                   # Firebase Functions (index.js + src/services/)
├── worker/                      # Gateway media securizat
├── tests/                       # *.test.mjs (node --test)
├── public/                      # robots.txt, sitemap.xml, og-image.jpg, verificare Google
├── docs/                        # WORKLOG.md, google-ads-mina/, rapoarte
├── apps/ packages/ infra/       # [INCERT] scaffold din feb 2026, nefolosit de app-ul live
├── firestore.rules
└── firebase.json
```

---

## 🎨 DESIGN LANGUAGE

- **Stil:** temă light, caldă, minimală („lumina de dimineață”)
- **Fonturi:** `Cormorant Garamond` (titluri, logo MINA) + `Jost` (text, butoane)
- **Culori:**
  - Fundal alb cald: `#fcfbf9` (secundar `#f7f5f1`)
  - Text / închis: `#2b2a28`
  - Muted: `#7d776f`
  - Accent auriu: `#a8895a`
- **Butoane:** outline, colțuri mici
- **Aspect fine art (din 8 dec 2026):** poze cu colțuri drepte și spații mari, auriul doar ca accent (buton principal, element activ, favorite), etichete cu majuscule mici și litere rare. Stilurile sunt în `ClientGalleryFineArt.css` și `DashboardFineArt.css`, peste cele vechi
- **Teme:** o singură temă activă, `minimal` (`data-theme` pe `<html>`, `src/hooks/useTheme.js`, `src/styles/themes.css`). Temele vechi Luxos/Îndrăzneț/Cald nu mai sunt folosite.

---

## 🌍 LIMBĂ ȘI MONEDĂ

- Vizitatori din România / Moldova sau cu browser în română → **română + RON**; restul → **engleză + EUR**
- Detectare pe fiecare pagină (`src/i18n/locale.js`, țara vine din Worker `GET /geo`), alegerea RO/EN e ținută minte
- Emailurile pleacă în limba contului (`users/{uid}.language`)
- Rămân doar în română, intenționat: panoul admin, checklist-ul de lansare, editorul de site ascuns
- Textele noi se adaugă în ambele dicționare (`tt('cheie')`)

---

## 💰 PLANURI (din ianuarie 2027)

| Plan | Stocare | Lunar | Anual |
|------|---------|-------|-------|
| Free | 15 GB, 3 galerii active | 0 | 0 |
| Start (intern: `Esential`) | 100 GB, cam 5 nunți | 29 lei / €7 | 290 lei / €69 |
| Pro, recomandat | 500 GB, cam 25 de nunți | 59 lei / €15 | 590 lei / €149 |
| Studio | 1,5 TB, cam 75 de nunți | 99 lei / €25 | 990 lei / €249 |

- Regula: niciun plan nu iese pe pierdere, nici plin și plătit anual (test în `pricing-config.test.mjs`). De aceea nu mai există „Nelimitat”
- La schimbare (28 dec 2026) nu exista niciun abonament plătit, doar 2 planuri date manual
- Galerii pe planurile plătite: 1, 3, 12 luni, o dată aleasă sau fără expirare (implicit). Free: 1 sau 3 luni
- Când se oprește abonamentul, verificarea de noapte pune 3 luni pe galeriile fără dată (sau cu dată mai îndepărtată); la reluare revine alegerea dinainte (`planExpirySetFor`, `expiryBeforePlanEnd`)
- Coșul: 30 de zile. Când spațiul e plin, se opresc doar încărcările noi
- Stocarea fizică: Backblaze B2, cont cu card și Daily Storage Cap „No Cap” (din 7 dec 2026; înainte limita gratuită de 10 GB a oprit toate încărcările)

------|---------|-------|-------|
| Free | 15 GB, 3 galerii active | 0 | 0 |
| Start | 300 GB, galerii nelimitate | 19 lei / €5 | 190 lei / €49 |
| Nelimitat (intern: `Studio`) | nelimitată* | 45 lei / €12 | 440 lei / €99 |

- Oferta Fondator s-a închis pe 30.09.2026; abonații existenți își păstrează condițiile
- *Nelimitat: utilizare corectă orientativ 1,5 TB încărcați pe an (Termeni 4.4). La ≥ 1,5 TB stocați, verificarea zilnică trimite email pe hello@cloudbymina.com; nu se blochează nimic. Plasa tehnică din Worker: 5 TB. Add-on-ul de 500 GB nu mai e oferit
- Stocarea fizică: Backblaze B2, cont cu card și Daily Storage Cap „No Cap” (din 7 dec 2026; înainte limita gratuită de 10 GB a oprit toate încărcările)
- Galeriile se păstrează implicit 3 luni (max 12), coșul 30 de zile

---

## ✅ CE E FUNCȚIONAL

**Cont:** înregistrare, login, logout (inclusiv din meniul de pe telefon), verificare email cu branding, ștergere cont, route guard.

**Galerii:** creare, editare, foldere (redenumire, reordonare), coș + recuperare, expirare și ciclu de viață, galerii cu parolă (token HMAC 24h, rate limit pe IP și global), share token, cover cu punct focal.

**Media:** upload cu progres și anulare, derivate `originals/`, `medium/`, `thumbnails/`, ștergere individuală și în masă, cotă de stocare impusă în Worker, reconciliere zilnică a stocării cu B2.

**Galeria clientului:** acces prin slug, lightbox, liste multiple de favorite, selecție finalizată / redeschisă, recenzii, descărcare individuală și **ZIP** (favorite sau toată galeria; o singură arhivă făcută de Worker, `POST /zip-link` → `GET /zip/…`, `worker/zip-stream.js`, cere Cloudflare Workers Paid; dacă serverul nu răspunde, ZIP-ul îl face pagina, împărțit peste 1,5 GB, sau 256 MB pe telefon), share.

**Previzualizare link galerie:** `/g/**` trece prin funcția `galleryLinkPreview` (rewrite în `firebase.json`), care pune în `index.html` titlul, brandul și coperta (`/g/{slug}/coperta.jpg`); galeriile cu parolă arată imaginea generală. La deploy: întâi funcția, apoi hosting.

**Securitate:** scrierile publice (selecții, recenzii, contact) trec prin Functions cu validare, honeypot și rate limiting; rate limiting în Worker (`429 + Retry-After`).

**Emailuri (Resend):** bun venit, verificare email, link galerie către client, notificări selecții, mesaj formular de contact.

**Billing:** Stripe Checkout, webhook cu idempotency, SmartBill (și la reînnoiri), istoric facturi + PDF, anulare la final de perioadă, detalii facturare B2C/B2B.

**Legal:** Termeni, Confidențialitate (inclusiv persoană împuternicită, art. 28 GDPR), Refund, link ANPC SAL, în română și engleză.

**Landing:** temă light, prețuri, formular de contact funcțional (`submitContactMessage`), preview social (`og-image.jpg`).

**Dashboard:** trei secțiuni — Galerii, Brand, Cont (Plan, Facturare, Detalii cont, Securitate). În lista de galerii: vizualizări și fotografii descărcate de clienți, numărate din 7 dec 2026 prin `recordGalleryActivity` (fără vizitele fotografului).

---

## ❌ CE E INCOMPLET SAU ÎN PROGRES

| Item | Status | Note |
|------|--------|------|
| Recenzii în dashboard + invitație la final de galerie | 🔄 În lucru | branch `feature/gallery-reviews-share`, worktree `mina-v1-reviews` (nu se șterge) |
| Cheia veche `fotolio-pinned-galleries` | ✅ Publicată | 7 dec 2026, eliminată din `AdminGalleryTable.jsx` |
| Google Ads Mina | 🟢 Pornită | campania „Mina - Cautare RO” pornită pe 2 dec 2026 (20 lei/zi, max 3 lei/clic, RO+MD, 79 cuvinte, 42 negative); de urmărit termenii de căutare; conversia „Înscriere” = evenimentul cheie GA4 `sign_up` (importat 2 dec 2026; se numără doar vizitatorii care acceptă cookies) |
| Google Ads Mina EN | ⏸ Pe pauză | campania „Mina - Search EN” creată 4 dec 2026 (SUA, UK, CA, AU, IE, NZ; 33 cuvinte, 32 negative; 20 lei/zi, max 12 lei/clic); pornește doar cu OK-ul lui Daniel; detalii în `docs/google-ads-mina/README.md` |
| Search Console, proprietate Domeniu | ⏸ În așteptare | TXT adăugat la Hostinger pe 1 dec; de confirmat după propagarea DNS |
| Imagine produs pe landing | ✅ Publicată | 8 dec 2026: refăcută în stilul fin, ca pagină HTML (`docs/landing-showcase/`, `node docs/landing-showcase/render.mjs` → `public/landing/`, RO și EN); pozele din imaginea din august |
| Texte legale în engleză | ⚠️ De verificat | de citit de cineva calificat |
| TVA / OSS | ⚠️ La contabil | sub pragul de 10.000 € B2C UE vânzarea în EUR e OK |
| `billing.getCurrentPlan()` | ❌ Neimplementat | aruncă eroare, dar nu e apelat nicăieri |
| Onboarding fotograf nou | ✅ Publicat | 8 dec 2026: „Primii pași” (7 pași, bun venit fără galerii, pastilă cu progres; `FirstSteps.jsx`, `useFirstSteps.js`, `users/{uid}.onboarding`) |
| Site de prezentare fotograf | ⏸ Ascuns | `SiteEditor` / `PhotographerSite` ascunse la lansare; linkurile vechi duc la Brand |
| Domeniu custom per fotograf | ❌ Lipsă | feature PRO planificat |
| Legacy `setariFotografi` | ⚠️ Activ | încă în `auth.service.js`, `site.service.js`, `firestore.rules` |
| `fotolio_nume_client` | ℹ️ Intenționat | cheia sub care browserul clientului ține numele lui (`ClientGallery.jsx`); redenumirea ar cere clienților să-l reintroducă |

---

## 🔴 RISCURI TEHNICE

1. **Stripe API version fixată** la `2024-06-20` — monitorizează drift-ul față de cont.
2. **`syncSelectionAggregates`** — scan pe toți clienții galeriei la fiecare salvare; poate deveni costisitor la galerii mari. `[INCERT]`
3. **GA4 numără doar vizitatorii care acceptă cookies** — cifrele sunt mai mici decât traficul real.
4. **Fișierul de verificare Google** din `public/` trebuie păstrat, altfel Search Console pierde confirmarea.
5. **Crearea de utilizatori de test în Firebase-ul de producție** e blocată de sistemul de permisiuni fără OK explicit; verificările UI care cer login trebuie făcute de Daniel sau cu acordul lui.

---

## 🔄 FLOW-URI PRINCIPALE

### Galerie (fotograf → client):
```
Fotograf creează galerie
→ uploadează poze → Worker → B2 (originals + medium + thumbnails)
→ trimite linkul (copy / WhatsApp / Messenger / email prin Resend)
→ clientul deschide /g/{slug} (parolă opțională)
→ navighează, alege favorite, finalizează selecția, lasă recenzie
→ descarcă poze individual sau ZIP
→ fotograful vede selecțiile în dashboard
```

### Billing:
```
User alege planul → acceptă termenii → createCheckoutSession
→ Stripe Checkout (RON sau EUR)
→ webhook onStripeWebhook: semnătură + UID + idempotency lock
→ SmartBill emite factura → users/{uid}/invoices/{invoiceId}
→ la fiecare reînnoire: invoice.paid → aceeași factură SmartBill
→ UI Cont → Plan / Facturare citește abonamentul și facturile
```

### Routing:
- `/` → landing
- `/login`, `/register`, `/verify-email`
- `/dashboard`, `/settings` → protected
- `/admin` → protected, role check
- `/termeni`, `/confidentialitate`, `/refund`
- `/g/:slug`, `/gallery/:id` → galeria clientului
- `/card/:uid` → card fotograf
- `/:slug` → SlugRouter → site sau galerie

---

## 🗺 FIRESTORE SCHEMA (principal)

```
users/{uid}                     storageUsedBytes, role, billingDetails, language
users/{uid}/invoices/{id}       facturi SmartBill
subscriptions/{uid}             plan curent (+ override admin)
galerii/{galerieId}             nume, slug, userId, dataEveniment, dataExpirare,
                                statusActiv, coverUrl, poze, passwordProtected …
gallerySelections/{galleryId}/clients/{clientId}   selecții client
stripeWebhookEvents/{eventId}   idempotency lock
publicWriteRateLimits/{id}      rate limiting intern (fără acces din client)
profiles/{uid}                  temă
```

### Storage Backblaze B2:
```
galerii/{galleryId}/originals/{file}
galerii/{galleryId}/medium/{file}
galerii/{galleryId}/thumbnails/{file}
```

---

## ⚙️ VARIABILE DE ENVIRONMENT

Validare strictă la pornire (`npm run check:env`) — dacă lipsesc variabile apare ecran de eroare. Lista completă în `appBootstrap.js` / `.env.example`:
- Firebase config, inclusiv `VITE_FIREBASE_MEASUREMENT_ID` (GA4)
- `VITE_R2_WORKER_URL`
- Stripe price IDs (Fondator / Standard, pentru abonații existenți)
- Secrete Functions: Stripe, SmartBill, `RESEND_API_KEY`, B2, `GALLERY_VERIFY_SECRET`, `STORAGE_SYNC_SECRET`

---

## 📝 NOTE IMPORTANTE

- **Proiect activ: Mina** — `fotolio` este doar backup istoric și nu se atinge
- **MadaFit / MFT** (madafit.team) este alt proiect al lui Daniel — nu îl amesteca cu Mina
- **Worklog** — `WORKLOG.md` cu commit + rezultat verificare pentru fiecare publicare
- **Branch-uri:** curățate pe 1 dec 2026; munca veche nefinalizată e în tag-urile `archive/*` pe GitHub; copii locale în `~/Desktop/mina-v1-curatenie-backup-2026-12-01/`
- Orice referință vizibilă la „Fotolio” în cod sau UI se înlocuiește cu „Mina”
