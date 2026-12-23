import type { Metadata } from "next";
import { LegalLayout, LegalSection, PageHero } from "@/components/site/blocks";
import { SITE } from "@/lib/site";
import { getSiteInfo } from "@/lib/site-settings";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    title: "Privacy policy",
    description: `How ${info.name} handles your information: what is stored, why, who can see it and your choices.`,
  };
}

const SECTIONS = [
  { n: 1, title: "Who we are" },
  { n: 2, title: "What we store" },
  { n: 3, title: "What we do not do" },
  { n: 4, title: "Cookies and local storage" },
  { n: 5, title: "Who can see your data" },
  { n: 6, title: "How we protect it" },
  { n: 7, title: "How long we keep it" },
  { n: 8, title: "Your choices" },
  { n: 9, title: "Changes and support" },
];

export default async function PrivacyPage() {
  const info = await getSiteInfo();
  return (
    <>
      <PageHero title="Privacy policy" description={`Last updated ${SITE.updated}. This explains in plain words what ${info.name} stores and why.`} />
      <LegalLayout sections={SECTIONS}>
        <LegalSection n={1} title="Who we are">
          <p>
            {info.name} is a business management application used by small and growing businesses. The business that uses it (the &quot;owner&quot;) decides what information is entered. We, {info.legalName || info.name}, store and process that information for the owner. Contact details are at the end of this page.
          </p>
        </LegalSection>

        <LegalSection n={2} title="What we store">
          <p>The application stores only what is needed to run the business:</p>
          <ul>
            <li>
              <strong>Account details:</strong> name, email address, role (administrator, owner or staff) and a password that is stored only as a one-way hash. We cannot read passwords.
            </li>
            <li>
              <strong>Business records entered by your team:</strong> clients and suppliers (name, phone, city, address, balances), products and prices, sales and orders, purchases, vehicles and drivers if trips are turned on, payments, cheques, expenses, staff payments, returns and stock adjustments.
            </li>
            <li>
              <strong>Activity log:</strong> who added, changed or deleted a record, when, and the old and new values.
            </li>
            <li>
              <strong>Plan payments:</strong> the plan bought, the amount, the dates it covers and the Razorpay order and payment numbers. Card, UPI and bank details are handled by Razorpay and never reach us.
            </li>
            <li>
              <strong>Email record:</strong> for each email we send you (confirming your email, resetting a password) we keep the address, subject, type, time and whether it was delivered, so we can help if one does not arrive. The text of the email is not kept.
            </li>
            <li>
              <strong>Messages you send us</strong> from the Support page: your name, contact details and message.
            </li>
            <li>
              <strong>Security records:</strong> sign-in sessions and failed sign-in attempts (the email tried and the network address) so that guessing passwords can be blocked.
            </li>
          </ul>
        </LegalSection>

        <LegalSection n={3} title="What we do not do">
          <ul>
            <li>We do not sell your data and we do not share it for advertising.</li>
            <li>We do not use advertising or analytics trackers on this website.</li>
          </ul>
        </LegalSection>

        <LegalSection n={4} title="Cookies and local storage">
          <p>
            <strong>One cookie</strong> is used: a secure sign-in cookie that keeps you logged in for up to 30 days. It is needed for the application to work, so it does not ask for consent. It is not readable by scripts.
          </p>
          <p>
            Your browser also remembers your light or dark theme and whether the sidebar is collapsed. This stays on your device. A small service worker shows an offline page when you have no internet; it does not store your business data.
          </p>
        </LegalSection>

        <LegalSection n={5} title="Who can see your data">
          <ul>
            <li>
              <strong>People in your account:</strong> the administrator sees all their businesses; a business owner sees everything in that one business; staff see only the entry screens they are allowed to use.
            </li>
            <li>
              <strong>Us, the service provider:</strong> our platform screens show only what is needed to run the service: your account name, plan, payments, the logins and businesses you have, the emails we sent you and the messages you sent us. They do not show your sales, purchases, clients, stock or any other business entries.
            </li>
            <li>
              <strong>Service providers</strong> that host the application and its database, only to run the service, under their own security commitments.
            </li>
            <li>
              <strong>WhatsApp:</strong> if you tap a payment reminder button, the message text and number are sent to WhatsApp by your own device. Nothing is sent unless you tap it.
            </li>
            <li>We may disclose information if the law requires it.</li>
          </ul>
        </LegalSection>

        <LegalSection n={6} title="How we protect it">
          <ul>
            <li>Encrypted connections (HTTPS) and an encrypted connection to the database.</li>
            <li>Passwords hashed with a strong, slow algorithm; strong password rules; lock-out after repeated wrong attempts.</li>
            <li>Separate administrator, owner and staff permissions, checked on the server for every action; each business&apos;s data is kept apart.</li>
            <li>Security headers, input checks and an activity log of every change.</li>
          </ul>
          <p>No system is perfectly secure, but we work to keep the risk as low as reasonably possible.</p>
        </LegalSection>

        <LegalSection n={7} title="How long we keep it">
          <p>
            Business records are kept for as long as the owner keeps using the service, because accounts need their history. The owner can ask us to delete the data. Sign-in sessions expire after 30 days and expired sessions are removed automatically.
          </p>
        </LegalSection>

        <LegalSection n={8} title="Your choices">
          <ul>
            <li>Ask to see, correct or delete the information we hold about you.</li>
            <li>Ask the owner to deactivate your login. Records are kept for accounting accuracy, but your access ends.</li>
            <li>Change your password at any time from My account.</li>
          </ul>
        </LegalSection>

        <LegalSection n={9} title="Changes and support">
          <p>
            We may update this policy and will change the date above when we do. For questions or requests write to{" "}
            <a className="font-medium text-primary hover:underline" href={`mailto:${info.email}`}>
              {info.email}
            </a>{" "}
            or call {info.phone}.
          </p>
          <p className="text-xs">This page is a plain-language summary and is not legal advice. Please have it reviewed for your own business and location before relying on it.</p>
        </LegalSection>
      </LegalLayout>
    </>
  );
}
