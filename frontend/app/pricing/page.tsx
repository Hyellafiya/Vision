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
    <Page title="Plans" intro="The price is shown by the payment provider before you pay.">
      {status}
      <div className="grid gap-3 sm:grid-cols-2">{PLANS.map(([id, name, about]) => (
        <section key={id} className="card space-y-2">
          <h2 className="text-lg font-bold">{name}</h2><p className="mute text-sm">{about}</p>
          {!email ? <Link href="/register" className="btn">Get started</Link>
            : id !== "free" && <button className="btn" disabled={busy} onClick={() => run(async () => { location.href = (await api("/billing/checkout", "POST", { plan: id })).url; })}>Choose {name}</button>}
        </section>))}
      </div>
    </Page>
  );
}
