import { fetch as streamingFetch } from "expo/fetch";
import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";
import { API_URL } from "./config";
import { sseParser } from "./sse";
import { supabase } from "./supabase";

async function headers(json: boolean) {
  const { data } = await supabase.auth.getSession();
  return {
    ...(data.session ? { authorization: `Bearer ${data.session.access_token}` } : {}),
    ...(json ? { "content-type": "application/json" } : {}),
  } as Record<string, string>;
}

async function send(path: string, method = "GET", body?: unknown) {
  const form = body instanceof FormData;
  const res = await streamingFetch(API_URL + path, {
    method, headers: await headers(Boolean(body) && !form),
    body: form ? (body as any) : body ? JSON.stringify(body) : undefined,
  }).catch(() => { throw new Error("Cannot reach Vision. Check your connection."); });
  if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as any).error || `Request failed (${res.status})`);
  return res;
}

export const api = async <T = any>(path: string, method = "GET", body?: unknown): Promise<T> =>
  (await (await send(path, method, body)).json()) as T;

export async function stream(body: unknown, on: (event: string, data: any) => void, signal?: AbortSignal) {
  const res = await streamingFetch(API_URL + "/chat", { method: "POST", headers: await headers(true), body: JSON.stringify(body), signal });
  if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => ({}))) as any).error || `Request failed (${res.status})`);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  const feed = sseParser(on);
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return;
    feed(decoder.decode(value, { stream: true }));
  }
}

export async function upload(uri: string, name: string) {
  // The picker's cache copy has a random name; restore the real one so the server sees it.
  const copy = new File(Paths.cache, name.replace(/[/\\]/g, "_"));
  if (copy.uri !== uri) await new File(uri).copy(copy, { overwrite: true });
  const form = new FormData();
  form.append("file", copy as any);
  return api("/documents", "POST", form);
}

/** Download a PDF/DOCX export and hand it to the phone's share sheet. */
export async function shareExport(path: string, name: string) {
  const bytes = new Uint8Array(await (await send(path)).arrayBuffer());
  const file = new File(Paths.cache, name);
  file.create({ overwrite: true });
  await file.write(bytes);
  await Sharing.shareAsync(file.uri);
}
