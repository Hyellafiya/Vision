"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/api";

type Auth = { email: string | null; ready: boolean };
const AuthContext = createContext<Auth>({ email: null, ready: false });
export const useAuth = () => useContext(AuthContext);

const NAV = [
  ["＋", "New Search", "/"], ["◇", "Discover", "/discover"], ["⌕", "Deep Research", "/research"],
  ["▤", "News", "/discover?tab=news"], ["◎", "Learn", "/search?mode=learning"], ["↺", "History", "/history"],
  ["▣", "Collections", "/collections"], ["▥", "Knowledge Library", "/library"], ["⌘", "AI Coding", "/search?mode=coding"],
  ["✎", "AI Writing", "/search?mode=writing"], ["▦", "Data Analysis", "/search?mode=data"],
  ["✦", "AI Studio", "/studio"], ["⇄", "Model Comparison", "/compare"], ["⚙", "Settings", "/settings"],
  ["○", "Account", "/profile"],
];
const PROTECTED = ["/chat", "/research", "/compare", "/library", "/collections", "/history", "/settings", "/profile", "/admin"];

export function Shell({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<Auth>({ email: null, ready: false });
  const [open, setOpen] = useState(false);
  const [slim, setSlim] = useState(false);
  const path = usePathname();
  const router = useRouter();

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setAuth({ email: data.session?.user.email ?? null, ready: true }));
    const { data } = supabase.auth.onAuthStateChange((_, s) => setAuth({ email: s?.user.email ?? null, ready: true }));
    try { document.documentElement.dataset.theme = localStorage.getItem("theme") || "dark"; } catch {}
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js");
    return () => data.subscription.unsubscribe();
  }, []);

  const locked = PROTECTED.some((p) => path.startsWith(p));
  useEffect(() => {
    setOpen(false);
    if (auth.ready && !auth.email && locked) router.replace("/login");
  }, [auth, locked, path, router]);

  const theme = () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  };

  return (
    <AuthContext.Provider value={auth}>
      <a href="#main" className="sr-only focus:not-sr-only">Skip to content</a>
      <div className="flex min-h-dvh">
        <button className="ghost fixed left-3 top-3 z-30 md:hidden" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}>☰</button>
        <aside className={`${open ? "flex" : "hidden"} fixed inset-y-0 z-20 flex-col gap-1 overflow-y-auto border-r p-3 pt-16 md:sticky md:top-0 md:flex md:h-dvh md:pt-3 ${slim ? "md:w-16" : "w-64"}`}
          style={{ background: "var(--panel)", borderColor: "var(--line)" }}>
          <div className="mb-3 px-2 text-xl font-extrabold">
            <span style={{ color: "var(--cyan)" }}>◉</span> {!slim && <>Vision<div className="mute text-xs font-medium">by AIOWtech</div></>}
          </div>
          <nav aria-label="Main">
            {NAV.map(([icon, label, href]) => (
              <Link key={label} href={href} title={label} className="flex gap-3 rounded-lg px-3 py-2 text-sm hover:opacity-70" style={{ color: "var(--ink)" }}>
                <span aria-hidden className="w-4">{icon}</span><span className={slim ? "md:sr-only" : ""}>{label}</span>
              </Link>
            ))}
          </nav>
          <div className="mt-auto flex flex-col gap-2">
            <button className="ghost" onClick={theme}>◐ {!slim && "Theme"}</button>
            <button className="ghost hidden md:block" onClick={() => setSlim(!slim)} aria-label="Collapse sidebar">{slim ? "»" : "« Collapse"}</button>
            {auth.email
              ? <button className="ghost" onClick={async () => { await supabase.auth.signOut(); router.push("/"); }}>{slim ? "⏻" : "Log out"}</button>
              : <Link href="/login" className="btn">{slim ? "→" : "Sign in"}</Link>}
          </div>
        </aside>
        <main id="main" className="min-w-0 flex-1 pt-14 md:pt-0">
          {locked && !auth.email ? <p className="p-8 mute">Checking your session…</p> : children}
        </main>
      </div>
    </AuthContext.Provider>
  );
}
