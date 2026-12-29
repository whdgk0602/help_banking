"use client";

import { useState, type FormEvent } from "react";

export default function JoinForm({
  busy,
  onJoin,
  onPractice,
}: {
  busy: boolean;
  onJoin: (code: string) => void;
  onPractice: () => void;
}) {
  const [code, setCode] = useState("");

  function submit(e: FormEvent) {
    e.preventDefault();
    if (code.length === 6) onJoin(code);
  }

  return (
    <form onSubmit={submit}>
      <h1>어머니 폰과 연결해요</h1>
      <p>어머니 폰에서 “딸 폰과 연결하기”를 누르면 6자리 번호가 나와요.</p>
      <label>
        어머니 폰에 보이는 번호
        <input
          className="codeInput"
          value={code}
          inputMode="numeric"
          autoComplete="off"
          placeholder="000000"
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        />
      </label>
      <button className="primary" disabled={busy || code.length < 6}>
        연결하기
      </button>
      <button type="button" className="secondary" disabled={busy} onClick={onPractice}>
        혼자 연습하기
      </button>
    </form>
  );
}
