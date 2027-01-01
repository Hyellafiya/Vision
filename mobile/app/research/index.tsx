import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { View } from "react-native";
import { Guard } from "@/components/Guard";
import { Screen } from "@/components/Shell";
import { Button, Card, Chip, Input, Notice, State, T } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction, useApi } from "@/lib/useApi";

function Research() {
  const [kind, setKind] = useState("research");
  const [question, setQuestion] = useState("");
  const list = useApi<any[]>(`/jobs?kind=${kind}`);
  const action = useAction();
  const { reload } = list;
  useFocusEffect(useCallback(() => { const t = setInterval(reload, 4000); reload(); return () => clearInterval(t); }, [reload]));
  return (
    <Screen title="Research" intro={kind === "research" ? "Searches several times and writes a cited report (10 credits)." : "Read-only agents work through each step (15 credits)."}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip title="Deep Research" active={kind === "research"} onPress={() => setKind("research")} />
        <Chip title="Agents" active={kind === "agent"} onPress={() => setKind("agent")} />
      </View>
      <Input placeholder="What do you want to investigate?" multiline maxLength={2000} value={question} onChangeText={setQuestion} />
      <Button title="Start" disabled={action.busy || !question.trim()} onPress={() => action.run(async () => { await api("/jobs", "POST", { question, kind }); setQuestion(""); await reload(); }, "Queued")} />
      <Notice error={action.error} done={action.done} />
      <State loading={list.loading} error={list.error} empty={!list.data?.length && "No tasks yet."}>
        {list.data?.map((j) => <Card key={j.id} onPress={() => router.push(`/research/${j.id}`)}><T w="800">{j.question}</T><T size={13} mute>{j.stage} · {j.progress}%</T></Card>)}
      </State>
    </Screen>
  );
}
export default function P() { return <Guard><Research /></Guard>; }
