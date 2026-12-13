import { useDocumentTitle } from '../hooks/useDocumentTitle';

function LegalLayout({ title, updated, children }) {
  useDocumentTitle(title);
  return (
    <div className="container-page max-w-3xl py-14">
      <h1 className="text-3xl font-bold tracking-tight text-ink">{title}</h1>
      <p className="mt-2 text-sm text-muted">Last updated: {updated}</p>
      <div className="card mt-8 space-y-6 p-6 text-sm leading-relaxed text-ink sm:p-8 [&_h2]:text-base [&_h2]:font-semibold [&_li]:ml-5 [&_li]:list-disc [&_p]:text-muted [&_li]:text-muted">
        {children}
      </div>
    </div>
  );
}

export function PrivacyPage() {
  return (
    <LegalLayout title="Privacy Policy" updated="December 2026">
      <section><h2>What we collect</h2><p>When you register we store your full name, college email address, department, academic year, an optional phone number and an optional profile picture. Passwords are stored only as secure one-way hashes (bcrypt) and are never visible to anyone, including administrators.</p></section>
      <section><h2>How it is used</h2><ul><li>To verify that you are a student of the college.</li><li>To show your name, department and academic year on listings you publish.</li><li>To keep the marketplace safe (e.g. reviewing registrations and listings).</li></ul></section>
      <section><h2>Who can see it</h2><p>Other verified students can see your name, profile picture, department and academic year on your listings. Your email and phone number are not shown on listings. Administrators can view registration details in order to verify accounts.</p></section>
      <section><h2>Images</h2><p>Product and profile images are stored with our image hosting provider and served by URL.</p></section>
      <section><h2>Cookies</h2><p>We use one essential, http-only cookie to keep you signed in. We do not use advertising or tracking cookies.</p></section>
      <section><h2>Your choices</h2><p>You can edit your profile and delete your active listings at any time. Contact the administrator to request account removal.</p></section>
    </LegalLayout>
  );
}

export function TermsPage() {
  return (
    <LegalLayout title="Terms and Conditions" updated="December 2026">
      <section><h2>Eligibility</h2><p>College Bazaar is only for currently enrolled students who register with an approved college email address and are verified by an administrator.</p></section>
      <section><h2>Listings</h2><ul><li>List only items you own and are allowed to sell, exchange or give away.</li><li>Describe the condition honestly and use real photos of the item.</li><li>Prohibited: illegal items, weapons, alcohol, tobacco, counterfeit goods, exam papers or anything that violates college rules.</li></ul></section>
      <section><h2>Transactions</h2><p>College Bazaar helps students find each other. Arrangements, payments and hand-overs are between the students involved. Meet in safe, public places on campus.</p></section>
      <section><h2>Moderation</h2><p>Administrators may reject registrations and hide listings that break these terms.</p></section>
      <section><h2>Independence</h2><p>College Bazaar is an independent student project and is not an official service of, or endorsed by, any college.</p></section>
    </LegalLayout>
  );
}
