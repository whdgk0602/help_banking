export type Role = "mother" | "daughter";

/** 서버가 확인한 사용자. 화면이 보낸 값으로 만들지 않는다. */
export type Actor = { familyId: string; role: Role };

export type Status =
  | "draft"
  | "requested"
  | "prepared"
  | "declined"
  | "approved"
  | "rejected"
  | "cancelled";

export type Action =
  | "ask"
  | "prepare"
  | "decline"
  | "approve"
  | "reject"
  | "cancel";

export type TransferFields = {
  recipient: string | null;
  bank: string | null;
  account: string | null;
  amount: number | null;
};

export type TransferRequest = TransferFields & {
  id: string;
  familyId: string;
  /** 어머니가 보는 내용이 바뀔 때마다 1씩 커진다. */
  version: number;
  originalText: string;
  spokenText: string;
  concerns: string[];
  daughterNote: string | null;
  /** 어머니가 부탁한 순간의 내용. 딸이 고친 곳을 보여줄 때 비교한다. */
  asked: TransferFields | null;
  status: Status;
};
