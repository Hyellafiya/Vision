import { useEffect, useState } from "react";
import { Switch, View } from "react-native";
import { MODES } from "@/components/Chat";
import { Guard } from "@/components/Guard";
import { Screen } from "@/components/Shell";
import { Button, Chip, Input, Notice, State, T } from "@/components/ui";
import { api } from "@/lib/api";
import { useAction, useApi } from "@/lib/useApi";

const FIELDS = [["response_style", "Preferred response style"], ["language", "Reply language"], ["research_preferences", "Research preferences"], ["memory", "Memory (facts Vision should remember)"]];

function Settings() {
  const prefs = useApi<any>("/preferences");
  const models = useApi<any>("/models");
  const [form, setForm] = useState<any>();
  const action = useAction();
  useEffect(() => setForm(prefs.data), [prefs.data]);
  const set = (k: string, v: unknown) => setForm({ ...form, [k]: v });
  return (
    <Screen title="Settings" intro="Review, change or clear everything Vision uses to personalise answers.">
      <State loading={prefs.loading} error={prefs.error}>
        {form && <>
          {FIELDS.map(([k, label]) => <View key={k} style={{ gap: 4 }}><T size={14}>{label}</T><Input placeholder={label} multiline value={form[k] ?? ""} onChangeText={(v) => set(k, v)} /></View>)}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Switch accessibilityLabel="Use memory in answers" value={Boolean(form.memory_enabled)} onValueChange={(v) => set("memory_enabled", v)} /><T>Use memory in answers</T></View>
          <T w="800">Default mode</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{Object.entries(MODES).map(([k, v]) => <Chip key={k} title={v} active={form.default_mode === k} onPress={() => set("default_mode", k)} />)}</View>
          <T w="800">Default model</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            <Chip title="Automatic" active={!form.default_model} onPress={() => set("default_model", "")} />
            {models.data?.v_models.map((m: any) => <Chip key={m.id} title={m.id} active={form.default_model === m.id} onPress={() => set("default_model", m.id)} />)}
          </View>
          <Button title="Save" disabled={action.busy} onPress={() => { const { user_id, updated_at, ...rest } = form; action.run(() => api("/preferences", "PUT", { ...rest, default_model: rest.default_model || "" }), "Saved"); }} />
          <Notice error={action.error} done={action.done} />
        </>}
      </State>
    </Screen>
  );
}
export default function P() { return <Guard><Settings /></Guard>; }
