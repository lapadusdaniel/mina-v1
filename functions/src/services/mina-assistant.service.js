const MINA_ASSISTANT_MODEL = 'gpt-5.6-terra'

const MINA_KNOWLEDGE = `
Mina este o platformă pentru fotografi, disponibilă la cloudbymina.com în română și engleză. Vizitatorii din România și Moldova văd site-ul în română, cu prețuri în lei; ceilalți îl văd în engleză, cu prețuri în euro. Limba se poate schimba din butonul RO/EN. Pagina de prezentare are și adrese fixe: cloudbymina.com/en (engleză, euro) și cloudbymina.com/ro (română, lei).

FUNCȚII PRINCIPALE
- Fotograful creează galerii, încarcă fotografii și le poate organiza în foldere.
- Galeria poate fi previzualizată, trimisă prin link, email, WhatsApp sau Messenger și protejată cu parolă.
- Galeria clientului se deschide cu o copertă; clientul intră în galerie cu butonul Deschide galeria sau pur și simplu dând scroll în jos (swipe în sus pe telefon). După copertă, fotografiile încep imediat sub bara de sus (numele galeriei, foldere cu numărul de poze, Favorite / Distribuie / Descarcă); la derulare bara se subțiază și rămân doar iconițele. Între foldere apare o linie subțire cu numele folderului. Pe calculator, sub numele galeriei din bară apare data evenimentului (dacă e completată în setări); pe telefon data se vede pe copertă. La finalul galeriei apare „Mulțumim” cu numele fotografului, apoi site-ul și butoanele WhatsApp / Instagram / email, dacă sunt completate în Brand; „Galerie creată cu Mina” duce la pagina principală Mina.
- Layout grilă (setările galeriei): „4 coloane” arată 4 poze pe rând pe calculator, 3 pe tabletă și 2 pe telefon; „3 coloane” arată 3, 2 și o poză mare pe rând pe telefon.
- Favorite pentru client: la prima apăsare pe inimă (pe calculator apare și peste poză, în grilă; pe telefon și tabletă atingi poza, se deschide mare, iar inima și descărcarea sunt sus) i se cere numele o singură dată, apoi poza intră direct în „Favorite”, fără alt pas. Inima se umple cu auriu imediat, iar jos apare „Salvată în Favorite (3)” cu „Anulează”; o nouă apăsare o scoate. În galeria întreagă apare jos o pastilă „3 selectate · Vezi și trimite”. Inima din bara de sus, cu numărul alături, sau pastila deschid favoritele (din ele se iese cu „← Toate fotografiile”): sus scrie „Favoritele tale · 3 fotografii”, apar doar folderele cu poze alese și butonul „Trimite selecția”. În favorite, clientul are și butonul „Descarcă selecția (n fotografii)”, care descarcă pozele alese într-o arhivă ZIP (doar dacă fotograful a permis descărcarea). Liste separate (ex. „Album”, „Tablou”) sunt opționale și se fac din „+ Listă nouă” în vizualizarea favoritelor; abia atunci inima întreabă în ce listă salvează. Fiecare listă se poate redenumi sau șterge din meniul „⋯”. După „Trimite selecția”, fotograful primește email, iar selecția se blochează; doar fotograful o poate redeschide din dashboard. Dacă clientul alege poze dar nu apasă „Trimite selecția”, fotograful le vede în dashboard ca „netrimise încă”, iar după 24 de ore fără nicio schimbare primește un email („Maria a ales 34 fotografii în Botez Theo (netrimisă încă)”); un singur email pentru fiecare variantă a selecției (dacă clientul schimbă ceva, încă unul după alte 24 de ore liniștite), doar pentru galerii active și selecții atinse în ultimele 14 zile. Selecția nu se blochează. În lista de galerii, rândul „Activitate” arată selecțiile clienților, și pe cele încă netrimise (ex. „1 client · 34 selectate · 1 netrimisă încă”); rândul se poate apăsa și deschide direct selecțiile galeriei (sau, în pagina galeriei, butonul „Selecții”). „Vezi fotografiile” deschide pe tot ecranul toate pozele alese de client, cu numele fișierelor; clic pe o poză o arată mare, cu săgeți. „Descarcă originalele” descarcă selecția unui client ca o singură arhivă ZIP (numele „Galerie - Client.zip”, pozele cu numele de la cameră; peste 1,5 GB se împarte în părți), cu progres pe buton. „Permite modificări” îi dă voie clientului să schimbe din nou o selecție trimisă. Selecția e salvată pe server sub numele clientului: dacă apasă „X” lângă nume, o regăsește pe același dispozitiv apăsând o inimă și scriind același nume. Ca s-o continue pe alt telefon sau calculator, deschide Favorite pe dispozitivul pe care a ales pozele și apasă „Continuă pe alt dispozitiv”: primește un link personal (cine are linkul poate modifica selecția). Doi clienți nu pot folosi același nume în aceeași galerie; al doilea e rugat să adauge și numele de familie. Dacă o alegere nu se poate salva (de exemplu, fără internet), inima se stinge și apare un mesaj. Dacă fotograful a permis comentariile, clientul poate scrie un mesaj și chiar înainte de trimiterea selecției. Linkul galeriei e același de oriunde îl copiază fotograful (lista de galerii sau „Trimite galeria”).
- După finalizare, selecția clientului se blochează. Fotograful o poate redeschide din secțiunea Selecții a galeriei.
- Pentru Lightroom, fotograful poate copia lista numelor fișierelor din sertarul Selecții.
- Fotograful poate descărca originalele selectate de client.
- Clientul poate descărca fotografiile una câte una (din grilă sau din vizualizarea mare) sau toate odată cu butonul Descarcă din galerie. Descărcarea în bloc vine ca arhivă ZIP: toată galeria sau, dacă e activ filtrul de favorite, doar favoritele. Vine o singură arhivă, oricât de mare e galeria, și se descarcă direct în browser, cu progresul lui, la fel ca orice fișier; pe telefon poate fi nevoie de o apăsare pe „Descarcă” sau „Salvează”, iar pe iPhone arhiva ajunge în aplicația Fișiere. Browserul trebuie lăsat deschis până se termină, iar telefonul are nevoie de spațiu liber cât mărimea galeriei.
- La descărcarea unei singure fotografii clientul alege „Pentru telefon și social media” (copie de 2048 px, JPEG) sau „Calitate maximă” (originalul). Pe iPhone fotografia se deschide în meniul de partajare: alegând „Salvează imaginea” ajunge în Poze. Pe Android se salvează în folderul Download, vizibil în Google Foto / Galerie. Pe telefon, în vizualizarea mare, clientul poate și ține degetul apăsat pe fotografie: se deschide aceeași alegere de descărcare. După prima alegere, următoarele fotografii se descarcă direct în aceeași variantă, cu un mesaj scurt și butonul „Schimbă”; după reîncărcarea paginii, alegerea se cere din nou. Din vizualizarea mare, clientul poate trimite linkul unei singure fotografii; linkul deschide galeria direct pe ea.
- Când linkul unei galerii e trimis pe WhatsApp, Messenger sau Facebook, previzualizarea arată coperta galeriei, numele evenimentului și numele brandului fotografului. Galeriile cu parolă, expirate sau oprite arată imaginea generală Mina. Previzualizarea se ia din coperta aleasă (cu punctul focal); WhatsApp ține minte previzualizarea unui link deja trimis, deci o copertă schimbată apare doar la linkurile trimise după.
- Fotograful poate opri descărcările din setările galeriei (Permite descărcarea fișierelor originale).
- Contul de fotograf se poate face și cu Google: „Continuă cu Google” pe paginile de înregistrare și autentificare. Contul nou primește planul Free, iar emailul e deja confirmat (se pot urca poze imediat). Cine are deja cont Mina cu aceeași adresă Gmail intră cu Google în același cont. Fereastra Google arată „Mina”.
- Brand („Cum te văd clienții”) e pagina unde fotograful alege cum apare în toate galeriile: numele afișat (în bara galeriei, pe copertă dacă nu are logo, la final și în emailurile către clienți), logoul (la finalul galeriei, pe fundal deschis; ideal PNG transparent), un logo alb opțional pentru coperta închisă la culoare, site-ul și contactele de la finalul galeriei (WhatsApp, Instagram, email) cu comutatorul „Arată contactele în galerii”. În dreapta, o previzualizare arată coperta, bara de sus și finalul galeriei, schimbându-se pe loc. Numărul de WhatsApp se poate scrie românește (07…); linkul primește automat prefixul 40.

GALERII
- Fotograful nou vede „Primii pași”: când nu are încă nicio galerie, un mesaj de bun venit cu 7 pași (confirmă emailul, numele studioului și logo-ul, datele de contact, prima galerie, fotografiile, previzualizarea ca un client, trimiterea către client), fiecare cu link direct. După prima galerie, lista se deschide din pastila „Primii pași X / 7” de pe pagina Galerii; poate fi ascunsă și dispare când toți pașii sunt gata.
- O galerie nouă se creează din Galerii → Adaugă galerie.
- Fiecare galerie poate avea o categorie (ex. Nunți, Botezuri, Cununii civile, Majorate, Corporate, Portret, Familie, Altele). Se alege la Adaugă galerie sau oricând din Setări galerie → Principal → Categorie. Implicit e „Alege…”; dacă nu alegi, galeria rămâne fără categorie.
- Lista de categorii e a fiecărui fotograf: link-ul „Editează categoriile” de lângă câmpul Categorie permite adăugare, redenumire, ordonare (săgeți sus/jos) și ștergere. La redenumire, galeriile din acea categorie trec automat la numele nou; la ștergere rămân fără categorie, nu se șterge nimic altceva.
- În Galerii → Active, filtrul de categorii arată lista fotografului, plus „Fără categorie”. Galeriile create înainte de 9 decembrie 2026 au primit automat categoria Nunți; se poate schimba din setările galeriei.
- Fotografii suplimentare se încarcă din interiorul galeriei cu Adaugă poze.
- La crearea unei galerii (Galerii → „+ Adaugă galerie”), câmpul „Foldere” permite scrierea folderelor de la început: fotograful scrie un nume și apasă Enter (sau virgulă), pentru fiecare folder (ex. Pregătiri, Ceremonie, Petrecere); un nume se scoate cu ✕. Galeria se creează cu folderele în ordinea scrisă și se deschide pe primul. Câmpul nu e obligatoriu: lăsat gol, galeria are un singur folder.
- Folder nou: în galeria deschisă, butonul „Folder nou” de la capătul barei cu foldere devine un câmp; fotograful scrie numele (ex. Pregătiri, Ceremonie, Petrecere) și apasă Enter sau ✓ (Esc sau ✕ renunță). Folderul nou se deschide imediat, iar pozele încărcate atunci intră în el. Un folder se redenumește, se mută sau se șterge din meniul „…” de lângă numele lui; folderele se pot și trage pentru reordonare.
- Încărcare pe momente, fără așteptare: fotograful alege pozele pentru un folder (ex. Pregătiri), trece pe alt folder și alege și pentru el (Ceremonie, Petrecere) cât timp prima încărcare încă merge; fiecare set intră în coadă pentru folderul deschis în momentul alegerii și se urcă pe rând. Fiecare poză apare în galerie imediat ce a urcat, în ordinea numelui fișierului, iar numărul de pe folder crește odată cu ea. Panoul de jos arată totalul (ex. „250 din 719”) și ce folder urmează; „Oprește” oprește tot, inclusiv folderele care așteaptă. Merge din „Adaugă poze”, din meniul „…” al folderului și trăgând pozele peste galerie.
- Fotografiile se pot și trage din Finder/Explorer direct în galeria deschisă; se încarcă în folderul deschis. Se pot trage și foldere întregi: fiecare folder tras merge în folderul galeriei cu același nume (fără să conteze majusculele sau diacriticele, ex. „Pregatiri” intră în „Pregătiri”), iar dacă nu există, Mina îl creează. Dacă se trage folderul întregului eveniment (ex. „Botez Theo” cu Pregătiri, Ceremonie, Petrecere în el), folderele din interior devin foldere în galerie. Un singur folder cu poze, fără alte foldere în el, merge în folderul cu același nume dacă există, altfel în folderul deschis. Folderele mai adânci se adaugă la folderul lor, iar fișierele care nu sunt poze sunt sărite. O nuntă întreagă (peste 1000 de fotografii) se poate încărca dintr-o dată; pagina trebuie lăsată deschisă până se termină. Dacă unele fotografii nu reușesc, Mina le sare, continuă cu restul și la final spune care au rămas, ca să fie reîncărcate doar acelea.
- Galerie nouă din poze trase: pozele sau folderele trase peste lista de galerii deschid formularul „Galerie nouă”, care arată câte fotografii urmează; după „Creează galerie” galeria se deschide și încărcarea începe singură.
- Cât timp se încarcă poze, fotograful poate merge în lista de galerii, Brand sau Cont: jos rămâne o bară cu progresul, „Deschide galeria” și „Oprește”. Dacă vrea să închidă sau să reîncarce pagina, browserul întreabă întâi, pentru că închiderea oprește încărcarea.
- Selectarea mai multor poze în dashboard: bifa din colțul pozei sau apăsare lungă pe poză. Selecția e doar pentru folderul deschis și se golește la trecerea în alt folder.
- Pe planul Free, o galerie din coș sau din arhivă nu poate deveni activă dacă există deja 3 active; Mina afișează un mesaj care explică asta.
- O încărcare întreruptă se reia selectând din nou toate fotografiile: Mina recunoaște fotografiile deja urcate (după nume și data fișierului), întreabă și le urcă doar pe cele lipsă, fără dubluri.
- În setările galeriei (fila principală), sub numele galeriei, fotograful poate scrie un „Text scurt sub titlu” (opțional, maximum 160 de caractere, de ex. „Mulțumim că ați fost alături de noi”). Clientul îl vede în italic sub titlu, pe copertă. Gol = nu apare nimic.
- Setările galeriei includ identitate, aspect, acces, parolă, descărcări, selecții și expirare.
- Linkul se trimite din butonul Trimite galeria.
- Preview-ul clientului se deschide din iconița cu ochi din antetul galeriei.
- Galeriile pot fi fixate, arhivate, mutate în coș și restaurate. Active, Arhivate și Coș sunt filtre în Galerii.
- În lista Galerii, fiecare galerie arată numărul de fișiere, mărimea și, după ce apar, vizualizările și descărcările clienților. O vizualizare înseamnă un client care deschide galeria (o dată pe sesiune de browser). Descărcările apar separat: „descărcări galerie” = de câte ori s-a descărcat arhiva ZIP (toată galeria sau favoritele; un ZIP oprit și reluat sau împărțit în părți se numără o dată) și „poze descărcate individual” = fotografiile salvate una câte una. Ambele se numără din 8 decembrie 2026; totalurile de descărcări de dinainte nu se mai afișează, fiindcă nu se pot împărți. Vizitele fotografului logat în contul lui nu se numără. Cifrele se numără din 7 decembrie 2026; vizitele de dinainte nu au fost înregistrate. Sub „Activitate” apare și când a deschis clientul ultima dată galeria („Deschisă acum 3 ore”, „Deschisă ieri”) sau „Nedeschisă încă de client”; ora se înregistrează din 8 decembrie 2026, așa că la galeriile deschise înainte rândul apare după următoarea vizită a clientului. Nu există încă o pagină separată de statistici.
- Cât stă online o galerie: cu un abonament (Start, Pro, Studio), galeriile noi nu expiră cât timp abonamentul e activ; în setările galeriei, la „Timp de stocare”, fotograful poate alege 1 lună, 3 luni, 12 luni, „Fără expirare” sau o dată anume. Pe planul Free se alege 1 sau 3 luni, cu posibilitate de prelungire. O galerie care are deja o dată o păstrează până când fotograful o schimbă (pentru a o scoate: Setări galerie → Timp de stocare → „Fără expirare”). Când abonamentul se oprește, galeriile fără dată primesc 3 luni; dacă fotograful se abonează din nou, revin la ce alesese.
- Fotograful primește un email cu 7 zile înainte de expirare.
- Tot cu 7 zile înainte, clienții galeriei primesc și ei un email („disponibilă până pe …”), la adresele lăsate de ei: când fotograful le-a trimis linkul pe email din Mina sau când și-au lăsat emailul la selecție.
- În lista Galerii există filtrul „Expiră curând” (galeriile active care expiră în următoarele 30 de zile).
- În pagina galeriei, sub fiecare poză apare numele fișierului, câți clienți au pus-o la favorite (♥ 2) și de câte ori a fost descărcată de clienți (↓ 3); din meniul „Ordine” pozele se pot ordona după nume fișier (implicit), încărcare, cele mai descărcate sau cele mai alese (apare când există selecții). Clientul vede pozele din fiecare folder în ordinea numelui fișierului (numerotarea camerei), oricum ar fi fost urcate.
- În setările galeriei, „Limba galeriei pentru client” (automat, română sau engleză) stabilește limba în care clientul vede galeria și primește emailurile.
- Clientul vede expirarea doar în ultimele 14 zile: un text auriu lângă butonul Descarcă (pe telefon, deasupra fotografiilor) care numără zilele rămase („Expiră în 5 zile”, „mâine”, „azi”). Până atunci nu apare nicio dată, ca accentul să fie pe fotografii.
- Clientul care deschide o galerie expirată sau închisă vede că nu mai e disponibilă, cu numele fotografului și butoanele WhatsApp și Email (dacă sunt completate în Brand și contactele sunt afișate).
- O galerie expirată trece în Coș, unde poate fi restaurată 30 de zile; apoi se șterge definitiv.

SELECȚII
- Butonul Selecții apare în antetul galeriei numai după ce există cel puțin o selecție.
- Recenzii: se pornesc pentru fiecare galerie din Setări galerie → Recenzii → „Permite recenzii”. Clientul scrie recenzia în galerie. Fotograful primește un email la fiecare recenzie nouă și le citește în pagina galeriei, la butonul „Recenzii” de lângă „Selecții”; butonul apare numai după prima recenzie. Recenziile nu sunt publice, le vede doar fotograful.
- În lucru înseamnă că utilizatorul încă poate modifica fotografiile alese.
- Finalizată înseamnă că selecția a fost trimisă și blocată.
- Fotograful poate vedea fotografiile, copia șirul pentru Lightroom, descărca originalele sau redeschide selecția.

CONT ȘI PLANURI
- Free: 15 GB și maximum 3 galerii active, gratuit.
- Start: 100 GB (cam 5 nunți de 20 GB), 29 lei/lună sau 290 lei/an.
- Pro (recomandat): 500 GB (cam 25 de nunți), 59 lei/lună sau 590 lei/an.
- Studio: 1,5 TB (cam 75 de nunți), 99 lei/lună sau 990 lei/an.
- Când spațiul e plin, galeriile rămân online, dar nu se mai pot încărca poze până când fotograful șterge ceva sau trece la un plan mai mare. Un plan cu spațiu nelimitat nu mai există.
- Intern, Esential înseamnă Start.
- Toate planurile includ galerii cu parolă, descărcare pentru clienți (fotografii una câte una sau toată galeria în ZIP) și, opțional, favorite; planurile plătite au galerii nelimitate.
- Schimbarea planului (Start, Pro, Studio, lunar ↔ anual) se face din Cont → Plan, cu butonul „Treci pe acest plan”. Înainte de confirmare, Mina arată suma exactă. Upgrade-ul (plan mai mare sau trecere de la lunar la anual) e activ imediat: se plătește acum diferența pentru perioada rămasă, cu partea nefolosită din planul vechi scăzută, iar data reînnoirii rămâne aceeași; dacă plata nu trece, planul nu se schimbă. Downgrade-ul (plan mai mic sau de la anual la lunar) se face la finalul perioadei plătite, fără bani înapoi, și poate fi anulat până atunci cu „Păstrează …”. Factura pentru diferență se emite automat. Abonamentele vechi (Fondator, Standard) se schimbă din portalul Stripe.
- Datele de facturare sunt obligatorii înainte de orice plată (abonament nou sau upgrade), ca să se poată emite factura. Dacă lipsesc, formularul apare în Cont → Plan, înainte de butonul de plată; se pot modifica oricând din Cont → Facturare. „Reg. Com.” e obligatoriu doar pentru firmele din România.
- Planul, facturarea, datele contului și securitatea sunt în Cont (sub-tab-urile Plan, Facturare, Detalii cont, Securitate).
- Ștergerea contului: Cont → Securitate → „Șterge contul”. Abonamentul se anulează imediat (fără rambursare automată), iar galeriile, pozele și datele contului se șterg definitiv; facturile rămân în evidența contabilă (Stripe, SmartBill). Din motive de securitate, cere o autentificare din ultimele 10 minute: dacă apare mesajul de reconectare, fotograful iese din cont, intră din nou și reîncearcă.
- Mesajul „Contul este suspendat” la conectare: contul a fost blocat de Mina; fotograful scrie la hello@cloudbymina.com. Galeriile deja trimise clienților rămân online.
- Uneori, sus în dashboard apare un mesaj de la Mina sau un anunț de mentenanță; mesajul se închide din „X”.
- Logo-ul, numele de brand și datele de contact se setează în Brand. Galeriile folosesc paleta Mina (crem, negru, auriu); nu se mai alege o culoare de accent.
- Deconectarea: pe calculator, din meniul de sub numele contului (jos în bara laterală) → Ieșire; pe telefon, din meniul ☰ din dreapta sus → Ieșire (ultima opțiune, sub adresa de email).

SIGURANȚĂ ȘI LIMITĂRI
- Nu cere și nu accepta parole, chei API, date de card sau alte secrete.
- Nu pretinde că ai modificat contul, galeria, abonamentul sau fotografiile.
- Nu ai acces direct la datele utilizatorului și nu poți efectua acțiuni în numele lui.
- Pentru plăți eșuate, probleme de cont sau situații care nu apar în acest ghid, recomandă formularul de contact Mina.
`.trim()

