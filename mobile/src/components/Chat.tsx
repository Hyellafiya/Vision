import * as Clipboard from "expo-clipboard";
import * as DocumentPicker from "expo-document-picker";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Modal, Pressable, ScrollView, Share, TextInput, View, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Text as SvgText } from "react-native-svg";
import { api, shareExport, stream, upload } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { WEB_URL } from "@/lib/config";
import { useTheme } from "@/lib/theme";
import { useAction, useApi } from "@/lib/useApi";
import { Icon, Mark, type IconName } from "./Icon";
import { Markdown, host, open, type Source } from "./Markdown";
import { Screen } from "./Shell";
import { Card, Chip, IconButton, Input, Item, Notice, Sheet, T } from "./ui";

export const MODES: Record<string, string> = {
  quick: "Search", reasoning: "Think", coding: "Code", writing: "Write", data: "Analyze",
  learning: "Learn", translation: "Translate", summarize: "Summarize", documents: "Documents",
};
const CHIPS: [string, IconName, string][] = [
  ["quick", "search", "Search"], ["reasoning", "think", "Think"], ["deep", "research", "Deep Research"],
  ["coding", "code", "Code"], ["writing", "write", "Write"], ["data", "data", "Analyze"],
];
const IDEAS: Record<string, string[]> = {
  quick: ["What changed in renewable energy this week?", "Explain vector databases simply", "What is new in mobile money regulation?", "Compare the latest battery technologies"],
  reasoning: ["Monolith or microservices for a small team?", "Why does compound interest grow so fast?", "Analyse the trade-offs of remote work", "Prove there are infinitely many primes"],
  deep: ["How is AI used in African classrooms?", "The state of open-source language models", "Barriers to payments across West Africa", "Evidence on four-day work weeks"],
  coding: ["Why does my React effect run twice?", "A Python function that retries with backoff", "Explain SQL window functions", "Refactor nested ifs into guard clauses"],
  writing: ["An email asking for a deadline extension", "A blog post about learning to code", "Rewrite this to sound more confident", "Outline a proposal for a school app"],
  data: ["Attach a CSV and find the main trends", "Which columns in my file are correlated?", "Chart monthly revenue from my file", "Summarise outliers in my data"],
};

type Msg = { id?: string; role: "user" | "assistant"; content: string; sources?: Source[]; related?: string[]; model_id?: string; notice?: string };
type Doc = { title: string; text: string; sources?: Source[] };

function Greeting({ text }: { text: string }) {
  const { c } = useTheme();
  const size = text.length > 22 ? 25 : 30;
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={text}>
      <Svg width="100%" height={size * 1.6}>
        <Defs><SvgGradient id="g" x1="0" y1="0" x2="1" y2="0"><Stop offset="0" stopColor={c.cyan} /><Stop offset="0.5" stopColor={c.blue} /><Stop offset="1" stopColor={c.violet} /></SvgGradient></Defs>
        <SvgText x="50%" y={size * 1.15} textAnchor="middle" fontSize={size} fontFamily="Manrope_800ExtraBold" fill="url(#g)">{text}</SvgText>
      </Svg>
    </View>
  );
}

function Answer({ m, onCanvas }: { m: Msg; onCanvas: (d: Doc) => void }) {
  const { c } = useTheme();
  const [tab, setTab] = useState<"answer" | "sources">("answer");
  const sources = m.sources ?? [];
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Mark size={24} />
        {sources.length > 0 && (["answer", "sources"] as const).map((t) =>
          <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} onPress={() => setTab(t)}
            style={{ borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, backgroundColor: tab === t ? c.hover : "transparent" }}>
            <T w="600" size={14} mute={tab !== t}>{t === "answer" ? "Answer" : `Sources · ${sources.length}`}</T>
          </Pressable>)}
      </View>
      {m.notice ? <Notice error={m.notice} /> : null}
      {tab === "answer" ? <>
        {sources.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {sources.map((s) => <Card key={s.n} onPress={() => open(s.url)} style={{ width: 170, padding: 10, borderRadius: 16, gap: 0 }}>
            <T w="600" size={12} numberOfLines={1}>{s.title}</T><T size={12} mute numberOfLines={1}>{s.n} · {host(s.url)}</T></Card>)}
        </ScrollView>}
        <Markdown text={m.content} sources={sources} onCanvas={(code, lang) => onCanvas({ title: lang || "Code", text: "```" + lang + "\n" + code + "\n```" })} />
      </> : sources.map((s) => <Card key={s.n} onPress={() => open(s.url)}>
        <T w="600" size={14}>[{s.n}] {s.title}</T><T size={12} mute>{host(s.url)}{s.published ? ` · ${s.published}` : ""}</T></Card>)}
    </View>
  );
}

