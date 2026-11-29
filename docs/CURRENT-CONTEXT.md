# Context curent — Mina

> Ultima actualizare: 29 noiembrie 2026
> Proiect activ: `/Users/daniellapadus/Desktop/mina-v1`
> Live: `https://cloudbymina.com`

## Stare pe scurt

Mina este funcțională și publicată. Prioritatea curentă este rafinarea experienței premium a clientului și verificarea ei cu o galerie reală, mare. Diferențiatorul urmărit față de Google Drive este prezentarea fotografiilor, brandingul fotografului, selecțiile, livrarea și descărcarea fără fricțiune.

## Schimbări publicate recent

- `e735d79` (29 nov 2026) — limită globală pe galerie pentru încercările de parolă, dependențe reparate, `og:image` pentru preview social. Branch `feature/launch-hardening`.

- `5ab1b1d` — Site-ul meu refăcut ca portofoliu editorial; editor și preview publicate.
- `5c6a7ef` — eliminare artefacte QA și filtrare utilizatori de test din Admin.
- `09d859b` — planurile setate din Admin sunt respectate în întregul flux al galeriei.
- `ae014fe` — redenumirea folderului inițial nu îl mai face să dispară.
- `c5035d3`, `dabdefd` — foldere selectabile, acțiuni lângă taburi și meniu contextual.
- `9569d77`, `74c012a` — Google Analytics 4 cu consimțământ și CSP compatibil; measurement ID `G-08G8W36T7M`.
- `ecb83d1`, `7ac7506`, `61a8e70` — acțiuni foto și încărcarea imaginilor rafinate.
- `f06b368`, `6fee0a1` — scroll continuu între foldere în galeria clientului și corectarea revenirii nedorite în partea de sus.
- `6091801` — limitarea memoriei folosite de lightbox pentru galerii mari.
- `72259b6` — manager de descărcări mai rezistent.
- `1a80b18` — experiență fullscreen premium pe mobil și desktop: controale care se ascund, contor foto și acțiuni favorite/download.

Ultima verificare pentru schimbarea fullscreen: 62 teste și build reușite, apoi deploy Firebase Hosting reușit și verificat pe `cloudbymina.com`.

## Decizii de produs și preferințe

- Se lucrează incremental: se prezintă clar o schimbare, se obține acordul, apoi se implementează și se publică.
- Nu se face un redesign mare dintr-o singură mișcare.
- Aspectul trebuie să fie premium, curat și centrat pe fotografie; controalele nu trebuie să concureze vizual cu imaginile.
- Mockup-ul editorial propus pentru galeria clientului a fost respins; nu se implementează acea direcție.
- Calitatea percepută a imaginilor este critică. Nu se acceptă thumbnails blurate în demonstrații sau în produs.
- Următorul test important este cu un eveniment mare încărcat de Daniel: calitate, viteză, memorie, scroll continuu și descărcare.
- Automatizarea trimiterii selecției după inactivitate a fost discutată, dar amânată; 2 ore a fost considerat prea puțin.

## De verificat înainte de lansare

1. Test real cu o galerie mare pe laptop și mobil.
2. Confirmarea calității imaginilor în grid și fullscreen, nu doar prin teste automate.
3. Verificarea completă a download-urilor și a contorului de descărcări din dashboard.
4. Uniformizarea textelor rămase în engleză din galeria clientului (`Favorites`, `Share`).
5. Eliminarea textelor vechi/placeholder din setări dacă mai apar (`MVP`, watermark „în etapa următoare”).
6. Previzualizări sociale Open Graph specifice galeriei, dacă lansarea nu trebuie grăbită.

## Securitate — audit 29 august 2026