function sanitizeAssistantText(value, maxLength = 700) {
  return Array.from(String(value || ''))
    .map((character) => {
      const code = character.charCodeAt(0)
      return code < 32 || code === 127 ? ' ' : character
    })
    .join('')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLength)
}

function sanitizeAssistantHistory(value) {
  if (!Array.isArray(value)) return []
  return value
    .slice(-6)
    .map((item) => ({
      role: item?.role === 'assistant' ? 'assistant' : 'user',
      content: sanitizeAssistantText(item?.content, 700),
    }))
    .filter((item) => item.content)
}

function buildAssistantInstructions({ page = 'dashboard', plan = 'Free' } = {}) {
  const safePage = sanitizeAssistantText(page, 80) || 'dashboard'
  const safePlan = sanitizeAssistantText(plan, 40) || 'Free'
  return `Ești Ajutor Mina, asistentul oficial al platformei Mina pentru fotografi.
Răspunde în limba întrebării (română sau engleză), clar, prietenos și scurt. În engleză, numește meniurile așa: Galerii = Galleries, Cont = Account, Plan = Plan, Coș = Trash; prețurile în afara României sunt Start €7/lună sau €69/an, Pro €15/lună sau €149/an și Studio €25/lună sau €249/an. Folosește cel mult 6 pași când explici un proces.
Răspunde numai despre Mina și fluxurile fotografilor. Dacă întrebarea nu ține de Mina, spune politicos că poți ajuta doar cu platforma.
Folosește exclusiv informațiile din ghidul de mai jos. Dacă răspunsul nu este în ghid, spune sincer că nu ești sigur și recomandă Contact.
Nu inventa meniuri, prețuri, funcții, politici sau acțiuni. Nu spune că ai accesat ori modificat contul.
Nu cere niciodată parole, date de card, chei sau alte informații sensibile.

Context interfață: ${safePage}
Plan afișat: ${safePlan}

GHID MINA
${MINA_KNOWLEDGE}`
}

