### 2026-11-30 — Prețuri în stil wfolio + ciclu de viață galerii (branch `feature/wfolio-parity`, nepublicat)

- Catalog public nou: Free 15 GB, Start 300 GB (19 lei/lună, 190 lei/an), Nelimitat (45 lei/lună, 440 lei/an, utilizare corectă ~1,5 TB/an)
- Prețurile sunt definite în cod (`pricing.config.js` + `functions/src/services/plan-catalog.service.js`) și trimise la Stripe inline (`price_data`); nu mai trebuie create prețuri în Stripe
- Planurile noi se mapează pe planurile interne existente (Start → Esential, Nelimitat → Studio); abonamentele vechi rămân valabile, Esențial primește 300 GB
- Galerii: expirare implicită 3 luni, maximum 1 an de azi, fără „durată nelimitată”; restaurarea din coș dă o perioadă nouă de 3 luni dacă cea veche s-a încheiat
- Job de noapte: plafonează expirările (galeriile vechi fără expirare primesc 1 an), trimite email cu 7 zile înainte, mută galeriile expirate în coș (30 de zile, apoi ștergere)
- Limita per fișier crescută de la 25 MB la 200 MB
- Termeni: secțiunile 4.2, 4.4 (utilizare corectă) și 4.5 (perioada de păstrare)
- Rezultate: teste 82/82 PASS, build PASS, lint 0 erori

### 2026-08-06 — Preț Fondator + prețuri Standard Stripe

- Recalculat costurile pe infrastructura reală Backblaze B2; păstrate cotele Free 15 GB, Esențial 100 GB, Plus 500 GB, Pro 1 TB și Studio 2 TB
- Stabilite prețurile Standard: 39/390, 69/690, 99/990 și 149/1.490 lei; prețurile existente devin Preț Fondator până la 30 septembrie 2026
- Create și verificate în Stripe live toate cele 8 Price ID-uri Standard; prețurile Fondator existente au rămas intacte
- Oferta Fondator rămâne la reînnoire cât timp abonamentul este activ fără întrerupere; schimbarea planului prin portal păstrează catalogul Fondator
- Create două configurații Stripe Customer Portal, Fondator și Standard, cu schimbare de plan și perioadă de facturare
- Checkout-ul a fost mutat pe selecție server-side după `planId` și dată, reutilizează Stripe Customer-ul existent și refuză un al doilea abonament principal activ
- Centralizat catalogul public de prețuri pentru landing și dashboard; adăugate textele ofertei și condițiile legale
- Corectate emailurile de plată pentru Esențial/Plus/Pro/Studio și cotele 100/500/1.000/2.000 GB
- Corectat Admin Financiar: cost Backblaze B2 în loc de Cloudflare R2 și MRR lunarizat din suma/perioada Stripe

### 2026-08-05 — Migrare parole + audit 3 (deploy finalizat)

- Corectat `scripts/migrate-gallery-passwords.js` pentru proiect ESM (`import firebase-admin` în loc de `require`)
- Rulat migrarea în proiectul live `mina-v1-aea51`:
  - 10 galerii găsite
  - 0 migrate, 10 fără hash legacy, 0 erori
  - niciun `settings.privacy.passwordHash` nu mai există în documentele publice verificate
- Audit local:
  - aliniat Worker-ul la planurile curente `Free / Esential / Plus / Pro / Studio`
  - aliniat cotele server-side la `15 / 100 / 500 / 1000 / 2000 GB` (+500 GB add-on Studio)
  - eliminate fallback-urile server-side la metadata stale din `users/{uid}.plan`
  - actualizate testele B2, QA public/auth și verificările env pentru configurația curentă
  - corectată ordinea hook-urilor React din `AdminPanel`
- Rezultate:
  - teste locale: 26/26 PASS
  - build: PASS
  - lint: 0 erori (8 avertismente exhaustive-deps)
  - QA public live: PASS desktop + mobil
  - QA auth live: PASS desktop + mobil; conturile temporare au fost șterse
- Billing/Blaze activat și deploy live finalizat:
  - `updateStorageUsed` autentifică apelul cu tokenul Firebase verificat al utilizatorului, fără a reutiliza cheia Backblaze ca secret intern
  - adăugată funcția `verifyGalleryShareAccess`, care validează server-side tokenurile galeriilor protejate fără a expune hashul prin Firestore
  - Worker Cloudflare publicat cu planurile și cotele curente
  - buildul frontend curent publicat pe Firebase Hosting
  - perechea de credențiale Backblaze din Firebase verificată direct: răspuns 200
- Audit live final:
  - `qa:worker`: PASS pentru upload owner, quota sync, blocare non-owner, share token public și delete/cleanup
  - `preflight:live`: PASS (17/17 env, 26/26 teste, build)
  - `qa:public`: PASS desktop + mobil
  - `qa:auth`: PASS desktop + mobil; utilizatorul temporar a fost șters
  - lint: 0 erori, 8 avertismente non-blocante `exhaustive-deps`

### 2026-04-15 — Verificare string-uri plan în billing

- Verificat `src/modules/billing/billing.service.js` pentru consistența dintre valorile returnate de `normalizePlanName()` și `priceIdToPlan()` versus cheile din `PLAN_PRIORITY`
- Rezultat: nu există mismatch-uri de string (casing, diacritice sau typo); toate valorile returnate sunt exact `Free`, `Esential`, `Plus`, `Pro`, `Studio`
- Nu a fost necesară nicio modificare de logică sau cod în `billing.service.js`

### 2026-04-15 — Consistență citire abonament: Settings folosește aceeași sursă ca Dashboard

- Investigat contul afectat în Firestore:
  - `users/{uid}` conținea încă `plan: "free"` și `subscriptionStatus: "canceled"` (stale)
  - `adminOverrides/{uid}` avea `plan: "Starter"`
  - `customers/{uid}/subscriptions/*` conținea abonament activ
- `src/modules/billing/billing.service.js`:
  - extras helper comun de rezolvare a planului afișat
  - `getBillingOverview()` folosește acum aceeași ordine ca `watchUserPlan()`: `adminOverrides` → subscriptions active → `Free`
  - eliminat fallback-ul la `users/{uid}.plan` pentru limita de storage din billing overview, deoarece producea valoare stale diferită de Dashboard
- Rezultat: pagina de abonament, pagina Settings și bara de storage din Dashboard citesc aceeași sursă de adevăr pentru plan și limită

### 2026-04-01 — Security pass 3: password regression closed, quota server-side, Firestore rules tightened

- **FIX 1 — Închidere finală regresie `passwordHash` public** (`functions/index.js`, `src/modules/galleries/galleries.service.js`)
  - `sendGalleryLink` deduce protecția prin parolă exclusiv din `gallerySecrets/{galleryId}`, nu din flag-uri publice
  - `saveGalleryPasswordHash()` șterge explicit `settings.privacy.passwordHash` din documentul public `galerii/{galleryId}` la setare/clear
  - `galleries.service.js` sanitizează orice payload create/update și elimină orice `settings.privacy.passwordHash` legacy înainte de scriere
  - Pentru update-uri parțiale fără `settings`, `galleries.service.js` șterge explicit câmpul legacy din documentul public
- **FIX 2 — Quota storage actualizată doar Worker → Function** (`functions/index.js`, `worker/r2-worker.js`)
  - `updateStorageUsed` nu mai acceptă autentificare client Firebase; acceptă doar apel intern cu header `X-Worker-Secret`
  - Worker-ul trimite `uid + deltaBytes` după `PUT`, `POST /confirm-upload` și `DELETE`
  - Verificarea secretului se face constant-time în Function, iar update-ul folosește în continuare Admin SDK + contor server-side
  - Reconfirmat că nu au rămas scrieri client-side către `users/{uid}.storageUsedBytes`
- **FIX 3 — Firestore metadata public-read doar pentru galerii explicit publice** (`firestore.rules`)
  - `isGalleryPublic()` cere acum explicit `publicShareRequired == false`
  - `galerii/{galleryId}`, `folders` și `photos` nu mai sunt public-readable implicit doar pentru că galeria este activă
  - `gallerySecrets/{galleryId}` a devenit owner-only în rules
- Deploy complet executat cu succes:
  - `npm run build`
  - `firebase deploy --only firestore:rules --project mina-v1-aea51`
  - `firebase deploy --only functions --project mina-v1-aea51 --force`
  - `npx wrangler deploy worker/r2-worker.js --name mina-v1-r2-worker`
  - `FIREBASE_PROJECT_ID="mina-v1-aea51" npm run deploy:hosting`

### 2026-03-31 — Security pass 2: eliminare regresie parolă, storage server-side, rules aliniate la expirare

- **FIX 1 — Eliminare regresie `passwordHash` public** (`src/utils/gallerySettings.js`, `src/modules/galleries/galleries.service.js`, `src/components/GallerySettingsModal.jsx`, `functions/index.js`, `src/components/GalleryDetailView.jsx`)
  - Eliminat generarea și persistarea `settings.privacy.passwordHash` din payload-urile publice de galerie
  - `normalizeGallerySettings()` șterge explicit orice `passwordHash` legacy din settings înainte de resalvare
  - Adăugat callable `saveGalleryPassword(galleryId, password)` în Firebase Functions: verifică owner-ul și scrie hash-ul exclusiv în `gallerySecrets/{galleryId}` via Admin SDK; parola goală șterge secretul existent
  - `GallerySettingsModal.jsx` salvează parola doar prin callable după create/edit; documentul public `galerii/{id}` păstrează doar `passwordProtected: true/false`
  - `sendGalleryLink` și `GalleryDetailView.jsx` nu mai depind de `settings.privacy.passwordHash` din documentul public
- **FIX 2 — `storageUsedBytes` actualizat exclusiv server-side** (`worker/r2-worker.js`, `functions/index.js`, `src/components/Dashboard.jsx`, `src/components/AdminGalleryForm.jsx`)
  - Adăugat endpoint `updateStorageUsed` în Firebase Functions (HTTP, Admin SDK): validează tokenul Firebase, verifică owner-ul galeriei și actualizează `users/{uid}.storageUsedBytes` în tranzacție
  - Worker-ul apelează `updateStorageUsed` după upload validat (`PUT` și `POST /confirm-upload`) și după ștergere (`DELETE` pe fișier sau prefix galerie), folosind bytes reali din B2
  - `POST /confirm-upload` verifică acum și cota înainte de confirmarea finală; dacă depășește limita, obiectul este șters imediat
  - Eliminate toate scrierile client-side către `storageUsedBytes` din `Dashboard.jsx`, `AdminGalleryForm.jsx` și `galleries.service.js`
  - `Dashboard.jsx` și `AdminGalleryForm.jsx` scriu în metadata foto `size` = total bytes (original + medium + thumb), astfel încât UI-ul și backfill-ul de `storageBytes` rămân coerente
- **FIX 3 — Firestore rules aliniate la expirare** (`firestore.rules`, `src/utils/gallerySettings.js`, `src/modules/galleries/galleries.service.js`, `src/components/AdminGalleryForm.jsx`)
  - Adăugat câmpul `dataExpirareTs` (timestamp) la create/edit pentru galerii, păstrând `dataExpirare` string pentru compatibilitate UI
  - `firestore.rules`: `isGalleryPublic()` cere acum și `dataExpirareTs == null || dataExpirareTs > request.time`
  - Worker-ul citește `dataExpirareTs` cu fallback la `dataExpirare`, astfel încât regulile Firestore și Worker-ul folosesc aceeași semnificație pentru expirare
- Deploy complet executat cu succes:
  - `npm run build`
  - `firebase deploy --only firestore:rules --project mina-v1-aea51`
  - `firebase deploy --only functions --project mina-v1-aea51 --force`
  - `npx wrangler deploy worker/r2-worker.js --name mina-v1-r2-worker --compatibility-date 2024-01-01`
  - `FIREBASE_PROJECT_ID="mina-v1-aea51" npm run deploy:hosting`

### 2026-03-31 — Security fixes critice: parolă server-side, validare upload, Firestore rules, worker fail-closed

- **FIX 1 — Parolă galerie server-side** (`functions/index.js`, `ClientGallery.jsx`, `firestore.rules`)
  - Adăugat secret `GALLERY_VERIFY_SECRET` în Firebase Secret Manager (64-char hex aleatoriu)
  - Adăugat callable `verifyGalleryPassword(galleryId, password)`: citește hash-ul din `gallerySecrets/{galleryId}` (colecție privată), verifică SHA-256 + `timingSafeEqual` server-side, returnează token HMAC-SHA256 valid 24h
  - Adăugat callable `checkGalleryUnlockToken(galleryId, token)`: verifică semnătura HMAC + expirare, stateless, fără citire Firestore
  - `ClientGallery.jsx`: înlocuit comparația hash client-side cu apeluri callable; sessionStorage stochează tokenul semnat nu hash-ul parolei
  - `firestore.rules`: adăugat colecție `gallerySecrets/{galleryId}` — `allow write: if false` (doar Firebase Admin SDK poate scrie); read restricționat la owner/admin
  - Scris `scripts/migrate-gallery-passwords.js`: migrare one-time `galerii/{id}.settings.privacy.passwordHash` → `gallerySecrets/{id}.passwordHash` + ștergere câmp din documentul public
  - Anterior: hash-ul SHA-256 necodat era în documentul public Firestore, verificat în browser — vulnerabil la brute-force offline
- **FIX 2 — Presigned URL: legare Content-Type + endpoint /confirm-upload** (`worker/r2-worker.js`, `Dashboard.jsx`)
  - `createPresignedPutUrls`: adăugat `content-type` în `X-Amz-SignedHeaders` și canonical headers — URL-ul presigned este acum legat de un Content-Type specific; B2 respinge PUT-uri cu alt Content-Type
  - Adăugat `b2HeadObject()`: HEAD request semnat SigV4 pentru a inspecta obiectul după upload
  - Adăugat endpoint `POST /confirm-upload` în Worker: autentificare + ownership check, HEAD pe B2, dacă dimensiunea depășește `MAX_UPLOAD_BYTES` sau Content-Type nepermis → șterge obiectul imediat + răspunde 413/415
  - `Dashboard.jsx`: după fiecare PUT presigned, apelează `/confirm-upload`; erorile de confirmare anulează upload-ul
  - Anterior: URL-ul presigned putea fi reutilizat cu orice Content-Type; nu exista validare post-upload pentru dimensiune/tip
- **FIX 3 — Firestore rules: blochează câmpuri operaționale** (`firestore.rules`)
  - Adăugat în regula de update pentru `users/{userId}` (owner path): `affectedKeys().hasAny(['storageUsedBytes', 'addonActive'])` → deny
  - Clienții nu mai pot modifica direct `storageUsedBytes` sau `addonActive`; doar Firebase Admin SDK (prin funcții server-side) poate scrie aceste câmpuri
  - Anterior: un client autentificat putea crește artificial `storageUsedBytes` la 0 sau modifica `addonActive`
- **FIX 4 — Worker fail-closed** (`worker/r2-worker.js`)
  - `getGalleryPublicAccessConfig`: eliminat fallback fail-open pentru env vars lipsă (acum aruncă eroare → 403)
  - Eliminat `.catch(() => null)` pe `fetchGalleryDoc` — erorile Firestore propagă în loc să fie înghițite
  - Dacă doc Firestore lipsește (404) → `{ notFound: true }` → 403
  - Adăugat verificare `statusActiv === false` → 403
  - Adăugat verificare `dataExpirare` < now → 403
  - `assertPublicGalleryAccess`: try/catch cu logging explicit; orice eroare → 403 cu mesaj clar (nu serveste fișiere)
  - Anterior: dacă Firestore era inaccesibil sau env vars lipseau, galeria era tratată ca publică și fișierele erau servite
- Deployed: `firestore:rules`, `functions`, `worker/r2-worker.js`, `hosting`
- Secret nou setat: `GALLERY_VERIFY_SECRET` în Firebase Secret Manager

### 2026-03-30 — Redesign premium UI site fotograf + editor two-panel

- Redesign complet `PhotographerSite.jsx` și `PhotographerSite.css` cu identitate vizuală premium:
  - Nav: sticky 60px, fundal alb, brand name în Cormorant Garamond 300 italic, tab-uri cu indicator `border-bottom: 1.5px solid #1a1a1f` (fără fundal), `font-size: 13px`, `letter-spacing: 0.05em`
  - Acasă: hero full viewport centrat, overlay `rgba(0,0,0,0.25)`, scroll indicator animat (keyframes scrollPulse), fără butoane CTA
  - Portofoliu: pills centrate, masonry 3 coloane `gap: 4px`, lightbox la click
  - Prețuri: max-width 900px, pachet "featured" cu `border: 1.5px solid #1a1a1f` și badge "Recomandat"
  - Despre: portret pătrat (`aspect-ratio: 1/1`), strip orizontal de fotografii (5-6 poze, height 200px) din prima poză per categorie
  - Contact: centrat max-width 560px, inputuri borderless cu `border-bottom: 1px solid #d0d0d5; border-radius: 0`
  - Sistem de culori `#1a1a1f` consistent
