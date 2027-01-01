"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { api, download, stream } from "@/lib/api";
import { Icon, Mark, type IconName } from "./icons";
import { useAuth } from "./shell";
import { Markdown, Menu, Sources, host, useAction, useApi, type Source } from "./ui";

export const MODES: Record<string, string> = {
  quick: "Search", reasoning: "Think", coding: "Code", writing: "Write", data: "Analyze",
  learning: "Learn", translation: "Translate", summarize: "Summarize", documents: "Documents",
};
/** The one-tap switches. The rest sit under "More". */
const CHIPS: [string, IconName, string][] = [
  ["quick", "search", "Search"], ["reasoning", "think", "Think"], ["deep", "research", "Deep Research"],
  ["coding", "code", "Code"], ["writing", "write", "Write"], ["data", "data", "Analyze"],
];
const IDEAS: Record<string, string[]> = {
  quick: ["What changed in renewable energy this week?", "Explain vector databases simply", "What is new in mobile money regulation?", "Compare the latest battery technologies"],
  reasoning: ["Should a small team choose a monolith or microservices?", "Why does compound interest grow so fast? Step by step", "Analyse the trade-offs of remote work", "Prove that there are infinitely many primes"],
  deep: ["How is AI being used in African classrooms?", "The state of open-source language models", "Barriers to cross-border payments in West Africa", "Evidence on four-day work weeks"],
  coding: ["Debug: why does my React effect run twice?", "Write a Python function that retries with backoff", "Explain SQL window functions with examples", "Refactor nested if statements into guard clauses"],
  writing: ["Draft an email asking for a project deadline extension", "Write a blog post about learning to code", "Rewrite this to sound more confident", "Outline a proposal for a school app"],
  data: ["Attach a CSV and find the main trends", "Which columns are correlated in my spreadsheet?", "Chart monthly revenue from my file", "Summarise outliers in my data"],
};

type Msg = { id?: string; role: "user" | "assistant"; content: string; sources?: Source[]; images?: string[]; related?: string[]; model_id?: string; notice?: string };
type Doc = { title: string; text: string; code?: string; sources?: Source[] };

function Answer({ m, onSave, onCanvas, children }: { m: Msg; onSave?: (s: Source) => void; onCanvas: (d: Doc) => void; children?: ReactNode }) {
  const [tab, setTab] = useState("answer");
  const sources = m.sources ?? [], images = m.images ?? [];
  const tabs = [["answer", "Answer"], ...(sources.length ? [["sources", `Sources · ${sources.length}`]] : []), ...(images.length ? [["images", "Images"]] : [])];
  return (
    <article className="rise flex gap-3">
      <div className="hidden pt-1 sm:block"><Mark size={26} /></div>
      <div className="min-w-0 flex-1 space-y-3">
        {tabs.length > 1 && <div role="tablist" className="flex gap-1">
          {tabs.map(([id, label]) => <button key={id} role="tab" aria-selected={tab === id} className="tab" onClick={() => setTab(id)}>{label}</button>)}
        </div>}
        {m.notice && <p className="error">{m.notice}</p>}
        {tab === "answer" && <>
          {sources.length > 0 && <div className="flex gap-2 overflow-x-auto pb-1">
            {sources.slice(0, 4).map((x) => <a key={x.n} href={x.url} target="_blank" rel="noreferrer noopener" className="source-chip">
              <span className="truncate text-xs font-semibold">{x.title}</span>
              <span className="mute truncate text-xs">{x.n} · {host(x.url)}</span></a>)}
            {sources.length > 4 && <button className="source-chip mute !w-auto text-xs" onClick={() => setTab("sources")}>+{sources.length - 4}</button>}
          </div>}
          <Markdown text={m.content} sources={sources} onCanvas={(code, lang) => onCanvas({ title: lang || "Code", text: "```" + lang + "\n" + code + "\n```", code })} />
          {children}
        </>}
        {tab === "sources" && <Sources items={sources} onSave={onSave} />}
        {tab === "images" && <div className="grid grid-cols-2 gap-2">{images.map((u) =>
          <a key={u} href={u} target="_blank" rel="noreferrer noopener"><img src={u} alt="Related search result" loading="lazy" referrerPolicy="no-referrer" className="w-full rounded-xl" /></a>)}</div>}
      </div>
    </article>
  );
}