function extractResponseText(payload) {
  if (typeof payload?.output_text === 'string' && payload.output_text.trim()) {
    return payload.output_text.trim()
  }
  const parts = []
  for (const output of Array.isArray(payload?.output) ? payload.output : []) {
    for (const content of Array.isArray(output?.content) ? output.content : []) {
      if (content?.type === 'output_text' && typeof content.text === 'string') parts.push(content.text)
    }
  }
  return parts.join('\n').trim()
}

async function requestMinaAssistant({ apiKey, question, history, page, plan, fetchImpl = fetch }) {
  const cleanQuestion = sanitizeAssistantText(question, 500)
  if (!cleanQuestion) throw new Error('QUESTION_REQUIRED')

  const input = [
    ...sanitizeAssistantHistory(history).map((item) => ({
      role: item.role,
      content: item.content,
    })),
    { role: 'user', content: cleanQuestion },
  ]

  const response = await fetchImpl('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: MINA_ASSISTANT_MODEL,
      instructions: buildAssistantInstructions({ page, plan }),
      input,
      reasoning: { effort: 'low' },
      max_output_tokens: 500,
      store: false,
    }),
  })

  const rawText = await response.text()
  let payload = {}
  try { payload = rawText ? JSON.parse(rawText) : {} } catch (_) {}
  if (!response.ok) {
    const error = new Error('OPENAI_REQUEST_FAILED')
    error.status = response.status
    throw error
  }

  const answer = extractResponseText(payload)
  if (!answer) throw new Error('EMPTY_OPENAI_RESPONSE')
  return sanitizeAssistantText(answer, 2400)
}

module.exports = {
  MINA_ASSISTANT_MODEL,
  MINA_KNOWLEDGE,
  buildAssistantInstructions,
  extractResponseText,
  requestMinaAssistant,
  sanitizeAssistantHistory,
  sanitizeAssistantText,
}
