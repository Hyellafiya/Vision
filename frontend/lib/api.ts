"use client";
import { createClient } from "@supabase/supabase-js";

// Only public values reach the browser. Secrets stay in the API.
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://not-configured.invalid";
const SUPABASE_ANON_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "not-configured";
export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
export const authConfigured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

async function send(path: string, method = "GET", body?: unknown): Promise<Response> {
  const { data } = await supabase.auth.getSession();
  const headers: Record<string, string> = {};
  if (data.session) headers.authorization = `Bearer ${data.session.access_token}`;
  const form = body instanceof FormData;
  if (body && !form) headers["content-type"] = "application/json";
  const res = await fetch(API + path, { method, headers, body: form ? body : body ? JSON.stringify(body) : undefined })
    .catch(() => { throw new Error("Cannot reach the Vision API. Check your connection."); });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || `Request failed (${res.status})`);
  return res;
}

export const api = async <T = any>(path: string, method = "GET", body?: unknown): Promise<T> =>
  (await send(path, method, body)).json();

export async function download(path: string, name: string) {
  const url = URL.createObjectURL(await (await send(path)).blob());
  Object.assign(document.createElement("a"), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function stream(body: unknown, on: (event: string, data: any) => void) {
  const reader = (await send("/chat", "POST", body)).body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split("\n\n");
    buffer = blocks.pop()!;
    for (const block of blocks) {
      const [event, data] = block.split("\n");
      on(event.slice(7), JSON.parse(data.slice(6)));
    }
  }
}
