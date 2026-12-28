"use client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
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

/** A small popover menu that closes on outside click or Escape. */
export function Menu({ label, button, align = "left", children }: { label: string; button: ReactNode; align?: "left" | "right"; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", away); document.addEventListener("keydown", away);
    return () => { document.removeEventListener("mousedown", away); document.removeEventListener("keydown", away); };
  }, [open]);
  return (
    <div ref={ref} className="relative">
      <button type="button" className="iconbtn" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen(!open)}>{button}</button>
      {open && <div className={`menu ${align === "right" ? "right-0" : "left-0"}`}>{children(() => setOpen(false))}</div>}
    </div>
  );
}

export function Page({ title, intro, wide, children }: { title: string; intro?: string; wide?: boolean; children: ReactNode }) {
  return (
    <div className={`mx-auto w-full space-y-4 p-4 md:px-8 md:py-10 rise ${wide ? "max-w-6xl" : "max-w-4xl"}`}>
      <h1 className="text-3xl font-extrabold tracking-tight">{title}</h1>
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

export const host = (url: string) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

/** Turn [n] into a clickable chip pointing at source n. Code is left untouched. */
function linkCitations(text: string, sources: Source[]) {
  return text.split(/(```[\s\S]*?```|`[^`\n]*`)/).map((part, i) => i % 2 ? part
    : part.replace(/\[(\d{1,3})\](?!\()/g, (all, n) => {
        const s = sources.find((x) => x.n === Number(n));
        return s ? `[${n}](<${s.url}> "cite")` : all;
      })).join("");
}

/** react-markdown ignores raw HTML, so model and web text cannot inject markup. */
export function Markdown({ text, sources = [], onCanvas }: { text: string; sources?: Source[]; onCanvas?: (code: string, lang: string) => void }) {
  return (
    <div className="md break-words">
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={{
        code: ({ className, children }) => className === "language-chart"
          ? <Chart source={String(children)} /> : <code className={className}>{children}</code>,
        img: () => null,
        pre: ({ children }) => {
          const props = (children as any)?.props ?? {};
          const lang = String(props.className || "").replace("language-", "");
          if (lang === "chart") return <>{children}</>;
          return <div className="relative"><pre>{children}</pre>
            {onCanvas && <button className="ghost absolute right-2 top-2 text-xs" onClick={() => onCanvas(String(props.children).replace(/\n$/, ""), lang)}>Open in canvas</button>}</div>;
        },
        a: ({ href, title, children }) => <a href={href} target="_blank" rel="noreferrer noopener" className={title === "cite" ? "cite" : undefined}
          aria-label={title === "cite" ? `Source ${children}: ${host(href || "")}` : undefined}>{children}</a>,
      }}>{linkCitations(text, sources)}</ReactMarkdown>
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
