import { hashToken } from "@/lib/family/token";
import { RequestError } from "@/lib/requests/errors";
import { store } from "@/lib/requests/store";
import { geminiReader } from "./gemini";
import { readTransfer, type AiReader } from "./read";
import { hasRealBankAccount } from "./rules";

const DAY_MS = 24 * 60 * 60_000;
/** 한 곳에서 하루에 AI를 부를 수 있는 횟수. 넘으면 규칙으로 찾은 것만 쓴다. */
const MAX_AI_PER_DAY = 30;

function aiFor(ip: string): AiReader | undefined {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return undefined;
  const ask = geminiReader(key, process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite");
  return async (text, spoken) => {
    const since = new Date(Date.now() - DAY_MS).toISOString();
    if ((await store.countAttempt(hashToken(`ai:${ip}`), since)) > MAX_AI_PER_DAY)
      throw new Error("하루 횟수를 넘었습니다.");
    return ask(text, spoken);
  };
}

const fieldNames = ["recipient", "bank", "account", "amount"];

/** 화면이 문자와 말만 보냈으면 나머지 칸을 찾아 채운다. 진짜 계좌가 든 문자는 여기서 막는다. */
export async function fillFields(input: unknown, ip: string): Promise<unknown> {
  if (typeof input !== "object" || input === null) return input;
  const { originalText, spokenText } = input as Record<string, unknown>;
  if (typeof originalText !== "string" || typeof spokenText !== "string") return input;
  if (originalText.length > 2000 || spokenText.length > 500) throw new RequestError("invalid_input");
  if (hasRealBankAccount(`${originalText}\n${spokenText}`)) throw new RequestError("real_bank");
  if (fieldNames.some((name) => name in input)) return input;
  return { ...input, ...(await readTransfer(originalText, spokenText, aiFor(ip))) };
}
