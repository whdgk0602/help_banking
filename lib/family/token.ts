import { createHash } from "node:crypto";

/** 저장소에는 표식 원본 대신 해시만 둔다. 저장소가 새어 나가도 로그인에 쓸 수 없다. */
export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
