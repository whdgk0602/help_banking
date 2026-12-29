import type { Status, TransferRequest } from "./types";

const progress: Record<Status, number> = {
  draft: 0,
  requested: 1,
  prepared: 2,
  declined: 3,
  approved: 3,
  rejected: 3,
  cancelled: 3,
};

/** 같은 부탁의 두 응답 중 나중 것. 늦게 도착한 옛 응답이 화면을 되돌리지 않게 한다. */
export function newer(a: TransferRequest, b: TransferRequest) {
  const ahead = b.version - a.version || progress[b.status] - progress[a.status];
  return ahead > 0 ? b : a;
}
