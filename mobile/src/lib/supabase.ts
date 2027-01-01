import "react-native-url-polyfill/auto";
import { createClient } from "@supabase/supabase-js";
import * as SecureStore from "expo-secure-store";
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "./config";

// Sessions are kept in the iOS Keychain / Android Keystore. Large values are split into chunks.
const SIZE = 1800;
const safe = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, "_");
async function removeItem(key: string) {
  const count = Number(await SecureStore.getItemAsync(safe(key))) || 0;
  for (let i = 0; i < count; i++) await SecureStore.deleteItemAsync(`${safe(key)}.${i}`);
  await SecureStore.deleteItemAsync(safe(key));
}
const storage = {
  async getItem(key: string) {
    const count = Number(await SecureStore.getItemAsync(safe(key))) || 0;
    if (!count) return null;
    const parts = await Promise.all(Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${safe(key)}.${i}`)));
    return parts.some((p) => p === null) ? null : parts.join("");
  },
  async setItem(key: string, value: string) {
    await removeItem(key);
    const count = Math.ceil(value.length / SIZE);
    for (let i = 0; i < count; i++) await SecureStore.setItemAsync(`${safe(key)}.${i}`, value.slice(i * SIZE, (i + 1) * SIZE));
    await SecureStore.setItemAsync(safe(key), String(count));
  },
  removeItem,
};

export const supabase = createClient(SUPABASE_URL || "http://not-configured.invalid", SUPABASE_ANON_KEY || "not-configured", {
  auth: { storage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false, flowType: "pkce" },
});
