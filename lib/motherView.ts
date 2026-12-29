import { formatWon } from "./money";
import { changesByDaughter, type Change } from "./requests/changes";
import { hasBlank } from "./requests/rules";
import type { TransferFields, TransferRequest } from "./requests/types";

/** 어머니 화면에 보여줄 말로 바꾼 부탁 */
export type MotherView = {
  version: number;
  recipient: string;
  amountText: string;
  bank: string;
  account: string;
  concerns: string[];
  note: string | null;
  changes: Change[];
  /** 못 찾은 칸이 있는지 */
  hasBlank: boolean;
  fields: TransferFields;
};

const BLANK = "아직 몰라요";

export function toMotherView(request: TransferRequest, relation = ""): MotherView {
  return {
    version: request.version,
    recipient: `${relation} ${request.recipient ?? BLANK}`.trim(),
    amountText: request.amount === null ? BLANK : formatWon(request.amount),
    bank: request.bank ?? (request.account ? "은행 모름" : ""),
    account: request.account ?? BLANK,
    concerns: request.concerns,
    note: request.daughterNote,
    changes: changesByDaughter(request),
    hasBlank: hasBlank(request),
    fields: request,
  };
}

export function approvalSpeech({ changes, recipient, amountText }: MotherView) {
  const fixed = changes.length
    ? `고친 곳이 있어요. ${changes.map(({ label }) => label).join(", ")}. `
    : "";
  return `따님이 확인했어요. ${fixed}${recipient}에게 ${amountText}을 보낼까요?`;
}