- Redesign complet `SiteEditor.jsx` cu layout two-panel:
  - Panel stânga: 340px sticky (`top: 104px`), tabs editor + preview upload
  - Panel dreapta: `flex: 1`, live preview cu `<PhotographerSite previewData={...} />` actualizat în timp real
  - `showFullPreview` toggle pentru preview full-screen pe mobil
  - Câmp `featured: boolean` per pachet de prețuri cu checkbox "Marcat ca Recomandat"
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID="mina-v1-aea51" npm run deploy:hosting`

### 2026-03-30 — Redesign site fotograf cu tabs + editor portofoliu/prețuri

- Redesign complet `PhotographerSite.jsx`: navigare cu tabs sticky (Acasă, Portofoliu, Prețuri, Despre, Contact) în loc de scroll lung
  - Tab Acasă: hero full-screen cu cover photo + titlu + tagline + CTA
  - Tab Portofoliu: butoane filter categorii + grid masonry (react-masonry-css) + lightbox (yet-another-react-lightbox)
  - Tab Prețuri: secțiuni pe tip eveniment cu carduri de prețuri (nume, preț, descriere, incluziuni)
  - Tab Despre: fotografie profil + bio + statistici + social links (Instagram, Facebook, Website)
  - Tab Contact: formular salvat în Firestore + canale de contact
  - Backward compat: citește câmpurile noi (`tagline`, `bio`, `portfolio`, `pricing`, `coverPhotoPath`, `profilePhotoPath`, `socialLinks`) cu fallback la câmpurile vechi
- Redesign complet `SiteEditor.jsx`: editor cu tabs (Acasă, Portofoliu, Prețuri, Despre)
  - Upload cover photo la `branding/{uid}/cover.{ext}` via Worker
  - Upload profile photo la `branding/{uid}/profile-photo.{ext}` via Worker
  - CRUD categorii portofoliu + upload multiple fotografii la `branding/{uid}/portfolio/{catId}/{ts}-{file}` via Worker, preview instantaneu
  - CRUD tipuri eveniment + CRUD pachete de prețuri cu incluziuni
  - Sync câmpuri legacy la salvare pentru backward compat
- Actualizat `PhotographerSite.css` cu stiluri pentru tabs, masonry, carduri prețuri, tab Despre, tab Contact
- Structură date în `photographerSites/{uid}`: câmpuri noi `portfolio`, `pricing`, `coverPhotoPath`, `profilePhotoPath`, `tagline`, `bio`, `socialLinks`
- Rulate cu succes `npm run build` și `firebase deploy --only hosting`

### 2026-03-28 — Meniu contextual galerie păstrat în viewport pe mobil

- Adăugat override mobil în `src/components/Dashboard.css` pentru dropdown-ul `⋯` din rândurile de galerie, cu `right: 0` și `left: auto`
- Meniul contextual se deschide acum spre stânga butonului pe ecrane `max-width: 768px`, evitând overflow-ul în afara marginii din dreapta
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Layout mobil reparat pentru facturare în Settings

- Ajustat containerul din `src/pages/Settings.css` pentru mobil la `max-width: 100%`, `overflow-x: hidden` și `padding: 16px`, plus lățimi explicite de `100%` pentru stack-ul de facturare și cardurile aferente
- Consolidat formularul din `src/components/BillingSettings.css` astfel încât grid-ul, switch-ul de tip client, inputurile și butonul de salvare să respecte `width: 100%` și `box-sizing: border-box` pe mobil
- Forțat cardul de istoric facturare să rămână în viewport prin constrângeri `width/max-width/min-width` în `src/components/BillingHistory.css`, păstrând scroll-ul intern doar pentru tabel
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Conținut secțiune abonamente centrat

- Centrat containerul principal din `src/components/SubscriptionSection.css` prin `margin: 0 auto`, `display: flex`, `align-items: center` și `text-align: center`, astfel încât header-ul și toggle-ul Lunar/Anual să rămână pe axa centrală
- Centrat cardurile de plan și conținutul lor: titluri, pricing, listă de beneficii și add-on-ul Studio folosesc acum aliniere centrală în loc de layout orientat spre stânga
- Păstrat pe mobil layout-ul cu carduri pe toată lățimea disponibilă, dar cu conținutul fiecărui card centrat vizual
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Buton „Adaugă galerie” mai mic și aliniat stânga pe mobil

- Ajustat override-ul mobil din `src/components/Dashboard.css` pentru `.dashboard-add-galerie-btn`, fără a modifica stilul desktop
- Pe `max-width: 768px`, butonul nu mai ocupă toată lățimea: `width: auto`, `align-self: flex-start`, `padding: 8px 16px`, `font-size: 13px`
- Păstrat layout-ul mobil existent din `dashboard-section-header`, dar CTA-ul rămâne acum compact și aliniat la stânga
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Bară progres storage inline și subtilă în Dashboard

- Mutată bara de progres pentru storage din `src/components/Dashboard.jsx` în același rând cu textul de sumar, după segmentul `GB / total`
- Redusă bara în `src/components/Dashboard.css` la `height: 2px`, `max-width: 120px`, `border-radius: 2px`, fundal `#e8e8ed` și fill `#1a1a1f`
- Ajustat `.dashboard-stats-line` pentru layout inline, cu scroll orizontal dacă spațiul este insuficient, astfel încât tot sumarul rămâne pe un singur rând
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Linie statistici cu progres storage în Dashboard

- Actualizată linia de sumar din `src/components/Dashboard.jsx` să afișeze doar numărul de galerii active și storage-ul folosit din total
- Eliminat complet din sumar afișajul pentru vizualizări și descărcări
- Adăugată sub text o bară de progres subțire în `src/components/Dashboard.css` (`3px`, `#e8e8ed`, fill `#1a1a1f`) cu lățime proporțională la `used / total`
- Ajustat containerul `.dashboard-stats-line` la `padding: 8px 24px 12px`
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Statistici ca linie text compactă în Dashboard

- Reintrodus în `src/components/Dashboard.jsx` calculul agregatelor folosite anterior de cardurile de overview și randat ca o singură linie text de sumar deasupra filtrelor din galerii
- Linia afișează numărul de galerii active, storage-ul folosit vs limită, vizualizările lunii și descărcările lunii, păstrând aceeași logică de derivare din `galerii`
- Adăugat stilul `.dashboard-stats-line` în `src/components/Dashboard.css` cu `DM Sans`, `12px`, `#a0a0a7`, `padding: 8px 24px`
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Eliminare carduri statistici din Dashboard

- Eliminată complet secțiunea celor 4 carduri de overview din `src/components/Dashboard.jsx`: `Galerii active`, `Storage folosit`, `Vizualizări luna aceasta`, `Descărcări luna aceasta`
- Scoase calculele derivate folosite exclusiv pentru acea secțiune (`galeriiActive`, `usedGB`, `storagePercent`, `vizualizariLuna`, `descarcariLuna`, `totalPhotos`)
- Eliminat tot CSS-ul asociat claselor `dash-overview*` din `src/components/Dashboard.css`, inclusiv override-urile responsive dedicate
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Compactare carduri statistici în Dashboard

- Ajustat cardurile de overview din `src/components/Dashboard.css` pentru un format mai compact atât pe desktop, cât și pe mobil
- Reduse dimensiunile principale: `padding: 12px 16px`, `border-radius: 10px`, label `10px` cu `letter-spacing: 0.08em`, valoare `24px`, subtitlu `11px`
- Pe mobil (`max-width: 768px`) cardurile folosesc `padding: 10px 12px`, iar valorile numerice coboară la `20px`
- Eliminat override-ul care cobora cardurile la o singură coloană sub `480px`, astfel încât layout-ul mobil rămâne 2x2
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Compactare meniu hamburger mobil în Dashboard

- Ajustat meniul hamburger mobil din `src/components/Dashboard.jsx` + `src/components/Dashboard.css` ca panel compact, aliniat la dreapta, în loc de dropdown full-width
- Adăugat overlay semi-transparent sub header (`rgba(0,0,0,0.3)`) care acoperă ecranul sub bara sticky și închide meniul la tap
- Dropdown-ul mobil are acum fundal alb, `max-width: 220px`, item-uri cu `padding: 12px 20px`, `font-size: 14px` și separatoare `border-bottom: 1px solid rgba(0,0,0,0.05)`
- Păstrat flow-ul existent de închidere la selectarea unui item și la interacțiune în afara meniului
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-27 — Dashboard mobile nav mutat sus cu meniu hamburger

- Înlocuit navigația mobilă fixă din partea de jos din `src/components/Dashboard.jsx` + `src/components/Dashboard.css` cu un header sticky de `52px`, fundal alb și border-bottom `rgba(0, 0, 0, 0.06)`
- Adăugat logo-ul `MINA` în stânga, cu `Cormorant Garamond` weight `300`, și buton hamburger `☰` în dreapta
- Implementat meniu slide-down pe mobil pentru tab-urile `Galerii`, `Card`, `Coș de gunoi`, `Site-ul meu`, `Abonament`, `Setări`, cu închidere la selecția unui item sau la tap în afara meniului
- Păstrată navigația desktop existentă în sidebar, folosind aceeași logică de schimbare tab/rută pentru ambele variante
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-22 — Migrare storage R2 → Backblaze B2

- Rescris `worker/r2-worker.js` — înlocuite toate operațiile native R2 (`env.R2_BUCKET.get/put/delete/list`) cu AWS S3 SDK pointing la Backblaze B2
- Adăugate funcții: `createB2S3Client`, `b2Get`, `b2Put`, `b2Delete`, `b2List`, `b2ListAllKeys`
- Scos binding R2 din `worker/wrangler.toml`
- Adăugate variabile în Cloudflare Worker Dashboard: `B2_ENDPOINT`, `B2_BUCKET_NAME`, `B2_KEY_ID`, `B2_APPLICATION_KEY`
- Creat bucket B2: `mina-photos` pe `s3.us-east-005.backblazeb2.com`
- Fix: eliminat conținut non-JavaScript de la finalul fișierului `r2-worker.js`
- Fix: îmbunătățit error handling în `b2List` — eroare prinsă în try/catch, nu mai aruncă 500
- `b28ce7d` — fix: remove non-JS trailing content from r2-worker.js
- `c226532` — fix: remove R2 binding from wrangler.toml — migrated to B2
- Status: deploy reușit ✅ — LIST operație în investigație (returnează array gol cu eroare în loc de 500)

### 2026-03-23 — Debug delete foto din dashboard

- Ajustat `assertWritablePathAccess` în `worker/r2-worker.js` ca să returneze `403` cu mesajul `Gallery not found or access denied` când galeria lipsește din Firestore
- Eliminată tolerarea silențioasă a `404` în `src/r2.js` pentru `deletePoza` — toate variantele (`original`, `medium`, `thumb`) trebuie să șteargă cu succes sau să arunce eroare
- Păstrat flow-ul din dashboard: storage delete mai întâi, update Firestore după succesul delete-ului

### 2026-03-23 — Delete galerie prin Worker prefix DELETE

- Verificat read-only flow-ul actual: `Dashboard.jsx` și `src/r2.js` erau deja pe Worker pentru bulk delete, dar `functions/deleteGalleryAssets` încă ștergea direct prin helper-ul intern
- Mutat `deleteGalleryAssets` din `functions/index.js` să șteargă fișierele din B2 prin endpoint-ul Worker `DELETE ?prefix=galerii/{galleryId}/`, apoi să șteargă documentul galeriei și să decrementeze storage-ul în Firestore
- Păstrat comportamentul de ownership check în Function, astfel încât Worker-ul primește același Bearer token validat deja în request

### 2026-03-23 — deleteGalleryAssets direct pe Backblaze B2

- `functions/index.js` nu mai folosește endpoint-ul Worker pentru bulk delete de galerie
- Adăugate secrete Firebase Functions dedicate pentru B2: `B2_ENDPOINT`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET_NAME`
- `deleteGalleryAssets` șterge acum direct din bucket-ul `mina-photos` prin AWS S3 SDK configurat pe endpoint-ul `s3.us-east-005.backblazeb2.com`
- Deploy-ul pentru această modificare se face doar cu `firebase deploy --only functions`, conform cerinței taskului

### 2026-03-24 — Force redeploy deleteGalleryAssets cu secrete B2

- Verificat că fixul de cod pentru `deleteGalleryAssets` este în commitul `fafa248`, unde `functions/index.js` folosește `B2_ENDPOINT`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET_NAME`
- Rulate din nou `npx firebase-tools deploy --only functions --project mina-v1-aea51 --force` și `npx firebase-tools functions:log --only deleteGalleryAssets --project mina-v1-aea51`
- Rezultat: deploy-ul Functions a trecut, dar `deleteGalleryAssets` a fost marcat `Skipped (No changes detected)`; output-ul `functions:log` afișează în continuare doar un audit log vechi din `2026-03-23` cu referințe `R2_*`, nu un log nou de runtime

### 2026-03-24 — Merge în `main` pentru deleteGalleryAssets pe B2

- Mersat în `main` branch-ul `codex/fix/delete-gallery-assets-b2`
- Verificat în `functions/index.js` că `deleteGalleryAssets` referă `B2_ENDPOINT`, `B2_KEY_ID`, `B2_APPLICATION_KEY`, `B2_BUCKET_NAME`
- Rulat `npx firebase-tools deploy --only functions --project mina-v1-aea51 --force` din `main`; Firebase a raportat `deleteGalleryAssets(us-central1) Skipped (No changes detected)`
- Rulat `npx firebase-tools functions:log --only deleteGalleryAssets --project mina-v1-aea51`; output-ul disponibil rămâne un audit log vechi din `2026-03-23` care arată încă secretele `R2_*`

### 2026-03-24 — deleteGalleryAssets pe HTTP direct + SigV4

- Rescris `deleteB2Prefix` din `functions/index.js` ca listare + delete direct pe B2 prin `fetch` + AWS SigV4, fără AWS SDK în fișier
- Copiați helper-ele `signRequest`, `hmacSha256`, `hmacSha256Hex`, `sha256Hex` din Worker în Functions
- Eliminat importul `@aws-sdk/client-s3` din `functions/index.js`, deoarece nu mai era necesar pentru `deleteGalleryAssets`
- Rulate `node --check functions/index.js`, `npm run build` și `npx firebase-tools deploy --only functions --project mina-v1-aea51 --force`
- Deploy reușit pe revizia `deletegalleryassets-00012-buj`
- Test controlat: upload prin Worker `200 OK`, apel `deleteGalleryAssets` `500`, documentul galeriei a rămas în Firestore (`200` la GET după apel)
- Runtime logs pentru noua revizie confirmă că eroarea s-a mutat în `deleteB2Prefix` la listare: `B2 list failed: 403 SignatureDoesNotMatch / Signature validation failed`

### 2026-03-24 — Încercare path-style URLs pentru B2 în deleteGalleryAssets

- Modificate URL-urile SigV4 din `functions/index.js` de la virtual-hosted style la path-style:
  `https://${endpoint}/${bucket}/...` și `host: ${endpoint}`
- Rulate din nou `node --check functions/index.js`, `npm run build` și `npx firebase-tools deploy --only functions --project mina-v1-aea51 --force`
- Deploy reușit pe revizia `deletegalleryassets-00013-zin`
- Test controlat refăcut: upload prin Worker `200 OK`, apel `deleteGalleryAssets` încă `500`, documentul galeriei rămâne în Firestore
- Logurile pentru revizia `00013` arată aceeași eroare în `deleteB2Prefix` la listare:
  `B2 list failed: 403 SignatureDoesNotMatch / Signature validation failed`

### 2026-03-24 — Trecere pe B2 Native API pentru deleteGalleryAssets

- Înlocuit complet `deleteB2Prefix` din `functions/index.js` cu flow-ul B2 Native API:
  `b2_authorize_account` → `b2_list_buckets` → `b2_list_file_names` → `b2_delete_file_version`
- Eliminat din `functions/index.js` tot codul SigV4 (`signRequest`, `hmacSha256`, `hmacSha256Hex`, `sha256Hex`) și secretul nefolosit `B2_ENDPOINT` din `deleteGalleryAssets`
- Rulate `node --check functions/index.js`, `npm run build` și `npx firebase-tools deploy --only functions --project mina-v1-aea51 --force`
- Deploy reușit pe revizia `deletegalleryassets-00014-ped`
- Test controlat: upload prin Worker `200 OK`, apel `deleteGalleryAssets` încă `500`, documentul galeriei rămâne în Firestore
- Runtime logs pentru revizia `00014` arată că noua variantă pică la autorizarea B2 Native API:
  `B2 auth failed: 401 {"code":"bad_auth_token","message":"","status":401}`

### 2026-03-24 — Corectare secrete B2 pentru deleteGalleryAssets

- Actualizate Firebase Functions Secrets:
  `B2_APPLICATION_KEY` = versiunea `2`,
  `B2_KEY_ID` = versiunea `3`
- Redeploy complet de Functions cu `npx firebase-tools deploy --only functions --project mina-v1-aea51 --force`
- `deleteGalleryAssets(us-central1)` a fost actualizată cu succes și funcția live folosește noile versiuni de secrete
- Test controlat refăcut pe galerie temporară:
  upload prin Worker `200 OK`,
  apel `deleteGalleryAssets` `200 {"ok":true,"galleryId":"...","deleted":1}`,
  verificare B2 după apel: `0` fișiere rămase sub prefix
- Rezultat: ștergerea galeriei din B2 funcționează acum corect; eroarea `bad_auth_token` a fost eliminată

### 2026-03-25 — Documentație arhitectură

- Creat `ARCHITECTURE.md` în rădăcina proiectului ca referință de arhitectură pentru începutul sesiunilor viitoare
- Documentate rutele principale, storage-ul B2, Worker-ul, Functions, secretele și planurile Stripe live

### 2026-03-25 — Email notificări selecții + trimitere link galerie

- Adăugat trigger Firestore `onSelectionSaved` pentru `gallerySelections/{galleryId}/clients/{clientId}` care trimite email către fotograf prin Resend când clientul salvează favorite
- Adăugată funcția callable `sendGalleryLink` care validează ownership-ul galeriei și trimite clientului link-ul galeriei pe email
- Extins `functions/src/services/email.service.js` cu template-uri HTML în română pentru notificarea selecțiilor și trimiterea link-ului galeriei
- Adăugat în `GalleryDetailView.jsx` butonul `Trimite galeria` și modalul cu nume, email și parolă pentru galeriile protejate
- Actualizat `ARCHITECTURE.md` pentru noile funcții și pentru statusul emailurilor tranzacționale

### 2026-03-25 — Merge și redeploy hosting din repo-ul principal

- Verificat rularea din `/Users/daniellapadus/Desktop/mina-v1`, existența fișierului `.env` și prezența `VITE_FIREBASE_API_KEY`
- Eliberat branch-ul `main` din worktree-ul auxiliar și făcut stash pentru modificările locale nelegate din repo-ul principal
- Mersat `codex/feature/email-notifications-b2` în `main` prin fast-forward
- Rulat `npm run build` cu succes în repo-ul principal
- Rulat `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting` cu succes
- Hosting live după redeploy: `https://mina-v1-aea51.web.app`

### 2026-03-25 — Share options în modalul „Trimite galeria”

- Extins `src/components/GalleryDetailView.jsx` cu 3 acțiuni rapide în modal: `Copy link`, `WhatsApp`, `Messenger`
- `Copy link` copiază URL-ul public al galeriei în clipboard și afișează confirmarea `Copiat!` timp de 2 secunde
- `WhatsApp` deschide mesaj precompletat în română cu linkul galeriei; pentru galeriile protejate include și parola introdusă în formular
- `Messenger` folosește fallback-ul `facebook.com/sharer/sharer.php` pentru distribuirea rapidă a linkului
- Păstrat formularul existent de email sub un separator `sau trimite prin email`
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Restilizare butoane share în modalul galeriei

- Refăcut layout-ul pentru cele 3 butoane de share din `src/components/GalleryDetailView.jsx` într-un row egal, cu icon sus și label jos
- Aplicat stil flat: fundal `#f4f5f8`, fără border, radius `12px`, padding `16px`, hover `#e8e8ed`
- Mărit icon-urile la `24px` și ajustat label-urile pe stilul dashboard (`DM Sans`, `12px`, `#6e6e73`)
- Înlocuit separatorul simplu cu un divider centrat, discret, pentru textul `sau trimite prin email`
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Redesign modal „Trimite galeria” pe tabs

- Reorganizat `src/components/GalleryDetailView.jsx` pe 2 tab-uri: `Link & Social` și `Email`
- În tab-ul `Link & Social`: URL readonly al galeriei cu buton `Copiază`, plus butoanele `WhatsApp` și `Messenger`
- În tab-ul `Email`: câmpurile `Nume client`, `Email client` și buton full-width `Trimite email`
- Păstrată logica existentă pentru copy link, WhatsApp, Messenger și trimitere email; la galeriile protejate, parola se completează în tab-ul `Email` și este reutilizată pentru email / WhatsApp
- Eliminat stilul inline anterior pentru share buttons și înlocuit cu clase dedicate în modal
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Compactare modal share galerie

- Îngustat modalul `Trimite galeria` la `max-width: 480px` printr-o clasă locală în `src/components/GalleryDetailView.jsx`
- Reduse padding-urile și spacing-ul din modal: tabs, URL row, butoane social, input-uri și butonul `Trimite email`
- Păstrat layout-ul pe tabs și logica existentă, dar cu o prezentare mai compactă și mai apropiată de dashboard
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Fix rename folder fără duplicare

