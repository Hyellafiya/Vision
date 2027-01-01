export const API_URL = (process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "");
export const SUPABASE_URL = process.env.EXPO_PUBLIC_SUPABASE_URL || "";
export const SUPABASE_ANON_KEY = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || "";
export const WEB_URL = (process.env.EXPO_PUBLIC_WEB_URL || "").replace(/\/$/, "");
export const PRIVACY_URL = process.env.EXPO_PUBLIC_PRIVACY_URL || "";
export const SUPPORT_EMAIL = process.env.EXPO_PUBLIC_SUPPORT_EMAIL || "";
export const configured = Boolean(API_URL && SUPABASE_URL && SUPABASE_ANON_KEY);
