"use client";
import Link from "next/link";
import { useState } from "react";
import { api } from "@/lib/api";
import { Page, State, useAction, useApi } from "@/components/ui";

export default function History() {
  const [q, setQ] = useState("");
  const list = useApi<any[]>(`/conversations?q=${encodeURIComponent(q)}`);
  const { busy, run, status } = useAction();
  return (
    <Page title="History">
      <input aria-label="Search history" className="field" placeholder="Search titles" value={q} onChange={(e) => setQ(e.target.value)} />
      {status}
      <State loading={list.loading} error={list.error} empty={!list.data?.length && "No conversations yet."}>
        {list.data?.map((c) => <div key={c.id} className="card flex flex-wrap items-center gap-2">
          <Link href={`/chat/${c.id}`} className="min-w-0 flex-1 truncate">{c.title}</Link>
          <button className="ghost" disabled={busy} onClick={() => run(() => api("/graph", "POST", { conversation_id: c.id }), "Added to your knowledge graph")}>Graph (2 credits)</button>
          <button className="ghost" onClick={() => confirm("Delete this conversation?") && run(async () => { await api(`/conversations/${c.id}`, "DELETE"); await list.reload(); })}>Delete</button>
        </div>)}
      </State>
    </Page>
  );
}
