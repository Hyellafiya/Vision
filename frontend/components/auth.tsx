"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { authConfigured, supabase } from "@/lib/api";
import { Mark } from "./icons";
import { useAction } from "./ui";

type Kind = "login" | "register" | "forgot" | "reset";
const TITLE: Record<Kind, string> = { login: "Sign in", register: "Create your account", forgot: "Reset your password", reset: "Choose a new password" };

/** Email and password only, by design. */
export function AuthForm({ kind }: { kind: Kind }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [recoveryReady, setRecoveryReady] = useState(kind !== "reset");
  const [recoveryMessage, setRecoveryMessage] = useState("");
  const { busy, run, status } = useAction();

  useEffect(() => {
    if (kind !== "reset") return;
    let active = true;
    const prepareRecovery = async () => {
      const code = new URLSearchParams(window.location.search).get("code");
      let error: Error | null = null;
      if (code) {
        const result = await supabase.auth.exchangeCodeForSession(code);
        error = result.error;
      }
      const session = await supabase.auth.getSession();
      if (!active) return;
      if (session.data.session) {
        setRecoveryReady(true);
        setRecoveryMessage("");
      } else {
        setRecoveryReady(false);
        setRecoveryMessage(error?.message || "This password-reset link is invalid or expired. Request a new one.");
      }
    };
    void prepareRecovery();
    return () => { active = false; };
  }, [kind]);
  const router = useRouter();

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (kind === "reset" && !recoveryReady) return;
    const origin = location.origin;
    run(async () => {
      const { error } =
        kind === "login" ? await supabase.auth.signInWithPassword({ email, password })
        : kind === "register" ? await supabase.auth.signUp({ email, password, options: { emailRedirectTo: `${origin}/verify-email` } })
        : kind === "forgot" ? await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${origin}/reset-password` })
        : await supabase.auth.updateUser({ password });
      if (error) throw error;
      if (kind === "login" || kind === "reset") router.push("/");
      if (kind === "register") router.push("/verify-email");
    }, kind === "forgot" ? "If that account exists, a reset link is on its way." : "");
  };

  return (
    <div className="rise mx-auto flex min-h-[88dvh] w-full max-w-sm flex-col justify-center gap-4 p-4">
      <header className="flex flex-col items-center gap-2 text-center"><Mark size={44} /><h1 className="text-2xl font-extrabold">{TITLE[kind]}</h1></header>
      {!authConfigured && <p className="error">Sign-in is not configured. Set the Supabase variables.</p>}
      <form onSubmit={submit} className="card space-y-3">
        {kind !== "reset" && <label className="block">Email<input className="field" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
        {kind !== "forgot" && <label className="block">Password<input className="field" type="password" required minLength={kind === "login" ? 1 : 10}
          autoComplete={kind === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>}
        <button className="btn w-full" disabled={busy || (kind === "reset" && !recoveryReady)}>{busy ? "Please wait…" : TITLE[kind]}</button>
        {status}
        {kind === "reset" && !recoveryReady && <p className="error">{recoveryMessage || "Validating your reset link…"}</p>}
        {kind === "login" && <p className="text-sm"><Link href="/forgot-password">Forgot password?</Link> · <Link href="/register">Create account</Link></p>}
        {kind === "register" && <p className="text-sm"><Link href="/login">I already have an account</Link></p>}
      </form>
    </div>
  );
}
