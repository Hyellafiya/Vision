import * as DocumentPicker from "expo-document-picker";
import { useState } from "react";
import { Guard } from "@/components/Guard";
import { Screen } from "@/components/Shell";
import { Button, Card, Input, Notice, State, T } from "@/components/ui";
import { api, upload } from "@/lib/api";
import { confirm } from "@/lib/confirm";
import { useAction, useApi } from "@/lib/useApi";

function Knowledge() {
  const docs = useApi<any[]>("/documents");
  const graph = useApi<any[]>("/graph");
  const [q, setQ] = useState("");
  const [found, setFound] = useState<any>();
  const action = useAction();
  const add = async () => {
    const picked = await DocumentPicker.getDocumentAsync({ copyToCacheDirectory: true });
    if (!picked.canceled) await action.run(async () => { await upload(picked.assets[0].uri, picked.assets[0].name); await docs.reload(); }, "Uploaded");
  };
  return (
    <Screen title="Knowledge">
      <Button title={action.busy ? "Working…" : "Upload document"} disabled={action.busy} onPress={add} />
      <Notice error={action.error} done={action.done} />
      <Input placeholder="Search inside your documents" value={q} onChangeText={setQ} />
      <Button ghost title="Search" disabled={!q.trim()} onPress={() => action.run(async () => setFound(await api(`/library/search?q=${encodeURIComponent(q)}`)))} />
      {found && <State empty={!found.results.length && "No matches."}>
        {found.results.map((r: any, i: number) => <Card key={i}><T w="800" size={14}>{r.name}</T><T size={13} mute>{r.excerpt}</T></Card>)}
      </State>}
      <State loading={docs.loading} error={docs.error} empty={!docs.data?.length && "No documents yet."}>
        {docs.data?.map((d) => <Card key={d.id}><T numberOfLines={1}>{d.name}</T><T size={12} mute>{Math.ceil(d.size / 1024)} KB</T>
          <Button ghost title="Delete" onPress={() => confirm(`Delete ${d.name}?`, () => action.run(async () => { await api(`/documents/${d.id}`, "DELETE"); await docs.reload(); }))} /></Card>)}
      </State>
      <Card>
        <T w="800">Knowledge graph</T><T size={13} mute>Facts extracted by a model from your chats. Check them.</T>
        {graph.data?.map((r, i) => <T key={i} size={14}>{r.subject} → {r.relation} → {r.object}</T>)}
        {graph.data?.length ? <Button ghost title="Clear graph" onPress={() => confirm("Clear the graph?", () => action.run(async () => { await api("/graph", "DELETE"); await graph.reload(); }))} /> : <T size={13} mute>Empty. Add chats from History.</T>}
      </Card>
    </Screen>
  );
}
export default function P() { return <Guard><Knowledge /></Guard>; }
