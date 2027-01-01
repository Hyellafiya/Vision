import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { AppState } from "react-native";
import { supabase } from "./supabase";

const Auth = createContext<{ email: string | null; ready: boolean }>({ email: null, ready: false });
export const useAuth = () => useContext(Auth);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{ email: string | null; ready: boolean }>({ email: null, ready: false });
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ email: data.session?.user.email ?? null, ready: true }))
      .catch(() => setState({ email: null, ready: true }));
    const { data } = supabase.auth.onAuthStateChange((_, s) => setState({ email: s?.user.email ?? null, ready: true }));
    const app = AppState.addEventListener("change", (s) => s === "active" ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh());
    return () => { data.subscription.unsubscribe(); app.remove(); };
  }, []);
  return <Auth.Provider value={state}>{children}</Auth.Provider>;
}
