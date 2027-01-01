import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { newChat, Screen } from "@/components/Shell";
import { Button, Card, Notice, T } from "@/components/ui";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";

export default function VerifyEmail() {
  const { code } = useLocalSearchParams<{ code?: string }>();
  const { email } = useAuth();
  const [error, setError] = useState("");
  useEffect(() => {
    if (code) supabase.auth.exchangeCodeForSession(code).then(({ error }) => setError(error ? "Your email is confirmed or the link expired. Try signing in." : ""));
  }, [code]);
  return (
    <Screen title={email ? "Email verified" : "Check your email"}>
      <Card><T>{email ? `You are signed in as ${email}.` : "Open the verification link we sent you on this phone, or verify anywhere and then sign in."}</T></Card>
      <Notice error={error} />
      <Button title={email ? "Start searching" : "Sign in"} onPress={() => email ? newChat() : router.replace("/login")} />
    </Screen>
  );
}
