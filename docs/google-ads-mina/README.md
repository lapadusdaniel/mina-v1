# Campanie Google Ads — Mina (ciornă)

> Doar Mina / cloudbymina.com. Nu are legătură cu campania MFT din contul „Body Art Gym”.
> Pregătită pe 1 decembrie 2026, **creată în contul Mina (962-027-3984) pe 2 decembrie 2026, pe pauză**. Nu cheltuie nimic până nu o pornești.
>
> Ce s-a învățat la încărcare: interfața web cere coloana `EU political ads` = `No`; cuvintele negative la nivel de campanie dau „eroare internă” prin încărcare în masă, deci se adaugă din Cuvinte cheie → Cuvinte cheie negative (lista în `mina-cuvinte-negative.txt`). Google nu mai are setare de limbă pentru campaniile de căutare.

## Setări campanie

| Setare | Valoare |
|---|---|
| Nume | Mina - Cautare RO |
| Tip | Căutare (doar Google Search; fără Display, fără parteneri de căutare) |
| Locații | România + Republica Moldova, „persoane aflate în” locație |
| Limbă | Română |
| Buget | 20 lei/zi (~600 lei/lună) |
| Licitare | Maximizează clicurile, CPC maxim 3 lei; după ~15–20 de înregistrări → Maximizează conversiile |
| Conversie | `sign_up` din GA4 (`mina-v1-aea51`), marcat ca eveniment important și importat în Ads |
| URL final | https://cloudbymina.com/ (auto-tagging pornit) |
| Status | **Pauză** |

## Grupuri și cuvinte cheie (79)

Potrivire de expresie, plus câteva în potrivire amplă, ca Google să găsească și căutări înrudite.

- **Galerii clienți (18):** galerie foto online, galerii foto online, galerie foto clienti, galerie foto pentru clienti, galerie foto pentru fotografi, galerie online fotograf, platforma galerii foto, platforma fotografi, galerie foto cu parola, galerie foto privata, galerie foto profesionala, creare galerie foto online, galerie foto clienti fotograf, aplicatie galerie foto clienti, site galerie foto, galerie foto eveniment · amplă: galerie foto clienti fotograf, platforma livrare fotografii
- **Livrare poze (17):** livrare poze clienti, livrare fotografii clienti, trimitere poze clienti, trimitere fotografii clienti, cum trimit pozele clientilor, cum trimit pozele la client, trimite poze mari, trimitere poze mari, transfer poze clienti, transfer fotografii, partajare poze clienti, livrare foto online, livrare poze fotograf, stocare poze clienti, stocare foto online fotograf, stocare fotografii online · amplă: livrare fotografii clienti online
- **Selecție poze (10):** selectie poze client, selectie poze nunta, alegere poze album nunta, selectie fotografii album, clientul alege pozele, favorite poze client, proofing foto, proofing fotografi, aplicatie selectie poze, selectare poze pentru album
- **Nunți și evenimente (13):** galerie foto nunta, galerie foto nunta online, galerie foto botez, galerie foto botez online, poze nunta online, livrare poze nunta, trimitere poze nunta, galerie poze eveniment, galerie foto majorat, galerie foto cununie, album online nunta, poze botez online · amplă: galerie foto nunta clienti
- **Alternative (16):** pixieset, pic time, pictime, shootproof, zenfolio, smugmug, wfolio, alternativa pixieset, alternativa pic time, alternativa wetransfer, alternativa wetransfer fotografi, wetransfer fotografi, wetransfer poze, google drive fotografi, dropbox fotografi, alternativa google drive poze
- **Brand Mina (5):** cloudbymina, cloud by mina, mina galerii, mina galerii foto, mina fotografi

Numele concurenților apar doar în cuvintele cheie, nu și în textul anunțurilor. Așa e permis de Google.

## Cuvinte cheie negative (42, la nivel de campanie)

job, joburi, angajare, angajari, curs, cursuri, scoala, tutorial, aparat foto, camera foto, obiectiv, photoshop, lightroom, preset, editare poze, imagini gratuite, poze gratis, wallpaper, stock, shutterstock, google foto, google photos, icloud, iphone, android, telefon, whatsapp, facebook, instagram, printare, developare, album foto tiparit, rame foto, fotograf nunta pret, fotograf botez pret, pret fotograf, login, parola uitata, descarcare pixieset, pixieset login, pic time login, emag