export function Chat({ conversationId, researchId, initialMode = "quick", draft = "" }: { conversationId?: string; researchId?: string; initialMode?: string; draft?: string }) {
  const { c } = useTheme();
  const { email } = useAuth();
  const inset = useSafeAreaInsets();
  const [mode, setMode] = useState(MODES[initialMode] ? initialMode : "quick");
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState(draft);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [model, setModel] = useState("");
  const [days, setDays] = useState(0);
  const [domains, setDomains] = useState("");
  const [docs, setDocs] = useState<{ id: string; name: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<"" | "add" | "modes" | "models" | "report" | "export">("");
  const [canvas, setCanvas] = useState<Doc>();
  const [reported, setReported] = useState("");
  const cid = useRef(conversationId);
  const abort = useRef<AbortController | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const action = useAction();
  const info = useApi<any>(email ? "/models" : null);
  const prefs = useApi<any>(email ? "/preferences" : null);
  const chosen = useRef(initialMode !== "quick" || Boolean(conversationId));

  useEffect(() => () => abort.current?.abort(), []);
  useEffect(() => {
    if (conversationId && email)
      api(`/conversations/${conversationId}`).then((x) => {
        setMessages((x.v_messages ?? []).map((m: any) => ({ ...m, sources: m.v_sources ?? [] })));
        setMode(x.mode);
      }).catch((e) => setError(e.message));
  }, [conversationId, email]);
  useEffect(() => {
    if (!chosen.current && MODES[prefs.data?.default_mode]) setMode(prefs.data.default_mode);
  }, [prefs.data]);

  const patch = (f: (m: Msg) => Msg) => setMessages((all) => [...all.slice(0, -1), f(all[all.length - 1])]);
  const pick = (next: string) => { chosen.current = true; setMode(next); setSheet(""); };
  const toEnd = () => setTimeout(() => scroll.current?.scrollToEnd({ animated: true }), 60);

  async function ask(query: string) {
    if (!query.trim() || busy) return;
    setBusy(true); setError(""); setInput("");
    setMessages((m) => [...m, { role: "user", content: query }, { role: "assistant", content: "" }]);
    toEnd();
    abort.current = new AbortController();
    try {
      let finished = false;
      await stream({
        query, mode, conversation_id: cid.current, model_id: model || undefined, research_id: researchId,
        document_ids: docs.map((d) => d.id), urls: email ? (query.match(/https?:\/\/[^\s)]+/g) || []).slice(0, 3) : [],
        filters: { days, domains: domains.split(",").map((d) => d.trim()).filter(Boolean) },
      }, (event, data) => {
        if (event === "status") setStatus(data.message);
        if (event === "notice") patch((m) => ({ ...m, notice: data.message }));
        if (event === "v_sources") patch((m) => ({ ...m, sources: data.v_sources }));
        if (event === "delta") patch((m) => ({ ...m, content: m.content + data.text }));
        if (event === "error") setError(data.message);
        if (event === "done") {
          finished = true;
          patch((m) => ({ ...m, content: data.content, related: data.related, id: data.message_id, model_id: data.model_id }));
          cid.current = data.conversation_id;
        }
      }, abort.current.signal);
      if (!finished) setError((e) => e || "The connection closed before the answer finished.");
    } catch (e: any) { if (e.name !== "AbortError") setError(e.message); }
    setStatus(""); setBusy(false);
  }

  async function submit() {
    if (mode !== "deep") return ask(input);
    if (!email) return router.push("/register");
    await action.run(async () => {
      const job = await api("/jobs", "POST", { question: input.slice(0, 2000), kind: "research" });
      setInput(""); router.push(`/research/${job.id}`);
    });
  }

  async function attach() {
    setSheet("");
    const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (picked.canceled) return;
    await action.run(async () => { const doc = await upload(picked.assets[0].uri, picked.assets[0].name); setDocs((d) => [...d, doc].slice(-5)); }, "File attached");
  }

  const fresh = messages.length === 0 && !conversationId;
  const last = [...messages].reverse().find((m) => m.role === "assistant" && m.content);
  const question = [...messages].reverse().find((m) => m.role === "user")?.content ?? "";
  const hour = new Date().getHours();
  const greeting = `${hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening"}${email ? `, ${email.split("@")[0].replace(/^./, (x) => x.toUpperCase())}` : ""}`;
  const notReady = info.data && (!info.data.configured.v_models || !info.data.configured.search);

  const composer = (
    <View style={{ backgroundColor: c.panel, borderColor: c.line, borderWidth: 1, borderRadius: 28, padding: 8, gap: 4 }}>
      <TextInput accessibilityLabel="Your question" multiline maxLength={8000} value={input} onChangeText={setInput} placeholderTextColor={c.mute}
        placeholder={mode === "deep" ? "What should Vision research?" : fresh ? "Ask Vision anything" : "Reply to Vision"}
        style={{ color: c.ink, fontSize: 16, fontFamily: "Manrope_400Regular", paddingHorizontal: 12, paddingTop: 8, minHeight: fresh ? 56 : 40, maxHeight: 140, textAlignVertical: "top" }} />
      {docs.length > 0 && <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{docs.map((d) =>
        <Chip key={d.id} title={`${d.name} ✕`} onPress={() => setDocs(docs.filter((x) => x.id !== d.id))} />)}</View>}
      <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
        <IconButton name="plus" label="Add files and filters" onPress={() => setSheet("add")} />
        {email && <Pressable accessibilityRole="button" onPress={() => setSheet("modes")} style={{ flexDirection: "row", alignItems: "center", gap: 2, padding: 8 }}>
          <T size={14} mute>{CHIPS.some((x) => x[0] === mode) ? "More" : MODES[mode]}</T><Icon name="chevron" size={14} /></Pressable>}
        <View style={{ flex: 1 }} />
        {email && <Pressable accessibilityRole="button" accessibilityLabel="Choose model" onPress={() => setSheet("models")} style={{ flexDirection: "row", alignItems: "center", gap: 2, padding: 8 }}>
          <T size={14} mute numberOfLines={1} style={{ maxWidth: 120 }}>{model || "Auto"}</T><Icon name="chevron" size={14} /></Pressable>}
        <Pressable accessibilityRole="button" accessibilityLabel={busy ? "Stop" : "Ask"} disabled={!busy && !input.trim()} onPress={() => busy ? abort.current?.abort() : submit()}
          style={{ opacity: !busy && !input.trim() ? 0.4 : 1 }}>
          <LinearGradient colors={["#2f62e0", "#7047dd"]} style={{ width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" }}>
            {busy ? <View style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: "#fff" }} /> : <Icon name="up" color="#fff" />}
          </LinearGradient>
        </Pressable>
      </View>
    </View>
  );

  const chips = CHIPS.filter(([id]) => id !== "deep" || (fresh && !researchId))
    .map(([id, icon, name]) => <Chip key={id} icon={icon} title={name} active={mode === id} disabled={!email && id !== "quick"} onPress={() => pick(id)} />);
  const switches = fresh
    ? <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>{chips}</View>
    : <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingBottom: 8 }}>{chips}</ScrollView>;

  const notices = <>
    {!email && <Pressable onPress={() => router.push("/register")}><T size={13} mute style={{ textAlign: "center" }}>Guest search is limited. Create an account to unlock every mode, files and history.</T></Pressable>}
    {notReady ? <Notice error="Vision is not fully set up on the server yet." /> : null}
    {status ? <T size={14} mute accessibilityLiveRegion="polite">{status}…</T> : null}
    <Notice error={error || action.error} done={action.done || reported} />
  </>;

  return (
    <>
      <Screen scrollRef={scroll} dock={fresh ? undefined : <>{switches}{composer}<T size={11} mute style={{ textAlign: "center", paddingTop: 4 }}>Vision can make mistakes. Check important facts.</T></>}>
        {fresh ? <View style={{ flex: 1, justifyContent: "center", gap: 16 }}>
          <View style={{ alignItems: "center", gap: 6 }}><Mark size={52} /><View style={{ alignSelf: "stretch" }}><Greeting text={greeting} /></View><T mute>What do you want to see clearly?</T></View>
          {composer}
          {switches}
          {notices}
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", rowGap: 8 }}>
            {(IDEAS[mode] ?? IDEAS.quick).map((p) => <Card key={p} onPress={() => setInput(p)} style={{ width: "48.5%", borderRadius: 16, padding: 12 }}><T size={14}>{p}</T></Card>)}
          </View>
        </View> : <>
          {messages.map((m, i) => m.role === "user"
            ? <View key={i} style={{ alignSelf: "flex-end", maxWidth: "85%", backgroundColor: c.hover, borderRadius: 22, borderBottomRightRadius: 6, paddingHorizontal: 16, paddingVertical: 10 }}><T w="600" selectable>{m.content}</T></View>
            : <Answer key={i} m={m} onCanvas={setCanvas} />)}
          {notices}
          {last && !busy && <>
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center" }}>
              <IconButton name="copy" label="Copy" onPress={() => action.run(() => Clipboard.setStringAsync(last.content), "Copied")} />
              <IconButton name="retry" label="Retry" onPress={() => ask(question)} />
              {email && <IconButton name="save" label="Save" onPress={() => action.run(() => api("/bookmarks", "POST", { kind: "answer", title: question.slice(0, 200) || "Answer", content: last.content }), "Saved to your library")} />}
              <IconButton name="panel" label="Open in canvas" onPress={() => setCanvas({ title: question || "Answer", text: last.content, sources: last.sources })} />
              {email && cid.current && !researchId && <>
                <IconButton name="share" label="Share link" onPress={() => action.run(async () => {
                  const { share_token } = await api(`/conversations/${cid.current}`, "POST");
                  if (share_token && WEB_URL) await Share.share({ message: `${WEB_URL}/share/${share_token}` });
                }, "Sharing updated")} />
                <IconButton name="down" label="Export" onPress={() => setSheet("export")} />
              </>}
              <Pressable accessibilityRole="button" onPress={() => setSheet("report")} style={{ padding: 8 }}><T size={13} mute>Report</T></Pressable>
            </View>
            {last.model_id ? <T size={12} mute>{last.model_id}{last.sources?.length ? "" : " · no web sources"}</T> : null}
            <View style={{ alignItems: "flex-start", gap: 8 }}>{last.related?.map((q) => <Chip key={q} title={q} onPress={() => ask(q)} />)}</View>
          </>}
        </>}
      </Screen>

      <Sheet visible={sheet === "add"} title="Add files and filters" onClose={() => setSheet("")}>
        <Item icon="clip" title={email ? "Attach a file" : "Sign up to attach files"} onPress={email ? attach : () => { setSheet(""); router.push("/register"); }} />
        <T w="800" size={12} mute>Time range</T>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{([[0, "Any time"], [1, "Past day"], [7, "Past week"], [31, "Past month"], [365, "Past year"]] as const)
          .map(([v, label]) => <Chip key={v} title={label} active={days === v} onPress={() => setDays(v)} />)}</View>
        <Input placeholder="Only sites: a.com, b.org" autoCapitalize="none" autoCorrect={false} value={domains} onChangeText={setDomains} />
      </Sheet>
      <Sheet visible={sheet === "modes"} title="Mode" onClose={() => setSheet("")}>
        {Object.entries(MODES).map(([id, name]) => <Item key={id} title={name} selected={mode === id} onPress={() => pick(id)} />)}
      </Sheet>
      <Sheet visible={sheet === "models"} title="Model" onClose={() => setSheet("")}>
        <Item title="Auto: best model for the task" selected={!model} onPress={() => { setModel(""); setSheet(""); }} />
        {info.data?.v_models.map((m: any) => <Item key={m.id} title={m.id} selected={model === m.id} onPress={() => { setModel(m.id); setSheet(""); }} />)}
      </Sheet>
      <Sheet visible={sheet === "export"} title="Export" onClose={() => setSheet("")}>
        {["pdf", "docx"].map((f) => <Item key={f} icon="down" title={f.toUpperCase()} onPress={() => { setSheet(""); action.run(() => shareExport(`/export/conversation/${cid.current}/${f}`, `vision.${f}`)); }} />)}
      </Sheet>
      <Sheet visible={sheet === "report"} title="Report this answer" onClose={() => setSheet("")}>
        {["harmful", "offensive", "inaccurate", "other"].map((reason) => <Item key={reason} title={reason[0].toUpperCase() + reason.slice(1)} onPress={() => {
          setSheet("");
          action.run(async () => { await api("/report", "POST", { reason, content: `Q: ${question}\n\nA: ${last?.content}`.slice(0, 20000) }); setReported("Thank you. Your report was sent."); });
        }} />)}
      </Sheet>
      <Modal visible={Boolean(canvas)} animationType="slide" onRequestClose={() => setCanvas(undefined)}>
        <View style={{ flex: 1, backgroundColor: c.side, paddingTop: inset.top }}>
          <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 12, borderBottomWidth: 1, borderColor: c.line }}>
            <T w="800" numberOfLines={1} style={{ flex: 1 }}>{canvas?.title}</T>
            <IconButton name="copy" label="Copy canvas" onPress={() => { Clipboard.setStringAsync(canvas?.text ?? ""); }} />
            <IconButton name="share" label="Share canvas" onPress={() => { Share.share({ message: canvas?.text ?? "" }); }} />
            <IconButton name="close" label="Close canvas" onPress={() => setCanvas(undefined)} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: inset.bottom + 20 }}><Markdown text={canvas?.text ?? ""} sources={canvas?.sources} /></ScrollView>
        </View>
      </Modal>
    </>
  );
}
