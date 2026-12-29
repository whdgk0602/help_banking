import type { Action, Role, TransferFields, TransferRequest } from "./types";

export class ApiError extends Error {}

/** 연결이 나쁠 때 끝없이 기다리지 않는다. AI 정리(최대 8초)보다는 길어야 한다. */
const TIMEOUT_MS = 15_000;

export type Realtime = { url: string; key: string; channel: string } | null;
export type FamilyInfo = {
  role: Role;
  code: string | null;
  paired: boolean;
  practice: boolean;
  realtime: Realtime;
};
export type Edit = Partial<TransferFields & { daughterNote: string | null }>;
export type Draft = { originalText: string; spokenText: string };

/** screen: 한 브라우저에 두 화면을 띄워도 섞이지 않게, 어느 화면이 부르는지 알려준다. */
export function makeApi(screen: Role) {
  async function call<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    const response = await fetch(path, {
      method,
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { "x-screen": screen, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }).catch(() => {
      throw new ApiError("offline");
    });
    const result = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(result?.error ?? "server");
    return result as T;
  }

  return {
    /** 연결되지 않은 폰이면 null */
    family: () =>
      call<FamilyInfo>("/api/family").catch((e) => {
        if (isError(e, "unauthorized")) return null;
        throw e;
      }),
    newCode: () => call<{ code: string }>("/api/family", "POST"),
    join: (code: string) =>
      call("/api/family/join", "POST", { code }).catch((e) => {
        throw isError(e, "not_found", "invalid_input") ? new ApiError("bad_code") : e;
      }),
    leave: () => call("/api/family", "DELETE"),
    practice: () => call<{ id: string }>("/api/practice", "POST"),
    list: () => call<TransferRequest[]>("/api/requests"),
    clearAll: () => call("/api/requests", "DELETE"),
    create: (draft: Draft) => call<TransferRequest>("/api/requests", "POST", draft),
    edit: (id: string, edit: Edit) => call<TransferRequest>(`/api/requests/${id}`, "PATCH", edit),
    act: (id: string, action: Action, version?: number) =>
      call<TransferRequest>(`/api/requests/${id}/${action}`, "POST", { version }),
  };
}

export const isError = (error: unknown, ...codes: string[]) =>
  error instanceof ApiError && codes.includes(error.message);

const messages: Record<string, string> = {
  offline: "인터넷 연결을 확인하고 다시 눌러 주세요.",
  bad_code: "번호가 맞지 않거나 시간이 지났어요. 어머니 폰의 번호를 다시 확인해 주세요.",
  too_many: "번호를 여러 번 넣었어요. 10분 뒤에 다시 해 주세요.",
  invalid_input: "적은 내용을 다시 확인해 주세요.",
  real_bank:
    "연습용이라 진짜 은행 계좌가 든 문자는 쓸 수 없어요. 은행 이름을 “가상은행”으로 바꿔 주세요.",
  missing_fields: "빈칸을 모두 채워 주세요.",
  invalid_transition: "그사이 부탁의 상태가 바뀌었어요. 지금 상태를 보여드릴게요.",
  conflict: "그사이 내용이 바뀌었어요. 다시 확인해 주세요.",
  stale_version: "그사이 내용이 바뀌었어요. 다시 확인해 주세요.",
  unauthorized: "연결이 끊겼어요. 처음부터 다시 시작해 주세요.",
};

export const errorMessage = (error: unknown) =>
  (error instanceof ApiError && messages[error.message]) || "문제가 생겼어요. 잠시 뒤 다시 눌러 주세요.";
