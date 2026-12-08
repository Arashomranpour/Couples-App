import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

// Fill these in before you start selling. They appear in both documents.
const OPERATOR = 'the operator of Our Space';
const CONTACT = 'the contact address shown on the sign-in page or in the app store listing';
const UPDATED = '8 December 2026';

const Section = ({ t, children }: { t: string; children: ReactNode }) => (
  <section className="mb-5">
    <h2 className="h2 mb-1">{t}</h2>
    <div className="space-y-2 text-sm leading-relaxed">{children}</div>
  </section>
);

function Shell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="safe-t mx-auto min-h-screen max-w-2xl p-4">
      <Link to="/" className="muted text-sm underline">← Back</Link>
      <div className="glass mt-3 p-5">
        <h1 className="mb-1 text-2xl font-bold">{title}</h1>
        <p className="muted mb-5 text-xs">Last updated {UPDATED}</p>
        {children}
      </div>
    </div>
  );
}

export function Privacy() {
  return (
    <Shell title="Privacy Policy">
      <Section t="The short version">
        <p>Our Space is a private place for two people. What you put in it is for the two of you. We do not sell your data, show ads, or use trackers.</p>
      </Section>
      <Section t="Who we are">
        <p>Our Space is run by {OPERATOR} (“we”). Questions or requests: {CONTACT}.</p>
      </Section>
      <Section t="What we collect">
        <ul className="list-disc space-y-1 pl-5">
          <li><b>Account:</b> your username, display name and a scrambled (hashed) password. We never store your password itself.</li>
          <li><b>Your content:</b> dates, notes, lists, love notes, places, achievements, photos and your chosen theme and background.</li>
          <li><b>Sensitive content you choose to add:</b> cycle (period) entries and your answers in the optional Intimacy section. This is sensitive personal data. We only process it to show it back to you and your partner, as you control in Settings.</li>
          <li><b>Technical data:</b> your IP address is used briefly for security limits (to slow down abuse and bots). Our servers keep ordinary logs for troubleshooting.</li>
        </ul>
      </Section>
      <Section t="Who can see it">
        <ul className="list-disc space-y-1 pl-5">
          <li>Only the two members of your space. Another couple cannot see your data.</li>
          <li>Your cycle data is visible to your partner only if its owner turns on sharing. Your Intimacy answers are private, and your partner sees an item only if you both want it.</li>
          <li>We do not read your content. Our staff can technically reach the database for operating and security reasons, and will only do so when needed to run the service, fix a problem, or follow the law.</li>
        </ul>
      </Section>
      <Section t="Where it is kept">
        <p>Data and photos are stored with Amazon Web Services in Ireland (EU), encrypted at rest. Amazon acts as our processor. We use no analytics or advertising services.</p>
        <p>If you use the Places map, your browser loads map tiles from OpenStreetMap, and searches for place names are sent to OpenStreetMap’s Nominatim service. These services receive your IP address and the search text.</p>
      </Section>
      <Section t="Cookies">
        <p>One essential cookie keeps you signed in. We use no tracking or advertising cookies, so there is no cookie banner.</p>
      </Section>
      <Section t="Why we use it (legal basis)">
        <p>To provide the service you asked for (contract), to keep it secure (legitimate interests), and, for sensitive content such as cycle and intimacy entries, because you choose to add it (your consent, which you can withdraw by deleting the data or your space).</p>
      </Section>
      <Section t="How long we keep it">
        <p>For as long as your space exists. When you delete your space in Settings, your data and photos are erased immediately, and the accounts are removed. Encrypted backups of the database may take up to 35 days to expire.</p>
      </Section>
      <Section t="Your rights">
        <p>You can download a copy of your data and delete everything in Settings at any time. You can also ask us to access, correct or erase your data, to restrict or object to processing, or to move it, and you can complain to your local data protection authority. Contact: {CONTACT}.</p>
      </Section>
      <Section t="Age">
        <p>Our Space is for adults only (18+). We do not knowingly accept anyone under 18. If you think a minor has an account, tell us and we will remove it.</p>
      </Section>
      <Section t="Security">
        <p>Connections use HTTPS, passwords are hashed, photos are private and only reachable by signed-in members, and sign-in and sign-up are rate limited. No system is perfectly secure, so please choose a strong, unique password.</p>
      </Section>
      <Section t="Changes">
        <p>If we change this policy in a way that matters, we will say so in the app. Continuing to use Our Space after that means you accept the update.</p>
      </Section>
      <p className="muted text-xs">This document is a general template and not legal advice. Have it reviewed for your country before selling.</p>
    </Shell>
  );
}

export function Terms() {
  return (
    <Shell title="Terms of Service">
      <Section t="1. Agreement">
        <p>By creating or joining a space you agree to these Terms and the <Link to="/privacy" className="underline">Privacy Policy</Link>. If you do not agree, please do not use Our Space.</p>
      </Section>
      <Section t="2. Who may use it">
        <p>You must be 18 or older and able to enter a binding agreement. A space is for two people in a relationship. You are responsible for keeping your password safe and for what happens under your account.</p>
      </Section>
      <Section t="3. Your content">
        <p>You own what you add. You give us only the permission needed to store it and show it to you and your partner. You promise that you have the right to upload it, and that you will not upload anything illegal, anything showing a person under 18, or anything of someone who has not agreed to be photographed or shared.</p>
      </Section>
      <Section t="4. Acceptable use">
        <ul className="list-disc space-y-1 pl-5">
          <li>No harassment, stalking, or using the app to monitor or control another person.</li>
          <li>No attempts to break, overload or scrape the service, to get around its limits, or to create accounts automatically.</li>
          <li>No sharing of illegal content. We may remove content or suspend accounts that break these rules.</li>
        </ul>
      </Section>
      <Section t="5. Storage limits">
        <p>Each space has a limited amount of photo storage, shown in Settings. When it is full you can delete photos to free room. We may change limits with reasonable notice.</p>
      </Section>
      <Section t="6. Plans and payment">
        <p>New spaces start with a free trial. Paid plans, prices and renewal terms will be shown clearly before you pay. Until then, no payment is taken.</p>
      </Section>
      <Section t="7. Health and wellbeing">
        <p>The cycle tracker and the Intimacy guide are for personal organisation and general information only. They are not medical advice and not a method of contraception. See a qualified professional for health decisions. Everything in the Intimacy section is for consenting adults, and anyone may say no or stop at any time.</p>
      </Section>
      <Section t="8. Ending things">
        <p>You can delete your space at any time in Settings, which erases your data. We may suspend or end access if these Terms are broken or if needed for safety or law. If we shut the service down, we will give notice and a chance to download your data.</p>
      </Section>
      <Section t="9. No guarantees">
        <p>We work hard to keep Our Space running and your memories safe, but the service is provided “as is”. We recommend you download a backup now and then. To the extent the law allows, we are not liable for indirect or lost-data losses, and our total liability is limited to what you paid us in the last 12 months. Nothing here limits rights you cannot lose under the law.</p>
      </Section>
      <Section t="10. Changes and contact">
        <p>We may update these Terms and will tell you in the app when it matters. Questions: {CONTACT}.</p>
      </Section>
      <p className="muted text-xs">This document is a general template and not legal advice. Have it reviewed for your country before selling.</p>
    </Shell>
  );
}
