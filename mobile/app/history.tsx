import { router, useFocusEffect } from "expo-router";
import { useCallback, useState } from "react";
import { Guard } from "@/components/Guard";
import { Screen } from "@/components/Shell";
import { Button, Card, Input, Notice, State, T } from "@/components/ui";
import { api } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { useAction, useApi } from "@/lib/useApi";

function History() {
  const [q, setQ] = useState("");
  const list = useApi<any[]>(`/conversations?q=${encodeURIComponent(q)}`);
  const action = useAction();
  const { reload } = list;
  useFocusEffect(useCallback(() => { reload(); }, [reload]));
  return (
    <Screen title="History">
      <Input placeholder="Search titles" value={q} onChangeText={setQ} />
      <Notice error={action.error} done={action.done} />
      <State loading={list.loading} error={list.error} empty={!list.data?.length && "No conversations yet."}>
        {list.data?.map((x) => <Card key={x.id} onPress={() => router.push(`/chat/${x.id}`)}>
          <T w="600" numberOfLines={2}>{x.title}</T>
          <Button ghost title="Add to knowledge graph (2 credits)" disabled={action.busy} onPress={() => action.run(() => api("/graph", "POST", { conversation_id: x.id }), "Added to your knowledge graph")} />
          <Button ghost title="Delete" onPress={() => confirm("Delete this conversation?", () => action.run(async () => { await api(`/conversations/${x.id}`, "DELETE"); await reload(); }))} />
        </Card>)}
      </State>
    </Screen>
  );
}
export default function P() { return <Guard><History /></Guard>; }
