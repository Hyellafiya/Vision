import { useState } from "react";
import { Share, View } from "react-native";
import { Guard } from "@/components/Guard";
import { Markdown, open } from "@/components/Markdown";
import { Screen } from "@/components/Shell";
import { Button, Card, Chip, Input, Notice, State, T } from "@/components/ui";
import { api } from "@/lib/api";
import { WEB_URL } from "@/lib/config";
import { confirm } from "@/lib/confirm";
import { useAction, useApi } from "@/lib/useApi";

function Spaces() {
  const cols = useApi<any[]>("/collections");
  const marks = useApi<any[]>("/bookmarks");
  const [name, setName] = useState("");
  const [current, setCurrent] = useState("");
  const [expanded, setExpanded] = useState("");
  const [note, setNote] = useState({ title: "", content: "" });
  const action = useAction();
  const reload = () => Promise.all([cols.reload(), marks.reload()]);
  const items = marks.data?.filter((b) => !current || b.collection_id === current) ?? [];
  const shared = cols.data?.find((x) => x.id === current)?.share_token;
  return (
    <Screen title="Spaces">
      <Input placeholder="New collection" value={name} onChangeText={setName} />
      <Button title="Create" disabled={!name.trim()} onPress={() => action.run(async () => { await api("/collections", "POST", { name }); setName(""); await reload(); })} />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip title="All saved" active={!current} onPress={() => setCurrent("")} />
        {cols.data?.map((x) => <Chip key={x.id} title={x.name} active={current === x.id} onPress={() => setCurrent(x.id)} />)}
      </View>
      {current ? <View style={{ flexDirection: "row", gap: 8 }}>
        <Button ghost title={shared ? "Stop sharing" : "Share"} onPress={() => action.run(async () => {
          const { share_token } = await api(`/collections/${current}`, "POST");
          if (share_token && WEB_URL) await Share.share({ message: `${WEB_URL}/share/${share_token}` });
          await reload();
        }, "Sharing updated")} />
        <Button ghost title="Delete collection" onPress={() => confirm("Delete this collection and its items?", () => action.run(async () => { await api(`/collections/${current}`, "DELETE"); setCurrent(""); await reload(); }))} />
      </View> : null}
      <Card>
        <Input placeholder="Note title" value={note.title} onChangeText={(title) => setNote({ ...note, title })} />
        <Input placeholder="Note" multiline value={note.content} onChangeText={(content) => setNote({ ...note, content })} />
        <Button ghost title="Add note" disabled={!note.title.trim()} onPress={() => action.run(async () => { await api("/bookmarks", "POST", { kind: "note", collection_id: current || undefined, ...note }); setNote({ title: "", content: "" }); await reload(); }, "Note added")} />
      </Card>
      <Notice error={action.error} done={action.done} />
      <State loading={marks.loading} error={marks.error || cols.error} empty={!items.length && "Nothing saved here yet."}>
        {items.map((b) => <Card key={b.id} onPress={() => setExpanded(expanded === b.id ? "" : b.id)}>
          <T size={12} mute>{b.kind}</T><T w="800">{b.title}</T>
          {expanded === b.id && <>
            {b.url ? <Button ghost title="Open link" onPress={() => open(b.url)} /> : null}
            <Markdown text={b.content} />
            <Button ghost title="Remove" onPress={() => confirm("Remove this item?", () => action.run(async () => { await api(`/bookmarks/${b.id}`, "DELETE"); await reload(); }))} />
          </>}
        </Card>)}
      </State>
    </Screen>
  );
}
export default function P() { return <Guard><Spaces /></Guard>; }
