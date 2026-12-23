"use client";
import { useState } from "react";
import { api } from "@/lib/api";
import { Markdown, Page, Sources, useAction, useApi } from "@/components/ui";

export default function Compare() {
  const models = useApi<any>("/models");
  const saved = useApi<any[]>("/compare");
  const [ids, setIds] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [synthesise, setSynthesise] = useState(true);
  const [result, setResult] = useState<any>();
  const { busy, run, status } = useAction();
  const go = (path: string, body: unknown) => run(async () => { setResult(await api(path, "POST", body)); saved.reload(); });

  return (
    <Page title="Model Comparison and Council" intro="A Premium feature. Compare costs 3 credits per model; Council costs 12.">
      <div className="card space-y-3">
        <fieldset><legend className="font-bold">Models (2 to 4)</legend>
          {models.data?.models.length === 0 && <p className="mute">No models are configured.</p>}
          {models.data?.models.map((m: any) => <label key={m.id} className="mr-4 inline-flex gap-1 text-sm">
            <input type="checkbox" checked={ids.includes(m.id)} onChange={(e) => setIds(e.target.checked ? [...ids, m.id].slice(0, 4) : ids.filter((x) => x !== m.id))} />{m.id}</label>)}
        </fieldset>
        <textarea aria-label="Question" className="field" rows={3} value={question} onChange={(e) => setQuestion(e.target.value)} />
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={synthesise} onChange={(e) => setSynthesise(e.target.checked)} />Also write a consolidated answer</label>
        <div className="flex flex-wrap gap-2">
          <button className="btn" disabled={busy || ids.length < 2 || !question.trim()} onClick={() => go("/compare", { question, model_ids: ids, synthesise })}>Compare</button>
          <button className="ghost" disabled={busy || !question.trim()} onClick={() => go("/council", { question })}>Ask the Model Council</button>
        </div>
        {busy && <p role="status" className="mute animate-pulse">Models are answering…</p>}
        {status}
      </div>
      {result && <>
        {result.synthesis && <section className="card"><h2 className="font-bold">Consolidated answer</h2><Markdown text={result.synthesis} /></section>}
        {result.sources?.length > 0 && <Sources items={result.sources} />}
        <div className="grid gap-3 md:grid-cols-2">{result.results.map((r: any) => (
          <article key={r.model_id} className="card min-w-0">
            <h3 className="font-bold break-all">{r.model_id}</h3>
            {r.error ? <p className="error">{r.error}</p> : <>
              <p className="mute text-xs">{(r.latency_ms / 1000).toFixed(1)}s · {r.output_tokens} tokens · {r.cost_usd == null ? "unpriced" : `$${r.cost_usd.toFixed(5)}`}</p>
              <Markdown text={r.text} />
              <button className={result.preferred_model === r.model_id ? "btn" : "ghost"} onClick={() => run(async () => {
                await api(`/compare/${result.id}/prefer`, "POST", { model_id: r.model_id }); setResult({ ...result, preferred_model: r.model_id });
              })}>Prefer this answer</button>
            </>}
          </article>))}
        </div>
      </>}
      {saved.data?.length ? <section className="card"><h2 className="font-bold">Saved</h2>{saved.data.map((c) =>
        <button key={c.id} className="block cursor-pointer text-left text-sm" onClick={() => setResult(c)}>{c.kind}: {c.question.slice(0, 90)}</button>)}</section> : null}
    </Page>
  );
}
