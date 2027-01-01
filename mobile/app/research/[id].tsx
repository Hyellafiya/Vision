import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { Alert, View } from "react-native";
import { Guard } from "@/components/Guard";
import { Markdown, host, open } from "@/components/Markdown";
import { Screen } from "@/components/Shell";
import { Button, Card, Notice, State, T } from "@/components/ui";
import { api, shareExport } from "@/lib/api";
import { useTheme } from "@/lib/theme";
import { useAction, useApi } from "@/lib/useApi";

function Report() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { c } = useTheme();
  const job = useApi<any>(`/jobs/${id}`);
  const action = useAction();
  const j = job.data;
  const running = j && ["queued", "running"].includes(j.status);
  const { reload } = job;
  useEffect(() => { if (!running) return; const t = setInterval(reload, 3000); return () => clearInterval(t); }, [running, reload]);
  return (
    <Screen title={j?.question || "Report"}>
      <State loading={job.loading} error={job.error}>
        {j && <>
          <T mute>{j.stage}</T>
          {running && <View accessibilityRole="progressbar" style={{ height: 6, borderRadius: 3, backgroundColor: c.line }}><View style={{ height: 6, borderRadius: 3, backgroundColor: c.violet, width: `${j.progress}%` }} /></View>}
          {j.error ? <Notice error={`${j.error}. Your credits were returned.`} /> : null}
          {j.tasks.map((t: any) => <Card key={t.id}><T w="800" size={14}>Step {t.n}: {t.agent} agent ({t.status})</T><T size={13} mute>{t.instruction}</T></Card>)}
          {j.report ? <>
            <View style={{ flexDirection: "row", gap: 8 }}>{["pdf", "docx"].map((f) => <Button key={f} ghost title={`Export ${f.toUpperCase()}`} onPress={() => action.run(() => shareExport(`/export/research/${id}/${f}`, `vision-report.${f}`))} />)}</View>
            <Card><Markdown text={j.report} sources={j.v_sources} /></Card>
            <T w="800">Sources</T>
            {j.v_sources.map((s: any) => <Card key={s.n} onPress={() => open(s.url)}><T size={14} w="600">[{s.n}] {s.title}</T><T size={12} mute>{host(s.url)}</T></Card>)}
          </> : null}
          {!running && <Button ghost title="Delete" onPress={() => Alert.alert("Delete this task?", "", [{ text: "Cancel" }, { text: "Delete", style: "destructive", onPress: () => action.run(async () => { await api(`/jobs/${id}`, "DELETE"); router.back(); }) }])} />}
          <Notice error={action.error} />
        </>}
      </State>
    </Screen>
  );
}
export default function P() { return <Guard><Report /></Guard>; }
