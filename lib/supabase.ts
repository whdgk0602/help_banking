import { createClient } from "@supabase/supabase-js";

export type SupabaseConfig = { url: string; publishableKey: string; secretKey: string };

/** 셋 다 비어 있으면 null(메모리 저장소). 일부만 있으면 잘못 넣은 것이므로 바로 알린다. */
export function supabaseConfig(): SupabaseConfig | null {
  const names = ["SUPABASE_URL", "SUPABASE_PUBLISHABLE_KEY", "SUPABASE_SECRET_KEY"] as const;
  const [url, publishableKey, secretKey] = names.map((name) => process.env[name]?.trim() ?? "");
  const missing = names.filter((name) => !process.env[name]?.trim());
  if (missing.length === names.length) return null;
  if (missing.length) throw new Error(`.env.local에 빠진 값이 있습니다: ${missing.join(", ")}`);
  return { url, publishableKey, secretKey };
}

/** 모든 권한을 가진 연결. 서버에서만 쓴다. */
export const serverClient = ({ url, secretKey }: SupabaseConfig) =>
  createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
