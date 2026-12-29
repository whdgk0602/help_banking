import type { TransferFields } from "@/lib/requests/types";
import { sampleText } from "@/lib/sample";
import { findAccounts } from "./rules";

const LARGE_AMOUNT = 1_000_000;

const link = /https?:\/\/|www\.|[a-z0-9-]+\.(?:com|net|org|kr|ly|me|io|gl|link|xyz|site|shop|top|cc|to|info)(?![a-z])/i;
const hurry = /급해|급하|급히|긴급|빨리|당장|서둘|즉시|오늘 ?(?:까지|안에|중)|시간이? ?없/;
const isolate =
  /말하지 ?마|알리지 ?마|비밀로|(?:폰|전화기?|액정).{0,8}(?:고장|깨|망가|잃어)|전화.{0,8}(?:안 ?돼|안 ?되|못 ?받|하지 ?마)/;
const introduced = /저\s*([가-힣]{2,4}?)(?:이에요|예요|이야|입니다|이요)/;

/**
 * 확인이 필요한 점. AI가 아니라 정해진 규칙으로만 판단하고, 안전하다고는 말하지 않는다.
 * 걸리는 것이 없어도 누가 보냈는지는 언제나 확인할 점으로 남긴다.
 */
export function findConcerns(text: string, { recipient, amount }: TransferFields): string[] {
  const concerns = [
    text === sampleText
      ? "저장되지 않은 번호에서 온 문자예요."
      : "누가 보낸 문자인지 아직 확인하지 않았어요.",
  ];
  const sender = text.match(introduced)?.[1];
  if (link.test(text)) concerns.push("링크가 들어 있어요. 누르지 마세요.");
  if (hurry.test(text)) concerns.push("돈을 빨리 보내라고 재촉해요.");
  if (isolate.test(text)) concerns.push("전화가 안 된다거나 남에게 알리지 말라고 해요.");
  if (findAccounts(text).length > 1) concerns.push("계좌가 여러 개 적혀 있어요.");
  if (sender && recipient && !recipient.includes(sender))
    concerns.push(`문자를 보낸 사람(${sender})과 받는 사람(${recipient})의 이름이 달라요.`);
  if (amount !== null && amount >= LARGE_AMOUNT) concerns.push("큰돈이에요.");
  return concerns;
}
