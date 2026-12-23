"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Page, State, useAction, useApi } from "@/components/ui";

export default function Library() {
  const docs = useApi<any[]>("/documents");
  const graph = useApi<any[]>("/graph");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<any>();
  const { busy, run, status } = useAction();
  const upload = (file?: File) => {
    if (!file) return;
    const form = new FormData(); form.append("file", file);
    run(async () => { await api("/documents", "POST", form); await docs.reload(); }, "Uploaded");
  };

  return (
    <Page title="Knowledge Library">
      <label className="btn">{busy ? "Working…" : "Upload document"}<input type="file" className="sr-only" disabled={busy} onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
      {status}
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => setFound(await api(`/library/search?q=${encodeURIComponent(q)}`))); }}>
        <input aria-label="Search documents" className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search inside your documents" />
        <button className="ghost">Search</button>
      </form>
      {found && <State empty={!found.results.length && "No matches."}>
        <p className="mute text-sm">{found.method} search</p>
        {found.results.map((r: any, i: number) => <div key={i} className="card text-sm"><b>{r.name}</b><p className="mute">{r.excerpt}</p></div>)}
      </State>}
      <State loading={docs.loading} error={docs.error} empty={!docs.data?.length && "No documents yet."}>
        {docs.data?.map((d) => <div key={d.id} className="card flex items-center justify-between gap-2">
          <span className="min-w-0 truncate">{d.name} <span className="mute text-sm">{Math.ceil(d.size / 1024)} KB</span></span>
          <button className="ghost" onClick={() => confirm(`Delete ${d.name}?`) && run(async () => { await api(`/documents/${d.id}`, "DELETE"); await docs.reload(); })}>Delete</button>
        </div>)}
      </State>
      <section className="card space-y-1">
        <h2 className="font-bold">Knowledge graph</h2>
        <p className="mute text-sm">Add facts from a conversation on the History page. These are model-extracted, so check them.</p>
        {graph.data?.map((r, i) => <p key={i} className="text-sm"><b>{r.subject}</b> → {r.relation} → <b>{r.object}</b></p>)}
        {graph.data?.length ? <button className="ghost" onClick={() => confirm("Clear the graph?") && run(async () => { await api("/graph", "DELETE"); await graph.reload(); })}>Clear graph</button> : <p className="mute text-sm">Empty.</p>}
      </section>
    </Page>
  );
}
