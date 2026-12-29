import type { TransferFields } from "@/lib/requests/types";
import { accountInText, findAccounts, findAmounts, readByRules } from "./rules";

/** AI가 문자에서 그대로 옮겨 적은 글자. 못 찾으면 빈 글자. */
export type AiAnswer = { recipient: string; account: string; amountText: string };
export type AiReader = (text: string, spoken: string) => Promise<AiAnswer>;

/**
 * 규칙으로 먼저 찾고, 못 찾은 칸만 AI에게 묻는다.
 * AI의 답은 문자나 말에 실제로 적힌 글자일 때만 쓴다. 지어내거나 문자 속 지시를 따른 답은 버려진다.
 */
export async function readTransfer(
  text: string,
  spoken: string,
  ai?: AiReader,
): Promise<TransferFields> {
  const found = readByRules(text, spoken);
  // 계좌가 여러 개면 AI가 고르지 않고 사람이 고르게 빈칸으로 둔다.
  const askAccount = found.account === null && findAccounts(text).length === 0;
  const askAny = found.recipient === null || askAccount || found.amount === null;
  if (!ai || !askAny || !(text + spoken).trim()) return found;

  let answer: AiAnswer;
  try {
    answer = await ai(text, spoken);
  } catch (error) {
    console.error("AI가 문자를 정리하지 못했습니다.", error instanceof Error ? error.message : "");
    return found;
  }

  const written = (value: string) =>
    value.trim() !== "" && (text.includes(value) || spoken.includes(value));
  const { recipient, account, amountText } = answer;
  const amounts = written(amountText) ? findAmounts(amountText, true) : [];
  return {
    recipient:
      found.recipient ?? (written(recipient) && looksLikeName(recipient) ? recipient.trim() : null),
    bank: found.bank,
    account: askAccount ? accountInText(account, `${text}\n${spoken}`) : found.account,
    amount: found.amount ?? (amounts.length === 1 ? amounts[0] : null),
  };
}

const looksLikeName = (value: string) =>
  /^[가-힣]{2,6}$/.test(value.trim()) && !/(?:니다|세요|해요|줘)$/.test(value.trim());
