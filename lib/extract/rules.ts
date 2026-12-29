import type { TransferFields } from "@/lib/requests/types";

// 문자와 말에서 값을 찾는 규칙. 확실하지 않으면 지어내지 않고 빈칸(null)으로 둔다.

const clean = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[‐-―−]/g, "-")
    .replace(/(?:https?:\/\/|www\.)\S+/gi, " ");

/* ── 금액 ── */

const digits = "\\d[\\d,]*(?:\\.\\d+)?";
const group = `(?:${digits}|[일이삼사오육칠팔구십백천])+`;
const number = `(?:${group}(?:\\s?[만억]\\s?${group})*(?:\\s?[만억])?|[만억])`;
// 앞에 한글이 붙어 있으면("축의금이십만원") 어디부터 숫자인지 알 수 없으므로 읽지 않는다.
const start = "(?<![가-힣\\d,.-])";

const withWon = new RegExp(`${start}(${number})\\s*원`, "g");
const counters = "원|명|개|번|건|시|분|년|월|일|회|점|배|키로|킬로|km|[\\d십백천]";
const withoutWon = new RegExp(`${start}(${group}\\s?만(?:\\s?${group})?)(?!\\s*(?:${counters}))(?!나)`, "g");
const bareDigits = /(?<![가-힣\d,.-])([1-9][\d,]{3,})(?=\s|$)/g;

const smallUnits: Record<string, number> = { 십: 10, 백: 100, 천: 1000 };
const bigUnits: Record<string, number> = { 만: 10_000, 억: 100_000_000 };

function toNumber(raw: string): number {
  let total = 0;
  let section = 0;
  let last = 0;
  for (const [token] of raw.matchAll(/\d[\d,]*(?:\.\d+)?|[가-힣]/g)) {
    if (/\d/.test(token)) last = Number(token.replaceAll(",", ""));
    else if (smallUnits[token]) {
      section += (last || 1) * smallUnits[token];
      last = 0;
    } else if (bigUnits[token]) {
      total += (section + last || 1) * bigUnits[token];
      section = last = 0;
    } else last = "일이삼사오육칠팔구".indexOf(token) + 1;
  }
  return total + section + last;
}

/** 글에 나온 서로 다른 금액. 말한 내용(spoken)은 "십만 보내줘"처럼 줄인 말도 읽는다. */
export function findAmounts(text: string, spoken = false): number[] {
  let rest = clean(text);
  const found: string[] = [];
  const take = (pattern: RegExp, ok: (raw: string) => boolean) => {
    rest = rest.replace(pattern, (all, raw: string) => {
      if (!ok(raw)) return all;
      found.push(raw);
      return " ";
    });
  };
  take(withWon, (raw) => /[\d십백천만억]/.test(raw));
  take(withoutWon, (raw) => spoken || /\d/.test(raw));
  if (spoken) take(bareDigits, (raw) => !/^(?:19|20)\d\d$/.test(raw));
  const values = found.map(toNumber).filter((n) => Number.isSafeInteger(n) && n > 0 && n <= 1e12);
  return [...new Set(values)];
}

/* ── 계좌 ── */

const isPhone = (number: string) =>
  /^(?:01\d|02|0[3-6]\d|070|050\d)-?\d{3,4}-?\d{4}$/.test(number);

export function asAccount(raw: string): string | null {
  const account = raw.trim().replace(/\s+/g, "-");
  if (!/^\d{2,16}(?:-\d{2,8})*$/.test(account) || isPhone(account)) return null;
  const length = account.replaceAll("-", "").length;
  return length >= 10 && length <= 16 ? account : null;
}

/**
 * AI가 적은 계좌를 원문에서 다시 찾는다. 띄어쓰기와 줄표는 달라도 되지만
 * 숫자는 처음부터 끝까지 같아야 하고, 값은 원문에 적힌 것을 쓴다.
 */
export function accountInText(answer: string, text: string): string | null {
  const wanted = answer.replace(/\D/g, "");
  if (!wanted) return null;
  const pattern = new RegExp(`(?<![\\d-]|\\d )${[...wanted].join("[ -]?")}(?![\\d-]| \\d)`);
  const found = clean(text).match(pattern)?.[0];
  return found ? asAccount(found) : null;
}

export function findAccounts(text: string): string[] {
  const candidates = clean(text).match(/(?<![\d-])\d+(?:-\d+)*(?![\d-])/g) ?? [];
  return [...new Set(candidates.map(asAccount).filter((account) => account !== null))];
}

/* ── 은행 ── */

const realBanks =
  /국민은행|KB ?국민|신한|우리은행|하나은행|농협|기업은행|IBK|카카오 ?뱅크|카뱅|토스 ?뱅크|케이 ?뱅크|새마을 ?금고|신협|우체국|수협|SC ?제일|제일은행|씨티|부산은행|대구은행|iM ?뱅크|광주은행|전북은행|경남은행|제주은행|산업은행|저축은행/i;

/** 연습용이라 진짜 계좌는 받지 않는다. 저장하거나 AI에 보내기 전에 확인한다. */
export const hasRealBankAccount = (text: string) =>
  realBanks.test(text.normalize("NFKC")) && findAccounts(text).length > 0;

/* ── 받는 사람 ── */

const surnames =
  "김이박최정강조윤장임한오서신권황안송류유전홍고문양손배백허남심노하곽성차주우구민나진지엄채원천방공현함변염여추도소석선설마길연위표명기반왕금옥맹제모탁";
const wordEndings = /(?:요|다|워|해|녕|줘|세|만|서|지|니|게)$/;

/** 이름처럼 보이는 말. "고마워", "부탁해요" 같은 말을 이름으로 읽지 않는다. */
const isName = (word: string) =>
  /^[가-힣]{2,4}$/.test(word) && surnames.includes(word[0]) && !wordEndings.test(word);

const nameIn = (line = "") => {
  const word = line.replace(/가상은행|예금주|님|[\s()[\]:,./-]/g, "");
  return isName(word) ? word : null;
};

function findRecipient(text: string, account: string | null): string | null {
  const content = clean(text);
  const labelled = content.match(
    /(?:예금주|받는 ?(?:사람|분)|수취인)\s*(?:은|는|:)?\s*([가-힣]{2,4}?)님?(?![가-힣])/,
  )?.[1];
  if (labelled && isName(labelled)) return labelled;
  if (!account) return null;

  const lines = content.split("\n").filter((line) => line.trim());
  const at = lines.findIndex((line) => line.includes(account));
  if (at < 0) return null;
  const [before, after] = lines[at].split(account);
  return nameIn(after) ?? nameIn(before) ?? nameIn(lines[at + 1]) ?? nameIn(lines[at - 1]);
}

/* ── 모으기 ── */

const only = <T>(values: T[]) => (values.length === 1 ? values[0] : null);

export function readByRules(text: string, spoken: string): TransferFields {
  // 어머니가 말한 금액이 먼저다. 말하지 않았을 때만 문자의 금액을 쓴다.
  const spokenAmounts = findAmounts(spoken, true);
  const account = only(findAccounts(text));
  return {
    recipient: findRecipient(text, account),
    bank: clean(text).includes("가상은행") ? "가상은행" : null,
    account,
    amount: only(spokenAmounts.length ? spokenAmounts : findAmounts(text)),
  };
}
