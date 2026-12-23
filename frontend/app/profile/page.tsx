"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, supabase } from "@/lib/api";
import { Page, State, useAction, useApi } from "@/components/ui";

export default function Profile() {
  const me = useApi<any>("/me");
  const [name, setName] = useState("");
  const [confirmEmail, setConfirm] = useState("");
  const [password, setPassword] = useState("");
  const [keyName, setKeyName] = useState("");
  const [newKey, setNewKey] = useState("");
  const profile = me.data?.profile;
  const developer = profile && (profile.plan === "enterprise" || profile.role === "admin");
  const keys = useApi<any[]>(developer ? "/keys" : null);
  const { busy, run, status } = useAction();
  const router = useRouter();

  return (
    <Page title="Your account">
      <State loading={me.loading} error={me.error}>
        {profile && <>
          {me.data.notifications.map((n: any) => <p key={n.id} className="card">📣 {n.message}</p>)}
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="card"><p className="mute text-sm">Plan</p><p className="text-xl font-bold capitalize">{profile.plan}</p><Link href="/pricing" className="text-sm">Change plan</Link></div>
            <div className="card"><p className="mute text-sm">Credits left</p><p className="text-xl font-bold">{profile.credits}</p></div>
            <div className="card"><p className="mute text-sm">Email</p><p className="break-all">{profile.email}</p>{profile.role === "admin" && <Link href="/admin">Admin dashboard</Link>}</div>
          </div>
          <section className="card"><h2 className="font-bold">Recent searches</h2>{me.data.recent.map((c: any) => <Link key={c.id} href={`/chat/${c.id}`} className="block truncate text-sm">{c.title}</Link>)}{!me.data.recent.length && <p className="mute text-sm">None yet.</p>}</section>
          <section className="card"><h2 className="font-bold">Research</h2>{me.data.research.map((j: any) => <Link key={j.id} href={`/research/${j.id}`} className="block truncate text-sm">{j.question} ({j.status})</Link>)}{!me.data.research.length && <p className="mute text-sm">None yet.</p>}</section>
          <section className="card"><h2 className="font-bold">Model usage (last 500 calls)</h2>{Object.entries(me.data.model_usage).map(([m, n]) => <p key={m} className="text-sm">{m}: {String(n)}</p>)}</section>
          <section className="card"><h2 className="font-bold">Credit and billing history</h2>{me.data.transactions.map((t: any) => <p key={t.id} className="text-sm">{new Date(t.created_at).toLocaleDateString()} · {t.amount > 0 ? "+" : ""}{t.amount} · {t.reason}</p>)}</section>
          <section className="card space-y-2"><h2 className="font-bold">Profile and security</h2>
            <input aria-label="Display name" className="field" placeholder={profile.display_name || "Display name"} value={name} onChange={(e) => setName(e.target.value)} />
            <button className="ghost" disabled={!name} onClick={() => run(() => api("/preferences", "PUT", { display_name: name }), "Name saved")}>Save name</button>
            <input aria-label="New password" type="password" className="field" placeholder="New password (10+ characters)" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="ghost" disabled={password.length < 10} onClick={() => run(async () => { const { error } = await supabase.auth.updateUser({ password }); if (error) throw error; setPassword(""); }, "Password changed")}>Change password</button>
          </section>
          {developer && <section className="card space-y-2"><h2 className="font-bold">Developer API keys</h2>
            {keys.data?.map((k) => <p key={k.id} className="text-sm">{k.name} ({k.prefix}…) <button className="ghost" onClick={() => run(async () => { await api(`/keys/${k.id}`, "DELETE"); await keys.reload(); })}>Revoke</button></p>)}
            <input aria-label="Key name" className="field" placeholder="Key name" value={keyName} onChange={(e) => setKeyName(e.target.value)} />
            <button className="ghost" disabled={!keyName} onClick={() => run(async () => { setNewKey((await api("/keys", "POST", { name: keyName })).key); await keys.reload(); })}>Create key</button>
            {newKey && <p className="text-sm break-all">Copy now, shown once: <code>{newKey}</code></p>}
          </section>}
          <section className="card space-y-2"><h2 className="font-bold">Delete account</h2>
            <p className="mute text-sm">Permanently removes your data and files. Cancel any paid subscription first. Type your email to confirm.</p>
            <input aria-label="Confirm email" className="field" value={confirmEmail} onChange={(e) => setConfirm(e.target.value)} />
            <button className="ghost" disabled={busy || confirmEmail !== profile.email} onClick={() => run(async () => {
              await api("/me", "DELETE", { confirm: confirmEmail }); await supabase.auth.signOut(); router.push("/");
            })}>Delete my account</button>
          </section>
          {status}
        </>}
      </State>
    </Page>
  );
}
