"use client";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";
import { api, download } from "@/lib/api";
import { Chat } from "@/components/chat";
import { Markdown, Page, Sources, State, useAction, useApi } from "@/components/ui";

export default function Report() {
  const { id } = useParams<{ id: string }>();
  const job = useApi<any>(`/jobs/${id}`);
  const router = useRouter();
  const action = useAction();
  const running = job.data && ["queued", "running"].includes(job.data.status);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(job.reload, 3000);
    return () => clearInterval(t);
  }, [running, job.reload]);
  const j = job.data;

  return (
    <Page title={j?.question || "Report"}>
      <State loading={job.loading} error={job.error}>
        {j && <>
          <p role="status" className="mute">{j.stage}</p>
          {running && <progress className="w-full" value={j.progress} max={100} />}
          {j.error && <p className="error">{j.error}. Your credits were returned.</p>}
          {j.tasks.map((t: any) => <details key={t.id} className="card"><summary>Step {t.n}: {t.agent} agent ({t.status})</summary><p className="mute">{t.instruction}</p><Markdown text={t.output} /></details>)}
          {j.report && <>
            <div className="flex flex-wrap gap-2">
              {["pdf", "docx"].map((f) => <button key={f} className="ghost" onClick={() => action.run(() => download(`/export/research/${id}/${f}`, `vision-report.${f}`))}>Export {f.toUpperCase()}</button>)}
              <button className="ghost" onClick={() => action.run(() => api("/bookmarks", "POST", { kind: "answer", title: j.question.slice(0, 200), content: j.report.slice(0, 50000) }), "Saved")}>Save to library</button>
            </div>
            <article className="card"><Markdown text={j.report} /></article>
            <h2 className="font-bold">Sources</h2>
            <Sources items={j.sources} />
            <Chat mode="reasoning" researchId={id} />
          </>}
          {!running && <button className="ghost" onClick={() => confirm("Delete this task?") && action.run(async () => { await api(`/jobs/${id}`, "DELETE"); router.push("/research"); })}>Delete</button>}
          {action.status}
        </>}
      </State>
    </Page>
  );
}
