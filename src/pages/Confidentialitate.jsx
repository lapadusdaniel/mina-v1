import LegalPage from './LegalPage'
import { PrivacyEn } from './legal-en'
import { useLocale } from '../i18n'
import { openCookieSettings } from '../services/analytics'

export default function Confidentialitate() {
  const { lang } = useLocale()
  if (lang === 'en') return <PrivacyEn />
  return (
    <LegalPage title="Politică de Confidențialitate" updatedAt="11 decembrie 2026">
      <section>
        <h2>1. Operator de date</h2>
        <p>
          Operatorul de date personale este LAPADUS S.R.L., cu sediul în Cugir, str. Victoriei nr. 17, sc. D, et. 1, ap. 5, jud. Alba, România, CUI 41893743, nr. de ordine în Registrul Comerțului J2019001739017, email hello@cloudbymina.com.
        </p>
        <p>
          Pentru fotografiile și datele clienților încărcate de fotografi în galerii, fotograful este operator, iar LAPADUS S.R.L. acționează ca persoană împuternicită, conform secțiunii 7 din Termeni și Condiții. Clienții care doresc să își exercite drepturile cu privire la aceste date se pot adresa direct fotografului; dacă ne contactează pe noi, vom transmite solicitarea fotografului.
        </p>
      </section>

      <section>
        <h2>2. Date colectate</h2>
        <p>
          <strong>2.1. Date furnizate de dumneavoastră:</strong> nume și adresă de email (la înregistrare), date de facturare (nume sau denumirea firmei, adresă, CUI, salvate în cont pentru emiterea facturilor; datele cardului sunt procesate exclusiv de Stripe și nu ajung la Mina), fotografii și conținut încărcat pe platformă, mesaje trimise prin formularul de contact.
        </p>
        <p>
          <strong>2.2. Date tehnice și de utilizare:</strong> furnizorii de infrastructură pot prelucra adresa IP, informații despre browser și dispozitiv și loguri tehnice necesare securității și funcționării serviciului. Mina prelucrează date operaționale precum numărul de galerii și spațiul de stocare utilizat. Cu acordul dumneavoastră, Google Analytics colectează statistici despre paginile și funcțiile utilizate, tipul dispozitivului și sursa generală a vizitei. Nu trimitem către Analytics nume, adrese de email, fotografii, denumiri de galerii, parole sau linkuri private. Pentru limitarea abuzurilor (de exemplu, încercări repetate de parolă), folosim adresa IP doar sub formă criptată ireversibil (hash). Pentru fiecare galerie numărăm vizualizările și descărcările clienților, fără a le asocia cu persoane identificate.
        </p>
        <p>
          <strong>2.3. Asistentul „Ajutor”:</strong> când folosiți butonul „Ajutor” din cont, textul întrebării (și al conversației curente), pagina pe care vă aflați și planul sunt trimise către OpenAI pentru a genera răspunsul. Nu trimitem numele, adresa de email sau fotografiile dumneavoastră. Conversațiile nu sunt păstrate de OpenAI pentru istoric și nu sunt folosite pentru antrenarea modelelor, conform condițiilor serviciului API. Vă rugăm să nu scrieți date personale ale clienților în întrebări.
        </p>
      </section>

      <section>
        <h2>3. Scopul prelucrării datelor</h2>
        <p>
          Furnizarea și îmbunătățirea serviciilor Mina, procesarea plăților și gestionarea abonamentelor, comunicări despre cont (emailuri tranzacționale), respectarea obligațiilor legale, prevenirea fraudei și asigurarea securității.
        </p>
      </section>

      <section>
        <h2>4. Temeiul juridic al prelucrării</h2>
        <p>
          Executarea contractului (furnizarea serviciilor pentru care v-ați înregistrat), consimțământul dumneavoastră (pentru Google Analytics și comunicări de marketing, dacă este cazul), obligație legală (facturare, contabilitate), interesul legitim (securitatea platformei, prevenirea fraudei). Refuzul Analytics nu afectează funcționarea platformei.
        </p>
      </section>

      <section>
        <h2>5. Destinatari și transferuri de date</h2>
        <p>
          Datele dumneavoastră pot fi prelucrate de: Stripe — procesarea plăților; Google Firebase — autentificare, funcții backend și bază de date; Google Analytics — statistici de utilizare numai după consimțământ; Backblaze B2 — stocarea fișierelor și fotografiilor; Cloudflare — livrarea securizată a fișierelor, protecție și infrastructură edge; Resend — trimiterea emailurilor tranzacționale; SmartBill — emiterea facturilor și transmiterea lor în sistemul e-Factura (SPV) al ANAF; OpenAI — răspunsurile asistentului „Ajutor”. Fonturile site-ului sunt găzduite pe cloudbymina.com, fără cereri către serverele Google.
        </p>
        <p>
          Baza de date (Google Firebase) și stocarea fotografiilor (Backblaze B2) sunt găzduite în Statele Unite ale Americii, iar unii dintre furnizorii de mai sus prelucrează date tot acolo. Transferurile în afara Spațiului Economic European se fac pe baza deciziei de adecvare UE–SUA (EU-U.S. Data Privacy Framework), pentru furnizorii certificați, sau a clauzelor contractuale standard aprobate de Comisia Europeană. Nu vindem și nu închiriem datele dumneavoastră în scop publicitar.
        </p>
      </section>

      <section>
        <h2>6. Durata stocării</h2>
        <p>
          Datele contului și fotografiile sunt păstrate cât timp contul sau galeria sunt active și apoi pentru perioada necesară ștergerii, soluționării solicitărilor și respectării obligațiilor legale. Galeriile fotografilor cu abonament se păstrează cât timp abonamentul este activ sau până la data aleasă de fotograf; cele de pe planul Free, cel mult 3 luni, dacă nu sunt prelungite. Galeriile expirate trec în coș, unde sunt păstrate 30 de zile și apoi șterse definitiv, împreună cu fotografiile, selecțiile și recenziile clienților. Mesajele trimise prin formularul de contact se păstrează 24 de luni. La ștergerea contului din Cont → Securitate, abonamentul se anulează, iar galeriile, fotografiile și datele contului se șterg definitiv; păstrăm doar identificatorul contului și al clientului Stripe, pentru a închide corect plățile, și documentele financiar-contabile. Documentele financiar-contabile se păstrează conform termenelor impuse de lege. Unele copii tehnice sau loguri pot rămâne temporar în sistemele furnizorilor, potrivit politicilor lor de retenție și backup.
        </p>
      </section>

      <section>
        <h2>7. Drepturile dumneavoastră (GDPR)</h2>
        <p>
          Dreptul de acces, dreptul de rectificare, dreptul de ștergere, dreptul de portabilitate, dreptul de opoziție, dreptul la restricționarea prelucrării. Vă puteți șterge singur contul și toate datele din Cont → Securitate → „Șterge contul”. Pentru celelalte drepturi, inclusiv o copie a datelor, contactați-ne la hello@cloudbymina.com. Vom răspunde în maximum 30 de zile. Aveți dreptul să depuneți o plângere la ANSPDCP, www.dataprotection.ro.
        </p>
      </section>

      <section>
        <h2>8. Cookie-uri</h2>
        <p>
          Mina utilizează cookie-uri și stocare locală esențiale pentru autentificare, sesiune, securitate și preferințe. Google Analytics este încărcat numai dacă apăsați „Accept Analytics”. Puteți refuza fără pierderea funcționalităților și vă puteți retrage acordul oricând din „Preferințe cookie”. În prezent nu folosim cookie-uri pentru publicitate comportamentală sau remarketing.
        </p>
        <p>
          <button type="button" className="legal-inline-button" onClick={openCookieSettings}>Deschide preferințele cookie</button>
        </p>
      </section>

      <section>
        <h2>9. Securitatea datelor</h2>
        <p>
          Implementăm măsuri tehnice și organizatorice adecvate pentru protejarea datelor, inclusiv: criptare în tranzit (HTTPS), autentificare securizată, acces restricționat la date, parole de galerie stocate doar sub formă criptată ireversibil (hash), acces la fotografii prin linkuri cu cheie de partajare și limitarea încercărilor repetate.
        </p>
      </section>

      <section>
        <h2>10. Modificări</h2>
        <p>
          Această politică poate fi actualizată. Modificările semnificative vor fi comunicate prin email. Data ultimei actualizări este indicată la începutul documentului.
        </p>
      </section>
    </LegalPage>
  )
}
