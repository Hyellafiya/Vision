import * as Linking from "expo-linking";
import { router } from "expo-router";
import { useState } from "react";
import { View } from "react-native";
import { configured } from "@/lib/config";
import { supabase } from "@/lib/supabase";
import { useAction } from "@/lib/useApi";
import { Mark } from "./Icon";
import { Screen } from "./Shell";
import { Button, Card, Input, Notice, T } from "./ui";

type Kind = "login" | "register" | "forgot" | "reset";
const TITLE: Record<Kind, string> = { login: "Sign in", register: "Create your account", forgot: "Reset your password", reset: "Choose a new password" };

/** Email and password only, by design. */
export function AuthForm({ kind }: { kind: Kind }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const { busy, run, error, done } = useAction();
  const short = kind !== "forgot" && kind !== "login" && password.length < 10;

  const submit = () => run(async () => {
    const result =
      kind === "login" ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : kind === "register" ? await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: Linking.createURL("verify-email") } })
      : kind === "forgot" ? await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL("reset-password") })
      : await supabase.auth.updateUser({ password });
    if (result.error) throw result.error;
    if (kind === "login" || kind === "reset") router.replace("/");
    if (kind === "register") router.replace("/verify-email");
  }, kind === "forgot" ? "If that account exists, a reset link is on its way." : "");

  return (
    <Screen>
      <View style={{ flex: 1, justifyContent: "center", gap: 14 }}>
        <View style={{ alignItems: "center", gap: 8 }}><Mark size={44} /><T w="800" size={24}>{TITLE[kind]}</T></View>
        {!configured && <Notice error="This build has no server settings. See .env.example." />}
        <Card style={{ gap: 10 }}>
          {kind !== "reset" && <Input placeholder="Email" autoCapitalize="none" autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} />}
          {kind !== "forgot" && <Input placeholder={kind === "login" ? "Password" : "Password (10+ characters)"} secureTextEntry autoCapitalize="none" value={password} onChangeText={setPassword} />}
          <Button title={busy ? "Please wait…" : TITLE[kind]} onPress={submit} disabled={busy || short || (kind !== "reset" && !email)} />
          <Notice error={error} done={done} />
          {kind === "login" && <><Button ghost title="Forgot password?" onPress={() => router.push("/forgot-password")} /><Button ghost title="Create account" onPress={() => router.push("/register")} /></>}
          {kind === "register" && <Button ghost title="I already have an account" onPress={() => router.push("/login")} />}
        </Card>
      </View>
    </Screen>
  );
}
