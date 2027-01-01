import { useState } from "react";
import { Linking } from "react-native";
import { Guard } from "@/components/Guard";
import { newChat, Screen } from "@/components/Shell";
import { Button, Card, Input, Notice, State, T } from "@/components/ui";
import { api } from "@/lib/api";
import { SUPPORT_EMAIL } from "@/lib/config";
import { confirm } from "@/lib/confirm";
import { supabase } from "@/lib/supabase";
import { useAction, useApi } from "@/lib/useApi";

// No purchase buttons or payment links here: the app stores require their own billing for digital plans.
function Account() {
  const me = useApi<any>("/me");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [typed, setTyped] = useState("");
  const action = useAction();
  const p = me.data?.profile;
  return (
    <Screen title="Your account">
      <State loading={me.loading} error={me.error}>
        {p && <>
          {me.data.v_notifications.map((n: any) => <Card key={n.id}><T>{n.message}</T></Card>)}
          <Card><T size={13} mute>Plan</T><T w="800" size={20}>{p.plan[0].toUpperCase() + p.plan.slice(1)}</T><T size={13} mute>Credits left</T><T w="800" size={20}>{p.credits}</T><T size={13} mute>{p.email}</T></Card>
          <Card><T w="800">Model usage</T>{Object.entries(me.data.v_model_usage).map(([m, n]) => <T key={m} size={14}>{m}: {String(n)}</T>)}</Card>
          <Card><T w="800">Credit history</T>{me.data.transactions.map((t: any) => <T key={t.id} size={13}>{new Date(t.created_at).toLocaleDateString()} · {t.amount > 0 ? "+" : ""}{t.amount} · {t.reason}</T>)}</Card>
          <Card>
            <T w="800">Profile and security</T>
            <Input placeholder={p.display_name || "Display name"} value={name} onChangeText={setName} />
            <Button ghost title="Save name" disabled={!name.trim()} onPress={() => action.run(() => api("/preferences", "PUT", { display_name: name }), "Name saved")} />
            <Input placeholder="New password (10+ characters)" secureTextEntry autoCapitalize="none" value={password} onChangeText={setPassword} />
            <Button ghost title="Change password" disabled={password.length < 10} onPress={() => action.run(async () => { const { error } = await supabase.auth.updateUser({ password }); if (error) throw error; setPassword(""); }, "Password changed")} />
          </Card>
          {SUPPORT_EMAIL ? <Button ghost title="Contact support" onPress={() => { Linking.openURL(`mailto:${SUPPORT_EMAIL}`); }} /> : null}
          <Card>
            <T w="800">Delete account</T><T size={13} mute>Permanently removes your data and files. Cancel any paid subscription first. Type your email to confirm.</T>
            <Input placeholder="Your email" autoCapitalize="none" keyboardType="email-address" value={typed} onChangeText={setTyped} />
            <Button ghost title="Delete my account" disabled={action.busy || typed.trim() !== p.email} onPress={() => confirm("Delete your account?", () => action.run(async () => {
              await api("/me", "DELETE", { confirm: typed.trim() }); await supabase.auth.signOut({ scope: "local" }); newChat();
            }))} />
          </Card>
          <Notice error={action.error} done={action.done} />
        </>}
      </State>
    </Screen>
  );
}
export default function P() { return <Guard><Account /></Guard>; }
