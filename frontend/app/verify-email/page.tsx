"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/api";
import { Page } from "@/components/ui";

export default function VerifyEmail() {
  const [state, setState] = useState<"checking" | "verified" | "pending" | "error">("checking");
  const [email, setEmail] = useState("");

  useEffect(() => {
    let active = true;
    const verify = async () => {
      const code = new URLSearchParams(window.location.search).get("code");
      let error: Error | null = null;
      if (code) {
        const result = await supabase.auth.exchangeCodeForSession(code);
        error = result.error;
      }
      const session = await supabase.auth.getSession();
      if (!active) return;
      if (session.data.session) {
        setEmail(session.data.session.user.email ?? "");
        setState("verified");
      } else if (error) {
        setState("error");
      } else {
        setState("pending");
      }
    };
    void verify();
    return () => { active = false; };
  }, []);

  return (
    <Page title={state === "verified" ? "Email verified" : state === "checking" ? "Checking your email link…" : "Check your email"}>
      <p className="card">
        {state === "verified" ? `You are signed in as ${email}.`
          : state === "checking" ? "Please wait while we verify your link."
          : state === "error" ? "This verification link is invalid or expired. Try signing in or create a new account."
          : "Open the verification link sent to your inbox. If you have already verified, sign in below."}
      </p>
      <Link className="btn" href={state === "verified" ? "/" : "/login"}>{state === "verified" ? "Start searching" : "Sign in"}</Link>
    </Page>
  );
}
