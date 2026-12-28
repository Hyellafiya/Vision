"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { supabase } from "@/lib/api";
import { Icon, Mark, type IconName } from "./icons";
import { useApi } from "./ui";

type Auth = { email: string | null; ready: boolean };
const AuthContext = createContext<Auth>({ email: null, ready: false });
export const useAuth = () => useContext(AuthContext);

const NAV: [IconName, string, string][] = [
  ["compass", "Discover", "/discover"], ["research", "Deep Research", "/research"],
  ["folder", "Spaces", "/collections"], ["book", "Knowledge", "/library"],
  ["grid", "Studio", "/studio"], ["compare", "Compare", "/compare"],
];
const PROTECTED = ["/chat", "/research", "/compare", "/library", "/collections", "/history", "/settings", "/profile", "/admin"];

export function Shell({ children }: { children: ReactNode }) {
  const [auth, setAuth] = useState<Auth>({ email: null, ready: false });
  const [drawer, setDrawer] = useState(false);
  const [rail, setRail] = useState(false);
  const [filter, setFilter] = useState("");
  const path = usePathname();
  const router = useRouter();
  const recent = useApi<any[]>(auth.email ? "/conversations" : null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setAuth({ email: data.session?.user.email ?? null, ready: true }));
    const { data } = supabase.auth.onAuthStateChange((_, s) => setAuth({ email: s?.user.email ?? null, ready: true }));
    try {
      document.documentElement.dataset.theme = localStorage.getItem("theme") || "dark";
      setRail(localStorage.getItem("rail") === "1");
    } catch {}
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js");
    return () => data.subscription.unsubscribe();
  }, []);

  const locked = PROTECTED.some((p) => path.startsWith(p));
  useEffect(() => {
    if (auth.ready && !auth.email && locked) router.replace("/login");
  }, [auth, locked, router]);
  useEffect(() => {
    setDrawer(false);
    if (auth.email) recent.reload();
  }, [auth.email, path, recent.reload]);

  const toggle = () => {
    if (window.matchMedia("(max-width: 767px)").matches) return setDrawer(!drawer);
    setRail(!rail);
    try { localStorage.setItem("rail", rail ? "0" : "1"); } catch {}
  };
  const theme = () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch {}
  };

  const label = rail ? "md:sr-only" : "";
  const item = (icon: IconName, text: string, href: string) => (
    <Link key={href} href={href} title={text} aria-current={path === href ? "page" : undefined} className="nav">
      <Icon name={icon} /><span className={label}>{text}</span>
    </Link>
  );
  const threads = (recent.data ?? []).filter((c) => c.title.toLowerCase().includes(filter.toLowerCase())).slice(0, 15);

  return (
    <AuthContext.Provider value={auth}>
      <a href="#main" className="sr-only focus:not-sr-only">Skip to content</a>
      <div className="flex min-h-dvh">
        {drawer && <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setDrawer(false)} />}
        <aside className={`sidebar ${drawer ? "flex" : "hidden"} md:flex ${rail ? "md:w-16" : "md:w-64"}`}>
          <div className="mb-3 flex items-center gap-2">
            <button className="iconbtn" onClick={toggle} aria-label="Toggle sidebar"><Icon name="menu" /></button>
            <Link href="/" className={`flex items-center gap-2 text-lg font-extrabold ${label}`} style={{ color: "var(--ink)" }}><Mark />Vision</Link>
          </div>
          {/* A full reload, so a new chat always starts empty. */}
          <a href="/" className="newchat" title="New chat"><Icon name="plus" /><span className={label}>New chat</span></a>
          <nav aria-label="Main" className="mt-2">{NAV.map(([i, t, h]) => item(i, t, h))}</nav>

          <div className={`mt-3 min-h-0 flex-1 overflow-y-auto ${rail ? "md:invisible" : ""}`}>
            {auth.email && <>
              <input aria-label="Search chats" className="search" placeholder="Search chats" value={filter} onChange={(e) => setFilter(e.target.value)} />
              <p className="mute px-3 pb-1 pt-3 text-xs font-bold">Recent</p>
              {threads.map((c) => <Link key={c.id} href={`/chat/${c.id}`} aria-current={path === `/chat/${c.id}` ? "page" : undefined} className="nav"><span className="truncate">{c.title}</span></Link>)}
              {!threads.length && <p className="mute px-3 text-sm">No chats yet.</p>}
              <Link href="/history" className="nav mute">All history</Link>
            </>}
          </div>

          <div className="border-t pt-2" style={{ borderColor: "var(--line)" }}>
            <button className="nav w-full" onClick={theme} title="Theme"><Icon name="sun" /><span className={label}>Theme</span></button>
            {auth.email ? <>
              {item("settings", "Settings", "/settings")}
              {item("user", auth.email.split("@")[0], "/profile")}
              <button className={`nav mute w-full ${label}`} onClick={async () => { await supabase.auth.signOut(); router.push("/"); }}>Log out</button>
            </> : <Link href="/login" className="btn mt-1 w-full">{rail ? "→" : "Sign in"}</Link>}
          </div>
        </aside>
        <main id="main" className="min-w-0 flex-1">
          <button className="iconbtn fixed left-2 top-2 z-20 md:hidden" aria-label="Open menu" aria-expanded={drawer} onClick={() => setDrawer(true)}><Icon name="menu" /></button>
          <div className="pt-12 md:pt-0">{locked && !auth.email ? <p className="p-8 mute">Checking your session…</p> : children}</div>
        </main>
      </div>
    </AuthContext.Provider>
  );
}