- Investigat flow-ul de rename din `src/components/Dashboard.jsx` și confirmat că duplicarea nu venea din `updateFolder`, ci din branch-ul special pentru `DEFAULT_FOLDER_ID`, care crea un folder nou prin `createFolder(...)`
- Înlocuit rename-ul pentru folderul implicit cu update in-place pe documentul galeriei, prin câmpul `defaultFolderName`, fără crearea unui document nou în subcolecția `folders`
- Actualizat `src/components/GalleryDetailView.jsx` să afișeze și să redenumească folderul implicit folosind `galerie.defaultFolderName`, cu fallback la `Galeria mea`
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Drag & drop reorder pentru foldere

- Investigat read-only render-ul folderelor din `src/components/GalleryDetailView.jsx` și confirmat că ordinea era deja modelată în Firestore prin câmpul `order`, iar `getFolders()` citea cu `orderBy('order', 'asc')`
- Adăugat `reorderFolders()` în `src/modules/galleries/folders.service.js`, cu persistare batch a noii ordini pe documentele din `galerii/{galleryId}/folders`
- Adăugat `handleReorderFolders()` în `src/components/Dashboard.jsx`, cu update optimist local și fallback prin reîncărcarea galeriei dacă persistarea eșuează
- Implementat HTML5 drag & drop în `src/components/GalleryDetailView.jsx` pentru folderele explicite, cu feedback vizual: folderul drag-uit devine semi-transparent, iar ținta de drop este evidențiată
- Confirmat că `src/components/ClientGallery.jsx` respecta deja ordinea din Firestore, deci nu a fost necesară modificarea fișierului protejat
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Fix insert before/after la drag & drop pentru foldere

- Investigat bug-ul din `src/components/GalleryDetailView.jsx` și confirmat că drop-ul repoziționa folderul doar la indexul țintei, fără diferențiere între insert înainte sau după
- Actualizat `handleFolderDragOver()` să calculeze poziția cursorului față de jumătatea elementului și să derive `before` / `after` folosind `getBoundingClientRect()` și `event.clientY`
- Înlocuit highlight-ul de fundal cu un indicator vizual de inserare: linie de `2px` în `#1a1a1f`, afișată deasupra sau dedesubtul folderului țintă și curățată la `dragleave`, `drop` și `dragend`
- Extins `handleReorderFolders()` din `src/components/Dashboard.jsx` cu parametrul `insertPosition`, astfel încât ordinea să fie persistată corect în Firestore când folderul este mutat înainte sau după țintă
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Fix drag & drop foldere cu drop zones explicite

- Investigat UX-ul din `src/components/GalleryDetailView.jsx` și confirmat că indicatorul de drop apărea doar pe folderul hover-uit, nu în spațiile reale dintre foldere
- Eliminată logica anterioară bazată pe jumătatea de sus / jos a folderului și introdusă o listă flat cu drop zones explicite între item-uri și după ultimul folder
- Fiecare drop zone se extinde vizual pe dragover și afișează o linie verticală `#1a1a1f`, astfel încât repoziționarea să poată fi făcută clar înainte de primul folder, între două foldere sau după ultimul
- La drop, componenta derivă poziția finală din indexul zonei și o mapează pe `onReorderFolders(...)`, păstrând compatibilitatea cu persistarea existentă din dashboard
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Polish vizual pentru Client Gallery

- Ajustat `src/components/ClientGallery.jsx` pentru un look mai cald și mai editorial: fundalul paginii a devenit `#f9f8f6`, inclusiv toolbar-ul sticky al folderelor
- Redus gap-ul din masonry grid la `6px` pe desktop, tabletă și mobile prin actualizarea `cg-masonry`, `cg-masonry-col` și a spacing-ului vertical dintre item-uri
- Rafinat tab-urile de foldere: `13px`, `font-weight: 400`, `letter-spacing: 0.04em`, inactive `#9a9a9a`, active cu underline de `1.5px`
- Ajustat butoanele `Favorites`, `Share` și `Descarcă` din header la `13px`, gap de `6px`, text implicit `#6e6e73` și hover `#1a1a1f`
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Revert fix iOS save / calitate imagini în Client Gallery

- Revertat commitul `e9d770c` (`fix: use img tags for iOS save and improve photo quality`) după regresia confirmată pe mobile, unde interacțiunea cu pozele din client gallery devenise instabilă
- Rulat `git revert e9d770c --no-edit` fără conflicte
- Validat revertul cu `npm run build`
- Redeploy pe hosting cu `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Debounce pentru emailul de favorite

- Actualizat `functions/index.js` în `onSelectionSaved` ca să consulte `selectionEmailLog/{galleryId}_{clientId}` înainte de trimiterea emailului către fotograf
- Adăugat guard tranzacțional în Firestore: dacă `lastSentAt` este mai nou de 2 ore, emailul este sărit; altfel `lastSentAt` este actualizat și notificarea se trimite
- Adăugat constantă dedicată pentru fereastra de debounce de 2 ore și log de tip `debounced` pentru cazurile în care triggerul este ignorat intenționat
- Validate local cu `node --check functions/index.js` și `npm run build`
- Deploy reușit cu `firebase deploy --only functions --project mina-v1-aea51 --force`

### 2026-03-25 — Indicator nume client în header-ul galeriei

- Actualizat `src/components/ClientGallery.jsx` să afișeze în toolbar un indicator discret cu textul `Bună, {clientName}` atunci când numele clientului există în state-ul galeriei
- Numele este derivat din aceeași sursă folosită pentru selecții (`numeSelectie` / localStorage), fără să modifice flow-ul de favorite sau formularul modal existent
- Adăugat buton mic `✕` lângă indicator pentru resetarea numelui din localStorage și din state-ul curent, astfel încât clientul să poată reintroduce alt nume la următoarea acțiune
- Extins stilurile responsive ale toolbar-ului pentru noul indicator, păstrând tabs-urile și butoanele existente neatinse
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-25 — Liste multiple de favorite pentru clienți

- Extins `src/modules/galleries/galleries.service.js` pentru a salva selecțiile clientului și în format nou `lists: [{ id, name, keys }]`, păstrând totodată câmpul `keys` ca uniune pentru compatibilitate cu flow-urile existente
- Actualizat `src/components/ClientGallery.jsx` să încarce, salveze și randaze multiple liste de favorite folosind aceeași identitate locală a clientului (`numeSelectie`)
- La click pe inimă se deschide acum un picker mic cu listele existente și acțiunea `+ Listă nouă`, inclusiv input inline pentru numele listei
- În modul `Favorites`, fiecare listă apare ca tab separat, cu meniuri mici pentru redenumire și ștergere
- Păstrată compatibilitatea pentru clienții existenți fără `lists`, care sunt migrați local într-o listă implicită `Favorite`
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-26 — Fix indicator nume client și creare imediată listă nouă

- Mutat indicatorul `Bună, {clientName}` din toolbarul de sus în partea de jos a paginii, deasupra footerului, păstrând butonul `✕` pentru resetarea numelui
- Ajustat stilul indicatorului pentru poziționare centrată și prezentare discretă (`13px`, `#9a9a9a`)
- Eliminat butoanele separate `Anulează` / `Salvează` din inputul de creare listă nouă din `src/components/ClientGallery.jsx`
- Lista nouă se creează acum automat la `Enter` sau la `blur`, iar `Escape` anulează inputul fără salvare
- Actualizat și handlerul global de click-outside ca să nu închidă pickerul înainte ca `blur` să confirme lista nouă
- Rulate cu succes `npm run build` și `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-26 — Corecție poziție nume client și salvare listă nouă

- Mutat indicatorul `Bună, {clientName}` înapoi în header, în dreapta, înainte de butoanele `Favorites`, `Share` și `Descarcă`, pentru a rămâne mereu vizibil indiferent de numărul de poze
- Ajustat stilul indicatorului la `12px`, `#9a9a9a`, păstrând butonul `✕` pentru resetarea numelui
- Reparat flow-ul de creare listă nouă din `src/components/ClientGallery.jsx`: confirmarea folosește acum valoarea curentă din input, nu o valoare stale din state
- La `Enter`, handlerul face `preventDefault()` și apelează direct crearea listei; la `blur`, lista se creează cu textul curent din input; `Escape` continuă să anuleze fără salvare
- Validat cu `npm run build` și redeploy pe hosting prin `FIREBASE_PROJECT_ID=\"mina-v1-aea51\" npm run deploy:hosting`

### 2026-03-26 — Fix creare listă nouă cu ref și guard Enter/blur

- Refăcut flow-ul de `+ Listă nouă` din `src/components/ClientGallery.jsx` pentru a evita stale closure pe valoarea inputului
- Adăugat `newFavoriteListInputRef` pentru a citi valoarea curentă direct din input în momentul confirmării
- Adăugat `newFavoriteListHandledRef` ca să diferențieze confirmarea pornită de `Enter` față de `blur` și să prevină dublul trigger
- La `Enter`, handlerul face `preventDefault()`, citește valoarea din ref și creează lista imediat, adăugând poza curentă în ea
- La `blur`, lista se creează doar dacă nu a fost deja procesată de Enter; la `Escape`, anularea consumă blur-ul ulterior fără să salveze lista

### 2026-03-26 — Fix liste favorite + debounce email selecții

- Commit `63234cd` — `fix: favorites lists working - fix firestore rules and picker ref`
- Mersat fixul pentru pickerul inline din `src/components/ClientGallery.jsx`, astfel încât `inputRef` și `onNewListBlur` să ajungă până la inputul real din grid
- Actualizate `firestore.rules` pentru a permite câmpul `lists` în `gallerySelections/{galleryId}/clients/{clientId}`, deblocând salvarea listelor multiple de favorite
- În `functions/index.js`, `onSelectionSaved` folosește acum lungimea reală a `keys` pentru a decide trimiterea emailului și ignoră selecțiile goale rezultate doar din crearea unei liste fără poze
- Adăugat log explicit pentru verificarea debounce-ului: cheia `selectionEmailLog/{galleryId}_{clientId}`, existența documentului și `lastSentAt`, ca să fie vizibil imediat dacă triggerul citește logul corect
- Rulate cu succes `node --check functions/index.js`, `npm run build` și `npx firebase-tools deploy --only functions --project mina-v1-aea51 --force`

### 2026-03-26 — Debounce email favorite extins la 8 ore

- Modificată constanta `SELECTION_EMAIL_DEBOUNCE_MS` din `functions/index.js` de la `2 * 60 * 60 * 1000` la `8 * 60 * 60 * 1000`
- Păstrată aceeași cheie de debounce `selectionEmailLog/{galleryId}_{clientId}` și același flow tranzacțional; s-a schimbat doar fereastra de timp

### 2026-08-06 — Structură nouă de prețuri și ofertă Fondator

- Confirmată structura de lansare: Free 15 GB / 3 galerii, Esențial 100 GB, Plus 500 GB, Pro 1 TB și Studio 2 TB
- Transformate prețurile curente în `Preț Fondator` (29 / 49 / 79 / 129 lei lunar), disponibil până la 30 septembrie 2026 și păstrat cât timp abonamentul rămâne activ fără întrerupere
- Adăugate prețurile Standard (39 / 69 / 99 / 149 lei lunar) și echivalentele anuale pentru toate cele patru planuri plătite
- Create și verificate în Stripe cele 16 prețuri live și două configurații Customer Portal separate, fiecare cu 4 produse și 8 opțiuni de plan
- Centralizat catalogul în `src/modules/billing/pricing.config.js` și actualizate landing page, dashboard, Termeni, emailuri, admin, checkout-ul Firebase și Worker-ul de stocare
- Adăugate protecții împotriva abonamentelor principale duplicate și păstrarea eligibilității Fondator la schimbarea planului prin portalul oficial
- Publicate cu succes toate funcțiile Firebase, Worker-ul Cloudflare (versiunea `1e7e0653-5007-4301-99cc-01b7cbb45b14`) și Firebase Hosting
- Verificări finale: 30/30 teste, build reușit, 27/27 variabile live, QA public pe `cloudbymina.com`, QA Worker, desktop și mobil fără erori de pagină sau overflow orizontal
### 2026-08-14 — Context consolidat pentru conversații noi

- Adăugat `docs/CURRENT-CONTEXT.md` cu starea live, schimbările recente, deciziile de produs, lucrurile rămase de verificat și infrastructura confirmată.
- Actualizat `docs/START-HERE.md` cu ordinea exactă în care trebuie citit contextul la începutul unei conversații noi.
- Marcat `WORKLOG.md` din rădăcină drept jurnal canonic; `docs/WORKLOG.md` rămâne doar istoric inițial.
- Stabilită regula ca fiecare etapă publicată să actualizeze și contextul, fără a salva secrete.

### 2026-08-12 — Galerie client: fullscreen premium și descărcări rezistente

- `1a80b18` — fullscreen pe mobil și desktop cu controale auto-hide, contor foto și acțiuni favorite/download; 62 teste + build PASS, deploy live verificat.
- `72259b6` — manager de descărcări mai rezistent la erori și descărcări multiple.

### 2026-08-11 — Galerie client: performanță și navigare continuă

- `6091801` — fereastră limitată de imagini în lightbox pentru a reduce memoria consumată de galerii mari.
- `6fee0a1` — corectată revenirea nedorită în partea de sus la schimbarea folderului.
- `f06b368` — scroll continuu între foldere în galeria clientului.
- `61a8e70`, `7ac7506`, `ecb83d1` — încărcare foto și acțiuni favorite/download rafinate.

### 2026-08-29 — Securizare sincronizare cotă de stocare

- Auditul a identificat că `updateStorageUsed` accepta tokenul Firebase al utilizatorului împreună cu un `deltaBytes` controlat de client, permițând manipularea cotei de stocare.
- În `functions/index.js`, endpointul validează acum `X-Worker-Secret` prin comparație constant-time și folosește secretul Firebase `STORAGE_SYNC_SECRET`; tokenurile utilizatorilor nu mai autorizează actualizarea cotei.
- În `worker/r2-worker.js`, sincronizarea stocării folosește secretul server-to-server și eșuează închis dacă secretul sau proiectul Firebase lipsesc.
- Adăugate teste pentru secret absent și secret respins; în ambele cazuri obiectul încărcat este eliminat pentru a evita fișiere necontabilizate.
- Actualizat `docs/worker-deploy.md` cu cerința configurării aceluiași secret în Firebase și Cloudflare, fără salvarea lui în Git.
- Verificări locale reușite: `npm run test` 64/64, `npm run build` reușit, `npm run lint` fără erori și cu 7 avertismente existente.
- Configurat același `STORAGE_SYNC_SECRET` în Firebase Secret Manager și în Cloudflare Worker, fără afișarea sau salvarea valorii în proiect.
- Efectuat rollout fără întrerupere: Worker de tranziție, funcția Firebase `updateStorageUsed`, apoi Worker-ul final fără transmiterea tokenului utilizatorului.
- Deploy Firebase reușit și Worker final publicat cu versiunea `14bfc3e3-f659-4754-8457-ad15032fe869`.
- Verificare live reușită: endpointul fără secret răspunde `403 Forbidden`, iar `npm run qa:worker` raportează `QA Worker E2E PASSED`.

### 2026-08-29 — Protecție media pentru galeriile cu parolă

- Corectat bypass-ul prin care linkul galeriei putea accesa fișierele media chiar dacă interfața cerea parolă.
- Worker-ul cere acum tokenul HMAC de 24 de ore emis de `verifyGalleryPassword` pentru listarea și citirea fișierelor unei galerii cu `passwordProtected: true`.
- Frontendul transmite automat tokenul păstrat în `sessionStorage` prin headerul `X-Gallery-Unlock`; tokenul nu este inclus în URL.
- `verifyGalleryShareAccess` verifică împreună starea galeriei, share-tokenul când este necesar și tokenul de deblocare; endpointul acceptă numai apeluri Worker autentificate cu `STORAGE_SYNC_SECRET`.
- Adăugat rate limiting pentru parolă: maximum 10 încercări pe galerie și IP în 15 minute, cu mesaj dedicat în galeria clientului.
- Imaginile accesate cu token de parolă primesc cache privat, iar lipsa secretului intern eșuează închis.
- Adăugate teste pentru listă și fișier individual fără token, cu token greșit, cu token valid, secret intern lipsă și cache privat.
- Verificări locale reușite: 66/66 teste, build reușit și lint fără erori (7 avertismente existente).
- Extins `scripts/qa-worker-e2e.mjs` cu o galerie temporară protejată: share-tokenul singur și tokenul greșit trebuie să primească `403`, iar parola corectă trebuie să permită lista și fișierul; datele QA sunt șterse automat.
- Primul QA live a identificat că `trim()` modifica valoarea existentă a secretului HMAC față de funcția emitentă; corectat prin folosirea byte-cu-byte a valorii secrete.
- Mutată verificarea media activă într-un endpoint Firebase generația 2, `verifyGalleryMediaAccess`, cu acces explicit la `GALLERY_VERIFY_SECRET` și `STORAGE_SYNC_SECRET`; endpointul generația 1 a fost păstrat și corectat pentru compatibilitate.
- Publicate Hosting, Functions și Worker-ul Cloudflare versiunea `c5f09b2d-d867-4ab6-a8e6-9b20b8541205`.
- Verificare live finală reușită: `QA Worker E2E PASSED` pentru galerie cu parolă, inclusiv refuz fără parolă și cu token greșit, acces după parola corectă și cleanup.

### 2026-08-09–10 — Foldere, planuri Admin și Analytics

- `09d859b` — override-ul de plan din Admin este respectat în fluxul galeriei.
- `ae014fe` — redenumirea folderului inițial nu îl mai face să dispară.
- `c5035d3`, `dabdefd` — acțiunile folderului sunt lângă taburi și toate folderele pot fi selectate/acționate.
- `9569d77`, `74c012a` — GA4 cu consimțământ și CSP compatibil pentru `G-08G8W36T7M`.

### 2026-08-29 — Protecție anti-spam pentru selecții și recenzii publice

- Mutată salvarea selecțiilor clientului din scriere Firestore directă în funcția callable `saveGallerySelection`.
- Funcția validează galeria publică și activă, identitatea locală prin tokenul de acces, refuză modificarea selecțiilor finalizate și sanitizează toate câmpurile.
- Limitat payload-ul la maximum 50 de liste și 3000 de chei foto unice în total, cu maximum 512 caractere per cheie, pentru a preveni documente Firestore supradimensionate.
- Adăugat rate limiting pentru salvarea selecțiilor pe combinația galerie/client/IP.
- Mutată trimiterea recenziilor publice în funcția callable `submitGalleryReview`, cu validarea galeriei și a setării `allowReviews`, honeypot și limită de 3 recenzii/oră/IP, minimum 60 de secunde între trimiteri.
- Închis în `firestore.rules` accesul public direct de create/update pentru selecții și create pentru recenzii; owner/admin își păstrează accesul necesar.
- Adăugată colecția internă `publicWriteRateLimits`, fără acces din client.
- Rollout fără întrerupere: funcțiile Firebase, apoi Hosting, apoi Firestore Rules. Regulile finale compilează fără avertismente.
- Verificări: 66/66 teste, build reușit, lint fără erori (7 avertismente React Hooks preexistente); endpointurile live răspund `400 INVALID_ARGUMENT` la payload gol, confirmând validarea server-side.
- Commit: `b8f276e` (`Secure public gallery submissions`).

### 2026-08-29 — Audit final și întărire rate-limit selecții

