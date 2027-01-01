import { useState } from "react";
import { View } from "react-native";
import { Guard } from "@/components/Guard";
import { Markdown } from "@/components/Markdown";
import { Screen } from "@/components/Shell";
import { Button, Card, Chip, Input, Notice, T } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction, useApi } from "@/lib/useApi";

function Compare() {
  const models = useApi<any>("/models");
  const saved = useApi<any[]>("/compare");
  const [ids, setIds] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<any>();
  const action = useAction();
  const go = (path: string, body: unknown) => action.run(async () => { setResult(await api(path, "POST", body)); saved.reload(); });
  return (
    <Screen title="Compare" intro="A Premium feature. Compare costs 3 credits per model; Council costs 12.">
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {models.data?.v_models.map((m: any) => <Chip key={m.id} title={m.id} active={ids.includes(m.id)}
          onPress={() => setIds(ids.includes(m.id) ? ids.filter((x) => x !== m.id) : [...ids, m.id].slice(0, 4))} />)}
      </View>
      {models.data && !models.data.v_models.length ? <T mute>No models are configured.</T> : null}
      <Input placeholder="Your question" multiline value={question} onChangeText={setQuestion} />
      <Button title={action.busy ? "Models are answering…" : "Compare 2 to 4 models"} disabled={action.busy || ids.length < 2 || !question.trim()} onPress={() => go("/compare", { question, model_ids: ids, synthesise: true })} />
      <Button ghost title="Ask the Model Council" disabled={action.busy || !question.trim()} onPress={() => go("/council", { question })} />
      <Notice error={action.error || saved.error} />
      {result?.synthesis ? <Card><T w="800">Consolidated answer</T><Markdown text={result.synthesis} sources={result.v_sources} /></Card> : null}
      {result?.results.map((r: any) => <Card key={r.model_id}>
        <T w="800">{r.model_id}</T>
        {r.error ? <Notice error={r.error} /> : <>
          <T size={12} mute>{(r.latency_ms / 1000).toFixed(1)}s · {r.output_tokens} tokens · {r.cost_usd == null ? "unpriced" : `$${r.cost_usd.toFixed(5)}`}</T>
          <Markdown text={r.text} />
          <Button ghost title={result.preferred_model === r.model_id ? "Preferred ✓" : "Prefer this answer"} onPress={() => action.run(async () => { await api(`/compare/${result.id}/prefer`, "POST", { model_id: r.model_id }); setResult({ ...result, preferred_model: r.model_id }); })} />
        </>}
      </Card>)}
      {saved.data?.length ? <><T w="800">Saved</T>{saved.data.map((x) => <Card key={x.id} onPress={() => setResult(x)}><T size={14} numberOfLines={2}>{x.question}</T></Card>)}</> : null}
    </Screen>
  );
}
export default function P() { return <Guard><Compare /></Guard>; }
