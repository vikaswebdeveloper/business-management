import Link from "next/link";
import type { Metadata } from "next";
import { LegalLayout, LegalSection, PageHero } from "@/components/site/blocks";
import { SITE } from "@/lib/site";
import { getSiteInfo } from "@/lib/site-settings";

export async function generateMetadata(): Promise<Metadata> {
  const info = await getSiteInfo();
  return {
    title: "Terms & legal",
    description: `The terms for using ${info.name}, and important legal notices.`,
  };
}

const SECTIONS = [
  { n: 1, title: "Using the service" },
  { n: 2, title: "Accounts and security" },
  { n: 3, title: "Your data and accuracy" },
  { n: 4, title: "Not professional advice" },
  { n: 5, title: "Availability" },
  { n: 6, title: "Intellectual property" },
  { n: 7, title: "Limit of liability" },
  { n: 8, title: "Governing law" },
  { n: 9, title: "Plans, payments and renewal" },
  { n: 10, title: "Changes and support" },
];

export default async function LegalPage() {
  const info = await getSiteInfo();
  return (
    <>
      <PageHero title="Terms of use and legal notices" description={`Last updated ${SITE.updated}. By logging in to ${info.name} you agree to these terms.`} />
      <LegalLayout sections={SECTIONS}>
        <LegalSection n={1} title="Using the service">
          <p data-legal-entity>
            {info.name} is provided by {info.legalName || info.name}
            {info.gstin ? ` (GSTIN ${info.gstin})` : ""}, {info.address || info.location}.
          </p>
          <p>{info.name} is for managing the records of a business. You agree to use it lawfully and not to:</p>
          <ul>
            <li>try to access accounts, data or features you are not allowed to use;</li>
            <li>probe, scan or test the security of the service without written permission;</li>
            <li>upload harmful code or overload the service;</li>
            <li>copy, resell or reverse engineer the service except as the law allows.</li>
          </ul>
        </LegalSection>

        <LegalSection n={2} title="Accounts and security">
          <p>
            Each person logs in with their own email. Logins for a business are created by the administrator or its owner. Keep your password private, use a strong one and tell the owner at once if you think someone else knows it. You are responsible for what is done with your login. We may block access that looks unsafe.
          </p>
        </LegalSection>

        <LegalSection n={3} title="Your data and accuracy">
          <p>
            You own the business information you enter. The application calculates amounts, stock, balances and profit from what is entered, so the results are only as correct as the entries and the price list. Please check important figures before relying on them. Every change is recorded in the activity log.
          </p>
        </LegalSection>

        <LegalSection n={4} title="Not professional advice">
          <p>
            The reports are management tools. They are not tax, accounting, legal or financial advice and they are not a GST invoice or a statutory return. Speak to a qualified professional for those.
          </p>
        </LegalSection>

        <LegalSection n={5} title="Availability">
          <p>We aim to keep the service available, but it may be interrupted for maintenance, upgrades or reasons outside our control. Keep your own backups of important records, for example by exporting to Excel.</p>
        </LegalSection>

        <LegalSection n={6} title="Intellectual property">
          <p>The design, text and software of the service belong to its creators and licensors. These terms do not give you ownership of them. Your own business data stays yours.</p>
        </LegalSection>

        <LegalSection n={7} title="Limit of liability">
          <p>
            To the extent the law allows, the service is provided &quot;as is&quot;, and we are not liable for indirect or consequential loss, lost profit or lost data arising from its use. Nothing here limits liability that cannot be limited by law.
          </p>
        </LegalSection>

        <LegalSection n={8} title="Governing law">
          <p>These terms are governed by the laws of India. Courts at Surat, Gujarat have jurisdiction, unless the law says otherwise.</p>
        </LegalSection>

        <LegalSection n={9} title="Plans, payments and renewal">
          <ul>
            <li>Plans are paid in advance, monthly or yearly, at the prices on the <Link className="font-medium text-primary hover:underline" href="/pricing">pricing page</Link>, through Razorpay.</li>
            <li>After your first purchase you renew the same pack. Time you buy is added after your current plan ends. To change to a bigger or smaller pack, contact support and we will change it for you.</li>
            <li>Plans do not renew automatically. Nothing is charged unless you choose to pay.</li>
            <li>When a plan ends you can view your records for 7 days; after that logins close until you renew. Your records are not deleted.</li>
            <li>If you were charged twice or by mistake, contact support with the payment details and we will look into it.</li>
          </ul>
        </LegalSection>

        <LegalSection n={10} title="Changes and support">
          <p>
            We may update these terms and will change the date above. Continuing to use the service after a change means you accept it. Questions? See our <Link className="font-medium text-primary hover:underline" href="/privacy">privacy policy</Link> or{" "}
            <Link className="font-medium text-primary hover:underline" href="/support">get support</Link>.
          </p>
          <p className="text-xs">This page is a general template and is not legal advice. Please have it reviewed by a lawyer for your own business before relying on it.</p>
        </LegalSection>
      </LegalLayout>
    </>
  );
}