- Identificat că versiunea inițială a `saveGallerySelection` aplica rate-limit înainte să verifice existența galeriei, permițând cererilor cu ID-uri inventate să creeze documente interne inutile.
- Mutată validarea galeriei, stării selecției și tokenului de sesiune înaintea oricărei scrieri de rate-limit.
- Adăugată o limită separată pentru selecțiile noi: maximum 20/oră per galerie/IP și minimum o secundă între creări, astfel încât schimbarea repetată a numelui clientului să nu ocolească protecția.
- Ajustată limita actualizărilor legitime la maximum 1000/oră per client și minimum 150 ms între salvări, pentru a permite selectarea rapidă a fotografiilor fără blocaje normale.
- Verificări locale/live: 27/27 variabile, 66/66 teste, build reușit, `npm audit --omit=dev` cu 0 vulnerabilități, `QA Public PASSED` pe `cloudbymina.com` desktop și mobil.
- Apelul live cu galerie inexistentă este refuzat cu `403 PERMISSION_DENIED` înainte de rate-limit; funcția actualizată a fost publicată cu succes.
- Testul live care creează și șterge selecții/recenzii temporare nu a fost rulat deoarece cheia service-account nu este păstrată în proiect și nu a fost găsită în Downloads; nu au fost lăsate date QA în producție.
- Commit: `ae63e20` (`Harden public selection rate limits`).

### 2026-11-29 — Review pre-lansare și întărire

- Review complet după 3 luni de pauză: build, 66/66 teste, lint fără erori (7 avertismente existente), QA live desktop/mobil.
- Branch-ul `agent/premium-client-lightbox` (10 commit-uri de securitate deja live) urcat pe GitHub; până acum exista doar local.
- `e735d79` — limită globală de 50 încercări / 15 min per galerie la `verifyGalleryPassword`, pe lângă limita de 10 per IP (IP-ul din `x-forwarded-for` poate fi falsificat).
- `npm audit fix` în rădăcină și `functions`: eliminate vulnerabilitățile critical (`proxy-addr`) și high din Functions; rămân 8 moderate (`uuid`, tranzitiv Google) și 4 high în frontend din `@grpc/grpc-js` (cod server, neîncărcat în browser).
- Adăugat `public/og-image.jpg` (1200×630) și tag-urile `og:image` / `summary_large_image` pentru preview-uri pe social.
- Deploy: toate Functions + Hosting. Verificat live: `og-image.jpg` 200, `QA Public PASSED`, apel parolă pe galerie inexistentă → `PERMISSION_DENIED` (tranzacția cu două documente funcționează).
- Rămase pentru lansare: date firmă + ANPC/SOL în Termeni, clauză GDPR persoană împuternicită (art. 28), decizie redeschidere Preț Fondator (expirat 30.09.2026), traducere `Favorites`/`Share` în `ClientGallery.jsx` (fișier protejat).
- `0681944`, `865ab4d` — Termeni/Confidențialitate actualizate cu LAPADUS S.R.L. (CUI 41893743, J2019001739017, date din ANAF), secțiunea 7 „persoană împuternicită” (art. 28 GDPR), oferta Fondator marcată închisă cu condițiile păstrate pentru abonații existenți, link ANPC SAL (platforma SOL închisă din iulie 2025); footer landing și pagini legale cu datele firmei; eticheta „Preț standard” ascunsă; `Favorites`/`Share` → `Favorite`/`Distribuie`. Hosting publicat și verificat live.

### 2026-12-01 — Google Search Console

- `ed4fcd5` — fișier de verificare `public/google2f23b49a9a18126a.html` (nu se șterge: Search Console își pierde confirmarea).
- Hosting publicat; proprietatea `https://cloudbymina.com/` confirmată prin fișier HTML; `sitemap.xml` trimis și citit cu succes (4 pagini).
- Proprietatea de tip Domeniu `cloudbymina.com` rămâne neconfirmată: necesită record TXT la Hostinger (`google-site-verification=AISN-p5tzjr9-XDr6FppReeNVRgAA7Dd3I38WO4Q_N4`).

### 2026-12-01 — Logout pe telefon și descărcare ZIP

- `308dc8f` — meniul mobil din dashboard are adresa contului și butonul „Ieșire” (înainte exista doar în bara laterală, ascunsă pe telefon). Hosting publicat.
- `4b592ff` — galeria clientului descarcă selecția (favorite sau toată galeria) într-o arhivă ZIP prin `src/modules/galleries/zip-download.js` (`fflate`, fără recomprimare). Peste 1,5 GB (512 MB pe telefon) se împarte în arhive numerotate; oprirea salvează ce e gata. 96/96 teste, build OK. Hosting publicat; nu a fost testat pe o galerie reală (nu există galerie demo).

### 2026-12-01 — Ghidul butonului „Ajutor”

- Ghidul asistentului (`MINA_KNOWLEDGE`) include acum descărcarea ZIP, butonul „Ieșire” pe telefon și faptul că Mina e în română și engleză (lei / euro).
- CLAUDE.md: regula 11 — ghidul se actualizează la orice schimbare vizibilă pentru utilizatori.
- Publicată doar funcția `askMinaAssistant`; teste 96/96 (4/4 pentru asistent); funcția răspunde live (`UNAUTHENTICATED` fără cont). Răspunsul cu cont nu a fost testat.

### 2026-12-04 — Factură SmartBill la fiecare reînnoire de abonament

- `06e9d3d` — `onStripeWebhook` tratează `invoice.paid` (motiv `subscription_cycle` sau `subscription_update`, sumă > 0) și emite factură SmartBill în seria MINA, trimisă clientului pe email și salvată în `users/{uid}/invoices`. Prima plată rămâne facturată din `checkout.session.completed`. Logica în `functions/src/services/renewal-invoice.service.js`. 101/101 teste, build OK.
- Funcția `onStripeWebhook` publicată; evenimentul `invoice.paid` adăugat la webhook-ul Stripe live `we_1T56Rv1ax2jGrLZH1vxPHx7t`.
- Verificare: POST nesemnat → 400 (funcția activă, semnătura e cerută). Credențialele SmartBill verificate (seria MINA, următorul număr 1). În Stripe nu există încă reînnoiri plătite, deci nicio factură ratată; prima reînnoire reală va fi primul test live.
- De verificat în SmartBill: trimiterea automată în e-Factura (SPV). Facturile nu sunt marcate „încasate” automat.

### 2026-12-04 — Facturi SmartBill emise ca încasate cu cardul

- `3dd0b33` — fiecare factură (prima plată și reînnoiri) se emite cu `payment: { type: 'Card online', isCash: false }` pentru totalul facturii și `paymentDate` = data plății din Stripe; `markAsPaid: false` o lasă neîncasată. 104/104 teste, build OK.
- Funcția `onStripeWebhook` publicată; POST nesemnat → 400 (funcția activă). Formatul vine din specificația oficială SmartBill (`api.smartbill.ro/smartbill-api-spec.yaml`, `InvoicePayment`). Prima plată reală e primul test live (la EUR încasarea se trimite în euro).
- e-Factura: trimiterea automată în SPV e pornită pe firmă în SmartBill (pleacă la 24 h de la emitere).

### 2026-12-07 — Imagini noi de prezentare pe landing (RO + EN)

- `e4ec67a` — vizitatorii în engleză văd `public/landing/mina-product-showcase-en.jpg` (dashboard Galleries / Brand / Account, galeria clientului cu favorite); `LandingPage.jsx` alege imaginea după limbă (o linie, aprobată de Daniel).
- `e8ed415` — imaginea în română (`mina-product-showcase.jpg`) înlocuită cu aceeași compoziție în română (Galerii / Brand / Cont). Cea veche arăta „Site-ul meu” și site-ul de fotograf, ascunse la lansare; rămâne în istoricul git.
- Imaginile sunt generate cu GPT (fotografii de nuntă sintetice). De înlocuit cu fotografii reale când există.
- Hosting publicat. Verificare live: ambele fișiere identice cu cele locale; în română se încarcă imaginea RO, după comutarea pe EN imaginea EN (1536×1024). 104/104 teste, build OK.

### 2026-12-07 — Curățenie: cheia veche `fotolio-pinned-galleries`

- `71bc62a` — `AdminGalleryTable.jsx` nu mai citește cheia veche `fotolio-pinned-galleries` și nu mai rulează migrarea o-singură-dată spre `mina-pinned-galleries` (rulează din februarie). Galeriile fixate rămân sub cheia Mina.
- Hosting publicat. Verificare live: chunk-ul `Dashboard-BdUeW8Zy.js` de pe cloudbymina.com și mina-v1-aea51.web.app conține `mina-pinned-galleries` și nu mai conține `fotolio-pinned-galleries`; pagina principală 200. 104/104 teste, build OK, lint OK.
- `fotolio_nume_client` din galeria clientului rămâne intenționat.

### 2026-12-07 — Vizualizări și descărcări ale clienților, numărate pe server

- `03f7547` — funcție nouă `recordGalleryActivity` (us-central1). Galeria clientului numără o vizualizare pe sesiune de browser și fiecare fotografie descărcată (din grilă, din vizualizarea mare sau din ZIP). Nu se numără vizitele fotografului logat, galeriile din coș, inactive sau expirate. Limită pe IP: 20 de vizualizări și 300 de raportări de descărcare pe oră per galerie. Dacă numărarea eșuează, clientul nu observă nimic.
- Înainte, contorul de vizualizări scria direct în `galerii/{id}` și era respins de regulile Firestore (clientul nu are drept de scriere), iar descărcările nu erau numărate deloc. Cifrele pornesc de la zero acum.
- Ghidul „Ajutor” (`MINA_KNOWLEDGE`) explică cifrele; `askMinaAssistant` republicată.
- Publicat: `functions:recordGalleryActivity`, hosting, `functions:askMinaAssistant`. Verificare live: apel anonim către funcție pentru o galerie inexistentă → `{ok: true, counted: false}`; chunk-urile `ClientGallery-DT-gYClS.js` și `appBootstrap-xN_WzhoK.js` de pe cloudbymina.com identice cu cele locale. 110/110 teste, build OK, lint 0 erori. De confirmat creșterea cifrelor pe o galerie reală.

### 2026-12-07 — Worker: încărcările nu mai cad la confirmare

- `d173bb7` — `/confirm-upload` face HEAD în Backblaze imediat după PUT-ul presemnat; Backblaze arată obiectul nou abia după 2–6 s, așa că răspundea 404 („Object not found after upload”), iar dashboard-ul oprea toată încărcarea (Daniel, nunta Nicoleta și Marian, 1702 poze: s-au oprit după 5). Acum verificarea mai încearcă de câteva ori, cu pauze tot mai mari (până la ~11 s).
- Publicat: worker (versiunea `b54d176a`). Verificare live: 3/3 încărcări de test (fișier de 4 bytes, șters după) confirmate cu 200 în 2,4–3,3 s; înainte 3/3 dădeau 404 la prima verificare. 113/113 teste.

### 2026-12-07 — Dashboard: o nuntă întreagă se urcă dintr-o dată

- `4e0d49d` — token-ul se reînnoiește la fiecare grup de 5 poze; URL-urile presemnate se cer câte 50 de poze, pe parcurs, și se refac după 40 de minute (înainte se cereau toate la început și expirau după o oră); o poză care eșuează se reîncearcă o dată, apoi e sărită și listată la final („S-au urcat X din Y”), în loc să oprească tot; răspunsurile 429 ale worker-ului sunt așteptate (Retry-After); numărul de poze din folder crește doar cu cele urcate.
- Publicat: hosting. Verificare live: chunk-urile `Dashboard-boIBUALT.js` și `App-CWDbwPRV.js` de pe cloudbymina.com identice cu cele locale. 119/119 teste, build OK, lint 0 erori. De confirmat cu prima încărcare reală (nunta Nicoleta și Marian, 1702 poze).

### 2026-12-07 — Dashboard: pozele trase în galerie se încarcă, nu mai deschid taburi

- `48f4da1` — într-o galerie deschisă, fotografiile trase din Finder se încarcă în folderul deschis (același drum ca „Adaugă poze”), cu un chenar care numește folderul; oriunde altundeva în dashboard fișierele trase sunt ignorate. Înainte, Chrome deschidea fiecare fișier într-un tab (Daniel: 1700 de taburi). Se iau doar imaginile.
- Ghidul „Ajutor” explică tragerea pozelor și încărcarea unei nunți întregi; `askMinaAssistant` republicată.
- Publicat: hosting. Verificare live (tragere simulată, fișier text, nimic urcat): în galerie apare „Lasă fotografiile aici / Se încarcă în „Galeria mea””, dragover și drop sunt oprite din comportamentul implicit, chenarul dispare după drop; pe Brand drop-ul e oprit, fără chenar. Chunk `Dashboard-DM0dF3oj.js` identic cu cel local. 120/120 teste, build OK, lint 0 erori.

### 2026-12-07 — Încărcări: 8 poze în paralel, reluare fără dubluri; Backblaze fără limită

- `fe68ee8` — încărcarea rulează continuu cu 8 poze în paralel (variantele web câte 3), în loc de grupuri de 5 care așteptau cea mai lentă poză; presemnarea e comună (50 de poze odată); coperta rămâne prima poză din ordine; contorul `poze` nu mai poate face o poză să eșueze. Worker: limita de scrieri 180 → 600 pe minut pe IP.
- `8c9132d` — reluare fără dubluri: la alegerea pozelor, cele deja în galerie (același nume și aceeași dată a fișierului) sunt sărite, după confirmare.
- Backblaze: contul ajunsese la limita gratuită de 10 GB („storage cap exceeded”), deci nimeni nu mai putea urca. Daniel a adăugat cardul; Daily Storage Cap salvat pe „No Cap” (cu OK-ul lui). Încărcările au mers din nou după câteva minute.
- Ghidul „Ajutor” explică reluarea; `askMinaAssistant` republicată.
- Publicat: worker (`fe0c2013`), hosting. Verificare live: chunk-urile `Dashboard-C2Rmy9CT.js` și `App-yXf68I0Y.js` identice cu cele locale; presign + PUT + confirm de test → 200 (fișier șters). Galeria nunții Nicoleta și Marian: 732 de poze, fără nume dublate (contorul `poze` arată 736). 128/128 teste. Viteza nouă de măsurat la reluarea nunții.

### 2026-12-07 — Nelimitat: alertă la 1,5 TB în loc de oprire la 2 TB

- `1005104` — Worker-ul oprea încărcările pe Nelimitat la 2000 GB („Quota Exceeded”), deși Termenii 4.4 promit contact înainte de orice limitare. Plafonul e acum 5000 GB (`STORAGE_LIMIT_STUDIO_GB`), doar plasă împotriva abuzului. Verificarea zilnică (`reconcileStorageUsage`, 04:00) trimite pe hello@cloudbymina.com lista fotografilor Nelimitat cu ≥ 1,5 TB stocați (cel mult o dată la 30 de zile fiecare; `users.fairUseAlertAt`). Dashboard, pagina Plan și emailul de plată nu mai afișează o cifră la Nelimitat.
- Publicat: worker (`a48d6931`, `STORAGE_LIMIT_STUDIO_GB` 5000), `functions:reconcileStorageUsage`, `functions:onStripeWebhook`, hosting. Verificare live: chunk-urile `Dashboard-DgxchMcE.js` și `App-Dhfl4Qc6.js` identice cu cele locale; webhook nesemnat → 400; linia de stocare pentru Start rămâne „0.6 GB / 300 GB”. 132/132 teste. Prima alertă reală apare doar când cineva trece de 1,5 TB.

### 2026-12-07 — Încărcări: fără copii rămase din încărcări întrerupte

- Curățenie manuală (cu OK-ul lui Daniel), nunta Nicoleta și Marian: folderul arăta 1721 de poze (fișierele din Backblaze) față de 1702 înregistrate; 19 copii neînregistrate (de la încercările eșuate din aceeași seară) șterse cu variantele lor, plus 2 fișiere de test de 4 bytes ale mele. Rezultat: 1702 originale / medium / miniaturi. Coperta mutată de pe o copie ștearsă pe exemplarul înregistrat al aceleiași poze. Contorul `poze` corectat 1706 → 1702 și `storageBytes` 4,75 → 20,31 GB.
- `83ee4a5` — dashboard: o poză care eșuează definitiv (sau oprită) își șterge imediat fișierele urcate. `reconcileStorageUsage`: copiile neînregistrate ale unor poze înregistrate în aceeași galerie, mai vechi de o zi, se șterg cu toate variantele (`orphanDuplicates` în raport); galeriile fără poze înregistrate și pozele fără pereche nu se ating.
- Publicat: `functions:reconcileStorageUsage`, hosting. Verificare live: chunk `Dashboard-BUptXS7Q.js` identic cu cel local. 137/137 teste. Curățenia de noapte se vede abia când apare o copie rămasă.

### 2026-12-07 — Galeria clientului: deschidere la scroll, copertă fără sacadări

- `70b5832` — pe copertă, scroll în jos (rotiță/trackpad), swipe în sus pe telefon sau tastele jos / Page Down / Space deschid galeria, ca butonul. Coperta apare treptat peste ecranul de încărcare, iar titlul puțin după; poza clară apare treptat peste preview-ul încețoșat, fără schimbare de mărime (înainte poza se schimba brusc și „sărea” de la scale 1.04 la 1). Fără animații pentru cine are reducerea mișcării activă. Logica e în fișiere noi (`GalleryCoverImage.jsx/.css`, `useEnterOnScroll.js`); `ClientGallery.jsx` doar le folosește (aprobat de Daniel).
- Publicat: hosting. Verificare live pe nunta Nicoleta și Marian: cele două straturi ale copertei se încarcă, rotița deschide galeria; în previzualizare și swipe-ul, iar opacitățile cresc treptat (coperta ~0,3 s, poza clară ~0,6 s). Fișierele `ClientGallery--deFpxn5.js` și `ClientGallery-CsvYv899.css` identice cu cele locale. 137/137 teste.

### 2026-12-07 — Galeria clientului se deschide mai repede

- `3909159` — coperta apare imediat ce galeria e cunoscută (și deblocată), lista de poze se încarcă în spate (pe copertă numărul salvat, în galerie „Se încarcă fotografiile…” în loc de „goală”); coperta pornește direct de la poza aleasă (`coverKey`, cu revenire la prima poză dacă a fost ștearsă); profilul și logo-ul se încarcă în paralel; lista de poze vine din înregistrările Mina (`galerii/{id}/photos`), în ordinea din stocare, iar listarea din Backblaze (1,5 s) se folosește doar pentru galeriile fără înregistrări. Copiile rămase din încărcări întrerupte nu mai apar la clienți.
- Publicat: hosting. Verificare live pe nunta Nicoleta și Marian (1702 poze): poza de copertă cerută la ~2,3 s și coperta clară vizibilă la ~2,4 s (înainte 3,9–5,8 s), nicio listare din stocare, „1702 fotografii” pe copertă. Fișierele `ClientGallery-DQuFSnDQ.js` și `App-CcLqyMdt.js` identice cu cele locale. 139/139 teste.

### 2026-12-08 — Dashboard: miniaturile se încarcă doar lângă ecran

