import type { Metadata } from "next";
import {
  BarChart3,
  BookOpen,
  Boxes,
  CalendarDays,
  ClipboardList,
  FileSpreadsheet,
  Hourglass,
  MessageCircle,
  Receipt,
  Tag,
  Truck,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";
import { Container, CtaBand, FeatureCard, PageHero, SectionHead } from "@/components/site/blocks";

export const metadata: Metadata = {
  title: "Features",
  description: "Everything Business Manager does: trips with truck and driver, fixed prices, stock, ledger, payments, expenses, staff, reports and more.",
};

const GROUPS = [
  {
    title: "Daily work",
    description: "The screens your team uses every day. Fast to fill, hard to get wrong.",
    items: [
      { icon: <Truck />, title: "Purchases and deliveries", text: "One entry per trip with several products. Add the truck number, the driver and the from and to places." },
      { icon: <Tag />, title: "Fixed price list", text: "Set each product's selling and purchase price once. Entries use it automatically and cannot change it." },
      { icon: <Wallet />, title: "Payments and cheques", text: "Record money received and paid by cash, UPI, bank or cheque. Mark cheques cleared or bounced." },
      { icon: <Receipt />, title: "Expenses", text: "Fuel, loading, rent, electricity and more, grouped by category with simple charts." },
    ],
  },
  {
    title: "Stock and accounts",
    description: "Calculated for you from the daily entries.",
    items: [
      { icon: <Boxes />, title: "Live stock", text: "Always up to date, with low-stock alerts and a warning if a delivery is more than what you have." },
      { icon: <BookOpen />, title: "Ledger (khata)", text: "A running balance for every client and supplier, with a printable statement." },
      { icon: <Hourglass />, title: "Dues ageing", text: "See which bills are overdue and by how long, with a one-tap WhatsApp reminder." },
      { icon: <Undo2 />, title: "Returns and adjustments", text: "Goods returned by clients or to suppliers, and damaged, short or extra stock." },
    ],
  },
  {
    title: "Reports and control",
    description: "Understand the business and keep it under control.",
    items: [
      { icon: <BarChart3 />, title: "Dashboard and profit and loss", text: "Sales, purchases, expenses, cash and profit, compared with the previous period." },
      { icon: <CalendarDays />, title: "Daily and monthly summary", text: "One page for a day or a month, with every trip. Print it or save it as PDF." },
      { icon: <Users />, title: "Staff and salaries", text: "Salaries, daily wages, advances and bonuses, included in your costs." },
      { icon: <ClipboardList />, title: "Activity log", text: "Who changed what and when, with the old and new values." },
      { icon: <FileSpreadsheet />, title: "Excel and print", text: "Export any list to Excel. Print challans and statements." },
      { icon: <MessageCircle />, title: "WhatsApp reminders", text: "A ready message with the amount due, sent from your own WhatsApp." },
    ],
  },
];

export default function FeaturesPage() {
  return (
    <>
      <PageHero
        eyebrow="Features"
        title="Simple to use every day. Complete when you need the details."
        description="Business Manager covers the whole cycle from a truck leaving the godown to the profit at the end of the month."
      />
      {GROUPS.map((g, i) => (
        <section key={g.title} className={i % 2 === 1 ? "border-y border-border/60 bg-card/60 py-14 sm:py-20" : "py-14 sm:py-20"}>
          <Container>
            <SectionHead center={false} title={g.title} description={g.description} />
            <div className={`mt-8 grid gap-4 sm:grid-cols-2 ${g.items.length === 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
              {g.items.map((f) => (
                <FeatureCard key={f.title} icon={f.icon} title={f.title}>
                  {f.text}
                </FeatureCard>
              ))}
            </div>
          </Container>
        </section>
      ))}
      <CtaBand />
    </>
  );
}