export function Chat({ mode: initial = "quick", conversationId, researchId, draft = "" }: { mode?: string; conversationId?: string; researchId?: string; draft?: string }) {
  const { email } = useAuth();
  const router = useRouter();
  const embedded = Boolean(researchId || draft);
  const [mode, setMode] = useState(MODES[initial] ? initial : "quick");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState(draft);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [model, setModel] = useState("");
  const [days, setDays] = useState("");
  const [domains, setDomains] = useState("");
  const [docs, setDocs] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [canvas, setCanvas] = useState<Doc>();
  const [greeting, setGreeting] = useState("Hello");
  const cid = useRef(conversationId);
  const action = useAction();
  const info = useApi<any>(email ? "/models" : null);
  const prefs = useApi<any>(email ? "/preferences" : null);
  const chosen = useRef(Boolean(initial !== "quick" || conversationId));

  useEffect(() => {
    const h = new Date().getHours();
    setGreeting(h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening");
  }, []);
  useEffect(() => {
    if (conversationId && email)
      api(`/conversations/${conversationId}`).then((c) => { setMessages((c.v_messages ?? []).map((m: any) => ({ ...m, sources: m.v_sources ?? [] }))); setMode(c.mode); }).catch((e) => setError(e.message));
  }, [conversationId, email]);
  useEffect(() => {
    if (!chosen.current && prefs.data?.default_mode && MODES[prefs.data.default_mode]) setMode(prefs.data.default_mode);
  }, [prefs.data]);

  const patch = (f: (m: Msg) => Msg) => setMessages((all) => [...all.slice(0, -1), f(all[all.length - 1])]);
  const pick = (next: string) => { chosen.current = true; setMode(next); };

  async function ask(query: string) {
    if (!query.trim() || busy) return;
    setBusy(true); setError(""); setInput("");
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
        if (event === "sources") patch((m) => ({ ...m, sources: data.sources, images: data.images }));
        if (event === "model") patch((m) => ({ ...m, model_id: data.id }));
        if (event === "delta") patch((m) => ({ ...m, content: m.content + data.text }));
        if (event === "error") setError(data.message);
        if (event === "done") {
          finished = true;
          patch((m) => ({ ...m, content: data.content, related: data.related, id: data.message_id, model_id: data.model_id }));
          cid.current = data.conversation_id;
          if (data.conversation_id && !researchId) window.history.replaceState(null, "", `/chat/${data.conversation_id}`);
        }
      });
      if (!finished) setError((e) => e || "The connection closed before the answer finished.");
    } catch (e: any) { setError(e.message); }
    setStatus(""); setBusy(false);
  }

  async function deepResearch() {
    if (!email) return router.push("/register");
    await action.run(async () => {
      const job = await api("/jobs", "POST", { question: input.slice(0, 2000), kind: "research" });
      router.push(`/research/${job.id}`);
    });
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
  const copy = (text: string) => action.run(() => navigator.clipboard.writeText(text), "Copied");
  const downloadText = (d: Doc) => {
    const url = URL.createObjectURL(new Blob([d.code ?? d.text], { type: "text/plain" }));
    Object.assign(document.createElement("a"), { href: url, download: d.code ? "vision-code.txt" : "vision-answer.md" }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const fresh = messages.length === 0 && !conversationId;
  const notReady = info.data && (!info.data.configured.v_models || !info.data.configured.search);
  const chips = CHIPS.filter(([id]) => (id !== "deep" || (fresh && !researchId)));
  const others = Object.entries(MODES).filter(([id]) => !CHIPS.some((c) => c[0] === id));

  const composer = (
    <form className="composer" onSubmit={(e) => { e.preventDefault(); mode === "deep" ? deepResearch() : ask(input); }}>
      <label className="sr-only" htmlFor="q">Your question</label>
      <textarea id="q" className="w-full resize-none bg-transparent px-3 pt-2 text-base outline-none" rows={fresh ? 2 : 1} maxLength={8000} value={input}
        placeholder={mode === "deep" ? "What should Vision research?" : fresh ? "Ask Vision anything" : "Reply to Vision"}
        onChange={(e) => setInput(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); e.currentTarget.form?.requestSubmit(); } }} />
      {docs.length > 0 && <div className="flex flex-wrap gap-2 px-2">{docs.map((d) =>
        <button type="button" key={d.id} className="ghost" onClick={() => setDocs(docs.filter((x) => x.id !== d.id))}>{d.name} ✕</button>)}</div>}
      <div className="flex items-center gap-1">
        <Menu label="Add files and filters" button={<Icon name="plus" />}>
          {() => <>
            {email ? <label className="menuitem"><Icon name="clip" />Attach a file<input type="file" className="sr-only" disabled={action.busy}
              accept=".pdf,.docx,.txt,.md,.csv,.xlsx,.jpg,.jpeg,.png,.mp3,.wav,.m4a,.mp4,.webm"
              onChange={(e) => { upload(e.target.files?.[0]); e.target.value = ""; }} /></label>
              : <Link href="/register" className="menuitem">Sign up to attach files</Link>}
            <p className="mute px-2 pt-2 text-xs font-bold">Search filters</p>
            <select aria-label="Time range" className="field" value={days} onChange={(e) => setDays(e.target.value)}>
              <option value="">Any time</option><option value="1">Past day</option><option value="7">Past week</option><option value="31">Past month</option><option value="365">Past year</option>
            </select>
            <input aria-label="Only these sites" className="field" placeholder="Only sites: a.com, b.org" value={domains} onChange={(e) => setDomains(e.target.value)} />
          </>}
        </Menu>
        {email && <Menu label="More modes" button={<><span className="text-sm">{CHIPS.some((c) => c[0] === mode) ? "More" : MODES[mode]}</span><Icon name="chevron" size={14} /></>}>
          {(close) => others.map(([id, name]) => <button type="button" key={id} className="menuitem" aria-pressed={mode === id} onClick={() => { pick(id); close(); }}>{name}</button>)}
        </Menu>}
        <span className="ml-auto" />
        {email && <Menu align="right" label="Choose model" button={<><span className="max-w-28 truncate text-sm sm:max-w-44">{model || "Auto"}</span><Icon name="chevron" size={14} /></>}>
          {(close) => [["", "Auto: best model for the task"], ...(info.data?.models ?? []).map((m: any) => [m.id, m.id])].map(([id, name]) =>
            <button type="button" key={id} className="menuitem" aria-pressed={model === id} onClick={() => { setModel(id); close(); }}>{name}</button>)}
        </Menu>}
        <button type="button" className="iconbtn" aria-label="Voice input" onClick={voice}><Icon name="mic" /></button>
        <button className="send" aria-label="Ask" disabled={busy || !input.trim()}>{busy ? "…" : <Icon name="up" />}</button>
      </div>
    </form>
  );

  const switches = (
    <div className={`flex gap-2 pb-1 ${fresh ? "flex-wrap justify-center" : "overflow-x-auto sm:flex-wrap sm:justify-center"}`} role="group" aria-label="Mode">
      {chips.map(([id, icon, name]) => <button key={id} type="button" className="chip" aria-pressed={mode === id} disabled={!email && id !== "quick"} onClick={() => pick(id)}><Icon name={icon} size={15} />{name}</button>)}
    </div>
  );

  const notices = <>
    {!email && <p className="mute text-center text-sm">Guest search is limited. <Link href="/register">Create an account</Link> to unlock every mode, files and history.</p>}
    {notReady && <p className="error">Setup incomplete: {!info.data.configured.v_models && "no AI model is configured. "}{!info.data.configured.search && "web search is not configured."}</p>}
    {status && <p role="status" className="shimmer text-sm">{status}…</p>}
    {error && <p role="alert" className="error">{error}</p>}
    {action.status}
  </>;

  if (fresh) return (
    <div className={`mx-auto flex w-full max-w-3xl flex-col gap-5 px-4 py-6 ${embedded ? "" : "min-h-[88dvh] justify-center"}`}>
      {!embedded && <header className="rise text-center">
        <div className="mb-3 flex justify-center"><Mark size={52} /></div>
        <h1 className="greeting">{greeting}{email ? `, ${email.split("@")[0].replace(/^./, (c) => c.toUpperCase())}` : ""}</h1>
        <p className="mute mt-1">What do you want to see clearly?</p>
      </header>}
      {composer}
      {!embedded && switches}
      {notices}
      {!embedded && <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {(IDEAS[mode] ?? IDEAS.quick).map((p) => <button key={p} className="idea" onClick={() => setInput(p)}>{p}</button>)}
      </div>}
    </div>
  );

  const thread = messages.map((m, i) => m.role === "user"
    ? <div key={i} className="flex justify-end pt-4"><h2 className="bubble">{m.content}</h2></div>
    : <Answer key={i} m={m} onCanvas={setCanvas} onSave={email ? (s) => save(s.title, s.snippet || "", "source", s.url) : undefined}>
        {m.content && !(busy && i === messages.length - 1) && <>
          <div className="flex flex-wrap items-center gap-0.5">
            <button className="iconbtn" title="Copy" aria-label="Copy" onClick={() => copy(m.content)}><Icon name="copy" /></button>
            <button className="iconbtn" title="Retry" aria-label="Retry" disabled={busy} onClick={() => ask(messages[i - 1]?.content || "")}><Icon name="retry" /></button>
            {email && <button className="iconbtn" title="Save" aria-label="Save" onClick={() => save(messages[i - 1]?.content || "Answer", m.content)}><Icon name="save" /></button>}
            <button className="iconbtn" title="Open in canvas" aria-label="Open in canvas" onClick={() => setCanvas({ title: messages[i - 1]?.content || "Answer", text: m.content, sources: m.sources })}><Icon name="panel" /></button>
            {email && cid.current && !researchId && <>
              <button className="iconbtn" title="Share" aria-label="Share" onClick={() => action.run(async () => {
                const { share_token } = await api(`/conversations/${cid.current}`, "POST");
                if (share_token) await navigator.clipboard.writeText(`${location.origin}/share/${share_token}`);
              }, "Sharing updated (link copied when on)")}><Icon name="share" /></button>
              <Menu label="Export" button={<Icon name="down" />}>
                {(close) => ["pdf", "docx"].map((f) => <button type="button" key={f} className="menuitem" onClick={() => { close(); action.run(() => download(`/export/conversation/${cid.current}/${f}`, `vision.${f}`)); }}>Export {f.toUpperCase()}</button>)}
              </Menu>
            </>}
            <span className="mute ml-auto text-xs">{m.model_id}{m.sources?.length ? "" : " · no web sources"}</span>
          </div>
          {m.related?.length ? <section className="flex flex-col items-start gap-2 pt-1">
            {m.related.map((q) => <button key={q} className="chip !whitespace-normal text-left" onClick={() => ask(q)}>{q}</button>)}
          </section> : null}
        </>}
      </Answer>);

  return (
    <div className={canvas ? "lg:pr-[42vw]" : ""}>
      <div className="mx-auto flex min-h-[94dvh] w-full max-w-3xl flex-col gap-5 px-4">
        {thread}
        {notices}
        <div className="dock">{switches}<div className="h-2" />{composer}<p className="mute pt-2 text-center text-xs">Vision can make mistakes. Check important facts against the sources.</p></div>
      </div>
      {canvas && <aside aria-label="Canvas" className="canvas">
        <header className="flex items-center gap-1 border-b p-2" style={{ borderColor: "var(--line)" }}>
          <h2 className="min-w-0 flex-1 truncate px-2 font-bold">{canvas.title}</h2>
          <button className="iconbtn" aria-label="Copy canvas" onClick={() => copy(canvas.code ?? canvas.text)}><Icon name="copy" /></button>
          <button className="iconbtn" aria-label="Download" onClick={() => downloadText(canvas)}><Icon name="down" /></button>
          <button className="iconbtn" aria-label="Close canvas" onClick={() => setCanvas(undefined)}><Icon name="close" /></button>
        </header>
        <div className="flex-1 overflow-y-auto p-5"><Markdown text={canvas.text} sources={canvas.sources} /></div>
      </aside>}
    </div>
  );
}