- `3e5c1b8` — la deschiderea unei galerii, dashboard-ul cerea toate miniaturile deodată (1702 la nunta Nicoleta și Marian, ~85 MB), așa că cele vizibile așteptau după restul, iar „Preview client” se deschidea greu în timpul ăsta. Acum fiecare miniatură se cere doar când ajunge la 800 px de ecran (`useNearViewport`).
- Publicat: hosting. Verificare live în Chrome-ul lui Daniel (logat): la deschiderea galeriei 42 de cereri de miniaturi în loc de 1702, după scroll 65; galeria clientului deschisă ca proprietar: coperta clară la ~3,3 s. Fișierul `Dashboard-CSxD_KSR.js` identic cu cel local. 139/139 teste.

### 2026-12-08 — Aspect fine art: galeria clientului și pagina de galerie din dashboard

- `7586d3f`, `490a6b5` — după macheta aprobată de Daniel (`docs/macheta-galerie-mina.html`, locală, exclusă din git). Galeria clientului (`ClientGallery.jsx`, aprobat; stiluri în `ClientGalleryFineArt.css`): bară cu numele fotografului, numele galeriei doar după ce titlul mare iese din ecran, acțiuni ca text mic (iconițe pe telefon), tab-uri de foldere doar la mai multe foldere; titlul o singură dată, cu dată, linie aurie și număr de poze; colțuri drepte, spații de 22 px, margini de 80 px, 3 coloane implicit (setarea „4 coloane” e păstrată); „Mulțumim” la final. Bara rămâne acum fixată (rădăcina avea `overflow-x: hidden`, acum `clip`). Dashboard (`DashboardFineArt.css`): meniu cu majuscule mici și linie aurie, antet de galerie cu titlu mare și rând de detalii (dată · poze · spațiu · expirare), un singur stil de buton (auriu pentru „Adaugă poze”), tab-uri aurii, 5 coloane cu colțuri drepte, „?” discret; lista de galerii cu buton și filtre în același stil.
- Verificat înainte de publicare pe `localhost` (Daniel logat), la 1512 px și 500 px lățime. Publicat: hosting. Verificare live: dashboard cu antetul nou, rândul „21 august 2026 · 1702 fotografii · 20,3 GB · Expiră 7 dec. 2027”, buton auriu, 5 coloane; galeria clientului cu titlul o dată, „Lapadus Daniel Photography” în bară, bara fixată la scroll, colțuri drepte. Fișierele de pe site identice cu cele locale; macheta nu e pe site. 139/139 teste.

### 2026-12-08 — Galeria clientului: salvare în Poze pe iPhone, variantă pentru telefon, link pentru o poză

- `47381a1`, `c5c589d` — descărcarea unei poze deschide fereastra „Pentru telefon și social media” (copia de 2048 px convertită în JPEG) / „Calitate maximă”; pe iPhone/iPad poza trece prin meniul de partajare („Salvează imaginea” → Poze), cu butonul „Salvează în Poze” dacă iOS refuză meniul după descărcare; pe Android și calculator, descărcare obișnuită. În vizualizarea mare, buton de trimitere a linkului unei singure poze (`?foto=`), care deschide galeria direct pe ea. Fișierele descărcate (și cele din ZIP) au numele fotografului, fără prefixul intern Mina. Ghidul „Ajutor” actualizat.
- Verificat în previzualizare pe nunta Nicoleta și Marian: iPhone simulat (JPEG 2048×1365, 901 KB, în meniul de partajare; originalul de 14,4 MB prin „Salvează în Poze”), Android simulat (descărcare `00001_M_N-web.jpg`), link copiat și deschis pe aceeași poză (21/1702). Publicat: hosting, `functions:askMinaAssistant`. Live: fereastra de descărcare apare; fișierele de pe site identice cu cele locale. 148/148 teste. De confirmat pe un iPhone real.

### 2026-12-08 — Galeria clientului: data de expirare lângă „Descarcă”

- `6a7c514`, `dbcac48` — după modelul wfolio: „Expiră pe 7 dec. 2027” în rândul de acțiuni, înainte de „Descarcă”, gri și discret; în ultimele 14 zile devine auriu și numără („Expiră în 5 zile”, „mâine”, „azi”). Pe telefon, unde bara are doar iconițe, rândul trece sub titlu. Înainte clientul afla de expirare doar din ecranul „galerie expirată”. Ghidul „Ajutor” actualizat.
- Daniel a văzut-o pe `localhost` (și o demonstrație a variantei aurii) înainte de publicare. Publicat: hosting, `functions:askMinaAssistant`. Live: „Expiră pe 7 dec. 2027” în bara galeriei nunții Nicoleta și Marian; fișierele de pe site identice cu cele locale. 151/151 teste.

### 2026-12-08 — Dashboard: „Primii pași” pentru fotografii noi

- `d429a16` — după macheta aprobată (inspirată din „Recommended to do” de la wfolio): fără galerii, bun venit „Prima ta galerie, în câțiva pași” cu buton auriu și cei 7 pași (email confirmat, nume studio și logo, contacte, prima galerie, fotografii, previzualizare ca un client, trimitere către client), fiecare cu link direct; după prima galerie, pastila „Primii pași X / 7” lângă linia de stocare, cu listă (foaie de jos pe telefon), „Ascunde” și dispariție la final. Pașii se citesc din datele existente; „previzualizare” și „trimite” se salvează în `users/{uid}.onboarding` când se întâmplă (sau contează ca făcuți dacă o galerie a fost deja deschisă de clienți). Ghidul „Ajutor” actualizat.
- Verificat pe `localhost` cu contul lui Daniel (pastila 6/7: lipsește logo-ul în Brand; linkul duce la Brand) și, cu o simulare temporară scoasă apoi din cod, bun venitul pentru cont fără galerii. Publicat: hosting, `functions:askMinaAssistant`. Live: pastila „Primii pași 6 / 7” pe cloudbymina.com; fișierele identice cu cele locale. 158/158 teste.

### 2026-12-08 — Reparația pentru fereastra „Galerie nouă” pe iPhone, republicată

- Reparația din 2 dec 2026 (`ee46a41`, `createPortal` pentru `GallerySettingsModal`, ca fereastra să nu mai fie acoperită de bara de sus pe iOS Safari, plus textul „Ai 1 galerie arhivată. Vezi arhiva →”) fusese publicată direct de pe ramura `fix/mobile-gallery-modal-z-index`, fără să fie unită în `main`; publicările ulterioare din `main` au scos-o de pe site. Reaplicată pe `fix/ios-modal-portal` (`4f5fc10`) și unită în `main`.
- Publicat: hosting. Verificare live: la „+ Adaugă galerie”, fereastra (`gallery-config-overlay`) e copil direct al `<body>`; închisă fără să creeze nimic. Fișierele de pe site identice cu cele locale. 158/158 teste. De confirmat pe un iPhone real.
- Regulă: orice publicare se face din ramura unită apoi imediat în `main`, altfel următoarea publicare o șterge.

### 2026-12-08 — Pachet din wfolio: „Expiră curând”, nume și descărcări pe poză, reamintire către client, limba galeriei

- `e075742` — lista de galerii: filtrul „Expiră curând” (active, în 30 de zile, ordonate după expirare). Pagina galeriei: numele fișierului sub fiecare poză, „↓ N” descărcări de clienți și ordine (încărcare, nume fișier, cele mai descărcate). `recordGalleryActivity` primește cheile pozelor descărcate și incrementează `galerii/{id}/photos/{key}.downloads` (doar pentru pozele înregistrate).
- `3c117ed` — emailurile clienților (link trimis pe email din Mina, formularul de selecție) se păstrează în `galleryPrivate/{id}` (doar server, șterse odată cu galeria); la reamintirea de 7 zile a fotografului, clienții primesc propriul email „disponibilă până pe …”. Setare nouă „Limba galeriei pentru client” (automat / română / engleză), aplicată galeriei și emailului către client, fără să schimbe alegerea memorată a vizitatorului. Ghidul „Ajutor” actualizat.
- Verificat pe `localhost` (Daniel logat): filtrul cu mesajul gol corect, numele sub poze, sortarea după nume (00001…00005), câmpul de limbă în setări (închis fără salvare). Publicat: `functions:recordGalleryActivity`, `functions:sendGalleryLink`, `functions:reconcileStorageUsage`, hosting, `functions:askMinaAssistant`. Live: un apel de test pentru o poză a nunții Nicoleta și Marian a dus contorul pozei de la 0 la 1 (contează și ca o descărcare a galeriei); fișierele de pe site identice cu cele locale. 164/164 teste. Emailul către client se vede abia la prima galerie care intră în ultimele 7 zile.

### 2026-12-08 — Descărcarea din vizualizarea mare + ținut apăsat

- `9d7d2d8` — fereastra „Descarcă fotografia” deschisă din vizualizarea mare era blocată (vizualizatorul marchează restul paginii ca inert); acum se deschide direct în `<body>`, peste el. Pe telefon, ținutul degetului ~0,5 s pe poza din vizualizarea mare deschide aceeași fereastră (doar dacă descărcarea e permisă; clicul dreapta pe calculator rămâne neschimbat). Raportat de Daniel la prima galerie reală.
- Verificat pe `localhost`: descărcare din vizualizarea mare (fișier `00102_M_N-web.jpg`, vizualizarea rămâne deschisă), ținut apăsat simulat pe ecran de telefon deschide fereastra, atingerea scurtă nu. Publicat hosting + `functions:askMinaAssistant` (ghid „Ajutor”); fișierele de pe site identice cu cele locale. 164/164 teste. De încercat pe un iPhone real.

### 2026-12-08 — Alegerea de descărcare ținută minte + coperta în previzualizarea linkului

- `ae40f02` — după prima descărcare a unei poze, următoarele folosesc aceeași variantă (telefon / calitate maximă), cu mesaj jos și butonul „Schimbă”; se resetează la refresh.
- Funcție nouă `galleryLinkPreview` (us-central1, sharp) pe `/g/**` (rewrite în `firebase.json`): servește `index.html` cu titlul galeriei, brandul fotografului și `og:image` = `/g/{slug}/coperta.jpg` (JPEG 1200×630 din copia medium, cu punctul focal). Galerii cu parolă / token / expirate / oprite → imaginea generală. Paginile de galerie au `noindex`.
- Publicat: `functions:galleryLinkPreview`, apoi hosting, apoi `functions:askMinaAssistant`. Live: pagina Nicoleta și Marian are `og:title` „Nunta Nicoleta si Marian · Lapadus Daniel Photography” și coperta (200, image/jpeg, 149 KB); galeria se deschide normal; slug inexistent → pagina obișnuită. 170/170 teste.
- Notă: regula de hosting `**` pune `no-store`, deci fiecare deschidere de galerie trece prin funcție (~0,6 s cald, mai mult la pornire rece).

### 2026-12-08 — Cache pe CDN pentru paginile de galerie

- `f476a76` — `firebase.json`: `/g/**` primește `public, max-age=0, s-maxage=300`, iar `/g/*/coperta.jpg` o zi (regula generală `**` cu `no-store` le suprascria, deci fiecare deschidere rula funcția). Deploy-ul golește cache-ul CDN.
- Publicat hosting. Live: prima cerere 3,5 s (MISS, pornire rece), următoarele 0,09–0,12 s (HIT); coperta 1,9 s → 0,14 s. Landing-ul rămâne `no-store`, CSP prezent pe galerii.

### 2026-12-08 — Text scurt sub titlul galeriei

- `d2c7539` — câmp nou în setările galeriei, „Text scurt sub titlu (opțional)” (`settings.main.subtitle`, max 160), afișat în italic sub titlu pe copertă și în antetul de deasupra fotografiilor.
- Verificat pe `localhost`: aspectul pe copertă și în antet (text injectat, nesalvat); câmpul din setări neverificat în browser (fără login). Publicat hosting + `functions:askMinaAssistant`; fișierele de pe site identice cu cele locale. 171/171 teste.

### 2026-12-08 — Dashboard: când a deschis clientul galeria, cele mai alese poze

- `f7ec2f0` — `recordGalleryActivity` salvează `ultimaVizualizare` la fiecare vizită numărată; în lista de galerii, sub „Activitate”: „Deschisă acum 3 ore / ieri” sau „Nedeschisă încă de client” (nimic la galeriile cu vizite numărate înainte de această oră). În pagina galeriei: ♥ N sub poze (câți clienți au ales-o) și ordinea „Cele mai alese”.
- `e8b4b55` — meniul „Ordine” aliniat cu eticheta (avea margine și padding de la stilul general de select).
- Publicat `functions:recordGalleryActivity`, apoi hosting, apoi `functions:askMinaAssistant`. Verificat live în Chrome-ul lui Daniel: „Ordine · Încărcare” aliniat; bundle-urile de pe site identice cu cele locale. Rândul „Deschisă…” neverificat încă: apare după următoarea vizită a unui client. 173/173 teste.

### 2026-12-08 — Descărcări împărțite: galerie (ZIP) și poze individuale

- `956886f` — `recordGalleryActivity` primește `source` (`bulk` / `single`): `descarcariGalerie` +1 la începutul fiecărei descărcări ZIP (o dată, chiar dacă e reluată), `descarcariIndividuale` + nr. de poze salvate una câte una. `descarcari` (total poze) și ↓ pe fiecare poză rămân. Lista de galerii arată doar cifrele noi („2 descărcări galerie · 5 poze descărcate individual”); totalurile vechi nu se mai afișează.
- Publicat `functions:recordGalleryActivity`, hosting, `functions:askMinaAssistant`. Bundle-urile de pe site identice cu cele locale și conțin codul nou. Neverificat cu o descărcare reală (de făcut: fereastră privată, o poză + un ZIP). 174/174 teste.

### 2026-12-08 — Landing: accent pe livrare și descărcare, fără nota de la Nelimitat

- `a58a9d5` — textele landing (RO + EN) și meta/og: pasul 3 „Clientul își ia fotografiile” (ZIP sau preferatele, fără WeTransfer), „Descărcare simplă”, „vezi când le deschid și ce descarcă”; FAQ 2 despre cum primește clientul pozele, favoritele doar menționate; fără „3 luni implicit” și „maximum un an”. Nelimitat: „Stocare nelimitată JPEG și PNG · fair use”, fără steluță. Lista de funcții a planurilor (și în Cont → Plan): „Descărcare ZIP pentru clienți” în loc de „Selecții favorite”.
- `92b0ad2` — scoasă nota de sub prețuri (paragraf eliminat din `LandingPage.jsx`, cu OK-ul lui Daniel pentru landing).
- Publicat hosting + `functions:askMinaAssistant` (plan Nelimitat și ce includ planurile). Verificat live: index și meta description noi, textele noi în bundle-urile de pe site. 174/174 teste. Varianta chatului anterior păstrată în `git stash` („other chat landing draft”).

### 2026-12-08 — Landing FAQ: fără „o poți prelungi oricând”

- `732520d` (EN) + `d02a2ae` (RO) — răspunsul „Cât timp sunt păstrate galeriile?” nu mai pomenește prelungirea.
- Publicat hosting. Verificat live: textul nou în bundle-ul de pe site, fraza veche nu mai apare. 174/174 teste.

### 2026-12-08 — Landing: imaginea produsului refăcută în stilul fin

- `2467a57` — `public/landing/mina-product-showcase(-en).jpg` înlocuite: scena e o pagină HTML cu fonturile și culorile Mina (`docs/landing-showcase/showcase.html`, randată cu `node docs/landing-showcase/render.mjs`), pozele din imaginea din august. Dashboard cu meniul de azi (Galerii, Brand, Cont), vizualizări, descărcări, „Deschisă”; fără „Selecții” / „Site-ul meu”; nume inventate (Studio Lumină, Cristina & Alex).
- Publicat hosting. Verificat live: ambele imagini identice cu cele locale. 174/174 teste.

### 2026-12-08 — Planul Nelimitat: „fără grija spațiului”

- `0a56b69` — descrierea planului Nelimitat (landing + Cont → Plan): „Tot sezonul, fără grija spațiului.” în loc de „…fără să numeri gigaocteții.”
- Publicat hosting. Verificat live: textul nou în bundle-ul de pe site. 174/174 teste.

### 2026-12-08 — Schimbarea planului din Cont → Plan

- `d6b937e` — funcție nouă `changeSubscriptionPlan` (+ `plan-change.service.js`): abonamentele Start / Nelimitat (`pricingVersion: catalog-2026-12`) își schimbă planul din Mina. Upgrade: `subscriptions.update` cu `price_data`, `proration_behavior: always_invoice`, `payment_behavior: error_if_incomplete`, aceeași dată de reînnoire; previzualizarea sumei prin `invoices.retrieveUpcoming`. Downgrade: subscription schedule, la finalul perioadei, fără rambursare; `users/{uid}.pendingPlanChange` + „Păstrează …”. Produsele Stripe per plan/monedă se creează o dată (metadata `mina_plan`, `mina_currency`). Factura SmartBill pentru diferență: „Mina Nelimitat – diferență pentru perioada rămasă”. Abonamentele vechi rămân pe portal.
- Publicat `functions:changeSubscriptionPlan`, `functions:onStripeWebhook`, hosting, `functions:askMinaAssistant`. Verificat: funcția refuză apelurile fără login; bundle-ul de pe site identic cu cel local; webhook-ul extensiei Stripe primește `customer.subscription.updated`. 181/181 teste (7 noi, cu Stripe simulat). Neverificat: o schimbare reală (nu există încă abonați; de încercat la primul abonat Start sau pe un cont de test).

### 2026-12-09 — Categorii de galerie

- `25193b7` — câmp „Categorie” la Adaugă galerie și în Setări galerie → Principal („Alege…” implicit; fără alegere, galeria rămâne fără categorie). Lista e a fiecărui fotograf (`users/{uid}.galleryCategories`, implicit Nunți, Botezuri, Cununii civile, Majorate, Corporate, Portret, Familie, Altele), editabilă din „Editează categoriile”: adăugare, redenumire (mută și galeriile), ordonare, ștergere (galeriile rămân fără categorie). Filtrul din dashboard folosește lista proprie + „Fără categorie”. `createGallery` și formularul nu mai pun „Nunți” din oficiu; galeriile existente rămân „Nunți”.
- Publicat `functions:createGallery`, hosting, `functions:askMinaAssistant` (ghid actualizat). Verificat pe localhost logat: filtrul, câmpul și editorul la creare, câmpul în setări (fără salvare). Live: codul nou în bundle-ul de pe site. 188/188 teste (7 noi). Neverificat: salvarea/redenumirea reală a unei categorii.

### 2026-12-10 — Galeriile nu mai pot fi listate fără login (audit GDPR, punctul 1)

- `b2912d1` — `firestore.rules`: `galerii`, `slugs`, `profiles` au `get` public (linkul merge) și `list` doar pentru proprietar/admin. Înainte, oricine putea lista fără login toate cele 8 galerii active (nume, date, listă fișiere; pozele rămâneau protejate de tokenul `?st=` din Worker). Căutarea după slug (`site.service.js`, `galleries.service.js`) folosește registrul `slugs/{slug}`.
- Publicat hosting, apoi `firestore:rules`. Verificat live: listarea anonimă `galerii`/`slugs`/`profiles` → PERMISSION_DENIED; galeria Rotary se deschide anonim cu linkul trimis clientului (45/45 poze încărcate); dashboard-ul logat listează galeriile normal. 188/188 teste. Galeria de test „99” (fără înregistrare în `slugs`) nu se mai deschide pentru vizitatori.
- Auditul complet: `docs/audit-gdpr-2026-12-10.md` (urmează: ștergerea contului completă, politica de confidențialitate, fonturi locale).

