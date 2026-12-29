import type { SupabaseClient } from "@supabase/supabase-js";
import { serverClient, supabaseConfig } from "./supabase";

const channelName = (familyId: string) => `family-${familyId}`;

let client: SupabaseClient | undefined;

/**
 * 가족의 두 폰에 "바뀌었어요"라고만 알린다. 부탁 내용은 싣지 않는다.
 * 폰은 이 신호를 받으면 서버에 다시 물어보고, 신호를 놓쳐도 주기적으로 확인하므로 실패는 기록만 한다.
 */
export async function notifyFamily(familyId: string) {
  const config = supabaseConfig();
  if (!config) return;
  client ??= serverClient(config);
  const channel = client.channel(channelName(familyId));
  try {
    await channel.httpSend("changed", {}, { timeout: 2000 });
  } catch (error) {
    console.error("실시간 신호를 보내지 못했습니다.", error);
  } finally {
    await client.removeChannel(channel);
  }
}

/** 폰이 신호를 듣는 데 필요한 값. publishable 키는 공개해도 되는 키다. */
export function realtimeInfo(familyId: string) {
  const config = supabaseConfig();
  return config && { url: config.url, key: config.publishableKey, channel: channelName(familyId) };
}
