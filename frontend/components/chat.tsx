"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api, download, stream } from "@/lib/api";
import { useAuth } from "./shell";
import { Markdown, Sources, useAction, useApi, type Source } from "./ui";

export const MODES: Record<string, string> = {
  quick: "Quick Search", reasoning: "Reasoning", coding: "Coding", writing: "Writing", data: "Data Analysis",
  learning: "Learning", translation: "Translation", summarize: "Summarize", documents: "Documents",
};
const PROMPTS = ["What changed in renewable energy this week?", "Explain vector databases simply",
  "Debug: why does my React effect run twice?", "Translate 'See you tomorrow' into French"];
const TOPICS = ["AI in African education", "Mobile money regulation", "Battery technology", "Open-source language models"];

type Msg = { id?: string; role: "user" | "assistant"; content: string; sources?: Source[]; related?: string[]; model_id?: string; notice?: string };

export function Chat({ mode: initial = "quick", conversationId, researchId, draft = "" }: { mode?: string; conversationId?: string; researchId?: string; draft?: string }) {
  const { email } = useAuth();
  const [mode, setMode] = useState(MODES[initial] ? initial : "quick");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState(draft);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [model, setModel] = useState("");
  const [days, setDays] = useState("");
  const [domains, setDomains] = useState("");
  const [docs, setDocs] = useState<{ id: string; name: string }[]>([]);
  const [images, setImages] = useState<string[]>([]);
  const [panel, setPanel] = useState(false);
  const [busy, setBusy] = useState(false);
  const cid = useRef(conversationId);
  const action = useAction();
  const info = useApi<any>(email ? "/models" : null);
  const recent = useApi<any[]>(email && !conversationId && !researchId ? "/conversations" : null);

  useEffect(() => {
    if (conversationId && email)
      api(`/conversations/${conversationId}`).then((c) => { setMessages(c.messages); setMode(c.mode); }).catch((e) => setError(e.message));
  }, [conversationId, email]);

  const chosen = useRef(Boolean(initial !== "quick" || conversationId));
  const prefs = useApi<any>(email ? "/preferences" : null);
  useEffect(() => {
    if (!chosen.current && prefs.data?.default_mode && MODES[prefs.data.default_mode]) setMode(prefs.data.default_mode);
  }, [prefs.data]);

  const patch = (f: (m: Msg) => Msg) => setMessages((all) => [...all.slice(0, -1), f(all[all.length - 1])]);

  async function ask(query: string) {
    if (!query.trim() || busy) return;
    setBusy(true); setError(""); setInput(""); setImages([]);
    setMessages((m) => [...m, { role: "user", content: query }, { role: "assistant", content: "" }]);
    const urls = email ? (query.match(/https?:\/\/[^\s)]+/g) || []).slice(0, 3) : [];
    try {
      let finished = false;
      await stream({
        query, mode, conversation_id: cid.current, model_id: model || undefined, research_id: researchId,
        document_ids: docs.map((d) => d.id), urls,
        filters: { days: days ? Number(days) : 0, domains: domains.split(",").map((d) => d.trim()).filter(Boolean) },
      }, (event, data) => {
        if (event === "status") setStatus(data.message);
        if (event === "notice") patch((m) => ({ ...m, notice: data.message }));
        if (event === "sources") { patch((m) => ({ ...m, sources: data.sources })); setImages(data.images || []); }
        if (event === "model") patch((m) => ({ ...m, model_id: data.id }));
        if (event === "delta") patch((m) => ({ ...m, content: m.content + data.text }));
        if (event === "error") setError(data.message);
        if (event === "done") {
          finished = true;
          patch((m) => ({ ...m, content: data.content, related: data.related, id: data.message_id, model_id: data.model_id }));
          if (data.conversation_id && !researchId) {
            cid.current = data.conversation_id;
            window.history.replaceState(null, "", `/chat/${data.conversation_id}`);
          } else cid.current = data.conversation_id;
        }
      });
      if (!finished) setError((e) => e || "The connection closed before the answer finished.");
    } catch (e: any) { setError(e.message); }
    setStatus(""); setBusy(false);
  }

  async function upload(file?: File) {
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    await action.run(async () => {
      const doc = await api("/documents", "POST", form);
      setDocs((d) => [...d, doc].slice(-5));
    }, "File attached");
  }

  function voice() {
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!Recognition) return setError("Voice input is not supported in this browser.");
    const r = new Recognition();
    r.onresult = (e: any) => setInput((t) => `${t} ${e.results[0][0].transcript}`.trim());
    r.onerror = () => setError("Voice input failed. Check microphone permission.");
    r.start();
  }

  const save = (title: string, content: string, kind = "answer", url?: string) =>
    action.run(() => api("/bookmarks", "POST", { kind, title: title.slice(0, 200), content, url }), "Saved to your library");

  const last = [...messages].reverse().find((m) => m.role === "assistant");
  const notReady = info.data && (!info.data.configured.models || !info.data.configured.search);

  const composer = (
    <form className="card space-y-2" onSubmit={(e) => { e.preventDefault(); ask(input); }}>
      <label className="sr-only" htmlFor="q">Your question</label>
      <textarea id="q" className="field resize-none" rows={2} maxLength={8000} value={input} placeholder="Ask anything, or paste a web address"
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); ask(input); } }} />
      {docs.length > 0 && <div className="flex flex-wrap gap-2">{docs.map((d) =>
        <button type="button" key={d.id} className="ghost" onClick={() => setDocs(docs.filter((x) => x.id !== d.id))}>{d.name} ✕</button>)}</div>}
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Mode" className="field !w-auto" value={mode} disabled={!email} onChange={(e) => { chosen.current = true; setMode(e.target.value); }}>
          {Object.entries(MODES).filter(([k]) => info.data?.modes?.[k]?.enabled !== false).map(([k, v]) => <option key={k} value={k}>{info.data?.modes?.[k]?.label || v}</option>)}
        </select>
        {email && <>
          <select aria-label="Model" className="field !w-auto max-w-44" value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">Auto model</option>
            {info.data?.models.map((m: any) => <option key={m.id}>{m.id}</option>)}
          </select>
          <label className="ghost">Attach<input type="file" className="sr-only" disabled={action.busy}
            accept=".pdf,.docx,.txt,.md,.csv,.xlsx,.jpg,.jpeg,.png,.mp3,.wav,.m4a,.mp4,.webm"
            onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
        </>}
        <button type="button" className="ghost" onClick={voice}>Voice</button>
        <button className="btn ml-auto" disabled={busy || !input.trim()}>{busy ? "Working…" : "Ask"}</button>
      </div>
      <details className="text-sm mute">
        <summary>Search filters</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <select aria-label="Time range" className="field !w-auto" value={days} onChange={(e) => setDays(e.target.value)}>
            <option value="">Any time</option><option value="1">Past day</option><option value="7">Past week</option><option value="31">Past month</option><option value="365">Past year</option>
          </select>
          <input aria-label="Only these sites" className="field !w-64" placeholder="Only these sites (a.com, b.org)" value={domains} onChange={(e) => setDomains(e.target.value)} />
        </div>
      </details>
    </form>
  );

  return (
    <div className="flex gap-6 p-4 md:p-8">
      <div className="mx-auto min-w-0 max-w-3xl flex-1 space-y-4">
        {messages.length === 0 && !conversationId && (
          <div className="rise space-y-4 pt-8 text-center">
            <h1 className="text-3xl font-extrabold md:text-4xl">{researchId ? "Ask about this report" : "See further with Vision"}</h1>
            <p className="mute">One platform. Multiple AI models. One excellent answer.</p>
          </div>
        )}
        {!email && <p className="card text-sm mute">Guest search is limited. <Link href="/register">Create an account</Link> for modes, files and history.</p>}
        {notReady && <p className="error">Setup incomplete: {!info.data.configured.models && "no AI model is configured. "}{!info.data.configured.search && "web search is not configured."}</p>}
        {messages.map((m, i) => m.role === "user"
          ? <h2 key={i} className="pt-4 text-xl font-bold break-words">{m.content}</h2>
          : <article key={i} className="rise">
              {m.notice && <p className="error">{m.notice}</p>}
              <Markdown text={m.content} />
              {m.content && <>
                <p className="mute text-xs">{m.model_id}{m.sources?.length ? ` · ${m.sources.length} sources` : " · model knowledge, no web sources"}</p>
                {email && <div className="mt-2 flex flex-wrap gap-2">
                  <button className="ghost" onClick={() => action.run(() => navigator.clipboard.writeText(m.content), "Copied")}>Copy</button>
                  <button className="ghost" onClick={() => save(messages[i - 1]?.content || "Answer", m.content)}>Save</button>
                  {cid.current && !researchId && <>
                    <button className="ghost" onClick={() => action.run(async () => {
                      const { share_token } = await api(`/conversations/${cid.current}`, "POST");
                      if (share_token) await navigator.clipboard.writeText(`${location.origin}/share/${share_token}`);
                    }, "Sharing updated (link copied when on)")}>Share / unshare</button>
                    {["pdf", "docx"].map((f) => <button key={f} className="ghost" onClick={() => action.run(() => download(`/export/conversation/${cid.current}/${f}`, `vision.${f}`))}>{f.toUpperCase()}</button>)}
                  </>}
                </div>}
                {m.related?.map((q) => <button key={q} className="ghost mr-2 mt-2 text-left" onClick={() => ask(q)}>↳ {q}</button>)}
              </>}
            </article>)}
        {status && <p role="status" className="mute animate-pulse">{status}…</p>}
        {error && <p role="alert" className="error">{error}</p>}
        {action.status}
        {composer}
        {images.length > 0 && <div className="flex gap-2 overflow-x-auto">{images.map((u) =>
          <a key={u} href={u} target="_blank" rel="noreferrer noopener"><img src={u} alt="Related search result" loading="lazy" referrerPolicy="no-referrer" className="h-28 rounded-xl" /></a>)}</div>}
        {messages.length === 0 && !conversationId && !researchId && (
          <div className="grid gap-4 sm:grid-cols-2">
            <section className="card space-y-2"><h2 className="font-bold">Try asking</h2>{PROMPTS.map((p) => <button key={p} className="block text-left text-sm cursor-pointer" onClick={() => ask(p)}>{p}</button>)}</section>
            <section className="card space-y-2"><h2 className="font-bold">Research topics</h2>{TOPICS.map((p) => <button key={p} className="block text-left text-sm cursor-pointer" onClick={() => setInput(p)}>{p}</button>)}</section>
            {recent.data?.length ? <section className="card space-y-2"><h2 className="font-bold">Recent</h2>{recent.data.slice(0, 4).map((c) => <Link key={c.id} href={`/chat/${c.id}`} className="block truncate text-sm">{c.title}</Link>)}</section> : null}
            <section className="card space-y-2"><h2 className="font-bold">Explore</h2>
              <Link className="block text-sm" href="/discover">Discover current news</Link>
              <Link className="block text-sm" href="/studio">Open AI Studio</Link>
              <Link className="block text-sm" href="/research">Start deep research</Link></section>
          </div>
        )}
        {last?.sources?.length ? <button className="ghost lg:hidden" onClick={() => setPanel(!panel)}>{panel ? "Hide" : "Show"} sources</button> : null}
        {panel && last?.sources && <div className="lg:hidden"><Sources items={last.sources} /></div>}
      </div>
      {last && (
        <aside aria-label="Sources and details" className="sticky top-4 hidden max-h-[92dvh] w-72 shrink-0 self-start overflow-y-auto lg:block">
          <h2 className="mb-2 font-bold">Sources</h2>
          {last.sources?.length
            ? <Sources items={last.sources} onSave={email ? (s) => save(s.title, s.snippet || "", "source", s.url) : undefined} />
            : <p className="mute text-sm">This answer has no web sources.</p>}
          {last.model_id && <><h2 className="mb-1 mt-4 font-bold">Model</h2><p className="mute text-sm break-all">{last.model_id}</p></>}
          {docs.length > 0 && <><h2 className="mb-1 mt-4 font-bold">Documents</h2>{docs.map((d) => <p key={d.id} className="mute text-sm">{d.name}</p>)}</>}
        </aside>
      )}
    </div>
  );
}