### 2026-12-10 — „Șterge contul” șterge totul (audit GDPR, punctul 2)

- `c2e0a53` — funcție nouă `deleteMyAccount` (`functions/src/services/account-deletion.service.js`): anulează abonamentele Stripe active (imediat, fără proratare; dacă Stripe dă eroare nu se șterge nimic), lasă `deletedAccounts/{uid}` (uid + client Stripe), șterge galeriile (B2 + `galerii`, `gallerySelections`, `galleryReviews`, `galleryPrivate`, `gallerySecrets`, `slugs`; dacă nu ajunge timpul, restul merg în Coș deja expirate pentru curățarea de noapte), apoi `users`, `customers`, `profiles`, `photographerSites`, `siteSlugs`, `subscriptions`, `adminOverrides`, mesajele de contact primite, și la final login-ul. Cere login din ultimele 10 minute. `onStripeWebhook` ignoră evenimentele pentru clienți din `deletedAccounts`. Înainte, butonul ștergea doar login-ul (abonamentul continua). Mesajul de confirmare spune acum că abonamentul se anulează (RO + EN).
- Publicat `functions:deleteMyAccount`, `functions:onStripeWebhook`, hosting, `functions:askMinaAssistant` (ghid: Cont → Securitate → Șterge contul). Verificat live: funcția refuză apelurile fără login și cu token fals; codul nou e în `Dashboard-*.js` de pe site. 194/194 teste (6 noi, cu Stripe și Firestore simulate). Neverificat: o ștergere reală (de făcut pe un cont de test cu o galerie mică).

### 2026-12-10 — Politica de confidențialitate și Termenii actualizate (audit GDPR, punctul 3 + anti-copiere)

- `768d861` — Confidențialitate (RO + EN): furnizori noi în listă (OpenAI pentru „Ajutor”, SmartBill, Google Fonts), găzduirea în SUA (Firestore nam5, B2 us-east) cu transfer pe baza Data Privacy Framework / clauze standard, asistentul „Ajutor” (ce se trimite la OpenAI), IP-uri doar ca hash, expirarea galeriilor, ștergerea contului din Cont → Securitate. Termeni (RO + EN): 6.2 platforma aparține LAPADUS S.R.L., 6.3 utilizări interzise (copiere, decompilare, scraping, ocolirea limitelor, revânzare). Data actualizării: 10 decembrie 2026.
- Publicat hosting. Verificat live, în română și engleză: secțiunile noi apar pe /confidentialitate și /termeni. 194/194 teste. De făcut: citire de un avocat; Google Fonts scos din politică după găzduirea locală a fonturilor.

### 2026-12-10 — Fonturi găzduite pe site (audit GDPR, punctul 4)

- `bb6ec5f` — Cormorant Garamond, Jost, DM Sans, DM Serif Display din `@fontsource` (`src/styles/fonts.css`, legat din `index.html`); scoase linkurile Google din `index.html`, `App.css`, `AdminPanel.css`, `LandingPage.css`, `LandingPageLight.css` (cu OK-ul lui Daniel), `SubscriptionSection.css`. CSP: fără `fonts.googleapis.com` / `fonts.gstatic.com`, ceea ce blochează și importurile rămase în fișierele protejate `ClientGallery.jsx` și `PhotographerSite.css`. Politica de confidențialitate nu mai listează Google Fonts.
- Publicat hosting. Verificat live: landing fără nicio cerere către Google Fonts, 14 fonturi încărcate de pe cloudbymina.com; galeria Rotary afișează Cormorant/Jost locale, 41/41 poze OK, cererea către fonts.googleapis.com blocată de CSP (avertisment doar în consolă). 194/194 teste.

### 2026-12-11 — Păstrarea datelor: selecții, recenzii și mesaje de contact (publicat)

- Commit `7c4ad70`, branch `feature/data-retention`
- Curățarea de noapte (`reconcileStorageUsage`) șterge acum, odată cu galeria din coș, și selecțiile, recenziile, parola și subcolecțiile (`data-retention.service.js`)
- Resturile rămase de la galerii șterse înainte se curăță treptat, max 200 pe noapte, cu verificare că galeria nu mai există
- Mesajele de contact mai vechi de 24 de luni se șterg; raportul are `orphanDocsDeleted` și `contactMessagesDeleted`
- Confidențialitate RO/EN actualizată (11 decembrie 2026)
- Publicat: `functions:reconcileStorageUsage` (europe-west1) + hosting
- Verificare: teste 200/200, build PASS; live, pagina de confidențialitate arată data nouă, „24 de luni” și ștergerea selecțiilor și recenziilor; prima rulare de noapte de verificat în raport

### 2026-12-14 — Reparat ecranul alb din dashboard (publicat)

- Cauza: de la mutarea fonturilor (10 dec), CSP-ul permite doar fonturi locale; `PhotographerSite.css` încă importa Google Fonts, Chrome respingea stilul, iar dashboard-ul (care îl preîncarcă prin editorul de site) nu mai pornea
- Scos importul Google din `PhotographerSite.css` și din `ClientGallery.jsx` (fișiere protejate, cu OK-ul lui Daniel); fonturile sunt deja servite local din `src/styles/fonts.css`
- Publicat: hosting
- Verificare: teste 200/200, build PASS, niciun `@import` în CSS-ul construit; live în Chrome cu cont: dashboard OK (fără erori), admin OK, galeria Rotary OK (fonturi locale, 26/26 poze încărcate)
- De reținut: după schimbări de CSP se verifică și dashboard-ul cu cont deschis, nu doar paginile publice

### 2026-12-14 — „Folder nou” fără fereastra browserului (publicat)

- Commits `cd565d2`, `1da068e`, plus ghidul Ajutor; branch `feature/inline-folder-create`
- „Folder nou” devine un câmp în bara cu foldere (placeholder „ex. Ceremonie”, Enter/✓ creează, Esc/✕ renunță), în loc de `window.prompt` din Chrome; textele în RO și EN
- Pe ecran îngust bara se derulează singură până la câmp, ca butoanele să rămână vizibile
- Ghidul Ajutor (`MINA_KNOWLEDGE`) explică crearea și meniul „…” al folderelor
- Publicat: hosting + `functions:askMinaAssistant`
- Verificare: teste 200/200, build PASS; local (lat și îngust) și live în Chrome pe galeria „Botez Theo”: câmpul apare și se închide cu Esc, fără foldere create
- Notă: tab-urile Hostinger/ImprovMX din 14 dec — înregistrările MX + SPF pentru ImprovMX sunt adăugate în DNS; contul ImprovMX încă nu e creat

### 2026-12-14 — Panoul de încărcare în stilul fin (publicat)

- Commit `866651a`, branch `feature/upload-panel-fine-art`
- Panou cu colțuri drepte și linie fină; eticheta „Se încarcă în {folder}” (folderul de la început), „37 din 216” în Cormorant, bară subțire aurie, procent + viteză + timp rămas, „Oprește” vizibil; RO și EN
- Butonul „Adaugă poze” nu mai afișează procentul în timpul încărcării
- Publicat: hosting, după ce Daniel a terminat de urcat „Botez Theo” (ca să nu-i rupă pagina deschisă)
- Verificare: teste 200/200, build PASS; previzualizare locală a panoului (pagină de probă cu aceleași stiluri, cifre fictive); live: dashboard fără erori, codul nou servit de site. Panoul n-a fost văzut într-o încărcare reală

### 2026-12-14 — Galeria clientului arată numele dat primului folder (publicat)

- Commit `a807847`, branch `fix/client-default-folder-name`
- Primul folder („Galeria mea”) redenumit în dashboard apărea tot „Galeria mea” la client; `ClientGallery.jsx` (protejat, cerut de Daniel) folosește acum `defaultFolderName`
- Publicat: hosting
- Verificare: teste 200/200, build PASS; local și live pe „Botez Theo”: filele sunt Pregatiri · Ceremonie Botez · Petrecere, fără „Galeria mea”

### 2026-12-14 — Coadă de încărcare pe foldere (publicat)

- Commits `59c5179`, `9160c9a`, branch `fix/upload-queue-folders`
- Bug: în timpul unei încărcări se mai puteau porni altele (din „Adaugă prima poză” / meniul folderului), care rulau în paralel și se încurcau; la final vederea sărea pe alt folder, iar fila „Galeria mea” apărea și împingea celelalte file sub cursor. Pozele de la Petrecere (Botez Theo) nu s-au urcat din cauza asta
- Acum: fiecare alegere de poze (buton, meniu folder, drag & drop) intră în coadă pentru folderul deschis atunci; joburile rulează pe rând; panoul arată totalul și „Se încarcă în X · apoi Y”; „Oprește” golește și coada; poze alese de două ori se sar; `storageBytes` cu `increment()`; coperta se pune o singură dată; vederea rămâne pe folderul deschis; fila primului folder apare la upload doar dacă se urcă în el
- Nou: `src/modules/media/upload-queue.js` + 3 teste
- Ghidul Ajutor explică încărcarea pe momente
- Publicat: hosting + `functions:askMinaAssistant`
- Verificare: teste 203/203, build PASS; local (fără upload real: Backblaze nu acceptă CORS de pe localhost); live în Chrome pe galeria „Test coadă”: 4 poze în „Unu” + 3 în „Doi” trase una după alta, panoul „Unu · apoi Doi”, „0 din 7” → „7”, fiecare set în folderul lui, 36,1 MB, vederea a rămas pe „Doi”. „Test coadă” mutată în coș

### 2026-12-14 — Folderele se scriu la crearea galeriei (publicat)

- Commits `4cebcf8` + eticheta „Foldere”, branch `feature/folders-on-create`
- Formularul „Galerie nouă” are câmpul „Foldere”: nume + Enter sau virgulă, etichete cu ✕, nimic precompletat (Daniel nu vrea șabloane); galeria se creează cu folderele în ordine și se deschide pe primul, fără „Galeria mea”; gol = un singur folder, ca înainte
- Nou: `GalleryFoldersField.jsx/.css`, `src/modules/galleries/new-gallery-folders.js` + 3 teste
- Ghidul Ajutor explică câmpul
- Publicat: hosting + `functions:askMinaAssistant`
- Verificare: teste 206/206, build PASS; local cu contul lui Daniel: galeria „Test foldere” creată cu Pregatiri/Ceremonie/Petrecere (ultimul nume luat fără Enter), apoi mutată în coș; live: formularul arată „FOLDERE”

### 2026-12-15 — Foldere trase din Finder (publicat)

- Commit `74b7282`, branch `feature/drop-folders`; hosting + `askMinaAssistant` publicate
- Folderele trase peste galerie merg în folderul cu același nume (fără majuscule/diacritice), create dacă lipsesc; folderul unui eveniment întreg (cu foldere în el) se împarte pe folderele din interior; un singur folder cu poze merge în cel cu același nume sau în cel deschis; fișierele care nu sunt poze sunt sărite, iar dacă nu e nicio poză apare un mesaj
- Logica în `src/modules/media/dropped-folders.js`, legată în `useFileDrop` (`onFolders`) și `Dashboard.handleDropFolders` (folosește coada existentă)
- Verificare: teste 213/213, build PASS; live pe galeria „Test tragere foldere” (folder „Pregătiri”): am tras „Botez Test” cu Pregatiri/Petrecere + o poză liberă → Pregătiri 3, Petrecere 1 (creat automat); galeria mutată apoi în coș

### 2026-12-15 — Galeria clientului: fotografiile încep imediat sub bară (publicat)

- Commit `84207f2`, branch `feature/client-gallery-calmer-top` (`ClientGallery.jsx` cu acordul lui Daniel); hosting publicat
- Scos blocul cu titlul de sub foldere (coperta îl arată deja); numele galeriei stă mereu în bara de sus
- Fără titlu mare deasupra primului folder; între foldere, o linie subțire cu numele; numărul de poze stă lângă fiecare folder din bară
- Data expirării apare doar în ultimele 14 zile (auriu); bara se subțiază la derulare și rămâne doar cu iconițe
- Pe telefon, o regulă globală `section { padding: 40px 20px !important }` din `App.css` lăsa un gol deasupra pozelor; anulat doar pentru folderele galeriei
- Verificare: teste 213/213, build PASS, previzualizare locală (calculator + telefon); live pe Botez Theo: fără bloc de titlu, poze la 28 px sub bară, foldere „Pregatiri 216 / Ceremonie botez 403 / Petrecere 214”, bara compactă la derulare, fără erori în consolă
- Observat după publicare: la lățimi între 769 și 1100 px numele galeriei stă strâns lângă FAVORITE; corectat în publicarea următoare

### 2026-12-15 — Pozele se urcă în ordinea numelui (publicat)

- Commit `f711f85`, branch `fix/upload-order-narrow-bar`; hosting publicat
- Cauze: fișierele erau urcate în ordinea dată de browser (Chrome pe Mac le dă uneori inversat la tragere din Finder), iar poziția din numele salvat (`{timestamp}-{index}-{nume}`) se sorta ca text (10 înaintea lui 2)
- Acum fiecare job se ordonează după numele fișierului (numere în ordine naturală, `orderForUpload`) și poziția are 5 cifre (`uploadBaseName`); galeriile deja urcate rămân cum sunt
- Galeria clientului: între 769 și 1100 px acțiunile din bară sunt doar iconițe
- Verificare: teste 215/215, build PASS; live pe galeria „Test ordine poze”: 7 poze trase în ordinea IMG_12 → IMG_1 au intrat IMG_1, 2, 3, 9, 10, 11, 12; galeria mutată apoi în coș

### 2026-12-15 — Ștergerea definitivă a galeriilor mari (publicat)

- Commit `2b1d1d1`, branch `fix/gallery-delete-timeout`; funcții `deleteGalleryAssets` + `reconcileStorageUsage` publicate (cu aprobarea lui Daniel în chat)
- Problema: la „Golește coșul”, `deleteGalleryAssets` se oprea după 60 s (limita implicită); „Nunta Nicoleta si Marian” (20,3 GB, ~5.100 de fișiere în B2) nu se putea șterge, iar galeria rămânea în coș cu o parte din fișiere șterse
- Acum: `timeoutSeconds: 540`; după B2, funcția șterge tot ce ține de galerie în Firestore (`deleteGalleryFirestoreData`: subcolecțiile photos/folders, selecții, recenzii, secrete, date private, slug); înainte rămâneau subcolecțiile
- Verificarea de noapte curăță și subcolecțiile rămase de la galeriile șterse înainte (`galerii` adăugat în sweep)
- Verificare: teste 215/215; „Golește coșul” rerulat → Nunta Nicoleta si Marian, Botez Theo și Test coadă șterse, fără erori în jurnalul funcției; spațiul folosit a scăzut de la 23,1 GB la 1,3 GB; linkul vechi al botezului duce acum la pagina principală. Contorul poate rămâne ușor peste realitate din cauza fișierelor șterse în încercările oprite; reconcilierea de noapte cu B2 îl corectează

### 2026-12-15 — Poze vizibile în timpul încărcării; data în bară; numele o singură dată la final (publicat)

- Commits `de08eeb`, `869e9c2`, branch `feature/photos-appear-during-upload`; hosting publicat cu aprobarea lui Daniel în chat
- Încărcare: fiecare poză apare în galeria deschisă imediat ce a urcat (`showUploadedPhoto` + `withUploadedPhoto`, ordine după cheie), iar numărul de pe folder crește; înainte lista se reîncărca doar la finalul folderului
- Galeria clientului (`ClientGallery.jsx`, aprobat de Daniel): data evenimentului sub numele galeriei în bară (doar pe calculator, ascunsă când bara se subțiază); în subsol numele brandului nu mai apare când există deja „Mulțumim · nume” (logo-ul rămâne)
- Verificare: teste 216/216, build PASS; live pe Botez Theo: bara arată „14 NOIEMBRIE 2026”, finalul „Mulțumim / LAPADUS DANIEL PHOTOGRAPHY”, subsolul doar site + „Galerie creată cu Mina”. Apariția pozelor în timpul încărcării se testează de Daniel pe folderul Pregătiri

### 2026-12-15 — Galeria clientului pe telefon: nu mai cade la foldere mari (publicat)

- Commit `68f67c1`, branch `fix/client-gallery-phone-memory`; hosting publicat după „Da, publică”
- Problema: pe telefonul lui Daniel (Chrome pe iPhone), apăsarea pe folderul Petrecere din Botez Theo întorcea la copertă, apoi „pagina nu poate fi deschisă”. Saltul la un folder monta toate pozele de dinainte (643) și fiecare își descărca imediat copia medium ca blob, ținută în memorie → browserul închidea pagina
- Acum (`ClientGallery.jsx`, cu acordul lui Daniel; hook nou `useInRange`): o poză se descarcă doar când e la ~1500 px de ecran și e eliberată (blob revocat) când ajunge departe, nu și cât e deschisă vizualizarea mare; un folder îndepărtat se deschide dintr-un salt, nu cu derulare lină
- Verificare: teste 216/216, build PASS; telefon simulat, saltul la Petrecere: 643 → 17 poze în memorie local, 9 live, ecranul plin de poze în sub o secundă; derularea înapoi reîncarcă pozele; vizualizarea mare merge

### 2026-12-15 — Galeria clientului pe telefon: salt direct la folder, casete simple departe de ecran (publicat)

- Commits `940b33b` + salt la folder, branch `fix/client-gallery-phone-layers`; hosting publicat după „dacă nu afectează altceva, publică”
- Problema rămasă după fixul anterior: pe telefon (Chrome și Safari pe iPhone) Petrecere tot întorcea la copertă; la Biserica saltul ajungea la a doua poză
- Cauze: (1) `html { scroll-behavior: smooth }` din `App.css` făcea saltul o derulare lentă peste sute de poze, fiecare încărcată pe drum; (2) toate cele 643 de casete aveau placeholder animat și butoane cu blur → sute de straturi grafice; (3) folderul ajungea sub bara fixă, iar pozele de deasupra îl mutau când se încărcau
- Acum: salt `instant` exact sub bară, realiniat 8 s cât galeria își schimbă înălțimea (se oprește la atingere/scroll și la alt salt); casetele departe de ecran sunt un dreptunghi simplu (`cg-item--far`); folderul evidențiat în bară urmează înălțimea reală a barei
- Verificare: teste 216/216, build PASS; local și live, telefon simulat: Biserica / Petrecere / Pregătiri cad sub bară cu titlul folderului vizibil, bara arată folderul corect, 9–17 poze în memorie, restul casete simple; pe calculator saltul și vizualizarea mare merg, fără erori în consolă. Crash-ul pe iPhone real nu se poate reproduce aici; de confirmat de Daniel

### 2026-12-15 — Galeria clientului: fereastră mai mare de poze pregătite (publicat)

- Commit `e65d38d`, branch `perf/client-gallery-wider-range`; hosting publicat după „Da, publică”
- Măsurat pe telefon simulat (Botez Theo), versiunea de dinainte de fixurile de azi vs. nouă vs. live: coperta și primele poze la fel (~1–2 s, 1,2 s); derularea normală fără gri în toate; derularea foarte rapidă (4 ecrane/s) arăta gri pe 2–5 din 8 ecrane cu raza de 1500 px
- Acum raza e 3200 px (~4 ecrane în jur): local 0 din 8 ecrane gri în două ture, live 1 din 8; ~24 de poze în memorie (versiunea veche ajungea la 691); saltul la Petrecere tot exact sub bară