- Remedierea prioritară pentru sincronizarea cotei de stocare este publicată și verificată live.
- `updateStorageUsed` nu mai acceptă tokenul Firebase al utilizatorului; endpointul cere un secret intern comun Firebase Functions / Cloudflare Worker.
- Worker-ul oprește operația și elimină obiectul încărcat dacă sincronizarea cotei eșuează, inclusiv când secretul lipsește sau este respins.
- Verificări locale reușite: 64/64 teste, build reușit și lint fără erori (7 avertismente React Hooks deja existente).
- `STORAGE_SYNC_SECRET` este configurat în Firebase Secret Manager și în Cloudflare Worker, fără a fi salvat în Git.
- Deploy-ul coordonat a reușit pentru funcția `updateStorageUsed` și Worker-ul Cloudflare, versiunea finală `14bfc3e3-f659-4754-8457-ad15032fe869`.
- Verificare live: apelul direct fără secret primește `403 Forbidden`, iar `npm run qa:worker` a raportat `QA Worker E2E PASSED`.
- Protecția media pentru galeriile cu parolă este publicată și verificată live: Worker-ul cere tokenul de sesiune emis după parola corectă pentru listă, thumbnails, medium și originale.
- Tokenul galeriei este transmis prin headerul `X-Gallery-Unlock`, nu în URL, iar răspunsurile deblocate folosesc cache privat.
- Verificarea parolei este limitată la 10 încercări pe galerie și IP într-o fereastră de 15 minute; endpointul intern Worker–Firebase cere și `STORAGE_SYNC_SECRET`.
- Endpointul media intern rulează în Firebase Functions generația 2 pentru a folosi exact aceeași valoare HMAC ca funcțiile care emit și verifică tokenul; valoarea secretului nu este normalizată cu `trim()`.
- Verificări: 66/66 teste, build reușit, lint fără erori (7 avertismente existente) și `QA Worker E2E PASSED` pe o galerie temporară protejată, curățată automat.
- Worker live: versiunea `c5f09b2d-d867-4ab6-a8e6-9b20b8541205`.
- Protecția anti-spam pentru selecții și recenzii publice este publicată: browserul folosește funcțiile `saveGallerySelection` și `submitGalleryReview`, iar scrierile publice directe sunt blocate de Firestore Rules.
- Selecțiile validează pe server galeria, sesiunea clientului, starea finalizată și payload-ul; limita este maximum 3000 de chei unice per selecție, cu limitare de frecvență pe galerie/client/IP.
- Recenziile validează pe server galeria și activarea recenziilor, includ honeypot și permit maximum 3 trimiteri/oră/IP, cu minimum 60 de secunde între trimiteri.
- Colecția internă `publicWriteRateLimits` este inaccesibilă clienților. Endpointurile live resping payload-uri invalide cu `400 INVALID_ARGUMENT`.
- Verificări finale: 66/66 teste, build reușit, lint fără erori (7 avertismente existente), Functions/Hosting/Firestore Rules publicate; regulile compilează fără avertismente.
- Commit securitate: `b8f276e`.
- Auditul final a întărit `saveGallerySelection`: galeria și sesiunea sunt verificate înaintea oricărei scrieri de rate-limit; crearea este limitată la 20 selecții noi/oră per galerie/IP, iar actualizarea la 1000/oră per client, minimum 150 ms între salvări.
- Commit suplimentar: `ae63e20`. Preflight live: 27/27 variabile, 66/66 teste, build reușit, `npm audit --omit=dev` cu 0 vulnerabilități și `QA Public PASSED` pe desktop și mobil.
- Verificare live: o galerie inexistentă primește `403 PERMISSION_DENIED`, confirmând că este respinsă înaintea rate-limit-ului. Testul live cu scriere și cleanup automat cere service-account; cheia nu este păstrată în proiect.

## Infrastructură confirmată

- Firebase project: `mina-v1-aea51`.
- Domeniu public: `cloudbymina.com`.
- Billing-ul Mina este legat la contul Google Cloud `014AB0-595068-975418` și era activ, fără cost în ultimele 30 de zile la verificarea din 14 august 2026.
- Alte conturi Google Cloud găsite nu sunt proiecte Mina; patru erau închise, iar unul era activ fără proiect și cu avertisment de plată. Nu presupune că au fost create de Codex.
- Migrarea parolelor a fost rulată pe live la 5 august 2026: 10 galerii verificate, 0 hash-uri legacy găsite, 0 erori.

## Reguli pentru continuitate

- După fiecare etapă publicată, actualizează acest fișier și `WORKLOG.md` în același commit sau imediat după el.
- Nu declara că o schimbare este publicată fără verificarea deploy-ului live.
- Testele automate confirmă comportamentul codificat, nu garantează singure experiența vizuală reală.
- Nu include chei API, parole, service-account JSON sau alte secrete în documentație ori Git.
- Păstrează modificările utilizatorului și nu include `.firebase/hosting.ZGlzdA.cache` în commit-uri.
