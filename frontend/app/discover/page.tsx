"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/shell";
import { Chat } from "@/components/chat";
import { Page, State, useApi } from "@/components/ui";

const CATEGORIES = ["technology", "business", "science", "education", "world affairs", "politics", "sports", "research", "innovation"];

export default function Discover() {
  const { email } = useAuth();
  const [topic, setTopic] = useState("technology");
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState({ q: "", source: "" });
  const [asking, setAsking] = useState("");
  const news = useApi<any>(`/news?q=${encodeURIComponent(topic)}&source=${encodeURIComponent(source)}`);

  return (
    <Page title="Discover" intro="Current coverage from the past week, retrieved live.">
      <div className="flex flex-wrap gap-2">{CATEGORIES.map((c) => <button key={c} className={c === topic ? "btn capitalize" : "ghost capitalize"} onClick={() => setTopic(c)}>{c}</button>)}</div>
      {email && <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setTopic(draft.q || topic); setSource(draft.source); }}>
        <input aria-label="Topic" className="field !w-56" placeholder="Search a topic" value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
        <input aria-label="Source site" className="field !w-48" placeholder="Source site (optional)" value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} />
        <button className="btn">Search</button>
      </form>}
      {asking && <div className="card"><button className="ghost" onClick={() => setAsking("")}>Close</button><Chat key={asking} mode="learning" draft={`Summarize this article: ${asking}`} /></div>}
      <State loading={news.loading} error={news.error} empty={news.data && !news.data.articles.length && "No recent articles found."}>
        {news.data?.articles.map((a: any) => (
          <article key={a.url} className="card space-y-1">
            <a href={a.url} target="_blank" rel="noreferrer noopener" className="font-bold">{a.title}</a>
            <p className="mute text-xs">{new URL(a.url).hostname}{a.published ? ` · ${a.published}` : ""}</p>
            <p className="text-sm">{a.snippet.slice(0, 260)}</p>
            {email
              ? <button className="ghost" onClick={() => { setAsking(a.url); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Ask AI about this</button>
              : <Link href="/register" className="text-sm">Sign up to ask AI about this</Link>}
          </article>
        ))}
      </State>
    </Page>
  );
}
