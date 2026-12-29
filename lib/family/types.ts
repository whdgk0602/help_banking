export type Family = {
  id: string;
  /** 딸이 넣을 6자리 번호. 한 번 쓰면 사라진다. */
  code: string | null;
  codeExpiresAt: string | null;
  paired: boolean;
  /** 혼자 연습하려고 만든 가상 가족 */
  practice: boolean;
};
