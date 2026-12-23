"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { MODES } from "@/components/chat";
import { Page, State, useAction, useApi } from "@/components/ui";

const FIELDS = [["response_style", "Preferred response style"], ["language", "Reply language"], ["research_preferences", "Research preferences"], ["memory", "Memory (facts Vision should remember)"]];

export default function Settings() {
  const prefs = useApi<any>("/preferences");
  const models = useApi<any>("/models");
  const [form, setForm] = useState<any>();
  const { busy, run, status } = useAction();
  useEffect(() => setForm(prefs.data), [prefs.data]);
  const set = (k: string, v: unknown) => setForm({ ...form, [k]: v });

  return (
    <Page title="Settings" intro="You can review, change or clear everything Vision uses to personalise answers.">
      <State loading={prefs.loading} error={prefs.error}>
        {form && <form className="card space-y-3" onSubmit={(e) => {
          e.preventDefault();
          const { user_id, updated_at, default_model, ...rest } = form;
          run(() => api("/preferences", "PUT", { ...rest, default_model: default_model || "" }), "Saved");
        }}>
          {FIELDS.map(([k, label]) => <label key={k} className="block">{label}<textarea className="field" rows={2} value={form[k]} onChange={(e) => set(k, e.target.value)} /></label>)}
          <label className="flex gap-2"><input type="checkbox" checked={form.memory_enabled} onChange={(e) => set("memory_enabled", e.target.checked)} />Use memory in answers</label>
          <label className="block">Default mode<select className="field" value={form.default_mode} onChange={(e) => set("default_mode", e.target.value)}>{Object.entries(MODES).filter(([k]) => models.data?.modes?.[k]?.enabled !== false).map(([k, v]) => <option key={k} value={k}>{models.data?.modes?.[k]?.label || v}</option>)}</select></label>
          <label className="block">Default model<select className="field" value={form.default_model || ""} onChange={(e) => set("default_model", e.target.value)}>
            <option value="">Automatic</option>{models.data?.models.map((m: any) => <option key={m.id}>{m.id}</option>)}</select></label>
          <button className="btn" disabled={busy}>Save</button>
          {status}
        </form>}
      </State>
    </Page>
  );
}
