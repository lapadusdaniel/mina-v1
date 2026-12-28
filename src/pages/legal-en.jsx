// English versions of the legal pages, shown when the site language is English.
// Translations of the Romanian texts in Termeni.jsx, Confidentialitate.jsx and Refund.jsx;
// keep them in step when the Romanian text changes.
import LegalPage from './LegalPage'
import { openCookieSettings } from '../services/analytics'

const COMPANY = 'LAPADUS S.R.L., registered office at str. Victoriei nr. 17, sc. D, et. 1, ap. 5, Cugir, Alba County, Romania, tax ID (CUI) 41893743, Trade Register no. J2019001739017'

export function TermsEn() {
  return (
    <LegalPage title="Terms and Conditions" updatedAt="10 December 2026">
      <section>
        <h2>1. Definitions</h2>
        <p>
          "Mina" or the "Platform" — the SaaS service available at cloudbymina.com, operated by {COMPANY} (the "Provider"). "User" or "Photographer" — the individual or company that creates an account on the platform. "Client" — the person a photographer sends a gallery link to. "Gallery" — the collection of photos uploaded by the User and made available to the Client through a unique link. "Content" — the photos, files and any other material uploaded by the User.
        </p>
      </section>

      <section>
        <h2>2. Acceptance of the terms</h2>
        <p>
          By using Mina, you confirm that you are at least 18 years old, that you have the legal capacity to enter into contracts and that you accept these Terms and Conditions in full. If you do not accept these terms, you may not use the Mina services.
        </p>
      </section>

      <section>
        <h2>3. Description of the service</h2>
        <p>
          Mina is a platform for delivering photo galleries online. The services include cloud photo storage, creating and managing client galleries, sharing galleries through a unique link with optional password protection, and client favourite selections.
        </p>
      </section>

      <section>
        <h2>4. Accounts and subscriptions</h2>
        <p>
          <strong>4.1. Registration:</strong> To use Mina you need an account with a valid email address and a password. You are responsible for keeping your account credentials secure.
        </p>
        <p>
          <strong>4.2. Plans and prices:</strong> Free: 15 GB of storage and up to 3 active galleries, free of charge. Start: 100 GB, €7/month or €69/year. Pro: 500 GB, €15/month or €149/year. Studio: 1.5 TB, €25/month or €249/year. For customers in Romania the prices are 29 lei/month or 290 lei/year (Start), 59 lei/month or 590 lei/year (Pro) and 99 lei/month or 990 lei/year (Studio). Paid plans include any number of galleries, within the storage of the plan. The features and the final price that applies are shown before you confirm payment.
        </p>
        <p>
          <strong>4.3. "Founder price" offer (closed):</strong> This offer is no longer available for new subscriptions. Subscriptions taken out under the offer keep the Founder price on each renewal for as long as the paid subscription of the same account stays active without interruption, as set out in the Romanian version of these terms.
        </p>
        <p>
          <strong>4.4. Storage limit:</strong> Each plan has the storage shown in section 4.2. The number of weddings shown next to the plans is a guideline, based on 20 GB per wedding. When the storage is full, existing galleries stay online, but you cannot upload more photos until you free up space or move to a larger plan. The same applies if you move to a plan with less storage than you use.
        </p>
        <p>
          <strong>4.5. Gallery storage period:</strong> On paid plans, galleries stay online while the subscription is active, unless you choose a period (1, 3 or 12 months) or an expiry date. On the Free plan, every gallery has an expiry date: 3 months by default and at most, and it can be extended; Free galleries created before 1 February 2027 keep the date already set. When a subscription ends, galleries with no expiry date, or with a date more than 3 months away, are given 3 months; those created before 1 February 2027 that already have a date within the next 12 months keep it. We send you an email 7 days before a gallery expires. When it expires, the gallery is no longer available to clients and is moved to the trash, where you can restore it for 30 days. After that, the photos are deleted permanently.
        </p>
        <p>
          <strong>4.6. Billing and renewal:</strong> Paid subscriptions are billed in advance, monthly or yearly, as chosen at purchase. Payments are processed by Stripe. By confirming the purchase, you authorise automatic charges at the start of each billing period until you cancel.
        </p>
        <p>
          <strong>4.7. Cancellation:</strong> You can cancel renewal from your dashboard. Unless a refund is due under the law or the Refund Policy, access to the paid plan stays active until the end of the period already paid for.
        </p>
      </section>

      <section>
        <h2>5. Rights and obligations</h2>
        <p>
          <strong>5.1. Your rights:</strong> Mina grants you a limited, non-exclusive and non-transferable right to use the platform under the plan you chose.
        </p>
        <p>
          <strong>5.2. Your obligations:</strong> Do not upload content that is illegal, obscene, defamatory or that infringes the rights of others. Hold the copyright or the licence required for the photos you upload. Do not use the platform for fraudulent or illegal activities. Do not share access to your account with others. Keep your contact details up to date.
        </p>
        <p>
          <strong>5.3. Mina's rights:</strong> We may suspend or close accounts that breach these terms, without prior notice in serious cases.
        </p>
      </section>

      <section>
        <h2>6. Content, copyright and the Mina platform</h2>
        <p>
          <strong>6.1. Your content:</strong> You keep all intellectual property rights in the photos and content you upload. By using the platform, you grant Mina a limited, non-exclusive licence to store and display the content solely to provide the services. Mina does not use your photos for marketing or advertising without your explicit consent.
        </p>
        <p>
          <strong>6.2. The Mina platform:</strong> The Mina platform, including its source code, design, interface, texts, logo and the name "Mina", belongs to LAPADUS S.R.L. and is protected by copyright and intellectual property law. Using Mina does not transfer any of these rights to you.
        </p>
        <p>
          <strong>6.3. Prohibited uses:</strong> You may not (a) copy, reproduce or imitate the platform or parts of it, including its interface and design; (b) decompile, disassemble or try to obtain the source code or server logic, except where the law expressly allows it; (c) extract data automatically (scraping, bots, crawlers) or access other users' galleries without a link legitimately received; (d) circumvent security measures, access controls or plan limits; (e) resell, sublicense or offer the service to third parties as your own. Breaching these rules may lead to the account being closed and to legal action.
        </p>
      </section>

      <section>
        <h2>7. Processing data on the photographer's behalf (Article 28 GDPR)</h2>
        <p>
          <strong>7.1. Roles:</strong> For the photos and client data you upload or collect through galleries (for example, images of the people photographed and clients' names and selections), you are the data controller and LAPADUS S.R.L. acts as the processor. This section is the data processing agreement required by Article 28 of Regulation (EU) 2016/679.
        </p>
        <p>
          <strong>7.2. Subject matter and duration:</strong> Processing consists of storing, organising, displaying to the people you send the link to, downloading and deleting the data, solely to provide the service, for the lifetime of the account or gallery and until the data is deleted.
        </p>
        <p>
          <strong>7.3. The Provider's obligations:</strong> we process the data only on your documented instructions, given through the settings and actions in the platform; we ensure that staff with access are bound by confidentiality; we apply appropriate technical and organisational measures (encryption in transit, access control, password-protected galleries, logging); we assist you, where possible, with data subject requests and security obligations; we notify you without undue delay of any personal data breach affecting you; when the service ends we delete the data unless the law requires us to keep it; and we make available the information needed to demonstrate compliance.
        </p>
        <p>
          <strong>7.4. Sub-processors:</strong> you agree to the use of the sub-processors listed in the Privacy Policy (including Google Firebase, Backblaze, Cloudflare, Stripe and Resend). We will inform you by email before replacing or adding a sub-processor, and you may object by closing your account.
        </p>
        <p>
          <strong>7.5. Your obligations:</strong> you guarantee that you have a legal basis for uploading and sharing your clients' photos and data (for example, your contract with the client or their consent) and that you have informed the people concerned that you use Mina to deliver photos.
        </p>
      </section>

      <section>
        <h2>8. Availability and interruptions</h2>
        <p>
          Mina makes reasonable efforts to keep the service available. We do not guarantee 100% availability, and interruptions may occur because of technical problems at third-party providers (including Cloudflare, Firebase, Backblaze, Stripe or Resend), force majeure or planned maintenance.
        </p>
      </section>

      <section>
        <h2>9. Limitation of liability</h2>
        <p>
          To the extent permitted by Romanian law, Mina is not liable for data loss caused by the user's actions, for indirect, incidental or consequential damages, or for loss of profit or business opportunity. Mina's total liability to a user will not exceed the amount the user paid in the previous 3 months.
        </p>
      </section>

      <section>
        <h2>10. Changes to the terms</h2>
        <p>
          We may change these terms. Significant changes will be announced by email at least 30 days before they take effect. Continuing to use the platform after that notice means you accept the new terms.
        </p>
      </section>

      <section>
        <h2>11. Governing law</h2>
        <p>
          These terms are governed by Romanian law. Any dispute will be settled amicably or, failing agreement, by the competent courts of Romania. If you are a consumer, this does not take away the protection you have under the mandatory laws of your country of residence. Consumers in Romania may contact the National Authority for Consumer Protection (ANPC) and use alternative dispute resolution (SAL): <a href="https://anpc.ro/ce-este-sal/" target="_blank" rel="noopener noreferrer">anpc.ro/ce-este-sal</a>.
        </p>
      </section>

      <section>
        <h2>12. Contact</h2>
        <p>
          For questions about these terms, contact us at hello@cloudbymina.com. Provider: {COMPANY}.
        </p>
      </section>
    </LegalPage>
  )
}

export function PrivacyEn() {
  return (
    <LegalPage title="Privacy Policy" updatedAt="11 December 2026">
      <section>
        <h2>1. Data controller</h2>
        <p>
          The controller of your personal data is {COMPANY}, email hello@cloudbymina.com.
        </p>
        <p>
          For the photos and client data that photographers upload to galleries, the photographer is the controller and LAPADUS S.R.L. acts as the processor, as set out in section 7 of the Terms and Conditions. Clients who want to exercise their rights over this data can contact the photographer directly; if they contact us, we will pass the request on to the photographer.
        </p>
      </section>

      <section>
        <h2>2. Data we collect</h2>
        <p>
          <strong>2.1. Data you provide:</strong> your name and email address (at registration), billing details (name or company name, address and tax ID, saved in your account to issue invoices; card details are processed only by Stripe and never reach Mina), photos and content uploaded to the platform, and messages sent through the contact form.
        </p>
        <p>
          <strong>2.2. Technical and usage data:</strong> our infrastructure providers may process your IP address, browser and device information and technical logs needed for security and for the service to work. Mina processes operational data such as the number of galleries and the storage used. With your consent, Google Analytics collects statistics about the pages and features used, the device type and the general source of the visit. We never send names, email addresses, photos, gallery names, passwords or private links to Analytics. To limit abuse (for example, repeated password attempts), we use IP addresses only in irreversibly encrypted (hashed) form. For each gallery we count client views and downloads, without linking them to identified people.
        </p>
        <p>
          <strong>2.3. The Help assistant:</strong> when you use the Help button in your account, the text of your question (and of the current conversation), the page you are on and your plan are sent to OpenAI to generate the answer. We do not send your name, email address or photos. Conversations are not kept by OpenAI as history and are not used to train models, under the API service terms. Please do not write your clients' personal data in questions.
        </p>
      </section>

      <section>
        <h2>3. Why we process data</h2>
        <p>
          To provide and improve the Mina services, process payments and manage subscriptions, send account communications (transactional emails), meet legal obligations, prevent fraud and keep the platform secure.
        </p>
      </section>

      <section>
        <h2>4. Legal basis</h2>
        <p>
          Performance of the contract (providing the services you signed up for), your consent (for Google Analytics and marketing communications, where applicable), legal obligation (invoicing, accounting) and legitimate interest (platform security, fraud prevention). Declining Analytics does not affect how the platform works.
        </p>
      </section>

      <section>
        <h2>5. Recipients and data transfers</h2>
        <p>
          Your data may be processed by: Stripe — payment processing; Google Firebase — authentication, backend functions and database; Google Analytics — usage statistics, only after consent; Backblaze B2 — file and photo storage; Cloudflare — secure file delivery, protection and edge infrastructure; Resend — sending transactional emails; SmartBill — issuing invoices and submitting them to the Romanian tax authority's e-Factura system (SPV); OpenAI — answers from the Help assistant. The site's fonts are hosted on cloudbymina.com, with no requests to Google's servers.
        </p>
        <p>
          The database (Google Firebase) and photo storage (Backblaze B2) are hosted in the United States, and some of the providers above also process data there. Transfers outside the European Economic Area rely on the EU-U.S. Data Privacy Framework adequacy decision, for certified providers, or on standard contractual clauses approved by the European Commission. We do not sell or rent your data for advertising.
        </p>
      </section>

      <section>
        <h2>6. How long we keep data</h2>
        <p>
          Account data and photos are kept while the account or gallery is active and then for the time needed to delete them, handle requests and meet legal obligations. Galleries of photographers with a paid plan are kept while the subscription is active or until the date the photographer chooses; those on the Free plan, for up to 3 months unless extended. Expired galleries move to the trash, where they are kept for 30 days and then permanently deleted, together with the photos and the clients' selections and reviews. Messages sent through the contact form are kept for 24 months. When you delete your account from Account → Security, your subscription is cancelled and your galleries, photos and account data are permanently deleted; we keep only the account and Stripe customer identifiers, to close payments correctly, and the financial and accounting records. Financial and accounting records are kept for the periods required by law. Some technical copies or logs may remain temporarily in providers' systems, under their retention and backup policies.
        </p>
      </section>

      <section>
        <h2>7. Your rights (GDPR)</h2>
        <p>
          You have the right of access, rectification, erasure, data portability, objection and restriction of processing. You can delete your account and all its data yourself from Account → Security → "Delete account". For the other rights, including a copy of your data, contact us at hello@cloudbymina.com. We will reply within 30 days. You have the right to lodge a complaint with the Romanian data protection authority (ANSPDCP, www.dataprotection.ro) or with the supervisory authority in your country of residence.
        </p>
      </section>

      <section>
        <h2>8. Cookies</h2>
        <p>
          Mina uses essential cookies and local storage for sign-in, sessions, security and preferences. Google Analytics is loaded only if you click "Accept analytics". You can decline without losing any features and withdraw your consent at any time from "Cookie preferences". We do not currently use cookies for behavioural advertising or remarketing.
        </p>
        <p>
          <button type="button" className="legal-inline-button" onClick={openCookieSettings}>Open cookie preferences</button>
        </p>
      </section>

      <section>
        <h2>9. Data security</h2>
        <p>
          We apply appropriate technical and organisational measures to protect your data, including encryption in transit (HTTPS), secure authentication, restricted access to data, gallery passwords stored only in irreversibly encrypted (hashed) form, photo access through links with a share key, and limits on repeated attempts.
        </p>
      </section>

      <section>
        <h2>10. Changes</h2>
        <p>
          This policy may be updated. Significant changes will be announced by email. The date of the last update is shown at the top of this page.
        </p>
      </section>
    </LegalPage>
  )
}

export function RefundEn() {
  return (
    <LegalPage title="Refund Policy" updatedAt="August 2026">
      <section>
        <h2>1. General principles</h2>
        <p>
          Mina offers a free plan so you can try the platform before buying a paid subscription. This policy does not limit any mandatory rights you have under applicable law.
        </p>
      </section>

      <section>
        <h2>2. Eligible refunds</h2>
        <p>
          We may approve a refund when you were charged twice or incorrectly, when the service could not be provided because of a technical error attributable to Mina, or when the refund is required by applicable law. Each request is assessed on its specific circumstances and on how the service was used.
        </p>
      </section>

      <section>
        <h2>3. Non-eligible refunds</h2>
        <p>
          Except where the law provides otherwise, simply not using the account, forgetting to cancel before renewal, or a justified suspension for breaching the Terms and Conditions does not guarantee a refund. This does not affect the legal remedies available for an unauthorised payment or a non-conforming service.
        </p>
      </section>

      <section>
        <h2>4. How to request a refund</h2>
        <p>
          Write to hello@cloudbymina.com with the subject "Refund request" and include the email address of your account, the payment date and the reason for the request. We confirm receipt and usually review the request within 5 working days. If approved, the refund is issued to the same payment method; how long it takes to appear depends on your bank and the payment processor.
        </p>
      </section>

      <section>
        <h2>5. Right of withdrawal</h2>
        <p>
          If you buy as an individual consumer, you may have the right to withdraw within 14 days of the contract, under Directive 2011/83/EU (implemented in Romania by Government Emergency Ordinance 34/2014). If you ask for the service to start during this period, a proportionate payment for the service already provided, or the legal exceptions for digital content and services, may apply. These rights do not apply in the same way to purchases made for professional purposes or by companies.
        </p>
      </section>

      <section>
        <h2>6. Cancelling your subscription</h2>
        <p>
          You can stop your subscription from renewing at any time from your Mina dashboard. Cancellation normally takes effect at the end of the monthly or yearly period already paid for. Any right to a refund under the law or the sections above is not affected.
        </p>
      </section>
    </LegalPage>
  )
}
