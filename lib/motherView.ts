import { formatWon } from "./money";
import { changesByDaughter, type Change } from "./requests/changes";
import type { TransferRequest } from "./requests/types";

/** 어머니 화면에 보여줄 말로 바꾼 부탁 */
export type MotherView = {
  version: number;
  recipient: string;
  amountText: string;
  bank: string;
  account: string;
  concern: string;
  note: string | null;
  changes: Change[];
};

export function toMotherView(request: TransferRequest, relation = ""): MotherView {
  return {
    version: request.version,
    recipient: `${relation} ${request.recipient ?? "빈칸"}`.trim(),
    amountText: request.amount === null ? "빈칸" : formatWon(request.amount),
    bank: request.bank ?? "은행 빈칸",
    account: request.account ?? "계좌 빈칸",
    concern: [...request.concerns, "딸이 먼저 확인할게요."].join(" "),
    note: request.daughterNote,
    changes: changesByDaughter(request),
  };
}

export function approvalSpeech({ changes, recipient, amountText }: MotherView) {
  const fixed = changes.length
    ? `고친 곳이 있어요. ${changes.map(({ label }) => label).join(", ")}. `
    : "";
  return `따님이 확인했어요. ${fixed}${recipient}에게 ${amountText}을 보낼까요?`;
}