Opresc clienții care caută un fotograf, pe cei care caută cursuri sau aplicații de telefon și utilizatorii existenți ai concurenței care vor doar să se logheze.

## Anunț adaptabil (același în fiecare grup)

**Titluri (max 30):** Galerii foto pentru clienți · Livrează pozele elegant · 15 GB gratuit, fără card · Galerii cu parolă · Clientul alege favoritele · Mina pentru fotografi · De la 19 lei pe lună · Stocare nelimitată 45 lei/lună · Un link, toată galeria · Făcut în România · Încearcă gratuit acum · Galerie online pentru nuntă · Selecții foto de la clienți · Livrare foto profesională · Galerii elegante, fără efort

**Descrieri (max 90):**
1. Încarci pozele, trimiți un link, clientul vede galeria și alege favoritele.
2. Începe gratuit cu 15 GB și 3 galerii active. Fără card. Planuri de la 19 lei/lună.
3. Galerii cu parolă, stocare sigură și design curat. Construit pentru fotografi.
4. Pentru nunți, botezuri și evenimente. Livrezi profesionist, fără bătăi de cap.

Cale afișată: `cloudbymina.com/galerii/fotografi`

## Extensii (se adaugă din interfață)

- **Sitelinkuri:** Prețuri → `https://cloudbymina.com/#preturi` · Funcționalități → `/#features` · Creează cont gratuit → `/register` · Contact → `/#contact`
- **Înștiințări (callouts):** 15 GB gratuit · Fără card · Galerii cu parolă · Selecții favorite · Suport în română · Plată în lei
- **Fragmente structurate (Tipuri):** Nunți, Botezuri, Evenimente, Portrete, Corporate

## Cum o încarci

1. Creează contul Google Ads pentru Mina (separat de „Body Art Gym”), cu facturare pe LAPADUS S.R.L. Alege „Mod expert” și „Creează un cont fără campanie”.
2. Instalează **Google Ads Editor**, descarcă contul nou, apoi folosește *Cont → Import → Din fișier* cu `mina-cautare-ro-ads-editor.csv`. Verifică previzualizarea și apasă „Postează”.
3. În interfața Ads setează locațiile (România + Moldova), limba română și extensiile de mai sus.
4. În GA4 (`mina-v1-aea51`): Administrator → Linkuri de produse → Google Ads → leagă contul nou; marchează `sign_up` ca eveniment important; în Ads importă conversia.
5. Pornește campania când ești gata.

## Ce urmărești în primele 2 săptămâni

- **Termenii de căutare** (Statistici → Termeni de căutare): adaugă la negative tot ce nu are legătură cu Mina.
- Dacă unele cuvinte cheie ajung pe „Volum scăzut al căutărilor”, e normal pentru o nișă mică. Grupurile Galerii clienți, Livrare poze și Alternative duc volumul.
- Dacă cheltuie bugetul fără înregistrări, scade CPC-ul maxim la 2 lei sau oprește grupul Alternative.

## Campania în engleză — „Mina - Search EN” (creată 4 dec 2026, pe pauză)

De ce: în România campania RO a avut 1 afișare în 2 zile (57 din 79 de cuvinte cu „volum scăzut”). În engleză, Keyword Planner (SUA, UK, CA, AU, IE, NZ) arată 100–1.000 căutări/lună pentru „client gallery”, „pixieset alternative”, „photo gallery for photographers”, „photo proofing”, „photo sharing for photographers”, dar CPC de 7–18 lei (minim) până la 50–180 lei (maxim).

- Fișiere: `mina-search-en.csv` (încărcare în masă, cu `EU political ads = No`), `mina-negative-keywords-en.txt`, `mina-assets-en.md`
- Setări: SUA, UK, Canada, Australia, Irlanda, Noua Zeelandă (doar prezență), 20 lei/zi, Maximizează clicurile cu max 12 lei/clic, fără anunțuri politice UE
- 4 grupuri, 33 cuvinte (expresie), 4 anunțuri adaptabile, 32 negative, 4 sitelinkuri + 6 înștiințări în engleză la nivel de campanie
- Site-ul arată automat engleză + EUR vizitatorilor din afara RO/MD, deci URL-ul final e https://cloudbymina.com/
- Atenție: sitelinkurile/înștiințările în română sunt și la nivel de cont (au fost adăugate și la campania RO). Google le poate amesteca cu cele în engleză; ștergerea lor din cont cere atenție, pentru că dialogul Google avertizează că poate elimina și asocierile de campanie.
