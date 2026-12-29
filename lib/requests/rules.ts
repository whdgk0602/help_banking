import type { Action, Role, Status, TransferFields } from "./types";

type Rule = { by: Role; from: readonly Status[]; to: Status };

/** 허용된 상태 전이는 이것이 전부다. 여기 없으면 거부한다. */
export const transitions: Record<Action, Rule> = {
  ask: { by: "mother", from: ["draft"], to: "requested" },
  prepare: { by: "daughter", from: ["requested"], to: "prepared" },
  decline: { by: "daughter", from: ["requested"], to: "declined" },
  approve: { by: "mother", from: ["prepared"], to: "approved" },
  reject: { by: "mother", from: ["prepared"], to: "rejected" },
  cancel: { by: "mother", from: ["requested", "prepared"], to: "cancelled" },
};

/** 어머니는 부탁하기 전에만, 딸은 부탁받은 뒤 끝나기 전까지만 고칠 수 있다. */
export const editable: Record<Role, readonly Status[]> = {
  mother: ["draft"],
  daughter: ["requested", "prepared"],
};

export const isFinished = (status: Status) =>
  status === "declined" || status === "approved" || status === "rejected" || status === "cancelled";

export const hasBlank = (fields: TransferFields) =>
  [fields.recipient, fields.bank, fields.account, fields.amount].includes(null);
