"use client";
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/components/shell";
import { Chat } from "@/components/chat";
import { Page, State, host, useApi } from "@/components/ui";

const CATEGORIES = ["technology", "business", "science", "education", "world affairs", "politics", "sports", "research", "innovation"];

export default function Discover() {
  const { email } = useAuth();
  const [topic, setTopic] = useState("technology");
  const [source, setSource] = useState("");
  const [draft, setDraft] = useState({ q: "", source: "" });
  const [asking, setAsking] = useState("");
  const news = useApi<any>(`/news?q=${encodeURIComponent(topic)}&source=${encodeURIComponent(source)}`);

  return (
    <Page wide title="Discover" intro="Current coverage from the past week, retrieved live.">
      <div className="flex flex-wrap gap-2">{CATEGORIES.map((c) => <button key={c} className="chip capitalize" aria-pressed={c === topic} onClick={() => setTopic(c)}>{c}</button>)}</div>
      {email && <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); setTopic(draft.q || topic); setSource(draft.source); }}>
        <input aria-label="Topic" className="field !w-56" placeholder="Search a topic" value={draft.q} onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
        <input aria-label="Source site" className="field !w-48" placeholder="Source site (optional)" value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })} />
        <button className="btn">Search</button>
      </form>}
      {asking && <div className="card"><button className="ghost" onClick={() => setAsking("")}>Close</button><Chat key={asking} mode="learning" draft={`Summarize this article: ${asking}`} /></div>}
      <State loading={news.loading} error={news.error} empty={news.data && !news.data.articles.length && "No recent articles found."}>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {news.data?.articles.map((a: any, i: number) => (
            <article key={a.url} className={`card tile flex flex-col gap-2 ${i === 0 ? "sm:col-span-2 lg:col-span-3" : ""}`}>
              <p className="mute text-xs">{host(a.url)}{a.published ? ` · ${a.published}` : ""}</p>
              <a href={a.url} target="_blank" rel="noreferrer noopener" className={`font-extrabold ${i === 0 ? "text-2xl" : ""}`} style={{ color: "var(--ink)" }}>{a.title}</a>
              <p className="mute text-sm">{a.snippet.slice(0, i === 0 ? 360 : 180)}</p>
              <div className="mt-auto pt-2">{email
                ? <button className="chip" onClick={() => { setAsking(a.url); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Ask Vision</button>
                : <Link href="/register" className="text-sm">Sign up to ask about this</Link>}</div>
            </article>
          ))}
        </div>
      </State>
    </Page>
  );
}
