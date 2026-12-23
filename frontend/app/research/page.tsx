"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { Page, State, useAction, useApi } from "@/components/ui";

export default function Research() {
  const [kind, setKind] = useState("research");
  const [question, setQuestion] = useState("");
  const list = useApi<any[]>(`/jobs?kind=${kind}`);
  const { busy, run, status } = useAction();
  const active = list.data?.some((j) => j.status === "queued" || j.status === "running");
  useEffect(() => {
    if (!active) return;
    const t = setInterval(list.reload, 3000);
    return () => clearInterval(t);
  }, [active, list.reload]);

  return (
    <Page title="Research workspace" intro={kind === "research" ? "Plans subtopics, searches several times and writes a cited report (10 credits)."
      : "A supervisor assigns read-only agents to each step. They cannot take external actions (15 credits)."}>
      <div className="flex gap-2">{[["research", "Deep Research"], ["agent", "Agents"]].map(([k, v]) =>
        <button key={k} className={k === kind ? "btn" : "ghost"} onClick={() => setKind(k)}>{v}</button>)}</div>
      <form className="card space-y-2" onSubmit={(e) => { e.preventDefault(); run(async () => { await api("/jobs", "POST", { question, kind }); setQuestion(""); await list.reload(); }, "Queued"); }}>
        <textarea aria-label="Research question" className="field" rows={3} required maxLength={2000} value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="What do you want to investigate?" />
        <button className="btn" disabled={busy}>Start</button>
        {status}
      </form>
      <State loading={list.loading} error={list.error} empty={!list.data?.length && "No tasks yet."}>
        {list.data?.map((j) => (
          <Link key={j.id} href={`/research/${j.id}`} className="card block">
            <div className="font-bold" style={{ color: "var(--ink)" }}>{j.question}</div>
            <div className="mute text-sm">{j.stage}</div>
            <progress className="w-full" value={j.progress} max={100} aria-label="Progress" />
          </Link>
        ))}
      </State>
    </Page>
  );
}
