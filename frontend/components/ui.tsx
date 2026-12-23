"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { api } from "@/lib/api";

export function useApi<T = any>(path: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(Boolean(path));
  const reload = useCallback(async () => {
    if (!path) return;
    try { setData(await api<T>(path)); setError(""); }
    catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }, [path]);
  useEffect(() => { setLoading(Boolean(path)); reload(); }, [reload, path]);
  return { data, error, loading, reload };
}

/** Run an action with busy, error and success states. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const run = async (fn: () => Promise<unknown>, success = "") => {
    setBusy(true); setError(""); setDone("");
    try { await fn(); setDone(success); } catch (e: any) { setError(e.message); }
    setBusy(false);
  };
  const status = error ? <p role="alert" className="error">{error}</p> : done ? <p role="status">{done}</p> : null;
  return { busy, run, status };
}

export function Page({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 p-4 md:p-8 rise">
      <h1 className="text-2xl font-extrabold">{title}</h1>
      {intro && <p className="mute">{intro}</p>}
      {children}
    </div>
  );
}

export function State({ loading, error, empty, children }: { loading?: boolean; error?: string; empty?: string | false; children?: ReactNode }) {
  if (loading) return <p role="status" className="mute">Loading…</p>;
  if (error) return <p role="alert" className="error">{error}</p>;
  if (empty) return <p className="card mute">{empty}</p>;
  return <>{children}</>;
}

function Chart({ source }: { source: string }) {
  try {
    const c = JSON.parse(source);
    const max = Math.max(...c.values.map((v: number) => Math.abs(v)), 1);
    return (
      <figure className="card my-3">
        <figcaption className="mb-2 font-bold">{String(c.title)}</figcaption>
        {c.labels.map((label: string, i: number) => (
          <div key={i} className="mb-1 flex items-center gap-2 text-sm">
            <span className="w-28 shrink-0 truncate">{String(label)}</span>
            <span className="h-3 rounded" style={{ width: `${(Math.abs(c.values[i]) / max) * 60}%`, background: "var(--cyan)" }} />
            <span>{c.values[i]}</span>
          </div>
        ))}
      </figure>
    );
  } catch { return <pre>{source}</pre>; }
}

/** react-markdown ignores raw HTML, so model and web text cannot inject markup. */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="md break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
        code: ({ className, children }) => className === "language-chart"
          ? <Chart source={String(children)} /> : <code className={className}>{children}</code>,
        img: () => null,
        a: ({ href, children }) => <a href={href} target="_blank" rel="noreferrer noopener">{children}</a>,
      }}>{text}</ReactMarkdown>
    </div>
  );
}

export type Source = { n: number; title: string; url: string; snippet?: string; published?: string | null };

export function Sources({ items, onSave }: { items: Source[]; onSave?: (s: Source) => void }) {
  return (
    <ol className="space-y-2">
      {items.map((s) => (
        <li key={s.n} className="card !p-3 text-sm">
          <a href={s.url} target="_blank" rel="noreferrer noopener" className="font-semibold">[{s.n}] {s.title}</a>
          <div className="mute truncate">{new URL(s.url).hostname}{s.published ? ` · ${s.published}` : ""}</div>
          {onSave && <button className="ghost mt-2" onClick={() => onSave(s)}>Bookmark</button>}
        </li>
      ))}
    </ol>
  );
}
