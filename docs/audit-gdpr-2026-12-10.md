# Audit GDPR + protecție la copiere — Mina, 10 dec 2026

Verificat în cod (branch `feature/gallery-categories`, identic cu live) și printr-un test real, doar de citire, pe baza de date de producție.

## 🔴 Critic

### 1. Oricine poate lista toate galeriile, fără login
Test făcut azi, fără autentificare, cu cheia publică din site: baza de date a întors **toate cele 8 galerii active** (inițial am raportat greșit 210, din cauza unei paginări numărate de mai multe ori): nume, slug, copertă, lista de poze (`poze`), date eveniment, vizualizări.
Pozele în sine nu se puteau descărca: Worker-ul cere tokenul de partajare din linkul trimis clientului (`?st=`), verificat pe 10 dec. Se vedeau însă numele galeriilor, datele evenimentelor și lista de fișiere.

**✅ Reparat și publicat pe 10 dec 2026** (commit `b2912d1`): listarea fără login e refuzată; galeriile se deschid în continuare după link. Asta e și riscul de „clonare” cel mai real: cineva poate aspira toate galeriile clienților tăi.

- Cauza: în `firestore.rules`, `allow read` pe `galerii`, `slugs`, `profiles`, `photographerSites` include și **listarea**, nu doar citirea unui document după link.
- GDPR: art. 32 (securitatea prelucrării). Pozele de la nunți/botezuri sunt date personale ale clienților fotografilor; Mina e persoană împuternicită.
- Reparație: `get` rămâne public (linkul funcționează), `list` doar pentru proprietar/admin; căutarea după slug limitată la 1 rezultat. O singură linie de cod de adăugat în `site.service.js` (`limit(1)`).

### 2. „Șterge contul” nu șterge nimic în afară de login
`Settings.jsx` apelează doar `auth.currentUser.delete()`. Nu există nicio funcție care să curețe restul.
Rămân: galeriile, **pozele din B2**, `users/{uid}`, profilul, selecțiile și, cel mai grav, **abonamentul Stripe continuă să încaseze**.
Mesajul de confirmare promite: „Toate galeriile și pozele tale vor fi șterse permanent”.

- GDPR: art. 17 (dreptul la ștergere) + informare înșelătoare; consumator: încasare după ștergerea contului.
**✅ Reparat și publicat pe 10 dec 2026** (commit `c2e0a53`). Rămâne de făcut o ștergere reală pe un cont de test.

- Reparație: funcție `deleteMyAccount` (server) care anulează abonamentul Stripe, mută galeriile la ștergere (B2 + Firestore), șterge `users`, `profiles`, `subscriptions`, apoi contul de login. Facturile se păstrează (obligație legală contabilă, 10 ani).

## 🟠 Important

### 3. Politica de confidențialitate nu-i numește pe toți furnizorii
**✅ Reparat și publicat pe 10 dec 2026** (commit `768d861`), împreună cu clauza anti-copiere din Termeni (6.2, 6.3).

Lipsesc **OpenAI** (butonul „Ajutor” trimite întrebările fotografului la OpenAI, SUA) și **SmartBill** (date de facturare). Transferul în SUA e descris vag („alte jurisdicții”); de numit cadrul UE–SUA (Data Privacy Framework) / clauzele contractuale standard.

### 4. Fonturi Google încărcate de pe serverele Google
**✅ Reparat pe 10 dec 2026:** fonturile sunt găzduite pe site (@fontsource), iar CSP-ul blochează orice cerere rămasă către Google (importurile din fișierele protejate `ClientGallery.jsx` și `PhotographerSite.css`).

`index.html` (și CSS-uri) încarcă fonturile de la `fonts.googleapis.com`: IP-ul fiecărui vizitator ajunge la Google fără consimțământ. În Germania a dus la amenzi (LG München, 2022). Reparație: fonturile găzduite pe cloudbymina.com (rapid și mai repede la încărcare). Atinge `LandingPage.css` (protejat) — cere OK.

