"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Page, State, useAction, useApi } from "@/components/ui";

const EMPTY = { provider: "openrouter", model: "", capabilities: "chat,writing", tier: "smart", context_window: "32000", priority: "0", input_cost: "", output_cost: "" };

export default function Admin() {
  const stats = useApi<any>("/admin/analytics");
  const models = useApi<any>("/admin/models");
  const users = useApi<any[]>("/admin/users");
  const settings = useApi<any[]>("/admin/settings");
  const [form, setForm] = useState<Record<string, string>>(EMPTY);
  const [message, setMessage] = useState("");
  const { run, status } = useAction();
  const s = stats.data;
  const saveModel = (row: any) => run(async () => { await api("/admin/models", "POST", row); await models.reload(); }, "Model saved");
  const editUser = (id: string, patch: object) => run(async () => { await api("/admin/users", "PATCH", { id, ...patch }); await users.reload(); }, "User updated");

  return (
    <Page title="Administration">
      {status}
      <State loading={stats.loading} error={stats.error}>
        {s && <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {[["Active users", s.active_users], ["Model calls", s.model_calls], ["Success rate", s.success_rate == null ? "–" : `${(s.success_rate * 100).toFixed(1)}%`],
              ["Avg response", s.avg_response_ms == null ? "–" : `${s.avg_response_ms} ms`], ["API cost", `$${s.api_cost_usd}`], ["Tokens", s.tokens],
              ["Unpriced calls", s.unpriced_calls], ["Payments", s.payment_count], ["Research done", `${s.research_completed}/${s.research_total}`]].map(([k, v]) =>
              <div key={String(k)} className="card"><p className="mute text-xs">{k}</p><p className="text-xl font-bold">{v}</p></div>)}
          </div>
          <p className="mute text-sm">Last {s.window_days} days{s.truncated ? " (partial: row limit reached)" : ""}. Gross verified payment totals are in minor currency units (for NGN, kobo): {JSON.stringify(s.gross_revenue_minor || {})}.</p>
          <details className="card"><summary>Breakdowns and failures</summary><pre className="overflow-x-auto text-xs">{JSON.stringify({ plans: s.plans, models: s.model_distribution, cost_by_workflow: s.cost_by_workflow, top_cost_users: s.top_cost_users, failures: s.failures }, null, 2)}</pre></details>
        </>}
        <section className="card space-y-2">
          <h2 className="font-bold">Models</h2>
          {models.data?.models.map((m: any) => <div key={m.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="flex-1 break-all">{m.id} · priority {m.priority} · {models.data.health[m.id]?.available === false ? "resting after failures" : "ok"}</span>
            <button className="ghost" onClick={() => setForm({ ...m, capabilities: m.capabilities.join(","), input_cost: m.input_cost ?? "", output_cost: m.output_cost ?? "" })}>Edit</button>
            <button className="ghost" onClick={() => saveModel({ ...m, enabled: !m.enabled })}>{m.enabled ? "Disable" : "Enable"}</button>
          </div>)}
          <div className="grid gap-2 sm:grid-cols-4">{Object.keys(EMPTY).map((k) => <label key={k} className="text-xs">{k.replace("_", " ")}
            <input className="field" value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} /></label>)}</div>
          <button className="btn" onClick={() => saveModel({ ...form, capabilities: form.capabilities.split(",").map((c) => c.trim()) })}>Save model</button>
          <p className="mute text-xs">Capabilities: chat, writing, translation, summarize, reasoning, code, tools, vision. Costs are USD per 1M tokens.</p>
          <div className="flex flex-wrap gap-2">{models.data?.providers.map((p: any) => <span key={p.id} className="ghost">
            {p.id}: {p.key_set ? "key set" : "no key"}{" "}
            <button className="underline" onClick={() => run(() => api("/admin/providers", "PUT", { id: p.id, enabled: false }), "Provider disabled")}>disable</button>{" "}
            <button className="underline" onClick={() => run(() => api("/admin/providers", "PUT", { id: p.id, enabled: true, priority: 10 }), "Provider preferred")}>prefer</button>
          </span>)}</div>
        </section>
        <section className="card space-y-2">
          <h2 className="font-bold">Users</h2>
          {users.data?.map((u) => <div key={u.id} className="flex flex-wrap items-center gap-2 text-sm">
            <span className="flex-1 break-all">{u.email} · {u.credits} credits</span>
            <select aria-label="Plan" className="field !w-auto" value={u.plan} onChange={(e) => editUser(u.id, { plan: e.target.value })}>{["free", "pro", "premium", "enterprise"].map((p) => <option key={p}>{p}</option>)}</select>
            <button className="ghost" onClick={() => editUser(u.id, { status: u.status === "active" ? "suspended" : "active" })}>{u.status === "active" ? "Suspend" : "Restore"}</button>
            <button className="ghost" onClick={() => { const v = prompt("Credits", u.credits); if (v !== null) editUser(u.id, { credits: Number(v) }); }}>Credits</button>
            <button className="ghost" onClick={() => { const v = prompt("Daily spend limit in USD", u.daily_spend_limit_usd ?? ""); if (v) editUser(u.id, { daily_spend_limit_usd: Number(v) }); }}>Limit</button>
          </div>)}
        </section>
        <section className="card space-y-2">
          <h2 className="font-bold">Settings (plan credits, feature switches, rate and spend limits)</h2>
          {settings.data?.map((row) => <form key={row.key} onSubmit={(e) => {
            e.preventDefault();
            const raw = new FormData(e.currentTarget).get("value") as string;
            run(async () => { await api("/admin/settings", "PUT", { key: row.key, value: JSON.parse(raw) }); await settings.reload(); }, "Setting saved");
          }}><label className="text-sm">{row.key}<textarea name="value" className="field font-mono" rows={2} defaultValue={JSON.stringify(row.value)} /></label><button className="ghost">Save</button></form>)}
        </section>
        <form className="card flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/admin/announce", "POST", { message }); setMessage(""); }, "Announced"); }}>
          <input aria-label="Announcement" className="field" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Announcement to all users" /><button className="btn">Publish</button>
        </form>
      </State>
    </Page>
  );
}
