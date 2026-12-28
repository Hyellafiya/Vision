"use client";
import Link from "next/link";
import { api } from "@/lib/api";
import { useAuth } from "@/components/shell";
import { Page, useAction } from "@/components/ui";

const PLANS = [
  ["free", "Free", "AI search, limited monthly credits, core modes."],
  ["pro", "Pro", "More credits, more research and more files."],
  ["premium", "Premium", "Model comparison, Model Council and higher limits."],
  ["enterprise", "Enterprise", "Developer API access and the highest limits."],
];

export default function Pricing() {
  const { email } = useAuth();
  const { busy, run, status } = useAction();
  return (
    <Page wide title="Plans" intro="The price is shown by the payment provider before you pay.">
      {status}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">{PLANS.map(([id, name, about]) => (
        <section key={id} className={`card flex flex-col gap-3 ${id === "premium" ? "featured" : ""}`}>
          <h2 className="text-lg font-bold">{name}</h2><p className="mute flex-1 text-sm">{about}</p>
          {!email ? <Link href="/register" className="btn">Get started</Link>
            : id !== "free" && <button className="btn" disabled={busy} onClick={() => run(async () => { location.href = (await api("/billing/checkout", "POST", { plan: id })).url; })}>Choose {name}</button>}
        </section>))}
      </div>
    </Page>
  );
}
