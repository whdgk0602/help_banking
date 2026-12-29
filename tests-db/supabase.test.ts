import { describe, expect, test } from "vitest";
import { SupabaseStore } from "@/lib/requests/supabaseStore";
import { supabaseConfig } from "@/lib/supabase";
import { createClient } from "@supabase/supabase-js";
import { storeContract } from "../tests/storeContract";

// 진짜 Supabase에 시험용 가족을 만들었다가 지운다. .env.local이 필요하다.
process.loadEnvFile(".env.local");
const config = supabaseConfig();
if (!config) throw new Error(".env.local에 Supabase 값을 먼저 넣어 주세요.");

describe("Supabase 저장소", () => storeContract(() => new SupabaseStore(config)));

test.each(["families", "members", "requests", "join_attempts"])("공개 키로는 %s를 읽을 수 없다", async (table) => {
  const phone = createClient(config.url, config.publishableKey, { auth: { persistSession: false } });
  const { data, error } = await phone.from(table).select("*").limit(1);
  expect(error?.code).toBe("42501");
  expect(data).toBeNull();
});
