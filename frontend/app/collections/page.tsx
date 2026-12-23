"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Markdown, Page, State, useAction, useApi } from "@/components/ui";

export default function Collections() {
  const cols = useApi<any[]>("/collections");
  const marks = useApi<any[]>("/bookmarks");
  const [name, setName] = useState("");
  const [open, setOpen] = useState<string>("");
  const [note, setNote] = useState({ title: "", content: "" });
  const { run, status } = useAction();
  const reload = () => Promise.all([cols.reload(), marks.reload()]);
  const items = marks.data?.filter((b) => (open ? b.collection_id === open : true)) ?? [];

  return (
    <Page title="Collections and saved items">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/collections", "POST", { name }); setName(""); await reload(); }); }}>
        <input aria-label="Collection name" className="field" required value={name} onChange={(e) => setName(e.target.value)} placeholder="New collection" /><button className="btn">Create</button>
      </form>
      {status}
      <div className="flex flex-wrap gap-2">
        <button className={open ? "ghost" : "btn"} onClick={() => setOpen("")}>All saved</button>
        {cols.data?.map((c) => <button key={c.id} className={open === c.id ? "btn" : "ghost"} onClick={() => setOpen(c.id)}>{c.name}</button>)}
      </div>
      {open && <div className="flex gap-2">
        <button className="ghost" onClick={() => run(async () => {
          const { share_token } = await api(`/collections/${open}`, "POST");
          if (share_token) await navigator.clipboard.writeText(`${location.origin}/share/${share_token}`);
          await reload();
        }, "Sharing updated (link copied when on)")}>{cols.data?.find((c) => c.id === open)?.share_token ? "Stop sharing" : "Share"}</button>
        <button className="ghost" onClick={() => confirm("Delete this collection and its items?") && run(async () => { await api(`/collections/${open}`, "DELETE"); setOpen(""); await reload(); })}>Delete collection</button>
      </div>}
      <form className="card space-y-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/bookmarks", "POST", { kind: "note", collection_id: open || undefined, ...note }); setNote({ title: "", content: "" }); await reload(); }, "Note added"); }}>
        <input aria-label="Note title" className="field" required placeholder="Note title" value={note.title} onChange={(e) => setNote({ ...note, title: e.target.value })} />
        <textarea aria-label="Note" className="field" placeholder="Note" value={note.content} onChange={(e) => setNote({ ...note, content: e.target.value })} />
        <button className="ghost">Add note</button>
      </form>
      <State loading={marks.loading} error={marks.error || cols.error} empty={!items.length && "Nothing saved here yet."}>
        {items.map((b) => <details key={b.id} className="card"><summary>{b.kind}: {b.title}</summary>
          {b.url && <a href={b.url} target="_blank" rel="noreferrer noopener">{b.url}</a>}
          <Markdown text={b.content} />
          <button className="ghost" onClick={() => run(async () => { await api(`/bookmarks/${b.id}`, "DELETE"); await reload(); })}>Remove</button>
        </details>)}
      </State>
    </Page>
  );
}
