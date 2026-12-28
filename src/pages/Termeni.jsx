import LegalPage from './LegalPage'
import { TermsEn } from './legal-en'
import { useLocale } from '../i18n'

export default function Termeni() {
  const { lang } = useLocale()
  if (lang === 'en') return <TermsEn />
  return (
    <LegalPage title="Termeni și Condiții" updatedAt="10 decembrie 2026">
      <section>
        <h2>1. Definiții</h2>
        <p>
          "Mina" sau "Platforma" — serviciul SaaS disponibil la cloudbymina.com, operat de LAPADUS S.R.L., cu sediul în Cugir, str. Victoriei nr. 17, sc. D, et. 1, ap. 5, jud. Alba, România, CUI 41893743, nr. de ordine în Registrul Comerțului J2019001739017 („Furnizorul”). "Utilizator" sau "Fotograf" — persoana fizică sau juridică care creează un cont pe platformă. "Client" — persoana căreia fotograful îi trimite un link de galerie. "Galerie" — colecția de fotografii încărcată de Utilizator și accesibilă Clientului prin link unic. "Conținut" — fotografiile, fișierele și orice alt material încărcat de Utilizator.
        </p>
      </section>

      <section>
        <h2>2. Acceptarea termenilor</h2>
        <p>
          Prin utilizarea platformei Mina, confirmați că aveți cel puțin 18 ani, că aveți capacitatea legală de a încheia contracte și că acceptați în totalitate acești Termeni și Condiții. Dacă nu acceptați acești termeni, nu puteți utiliza serviciile Mina.
        </p>
      </section>

      <section>
        <h2>3. Descrierea serviciului</h2>
        <p>
          Mina este o platformă de livrare a galeriilor fotografice online. Serviciile includ: stocare fotografii în cloud, creare și gestionare galerii pentru clienți, partajare galerii prin link unic cu protecție opțională prin parolă, selecții favorite pentru clienți.
        </p>
      </section>

      <section>
        <h2>4. Conturi și abonamente</h2>
        <p>
          <strong>4.1. Înregistrare:</strong> Pentru utilizarea serviciilor Mina este necesară crearea unui cont cu adresă de email validă și parolă. Sunteți responsabil pentru securitatea credențialelor contului dumneavoastră.
        </p>
        <p>
          <strong>4.2. Planuri și prețuri:</strong> Free: 15 GB stocare și maximum 3 galerii active, 0 lei. Start: 100 GB, 29 lei/lună sau 290 lei/an. Pro: 500 GB, 59 lei/lună sau 590 lei/an. Studio: 1,5 TB, 99 lei/lună sau 990 lei/an. Planurile plătite includ galerii nelimitate ca număr, în limita spațiului planului. Funcționalitățile și prețul final aplicabil sunt afișate înainte de confirmarea plății.
        </p>
        <p>
          <strong>4.3. Oferta „Preț Fondator” (închisă):</strong> Oferta nu mai este disponibilă pentru abonamente noi. Pentru abonamentele încheiate în cadrul ofertei se aplică în continuare condițiile de mai jos. Oferta este disponibilă pentru abonamentele plătite a căror primă plată este confirmată până la 30 septembrie 2026, ora 23:59, ora României. Prețurile Fondator sunt: Esențial — 29 lei/lună sau 289 lei/an; Plus — 49 lei/lună sau 489 lei/an; Pro — 79 lei/lună sau 789 lei/an; Studio — 129 lei/lună sau 1.289 lei/an. Prețul Fondator se aplică la fiecare reînnoire cât timp abonamentul plătit al aceluiași cont rămâne activ fără întrerupere. Schimbarea planului sau a perioadei de facturare prin portalul oficial Mina nu întrerupe eligibilitatea; se aplică Prețul Fondator corespunzător noii opțiuni. Eligibilitatea încetează când abonamentul este anulat și perioada deja plătită se încheie, când abonamentul expiră în urma unei plăți neachitate sau când contul este șters. O plată reîncercată și confirmată înainte de încetarea abonamentului nu întrerupe eligibilitatea. După pierderea eligibilității, un abonament nou se încheie la prețurile disponibile la acel moment. Oferta nu se aplică opțiunilor suplimentare, dacă acestea nu sunt marcate explicit ca eligibile.
        </p>
        <p>
          <strong>4.4. Limita de stocare:</strong> Fiecare plan are spațiul de stocare indicat la punctul 4.2. Numărul de nunți afișat lângă planuri este orientativ, calculat la 20 GB pentru o nuntă. Când spațiul este ocupat, galeriile existente rămân online, dar nu mai puteți încărca fotografii până când eliberați spațiu sau treceți la un plan mai mare. Dacă treceți la un plan cu mai puțin spațiu decât ocupați, se aplică aceeași regulă.
        </p>
        <p>
          <strong>4.5. Perioada de păstrare a galeriilor:</strong> Pe planurile plătite, galeriile rămân online cât timp abonamentul este activ, dacă nu alegeți o perioadă (1, 3 sau 12 luni) ori o dată de expirare. Pe planul Free, fiecare galerie are o dată de expirare: implicit și maximum 3 luni, cu posibilitate de prelungire; galeriile Free create înainte de 1 februarie 2027 își păstrează data stabilită. Când abonamentul încetează, galeriile fără dată de expirare sau cu o dată mai îndepărtată de 3 luni primesc un termen de 3 luni; cele create înainte de 1 februarie 2027 care au deja o dată în următoarele 12 luni o păstrează. Vă trimitem un email cu 7 zile înainte de expirare. La expirare, galeria devine indisponibilă pentru clienți și este mutată în coșul de gunoi, de unde o puteți restaura timp de 30 de zile. După acest termen, fotografiile se șterg definitiv.
        </p>
        <p>
          <strong>4.6. Facturare și reînnoire:</strong> Abonamentele plătite sunt facturate în avans, lunar sau anual, conform opțiunii selectate la cumpărare. Plata se procesează prin Stripe. Prin confirmarea achiziției, autorizați taxarea automată la începutul fiecărei perioade de facturare, până la anulare.
        </p>
        <p>
          <strong>4.7. Anulare:</strong> Puteți anula reînnoirea din dashboard. În lipsa unei rambursări datorate conform legii sau Politicii de Rambursare, accesul la planul plătit rămâne activ până la sfârșitul perioadei deja achitate.
        </p>
      </section>

      <section>
        <h2>5. Drepturi și obligații</h2>
        <p>
          <strong>5.1. Drepturile dumneavoastră:</strong> Mina vă acordă un drept limitat, neexclusiv și netransferabil de a utiliza platforma conform planului ales.
        </p>
        <p>
          <strong>5.2. Obligațiile dumneavoastră:</strong> Să nu încărcați conținut ilegal, obscen, defăimător sau care încalcă drepturile terților. Să dețineți drepturile de autor sau licența necesară pentru fotografiile încărcate. Să nu utilizați platforma pentru activități frauduloase sau ilegale. Să nu partajați accesul la cont cu terți. Să mențineți datele de contact actualizate.
        </p>
        <p>
          <strong>5.3. Drepturile Mina:</strong> Ne rezervăm dreptul de a suspenda sau închide conturi care încalcă acești termeni, fără notificare prealabilă în cazuri grave.
        </p>
      </section>

      <section>
        <h2>6. Conținut, drepturi de autor și platforma Mina</h2>
        <p>
          <strong>6.1. Conținutul dumneavoastră:</strong> Dumneavoastră păstrați toate drepturile de proprietate intelectuală asupra fotografiilor și conținutului încărcat. Prin utilizarea platformei, acordați Mina o licență limitată, neexclusivă, pentru stocarea și afișarea conținutului exclusiv în scopul furnizării serviciilor. Mina nu utilizează fotografiile dumneavoastră în scopuri de marketing sau publicitate fără consimțământul explicit.
        </p>
        <p>
          <strong>6.2. Platforma Mina:</strong> Platforma Mina, inclusiv codul sursă, designul, interfața, textele, logo-ul și denumirea „Mina”, aparține LAPADUS S.R.L. și este protejată de legislația privind dreptul de autor și proprietatea intelectuală. Utilizarea Mina nu vă transferă niciunul dintre aceste drepturi.
        </p>
        <p>
          <strong>6.3. Utilizări interzise:</strong> Nu este permis: (a) copierea, reproducerea sau imitarea platformei ori a unor părți din ea, inclusiv a interfeței și designului; (b) decompilarea, dezasamblarea sau încercarea de a obține codul sursă ori logica serverelor, cu excepția cazurilor permise expres de lege; (c) extragerea automată a datelor (scraping, roboți, crawlere) sau accesarea galeriilor altor utilizatori fără un link primit legitim; (d) ocolirea măsurilor de securitate, a controlului accesului sau a limitelor de plan; (e) revânzarea, sublicențierea sau oferirea serviciului către terți ca serviciu propriu. Încălcarea acestor reguli poate duce la închiderea contului și la acțiuni în justiție.
        </p>
      </section>

      <section>
        <h2>7. Prelucrarea datelor în numele fotografului (art. 28 GDPR)</h2>
        <p>
          <strong>7.1. Roluri:</strong> Pentru fotografiile și datele clienților pe care le încărcați sau le colectați prin galerii (de exemplu, imaginile persoanelor fotografiate, numele și selecțiile clienților), dumneavoastră sunteți operator de date, iar LAPADUS S.R.L. acționează ca persoană împuternicită. Prezenta secțiune constituie acordul de prelucrare a datelor prevăzut de art. 28 din Regulamentul (UE) 2016/679.
        </p>
        <p>
          <strong>7.2. Obiect și durată:</strong> Prelucrarea constă în stocarea, organizarea, afișarea către persoanele cărora le trimiteți linkul, descărcarea și ștergerea datelor, exclusiv pentru furnizarea serviciului, pe durata contului sau a galeriei și până la ștergerea acestora.
        </p>
        <p>
          <strong>7.3. Obligațiile Furnizorului:</strong> prelucrăm datele numai pe baza instrucțiunilor dumneavoastră documentate, transmise prin setările și acțiunile din platformă; asigurăm confidențialitatea personalului cu acces; aplicăm măsuri tehnice și organizatorice adecvate (criptare în tranzit, control al accesului, galerii protejate cu parolă, jurnalizare); vă asistăm, în măsura posibilului, la solicitările persoanelor vizate și la obligațiile privind securitatea; vă notificăm fără întârzieri nejustificate despre orice încălcare a securității datelor care vă afectează; la încetarea serviciului ștergem datele, cu excepția cazului în care legea impune păstrarea lor; punem la dispoziție informațiile necesare pentru a demonstra conformitatea.
        </p>
        <p>
          <strong>7.4. Subprocesatori:</strong> sunteți de acord cu utilizarea subprocesatorilor enumerați în Politica de Confidențialitate (inclusiv Google Firebase, Backblaze, Cloudflare, Stripe și Resend). Vă vom informa prin email despre înlocuirea sau adăugarea unui subprocesator, cu posibilitatea de a vă opune prin închiderea contului.
        </p>
        <p>
          <strong>7.5. Obligațiile dumneavoastră:</strong> garantați că aveți un temei legal pentru încărcarea și partajarea fotografiilor și datelor clienților (de exemplu, contractul cu clientul sau consimțământul acestuia) și că le-ați informat pe persoanele vizate despre folosirea Mina pentru livrarea fotografiilor.
        </p>
      </section>

      <section>
        <h2>8. Disponibilitate și întreruperi</h2>
        <p>
          Mina depune eforturi rezonabile pentru a asigura disponibilitatea serviciului. Nu garantăm disponibilitate 100% și pot exista întreruperi cauzate de probleme tehnice la furnizorii terți (inclusiv Cloudflare, Firebase, Backblaze, Stripe sau Resend), cazuri de forță majoră ori întreținere planificată.
        </p>
      </section>

      <section>
        <h2>9. Limitarea răspunderii</h2>
        <p>
          În limita permisă de legislația română, Mina nu este răspunzătoare pentru: pierderea de date cauzată de acțiunile utilizatorului, daune indirecte, incidentale sau consecvente, pierderi de profit sau oportunitate de afaceri. Răspunderea totală a Mina față de un utilizator nu va depăși suma plătită de acesta în ultimele 3 luni.
        </p>
      </section>

      <section>
        <h2>10. Modificarea termenilor</h2>
        <p>
          Ne rezervăm dreptul de a modifica acești termeni. Modificările semnificative vor fi comunicate prin email cu cel puțin 30 de zile înainte de intrarea în vigoare. Continuarea utilizării platformei după notificare constituie acceptarea noilor termeni.
        </p>
      </section>

      <section>
        <h2>11. Legea aplicabilă</h2>
        <p>
          Acești termeni sunt guvernați de legislația română. Orice dispute vor fi soluționate pe cale amiabilă sau, în lipsa unei înțelegeri, de instanțele competente din România. Consumatorii se pot adresa Autorității Naționale pentru Protecția Consumatorilor (ANPC) și pot apela la soluționarea alternativă a litigiilor (SAL): <a href="https://anpc.ro/ce-este-sal/" target="_blank" rel="noopener noreferrer">anpc.ro/ce-este-sal</a>.
        </p>
      </section>

      <section>
        <h2>12. Contact</h2>
        <p>
          Pentru întrebări referitoare la acești termeni, ne puteți contacta la: hello@cloudbymina.com. Furnizor: LAPADUS S.R.L., cu sediul în Cugir, str. Victoriei nr. 17, sc. D, et. 1, ap. 5, jud. Alba, România, CUI 41893743, nr. de ordine în Registrul Comerțului J2019001739017.
        </p>
      </section>
    </LegalPage>
  )
}