### 2026-12-15 — Favorite pentru clienți: o apăsare salvează (publicat)

- Commit `c90676a`, branch `feature/client-favorites-one-tap`; hosting publicat după „Da, publică”; ghidul „Ajutor” actualizat
- Înainte: după nume, poza nu era salvată; apărea o listă mică („Favorite · 0 poze” / „+ Listă nouă”) și Daniel a crezut că trebuie creat un folder. Inima plină folosea culoarea de brand (#1d1d1f) pe butonul închis, deci părea goală; în vizualizarea mare fereastra pentru nume se deschidea în spatele pozei
- Acum: inima salvează direct în „Favorite” (alegerea listei doar dacă există mai multe liste), se umple auriu instant (revine dacă salvarea eșuează), mesaj „Salvată în Favorite (n)” + „Anulează”; în Favorite: „Favoritele tale · n fotografii”, „+ Listă nouă”, doar folderele cu poze alese, indiciu când lista e goală; fereastra pentru nume și mesajul apar peste vizualizarea mare (portal în body)
- Reparat în timpul testului: prima apăsare imediat după nume nu salva nimic (numele nu ajunsese în state) — salvarea primește acum numele direct
- Verificare: teste 216/216, build PASS; local și live, telefon simulat și calculator, cu salvările interceptate în pagină (nicio selecție de test scrisă în Botez Theo): nume → salvată (1), scoatere + Anulează, Favorite cu titlu și un singur folder, listă „Album” → inima întreabă lista, salvare în Album; inima din vizualizarea mare
- De știut: vizualizările Botez Theo din dashboard sunt ușor umflate de testele din 15 dec (galeria se numără la deschidere)
- Amânat: email automat către fotograf pentru selecțiile netrimise după 24 h

### 2026-12-15 — Favorite fără salt; linkul copiat din listă nu mai blochează galeria (publicat)

- Commits `4734bea`, `9454c3d`, `65350c4`, branch `fix/favorites-no-jump`; hosting publicat după „Da, publică” (de două ori)
- Salt la prima inimă: bara „Trimite selecția” apărea deasupra pozelor la prima poză aleasă (și dispărea la ultima) și împingea galeria ~92 px; Safari nu compensează. Acum, în galeria întreagă, o pastilă plutitoare „n selectate · Vezi și trimite” duce la Favorite; bara mare rămâne doar acolo. Verificat local cu `overflow-anchor: none`: 0 px la 4 apăsări
- Galerii blocate: butonul de copiere din lista de galerii crea la fiecare apăsare un token de partajare nou (`publicShareRequired` + `publicShareTokenHash`); de atunci linkul simplu (cel din „Trimite galeria”, WhatsApp, email) nu mai primea poze (Worker 403 „Share token required”) și nici selecții. Erau blocate Botez Theo (15 dec, 22:49) și Rotary - Bal Craciun 2026 (din 10 dec). Acum copierea dă linkul simplu; `buildSecureShareUrl` rămâne nefolosit
- Deblocat cu acordul lui Daniel: `publicShareRequired=false`, hash și expirare șterse pe Botez Theo și Rotary (PATCH Firestore din sesiunea lui de admin, 200/200); verificat live: ambele galerii încarcă poze pe linkul simplu (Worker 200)
- Favorite: „← Toate fotografiile” în vizualizarea Favorite; „X” de lângă nume cere confirmare și explică că selecția rămâne salvată sub nume; fereastra pentru nume spune să scrie același nume ca să regăsească pozele
- Teste 216/216, build PASS

### 2026-12-15 — Selecțiile (și cele netrimise) în dreptul galeriei (publicat)

- Commit `5a247b6`, branch `feature/selection-summary-in-list`; publicat după „Da, publică”: funcțiile `onSelectionSaved` + `reconcileStorageUsage` (Successful) și hosting
- Problema: rândul „Activitate” din lista de galerii scria mereu „Nicio selecție încă”: câmpurile `selectionClientsCount` / `selectionTotalCount` nu erau actualizate de nicio funcție (doar de migrarea veche)
- Acum: `onSelectionSaved` recalculează la orice schimbare de selecție `selectionClientsCount`, `selectionTotalCount`, `selectionDraftCount` (`selection-summary.service.js`, 2 teste); verificarea de noapte le completează pentru toate galeriile active; lista arată „1 client · 34 selectate · 1 netrimisă încă”
- Verificare: teste 218/218, build PASS, funcțiile se încarcă local; pe server câmpurile nu erau încă scrise imediat după publicare (Botez Theo are o selecție „123”, trimisă, 4 poze) — apar la următoarea inimă sau la 04:00; de confirmat
- Completare: selecția „123” din Botez Theo a fost trimisă la 21:06 UTC, cu câteva minute înainte ca `onSelectionSaved` nou să fie publicat, deci numerele nu s-au scris. Scrise manual din sesiunea lui Daniel (1 client, 4 poze, 0 netrimise, calculate din selecție); dashboard-ul arată „1 client · 4 selectate · Selecții primite”. Celelalte galerii primesc numerele la 04:00
- De știut: „Deschisă acum 12 minute” la Rotary și o parte din vizualizări sunt verificările mele pe linkul public

### 2026-12-15 — Selecțiile în dashboard; grila care se vede (publicat)

- Commit `795470b`, branch `feature/selections-dashboard-grid`; hosting publicat după „Da, publică”
- „Vezi fotografiile” (AdminSelections): componentă nouă `SelectionPreview.jsx/.css`, pe tot ecranul, cu toate pozele alese și numele fișierelor, „Copiază pentru Lightroom”, „Descarcă originalele”; clic → poza mare cu săgeți și ← → / Esc (înainte: primele 24 de miniaturi într-o fereastră mică, fără clic)
- Lista de galerii: „1 client · 4 selectate” e buton și deschide direct panoul de selecții al galeriei (`sessionStorage mina_open_selections`)
- „Redeschide selecția” → „Permite modificări”, cu întrebare clară
- Grilă: „4 coloane” = 4/3/2 (calculator/tabletă/telefon), „3 coloane” = 3/2/1; „Auto” (identic cu 3) nu mai e oferit; indiciu sub opțiuni
- Verificare: teste 218/218, build PASS; local, telefon simulat: botez („4 coloane”) = 2 coloane; live în Chrome (contul lui Daniel): rândul din listă deschide selecțiile, „Vezi fotografiile” arată 4/4 poze cu nume, poza mare + săgeată + Esc merg. Defect mic găsit: „Descarcă originalele” are două săgeți (textul are deja „↓”), reparat pe ramura următoare

### 2026-12-15 — Săgeată dublă în „Descarcă originalele” (publicat)

- Commit `db73202`, branch `fix/selection-preview-arrow`; hosting publicat după „Da, publică”
- Butonul din vizualizarea selecției avea iconiță + „↓” din text; a rămas doar textul
- Verificare: teste 218/218, build PASS; live în Chrome: butonul arată „↓ Descarcă originalele”, fără iconiță în plus; vizualizarea se închide din X

### 2026-12-16 — Pozele în ordinea numelui fișierului (publicat)

- Commit `c6992c5`, branch `fix/photo-order-by-name`; hosting publicat după „Da, publică”
- Problema: în Botez Theo, Biserica și Petrecere apăreau de la ultima la prima: au fost urcate cu pagina de dinainte de reparația ordinii (cheile `…-0-_0833_Theo`, Finder a dat fișierele inversat); Pregătiri, urcate după, erau în ordine
- Acum galeria clientului ordonează pozele după numele fișierului (natural, `sortGalleryPhotos(…, 'name')`) în fiecare folder, indiferent de ordinea urcării; dashboard-ul pornește cu „Ordine: nume fișier” (celelalte opțiuni rămân)
- Linkul trimis clienților și selecțiile nu se schimbă
- Verificare: teste 218/218, build PASS; local și live pe Botez Theo: Pregătiri _0001, _0003…, Biserica _0199, _0201…, Petrecere _0603, _0605…

### 2026-12-16 — Brand: „Cum te văd clienții” (publicat)

- Commit `2ce89bf` (+ merge cu main `fd8adf5`), branch `feature/brand-page`; hosting publicat după „Da, publică”
- Pagină nouă `BrandPage.jsx/.css` în locul formularului „Card fotograf”: nume afișat, logo, logo alb opțional pentru copertă (`profiles.logoLightUrl`, `branding/{uid}/logo-light.png`), website, contacte la finalul galeriei (WhatsApp, Instagram, email) cu comutator `profiles.showContactsInGalleries`; previzualizare live (copertă, bară, final). Sloganul și culoarea accent nu se mai cer (valorile rămân)
- Galeria clientului: logo alb pe copertă dacă există; butoanele de contact urmează comutatorul, au și email și sunt negre (paleta fine art); WhatsApp cu prefix 40 (`whatsappDigits`, „0790…” dădea link stricat); „Galerie creată cu Mina” → `/` (nu mai duce la cardul fotografului; ruta `/card/…` rămâne, neatinsă)
- Verificare: teste 219/219, build PASS; local (pagină separată, fără login) desktop + telefon, previzualizarea se schimbă cât scrii; live în contul lui Daniel: pagina se încarcă cu datele lui, „Salvează” → „Modificările au fost salvate.”; finalul Botez Theo: WhatsApp wa.me/40790208780, Instagram, email lapadusdaniel@gmail.com (afișat nou, decis de Daniel), Mina → /

### 2026-12-16 — Descărcarea selecțiilor ca ZIP (publicat)

- Commits `58d0840`, `c839ee6`, branch `feature/client-download-selection`; hosting publicat după „Da, publică”
- Dashboard, „Descarcă originalele” la o selecție: salva fiecare poză separat (Daniel a primit câte o fereastră de salvare pentru fiecare). Acum face o singură arhivă ZIP cu `createZipSession` (același cod ca galeria clientului; părți doar peste 1,5 GB), nume „Galerie - Client.zip”, pozele cu numele de la cameră, progres „Se pregătește arhiva 12 / 40”, pozele eșuate sunt numărate
- Galeria clientului, în favorite: buton „Descarcă selecția (n fotografii)” sub titlu; butonul din bară se numește „Descarcă selecția” acolo (aceeași descărcare ZIP care exista, dar nu se vedea)
- Verificare: teste 219/219, build PASS; local, telefon simulat: butonul clientului cere „Descarci 2 fotografii într-o arhivă ZIP?”; live în contul lui Daniel: selecția „lapadus daniel” (51 de poze) → o singură arhivă „Botez Theo - lapadus daniel.zip” (salvarea interceptată, nimic descărcat), progres până la 51/51, fără erori

### 2026-12-16 — Arhivele ZIP se deschid și pe discuri exFAT (publicat)

- Commit `942e259`, branch `fix/zip-unix-permissions`; hosting publicat după „Da, publică”
- Problema: arhiva selecției (51 de poze, corectă la `unzip -t`) salvată pe SSD-ul extern al lui Daniel (exFAT, „Extreme 2T”) dădea „Error 513” în Archive Utility; în Downloads mergea. fflate scria intrările ca „MS-DOS, fără drepturi” (`fat`)
- Acum intrările sunt marcate Unix, rw-r--r-- (`entry.os = 3`, `entry.attrs = 0o100644 << 16`), ca arhivele făcute pe Mac; test nou în `tests/unit/zip-download.test.mjs`
- Verificare: teste 220/220, build PASS; pe SSD-ul lui Daniel, într-un folder temporar: arhiva veche → 0 fișiere scoase, varianta nouă → toate; arhive de test de 3 fișiere și 51 × 28 MB (1,5 GB) deschise cu Archive Utility și `unzip`; pe site, bundle-ul conține `os=3, attrs=33188<<16`
- De făcut de Daniel: folderul de test `_mina_test_zip_temporar` din rădăcina SSD-ului (ștergerea din rădăcina unui disc extern e blocată pentru mine)

### 2026-12-16 — Verificarea de noapte șterge fișierele rămase de la testul Worker (publicat)

- Commit `a7511af`, branch `feature/sweep-qa-test-files`; funcția `reconcileStorageUsage` publicată după „Da, publică” (Successful)
- 8 fișiere de 5 bytes rămăseseră în B2 sub `galerii/qa-worker-{timp}/` de la rulări oprite ale `scripts/qa-worker-e2e.mjs`. Acum verificarea de noapte le șterge, doar pe cele cu id `qa-worker-{cifre}` și fără galerie (`qa-test-files.service.js`, test nou); nu mai apar în lista de orfane; raportul are `qaTestFoldersDeleted`
- Verificare: teste 221/221, funcțiile se încarcă local; ștergerea efectivă se vede în raportul de la 04:00 (17 dec) — de confirmat (`adminStorageReports/latest`: `orphanBytes` 0, `qaTestFoldersDeleted` 8)
- ImprovMX: DNS-ul (MX mx1/mx2.improvmx.com, SPF include:spf.improvmx.com) era deja pus; Daniel creează contul pentru hello@cloudbymina.com

### 2026-12-16 — hello@cloudbymina.com primește emailuri (ImprovMX)

- Daniel a creat contul ImprovMX (lapadusdaniel@gmail.com); am adăugat domeniul cloudbymina.com cu `*@` și `hello@` → lapadusdaniel@gmail.com. DNS-ul exista deja la Hostinger (MX mx1/mx2.improvmx.com, SPF include:spf.improvmx.com); ImprovMX: toate 3 bifate, „Forwarding” verde
- Test cap-coadă: formularul de contact de pe cloudbymina.com (Test Claude / test@example.com) → Resend → hello@cloudbymina.com → ImprovMX → Gmail-ul lui Daniel, „Contact nou: Test Claude”, la 21:00 UTC, în Inbox (categoria Actualizări)
- Înainte, mesajele din formular și alertele de stocare către hello@ nu ajungeau nicăieri (MX către ImprovMX, fără cont)

### 2026-12-18 — Email automat pentru selecțiile netrimise (publicat)

- Commit `714b159`, branch `feature/unsent-selection-reminder`; funcția nouă `remindUnsentSelections` (europe-west1, din oră în oră) creată după „Da, publică”
- Regula (`unsent-selection-reminder.service.js`, 3 teste): poze alese, status ≠ trimis, nicio schimbare de 24 h, atinsă în ultimele 14 zile, galerie activă (nu coș/arhivă) → email către fotograf în limba contului („[Mina] Maria a ales 34 fotografii în Botez Theo (netrimisă încă)”, buton „Vezi selecția în Mina”); `unsentReminderFor` pe selecție ține minte versiunea, deci o nouă schimbare a clientului pornește din nou așteptarea; max. 100 de emailuri pe rulare
- `email.service.js`: `sendUnsentSelectionReminderEmail` (RO/EN)
- Verificare: teste 224/224, funcțiile se încarcă local, „Successful create operation”. La publicare nu exista nicio selecție netrimisă cu poze (Botez Theo: „123” și „lapadus daniel” trimise, „Test verificare” goală; Nunta Madalina arhivată), deci primul email real apare la prima selecție netrimisă a unui client — de confirmat atunci

### 2026-12-18 — Autentificare cu Google (publicat)

- Commits `8c297da`, `99d336d`, branch `feature/google-sign-in`; hosting publicat după „Da, publică”
- Cod: `authService.signInWithGoogle` (fereastră Google, redirecționare dacă e blocată; cont nou = același profil ca formularul: Free, limbă, `setariFotografi`); `GoogleSignInButton.jsx` pe `/register` (cu Termeni/Confidențialitate) și `/login`; `App.jsx` neatins (contul nou trece prin `onRegister`, cel existent prin `onLogin`); CSP: `apis.google.com` în script-src/connect-src, frame-src `'self'` + firebaseapp.com + accounts.google.com; `.env` local: `VITE_FIREBASE_AUTH_DOMAIN=cloudbymina.com` (notat în `.env.example`)
- Consolă (Chrome, contul lui Daniel): Firebase Auth → Google pornit (nume public „Mina”, suport lapadusdaniel@gmail.com); domeniu autorizat cloudbymina.com (lipsea); Google Cloud: client OAuth cu origin `https://cloudbymina.com` și redirect `https://cloudbymina.com/__/auth/handler`; branding cu linkuri (acasă, /confidentialitate, /termeni), email dezvoltator, verificat și publicat; aplicația „In production”, External. „Essential Contacts” amânat (decizia lui Daniel)
- Corectură: `reg.tagline` „pentru fotografi din România” (era „fotografii” = poze)
- Verificare: teste 224/224, build PASS; live pe /login: butonul apare, apăsarea duce la Google („Sign in to continue to Mina”, redirect_uri cloudbymina.com/__/auth/handler), fără erori CSP; intrarea efectivă cu un cont Google o testează Daniel

### 2026-12-22 — Bară mică de cookies în galeriile clienților (publicat)

- Commit `1585e52`, branch `fix/small-consent-in-galleries`; hosting publicat după „Da, publică”
- Pe telefon, mesajul despre cookies acoperea cam o treime din ecran, peste copertă și poze. Pe `/g/…` și `/gallery/…` e acum o bară de 53 px jos, cu „Refuz” și „Accept” la fel de vizibile (`AnalyticsConsent.jsx/.css`); restul site-ului păstrează mesajul mare
- Pastila de favorite, confirmările, săgeata „sus”, descărcarea și numărul de fotografii urcă deasupra barei cât e deschisă (`--consent-bar-height`)
- Verificare: teste 224/224, build PASS; local, telefon simulat și 1440 px, plus live pe galeria AAST: bara apare, „Refuz” o închide, alegerea se ține minte, Google Analytics nu pornește

### 2026-12-23 — Descărcarea ZIP nu mai umple memoria telefonului (publicat)

- Commit `c3ee601`, branch `fix/zip-memory-phone`; hosting publicat după „Da, publică”
- Un client a primit „Of, nu mai merge!” în Chrome pe Android la descărcarea galeriei AAST (316 poze, 724 MB). Cauza probabilă: arhiva se aduna în memoria paginii, până la 512 MB, plus o copie la salvare
- `zip-download.js`: pozele rămân în Blob-ul lor (browserul le poate ține pe disc), în memorie stau doar antetele; pe telefon arhivele au cel mult 256 MB (3 pentru AAST); o poză care nu se poate citi nu mai strică arhiva. `ClientGallery.jsx` neatins
- Verificare: teste 226/226, build PASS; Chrome pe Mac, 316 poze de test: memoria paginii 964 MB → 160 MB; 1.000 de poze × 5 MB: maximum 172 MB, 20 de arhive valide; live pe AAST la mărime de telefon: oprit după 14 poze, arhiva are 14
- Neverificat pe un telefon real. Observat live: circa 1,7 s de poză, una câte una (cam 9 minute pentru 316)

### 2026-12-23 — Descărcare ZIP de circa 6 ori mai rapidă (publicat)

- Commit `a1defd9`, branch `feature/faster-zip-download`; hosting publicat după „Da, publică”
- În galeria clientului se descarcă 6 poze deodată (`ZIP_PARALLEL_DOWNLOADS`, `loadItem` în `download-queue.js`), adăugate în arhivă tot în ordine; „Oprește” le anulează pe toate. Modificare mică în `ClientGallery.jsx`, cu acordul lui Daniel
- Măsurat pe Worker: 1,64 s/poză una câte una, 0,46 s cu 4, 0,29 s cu 6; limita de cereri e pe fișier, deci nu e atinsă
- Verificare: teste 228/228, build PASS; local, telefon simulat, toată galeria AAST: 316/316 poze în 86 s, 3 arhive valide, cu oprire și reluare; live: 31 de poze în circa 10 s, arhiva are 31, fără erori. Neverificat pe un telefon real

### 2026-12-23 — Un singur ZIP, făcut de server (publicat)

- Commit `767c80f`, branch `feature/server-zip`; Worker (versiunea `0c6375c5`), hosting și `askMinaAssistant` publicate după „Da, publică”
- De ce: în Chrome pe iPhone, arhiva 2 voia să înlocuiască arhiva 1 nesalvată („Începi o nouă descărcare?”), iar 30 din 316 poze nu s-au descărcat (cauză neconfirmată, probabil memoria)
- Worker: `POST /zip-link` (aceleași verificări de acces ca pozele, inclusiv parola) dă un link semnat, valabil 2 ore; `GET /zip/{galerie}/{nume}.zip` trimite arhiva direct din B2, cu mărimea anunțată (`worker/zip-stream.js`, ZIP64 peste 4 GB). O poză care nu se poate citi oprește arhiva, nu lipsește pe ascuns
- Pagina: `server-zip.js` + `ClientGallery.jsx`; dacă serverul nu răspunde, pagina face ZIP-ul ca înainte. Se oprește din `ZIP_DOWNLOADS` în `worker/wrangler.toml`. Statistica se numără la pornire
- Cloudflare Workers Paid (5 $/lună) activat de Daniel pe 23 dec 2026; pe Free, Worker-ul nu se poate publica (`cpu_ms`) și ZIP-urile nu ar merge. `deploy:worker` rulează cu Node 22 (wrangler nu merge cu Node 23.6)
- Verificare: teste 237/237, build PASS; galerie de test de 5 GB în runtime-ul Cloudflare local: 1.000/1.000 poze; live, AAST: un ZIP, 316/316 poze, 565 MB, 86 s; butonul de pe site, la mărime de telefon, pornește descărcarea și pagina rămâne deschisă. Neverificat pe un telefon real

### 2026-12-23 — Ștergere în masă rapidă (publicat)

- Commit `99647b1`, branch `feature/fast-bulk-delete`; Worker (versiunea `128d4f21`) și hosting publicate după „Da, publică”
- De ce: „Selectează tot” + ștergere mergea poză cu poză, cu 3 ștergeri pe rând pentru fiecare; în plus, numărul de poze și spațiul galeriei rămâneau greșite (scădeau cu o singură poză)
- Worker: `POST /delete-photos` (doar proprietarul, doar originale din galeria lui, max 200 de poze pe cerere) șterge originalele și copiile cu un singur apel B2 (`worker/bulk-delete.js`); ce refuză B2 se reîncearcă fișier cu fișier, câte 6. Spațiul folosit scade o singură dată pe cerere
- Pagina: grupuri de 100 (`src/modules/media/bulk-delete.js`), folosite la o poză, la selecție și la ștergerea unui folder; dacă ruta nu răspunde, șterge separat, câte 6. Numărul de poze greșit se corectează la deschiderea galeriei; după ștergerea copertei, următoarea încărcare alege alta; pozele rămase sunt anunțate
- Verificare: teste 244/244, build PASS; semnătura cererii către B2 e identică cu cea a bibliotecii Amazon; live: ruta cere autentificare (401), fișierele de pe site sunt identice cu build-ul
- Neverificat: o ștergere reală în B2 și butonul din dashboard (cer login)

### 2026-12-27 — Panoul de admin: acțiuni reale și cifre corecte (publicat)

- Commit `561f51d`, branch `feature/admin-actions`; funcțiile `adminSetUserSuspended`, `adminDeleteUser` (noi), `deleteMyAccount`, `getAdminAuthUserIds`, `askMinaAssistant` și hosting publicate după „Da, publică”
- De ce: „Suspendă” schimba doar o etichetă, „Șterge cont” lăsa logarea, galeriile, pozele și abonamentul, iar mesajul global nu apărea nicăieri
- Suspendare: blochează logarea în Firebase Auth și închide sesiunile (Worker-ul refuză imediat; un dashboard deschis, în cel mult o oră). Galeriile clienților rămân online, abonamentul Stripe nu se oprește
- Ștergere din admin: aceeași ștergere completă ca la „Șterge contul”, cu emailul contului scris de mână; propriul cont și alți admini sunt refuzați. Se șterge acum și `setariFotografi/{uid}`
- Mesaj global (RO și opțional EN) și anunț de mentenanță în dashboard (`PlatformNotice.jsx`, `adminSettings/platform`)
- Cifre: planul real al fiecărui cont, planuri date manual, cost Cloudflare 5 $, abonamente în EUR convertite, curs BNR (`curs.bnr.ro`, păstrat 6 ore), poze din verificarea de noapte; meniul panoului apare și pe telefon
- Verificare: teste 253/253, build PASS; pagină locală de probă cu date inventate, calculator și telefon; live: 2 Free și 2 Start, cost 25,03 lei, funcțiile refuză cererile neautentificate, fără erori ale paginii
- Neverificat: suspendarea și ștergerea pe un cont real; mesajul global live (nu a fost trimis niciunul)

### 2026-12-27 — Admin: planul cel mai mare, emailuri despre plăți, istoric (publicat)

- Commit `5a3f510`, branch `feature/admin-plans-alerts`; 12 funcții (noi: `adminSetUserPlan`, `adminSetUserRole`), Worker `620d0646-6698-4922-9dfa-575fb9ec3898` și hosting, publicate după „Da, publică”
- De ce: un plan dat manual trecea peste abonamentul plătit (și „Free” manual bloca un client plătitor), iar planul manual nu putea fi scos
- Acum se aplică cel mai mare dintre planul manual și cel plătit: Functions, Worker, dashboard, panou. „Scoate planul manual” șterge `adminOverrides/{uid}`
- Emailuri pe hello@cloudbymina.com (`billing-alerts.service.js`): abonament nou / încheiat, plată eșuată / contestată, eveniment Stripe neprocesat (o singură dată pe eveniment, `failureAlertAt`)
- Overview: avertisment dacă verificarea de noapte are peste 48 h; promovarea la admin cere emailul contului
- Istoric în `adminActions` (scris și citit doar prin Functions); la ștergerea unui cont se scoate emailul lui din istoric
- Verificare: teste 260/260, build PASS; probă locală cu date inventate; live: fișiere identice cu `dist`, funcțiile refuză cererile neautentificate, webhook 400 fără semnătură, cifrele din panou și planul din Cont corecte
- Neverificat: email pornit de o plată reală; schimbarea unui plan sau rol pe un cont real
- Observat: `/settings` deschis direct, cu o galerie rămasă activă, poate rămâne pe „Se încarcă galeria…” până la un clic în meniu (nereparat)

### 2026-12-27 — „Cont” și „Brand” nu mai așteaptă ultima galerie (publicat)

- Commit `ca05016`, branch `fix/account-page-loading`; doar hosting, publicat după „Da, publică”
- De ce: cu o galerie rămasă deschisă, `/settings` și `?tab=brand` deschise direct rămâneau pe „Se încarcă galeria…”, pentru că redeschiderea rulează doar în Galerii. La fel un cont fără galerii, cu un id de galerie rămas în browser
- Verificare: teste 260/260, build PASS, probă locală cu date inventate (Cont, Brand, Galerii, cont fără galerii); live: galerie deschisă, apoi Cont, Brand și înapoi în Galerii (galeria se redeschide)

### 2026-12-28 — Dashboard: poze amestecate între galerii, încărcare, selecții, listă (publicat)

- Commit `c75b507`, branch `fix/dashboard-review`; hosting și `askMinaAssistant`, publicate după „Da, publică”
- De ce: două galerii deschise repede una după alta puteau arăta pozele primei galerii în a doua (reprodus live). Acum contează doar ultima deschisă (`open-guard.js`), iar ștergerea refuză poze din altă galerie
- Încărcare: avertisment la închiderea paginii (`useUnloadWarning.js`), bară de progres și în listă, Brand și Cont (`UploadStatusBar.jsx`)
- Selecții: „Șterge” ia doar galeriile vizibile; selecția de poze se golește la schimbarea folderului; apăsarea lungă nu se mai anulează singură, derularea nu selectează (`press-select.js`)
- Pozele și folderele trase peste lista de galerii se încarcă după crearea galeriei; mesaje când restaurarea sau mutarea în coș eșuează (limita Free inclusă)
- Listă: filtre pe un rând, detalii vizibile pe telefon (`GalleryList.css`); „Start” în loc de „Esential”; texte rămase în română traduse în engleză
- Verificare: teste 266/266, build PASS, probă locală cu date inventate (calculator, 375 px, engleză); live: fișiere identice cu `dist`, cazul cu pozele amestecate refăcut și corect, filtre, selecție ascunsă, numele planului
- Neverificat: telefon real, încărcare reală până la server, foldere trase peste listă

### 2026-12-28 — Galeria clientului: inimi pierdute, alt dispozitiv, Înapoi, galerie închisă (publicat)

- Commit `eed7f25`, branch `fix/client-gallery-review`; hosting și `askMinaAssistant`, publicate după „Da, publică”. `ClientGallery.jsx` (protejat) modificat cu acordul lui Daniel
- De ce: clienții nu pot citi selecția din Firestore (doar proprietarul poate), deci inimile apăsate repede se suprascriau (6 apăsate, 4 salvate), iar refuzurile serverului nu apăreau nicăieri
- Salvare: o singură cerere odată, cu starea cea mai nouă (`selection-sync.js`); nimic nu se salvează înainte să se încarce selecția veche; mesaje la eșec
- „Continuă pe alt dispozitiv”: link personal cu cheia selecției după `#` (`selection-link.js`); un nume folosit deja e explicat în dialog
- Înapoi închide poza (`useBackToClose.js`); galerie închisă cu contactele fotografului și „Încearcă din nou” la erori (`GalleryUnavailable.jsx`)
- Email verificat, comentariu la trimitere, pozele șterse nu mai sunt numărate, texte în engleză
- Verificare: teste 275/275, build PASS, probă locală cu date inventate (375 px); live, neconectat: fișiere identice cu `dist`, galerie, foldere, Înapoi și X la poză, pagina de galerie închisă
- Neverificat: selecție reală pe serverul live, telefon real, contactele pe o galerie reală expirată
- Rămas: fără internet chiar la deschiderea linkului, `GallerySlugRouter` din `App.jsx` duce la prima pagină

### 2026-12-28 — Galeriile noi refuzau selecțiile și recenziile clienților (publicat)

- Commit `32a1016`, branch `fix/selections-new-galleries`; funcțiile `saveGallerySelection`, `getGallerySelectionAccess`, `finalizeGallerySelection`, `submitGalleryReview`, publicate după „Da, publică”
- De ce: `isGalleryOpenForClientSelection` cerea `publicShareRequired === false`, iar `createGallery` nu scrie deloc câmpul. Găsit la proba cu o selecție reală; galeriile active ale lui Daniel create din 22 dec 2026 erau afectate (4)
- Acum e refuzată doar o galerie cu `publicShareRequired === true`, ca în Worker; nu s-a modificat nicio galerie
- Verificare: teste 275/275 (cazul fără câmp e acoperit), build PASS. Live, cu galeria „Test Mina”, neconectat: 12 imagini trase peste listă încărcate; 7 inimi apăsate repede, 7 salvate și după reîncărcare; alt dispozitiv: numele e explicat ca folosit, linkul personal regăsește selecția și o modifică; dashboardul arată 8 selectate
- „Test Mina” e în coș, cu o selecție netrimisă; se șterge singură după 30 de zile
- Neverificat live: trimiterea selecției, recenzia, un telefon real

### 2026-12-28 — Probă live: trimiterea selecției și recenzia (fără schimbări de cod)

- Galeria „Test Mina”, client neconectat: 3 poze trimise cu comentariu, selecția rămâne blocată și după reîncărcare; emailul „Selecție finalizată” a ajuns; dashboardul arată „Finalizată” și comentariul; „Permite modificări” o redeschide, iar clientul adaugă a patra poză
- Recenzia e acceptată de server („Recenzia a fost trimisă”), dar dashboardul live nu are unde să o arate și nu pleacă email. Secțiunea există doar pe `feature/gallery-reviews-share`
- „Test Mina” e din nou în coș. Neverificat: un telefon real

### 2026-12-28 — Recenziile clienților în dashboard și pe email (publicat)

- Commit `78f3a51`, branch `feature/reviews-dashboard`; funcțiile `submitGalleryReview`, `askMinaAssistant` și hosting, publicate după „Da, publică”
- Recenziile se salvau, dar nu se vedeau nicăieri. Acum: butonul „Recenzii” lângă „Selecții” (apare după prima recenzie, inclusiv cele vechi) și un email la fiecare recenzie nouă; un email nereușit nu blochează recenzia
- Pe telefon, la galeriile cu selecții sau recenzii, butoanele din antet se așază pe două rânduri (înainte setările ieșeau din ecran)
- Verificare: teste 279/279, build PASS, fișierele live identice cu `dist`; live cu „Test Mina”: recenzia mai veche apare în panou, una nouă e acceptată; galeria e din nou în coș
- Găsit la probă: fiecare recenzie apare cu o stea, deși clientul nu dă note (serverul transformă lipsa notei în 1); reparația e pe altă ramură, nepublicată

### 2026-12-28 — Recenzii fără steaua falsă, galeria goală refăcută (publicat)

- Commit-uri `ccf3ef7`, `ccb4ff4`, branch `fix/review-rating-empty-gallery`; `submitGalleryReview` și hosting, publicate după „Da, publică”
- Clientul nu dă note, dar serverul salva lipsa notei ca 1; acum nu se mai salvează, iar stelele nu apar nici la recenziile vechi, nici în email
- Galeria goală: buton cu contur auriu și iconiță în loc de emoji. Antetul galeriei pe telefon: butoane de aceeași mărime, iconițele împreună
- Verificare: teste 278/278, build PASS, fișierele live identice cu `dist`; live cu „Test Mina”: recenzie nouă fără stea în panou și în email; galeria e din nou în coș
- Neverificat: un telefon real

### 2026-12-28 — Planurile 2027 și galerii fără expirare (publicat)

- Commit-uri `64aa587`, `cc0f2d6`, branch `feature/plans-2027`; toate funcțiile, Worker-ul și hosting, publicate după „Da, publică”
- Planuri: Free 15 GB, Start 100 GB (29 lei), Pro 500 GB (59 lei), Studio 1,5 TB (99 lei); „Nelimitat” nu mai există. Un test verifică că niciun plan plin nu costă mai mult decât aduce
- Planurile plătite: galerii pe 1, 3, 12 luni, o dată aleasă sau fără expirare (implicit); Free: 1 sau 3 luni. La oprirea abonamentului galeriile primesc 3 luni, iar la reluare revine alegerea dinainte
- Prima publicare a Worker-ului a pornit cu limitele vechi, fiindcă `worker/wrangler.toml` le suprascrie pe cele din cod; corectat și republicat imediat, iar testul citește acum și fișierul acesta
- Verificare: teste 285/285, build PASS, 27 de fișiere live identice cu `dist`; live: prețurile de pe landing și din cont, „Test Mina” trecută pe „Fără expirare” și deschisă ca un client neconectat; galeria e din nou în coș
- Neverificat: o plată reală, verificarea de noapte cu regulile noi, un telefon real

### 2026-12-29 — Email la fiecare cont nou (publicat)

- Commit `7e2482f`, branch `feature/new-account-alert`; publicată doar funcția `sendWelcomeEmail`, după „Da, publică”
- La orice cont nou (email sau Google) pleacă un email către hello@cloudbymina.com: nume, studio, email, cum s-a înscris, limba, data și link spre admin. O eroare aici nu oprește bun venitul
- Verificare: teste 288/288, build PASS, publicare reușită, funcția activă
- Neverificat: un email real, se vede la prima înscriere

### 2026-12-29 — Fereastra „Setări galerie” (publicat)

- Commit `2a75d3d`, branch `fix/gallery-settings-window`; publicat hosting, după „Da, publică”
- Rândul de file (Principal, Favorite…) era strivit la 12 px când conținutul era lung; acum se derulează doar conținutul. Explicațiile stau sub câmpul lor, fiecare filă se deschide de sus, iar fereastra (și „Galerie nouă”) are stilul fin din dashboard (`GallerySettingsFineArt.css`)
- Verificare: teste 288/288, build PASS, fișierele live identice cu `dist`; live pe contul lui Daniel: toate cele 5 file, rândul la 47 px, nimic salvat în galerie
- Neverificat: un telefon real

### 2026-12-29 — Pe telefon, prima atingere deschide poza (publicat)

- Commituri `bb0e373`, `bed1f97`, branch `fix/first-tap-opens-photo`; publicate hosting și `functions:askMinaAssistant`, după „Da, publică”
- Cauza: la prima atingere apăreau butoanele de pe poză (hover), iar iPhone-ul consuma atingerea pe ele. Pe ecranele tactile grila nu mai reacționează la hover, iar butoanele invizibile nu mai primesc atingeri; inima și descărcarea sunt în poza deschisă. Doar stiluri, în `ClientGalleryFineArt.css`; `ClientGallery.jsx` neatins
- Texte corectate: „Deschide o fotografie și apasă inima…” (RO/EN) și ghidul „Ajutor”
- Verificare: teste 288/288, build PASS, fișierele live identice cu `dist`; atingeri simulate live (telefon, tabletă): nimic nu apare peste poză și poza se deschide; pe calculator butoanele apar ca înainte la mouse
- Neverificat: un iPhone real (simularea nu reproduce dubla atingere)

### 2027-01-01 — Datele de facturare înainte de plată + adresele /ro și /en (publicat)

- PR 98 (`0ae56ed`) și PR 99 (`19ea035`) unite pe `release/facturare-si-adrese-limba` (`f5888ae`) și publicate împreună, după „Da, publică”: `firestore:rules`, functions (`createCheckoutSession`, `changeSubscriptionPlan`, `createAddonCheckoutSession`, `onStripeWebhook`, `askMinaAssistant`), hosting
- Plata: formularul de facturare apare înainte de butonul de plată, iar serverul refuză plata (abonament nou, upgrade, add-on) dacă lipsesc datele. „Reg. Com.” e opțional pentru firmele din afara României
- `/en` (EUR) și `/ro` (RON): adrese fixe cu titlu, descriere și canonical proprii, legate în `sitemap.xml`; `/` alege limba ca înainte
- Prima încercare de publicare a regulilor s-a oprit fără mesaj păstrat; a doua a trecut
- Verificare: teste 296/296, build PASS, eslint 0; fișierele live identice cu `dist`; `/en`, `/ro`, `/` și butonul de limbă probate live; funcțiile răspund; în contul lui Daniel panoul de plată arată datele de facturare și blochează plata în timpul modificării (nimic salvat sau plătit)
- Neverificat: o plată reală cu factură SmartBill; o firmă străină fără „Reg. Com.” în SmartBill
- De făcut: în Search Console, retrimis sitemap-ul și cerută indexarea pentru `/en` și `/ro`