### 5. Date care rămân după ștergerea galeriei
**✅ Reparat pe 11 dec 2026** (curățarea de noapte, `data-retention.service.js`).

La curățarea automată (după 30 de zile în coș) se șterg pozele și documentul galeriei, dar rămân `gallerySelections` (numele clienților), `galleryReviews`, `gallerySecrets`.

### 6. Mesajele din formularul de contact se păstrează la nesfârșit
**✅ Reparat pe 11 dec 2026** (curățarea de noapte, `data-retention.service.js`).

`contactMessages` (nume, email, telefon). De stabilit o perioadă (ex. 24 luni) și o curățare automată.

## 🟡 De făcut, mai mic

7. **Export de date** (portabilitate, art. 20): acum doar pe email. E acceptat legal; un buton „Descarcă datele mele” ar fi un plus.
8. **Registrul prelucrărilor** (art. 30) și **DPA** (acord de persoană împuternicită) descărcabil pentru fotografi. Termenii acoperă art. 28, dar fotografii profesioniști vor cere un DPA separat.
9. **Procedură de incident** (art. 33: notificare ANSPDCP în 72 h) — o pagină internă scurtă.
10. Lista de sub-împuterniciți publicată (cerută de art. 28(2)) — poate fi secțiunea 5 din politică, completată.

## ✅ Ce e deja bine
- Google Analytics pornește doar după „Accept” (banner cu refuz egal).
- IP-urile pentru limitarea încercărilor sunt păstrate doar ca hash, nu în clar.
- Parolele galeriilor: hash, token 24 h, limită pe IP și globală; `gallerySecrets` nu e citibil din browser.
- `users/{uid}`, facturile, abonamentele nu pot fi listate public (testat: refuzat).
- Galeriile expiră (3 luni implicit, max 12) și se curăță automat din B2.
- Politica numește rolul Mina (persoană împuternicită), drepturile, ANSPDCP.
- Headere de securitate bune (CSP, X-Frame-Options DENY, nosniff).

## Protecție la copiere („să nu poată fi clonat”)

**Site-ul / aplicația:** codul din browser nu poate fi ascuns 100% de nicio aplicație web. Ce contează:
- ✅ Codul e minificat și fără source maps (verificat: 0 fișiere `.map` în build).
- ✅ Logica valoroasă (plăți, limite, parole, emailuri, facturi, stocare) e pe server (Functions + Worker) — nu se poate copia din browser.
- ✅ `X-Frame-Options: DENY` — site-ul nu poate fi pus în iframe pe alt domeniu.
- ⚠️ **Termenii nu interzic copierea platformei.** De adăugat: interdicția de copiere, decompilare, scraping/extragere automată, revânzare; drepturile asupra mărcii „Mina”, design, cod aparțin LAPADUS S.R.L.
- ⚠️ Marca „Mina” nu e înregistrată (OSIM ~ 150–200 €/clasă; EUIPO 850 €). Asta te protejează real dacă cineva copiază numele/aspectul.

**Pozele clienților:**
- 🔴 Punctul 1 de mai sus este gaura principală — după reparație, o galerie se poate vedea doar cu linkul exact.
- ✅ Există filigran (watermark) opțional pe galerie și opțiunea de a dezactiva descărcarea originalelor.
- Parola pe galerie e de recomandat fotografilor pentru evenimente private (pozele sunt protejate de Worker, dar numele galeriei și lista de fișiere apar acum în listare).
- Click-dreapta blocat / captura de ecran nu pot fi oprite real; nu merită făcute.

## Ordinea propusă
1. Regulile Firestore (punctul 1) — mic, risc mic, impact mare. **Azi.**
2. Ștergerea contului completă (punctul 2) — funcție nouă + test.
3. Politica de confidențialitate + clauza anti-copiere în Termeni (RO + EN).
4. Fonturile găzduite local.
5. Curățarea datelor rămase (5, 6).
