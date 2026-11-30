import LegalPage from './LegalPage'
import { RefundEn } from './legal-en'
import { useLocale } from '../i18n'

export default function Refund() {
  const { lang } = useLocale()
  if (lang === 'en') return <RefundEn />
  return (
    <LegalPage title="Politică de Rambursare" updatedAt="August 2026">
      <section>
        <h2>1. Principii generale</h2>
        <p>
          Mina oferă un plan gratuit pentru testarea platformei înainte de achiziționarea unui abonament plătit. Prezenta politică nu limitează drepturile obligatorii de care beneficiați potrivit legislației aplicabile.
        </p>
      </section>

      <section>
        <h2>2. Rambursări eligibile</h2>
        <p>
          Putem aproba o rambursare atunci când a existat o taxare dublă sau incorectă, când serviciul nu a putut fi furnizat din cauza unei erori tehnice imputabile Mina ori când rambursarea este cerută de legislația aplicabilă. Fiecare solicitare este analizată pe baza situației concrete și a utilizării serviciului.
        </p>
      </section>

      <section>
        <h2>3. Rambursări neeligibile</h2>
        <p>
          În afara cazurilor prevăzute de lege, simpla neutilizare a contului, uitarea anulării înainte de reînnoire sau suspendarea justificată pentru încălcarea Termenilor și Condițiilor nu garantează rambursarea. Acest lucru nu afectează remediile legale aplicabile unei plăți neautorizate ori unui serviciu neconform.
        </p>
      </section>

      <section>
        <h2>4. Procedura de solicitare</h2>
        <p>
          Contactați-ne la hello@cloudbymina.com cu subiectul "Solicitare rambursare" și includeți adresa de email asociată contului, data plății și motivul solicitării. Confirmăm primirea și analizăm solicitarea, de regulă, în maximum 5 zile lucrătoare. Dacă este aprobată, rambursarea este inițiată pe același instrument de plată; timpul efectiv de afișare depinde de bancă și de procesatorul de plăți.
        </p>
      </section>

      <section>
        <h2>5. Dreptul de retragere</h2>
        <p>
          Dacă achiziționați ca persoană fizică în calitate de consumator, puteți beneficia de dreptul de retragere în termen de 14 zile de la încheierea contractului, în condițiile OUG 34/2014. Dacă solicitați începerea furnizării serviciului în această perioadă, pot deveni aplicabile plata proporțională pentru serviciul deja furnizat sau excepțiile legale privind conținutul și serviciile digitale. Aceste drepturi nu se aplică în mod identic achizițiilor făcute în scop profesional sau de către persoane juridice.
        </p>
      </section>

      <section>
        <h2>6. Anularea abonamentului</h2>
        <p>
          Puteți opri reînnoirea abonamentului oricând din dashboard-ul Mina. În mod obișnuit, anularea intră în vigoare la sfârșitul perioadei lunare sau anuale deja plătite. Orice drept de rambursare prevăzut de lege sau de secțiunile de mai sus rămâne neafectat.
        </p>
      </section>
    </LegalPage>
  )
}
