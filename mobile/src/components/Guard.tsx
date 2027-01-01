import { Redirect } from "expo-router";
import type { ReactNode } from "react";
import { useAuth } from "@/lib/auth";

/** Screens with personal data need a signed-in user. The server enforces this too. */
export function Guard({ children }: { children: ReactNode }) {
  const { email, ready } = useAuth();
  if (!ready) return null;
  return email ? <>{children}</> : <Redirect href="/login" />;
}
