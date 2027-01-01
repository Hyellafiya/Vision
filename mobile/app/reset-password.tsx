import { useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { AuthForm } from "@/components/AuthForm";
import { Screen } from "@/components/Shell";
import { Notice, T } from "@/components/ui";
import { supabase } from "@/lib/supabase";

export default function ResetPassword() {
  const { code } = useLocalSearchParams<{ code?: string }>(); // from the emailed vision:// link
  const [state, setState] = useState(code ? "checking" : "ready");
  useEffect(() => {
    if (code) supabase.auth.exchangeCodeForSession(code).then(({ error }) => setState(error ? error.message : "ready"));
  }, [code]);
  if (state === "ready") return <AuthForm kind="reset" />;
  return <Screen>{state === "checking" ? <T mute>Checking your link…</T> : <Notice error={state} />}</Screen>;
}
