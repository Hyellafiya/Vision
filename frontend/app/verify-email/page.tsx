"use client";
import Link from "next/link";
import { useAuth } from "@/components/shell";
import { Page } from "@/components/ui";

export default function VerifyEmail() {
  const { email } = useAuth();
  return (
    <Page title={email ? "Email verified" : "Check your email"}>
      <p className="card">{email ? `You are signed in as ${email}.` : "Open the verification link we sent you, then sign in."}</p>
      <Link className="btn" href={email ? "/" : "/login"}>{email ? "Start searching" : "Sign in"}</Link>
    </Page>
  );
}
