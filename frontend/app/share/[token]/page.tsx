"use client";
import { useParams } from "next/navigation";
import { Markdown, Page, Sources, State, useApi } from "@/components/ui";

export default function Shared() {
  const { token } = useParams<{ token: string }>();
  const shared = useApi<any>(`/share/${encodeURIComponent(token)}`);
  const d = shared.data;
  return (
    <Page title={d?.title || "Shared from Vision"}>
      <State loading={shared.loading} error={shared.error}>
        {d?.messages?.map((m: any) => m.role === "user" ? <h2 key={m.id} className="font-bold">{m.content}</h2>
          : <article key={m.id}><Markdown text={m.content} />{m.sources.length > 0 && <Sources items={m.sources} />}</article>)}
        {d?.items?.map((i: any, n: number) => <article key={n} className="card"><h2 className="font-bold">{i.title}</h2>
          {i.url && <a href={i.url} target="_blank" rel="noreferrer noopener">{i.url}</a>}<Markdown text={i.content} /></article>)}
      </State>
    </Page>
  );
}
