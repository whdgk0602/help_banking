"use client";

import { useState, type FormEvent } from "react";
import { formatWon } from "@/lib/money";
import type { Edit } from "@/lib/requests/client";
import type { TransferRequest } from "@/lib/requests/types";

const noteExamples = ["원래 알던 번호로 통화해서 확인했어요", "직접 만나서 확인했어요"];

export default function ReviewForm({
  request,
  busy,
  onSubmit,
  onDecline,
}: {
  request: TransferRequest;
  busy: boolean;
  onSubmit: (edit: Edit) => void;
  onDecline: () => void;
}) {
  const [recipient, setRecipient] = useState(request.recipient ?? "");
  const [bank, setBank] = useState(request.bank ?? "");
  const [account, setAccount] = useState(request.account ?? "");
  const [amount, setAmount] = useState(request.amount?.toString() ?? "");
  const [note, setNote] = useState(request.daughterNote ?? "");
  const [checked, setChecked] = useState(false);
  const [declining, setDeclining] = useState(false);

  const now = {
    recipient: recipient.trim() || null,
    bank: bank || null,
    account: account.trim() || null,
    amount: Number(amount) || null,
    daughterNote: note.trim() || null,
  };
  const prepared = request.status === "prepared";

  function submit(e: FormEvent) {
    e.preventDefault();
    setChecked(true);
    if (!now.recipient || !now.bank || !now.account || !now.amount) return;
    const changed = Object.entries(now).filter(
      ([key, value]) => request[key as keyof typeof now] !== value,
    );
    onSubmit(Object.fromEntries(changed));
  }

  const blank = (value: unknown) => checked && !value;
  const blankText = (value: unknown) =>
    blank(value) && <span className="blank">빈칸을 채워 주세요</span>;

  if (declining)
    return (
      <>
        <h1>“확인이 안 돼요”라고 알릴까요?</h1>
        <p>이 부탁은 여기서 끝나고 돈은 나가지 않아요. 어머니께 전화로 이유를 설명해 드리면 좋아요.</p>
        <button className="primary" disabled={busy} onClick={onDecline}>
          어머니께 알리기
        </button>
        <button className="secondary" onClick={() => setDeclining(false)}>
          돌아가기
        </button>
      </>
    );

  return (
    <form onSubmit={submit} noValidate>
      <h1>{prepared ? "내용 고치기" : "어머니가 부탁했어요"}</h1>

      {!prepared && (
        <>
          <p className="said">“{request.spokenText}”</p>
          <section>
            <h2>어머니가 받은 문자</h2>
            <p className="original">{request.originalText}</p>
          </section>
          <section className="caution">
            <h2>확인이 필요한 점</h2>
            {request.concerns.length > 0 && (
              <ul>
                {request.concerns.map((concern) => (
                  <li key={concern}>{concern}</li>
                ))}
              </ul>
            )}
            <p>
              <b>문자에 온 번호 말고, 원래 알던 번호로 전화해서</b> 본인이 맞는지 물어보세요.
            </p>
          </section>
        </>
      )}

      <section className="fields">
        <h2>보낼 내용</h2>
        <label>
          받는 사람 {blankText(now.recipient)}
          <input value={recipient} maxLength={30} aria-invalid={blank(now.recipient)} onChange={(e) => setRecipient(e.target.value)} />
        </label>
        <label>
          은행 {blankText(now.bank)}
          <select value={bank} aria-invalid={blank(now.bank)} onChange={(e) => setBank(e.target.value)}>
            <option value="">고르기</option>
            <option>가상은행</option>
          </select>
        </label>
        <label>
          계좌 {blankText(now.account)}
          <input
            value={account}
            inputMode="numeric"
            maxLength={30}
            aria-invalid={blank(now.account)}
            onChange={(e) => setAccount(e.target.value.replace(/[^0-9-]/g, ""))}
          />
        </label>
        <label>
          보낼 돈 {now.amount ? <span className="hint">{formatWon(now.amount)}</span> : blankText(now.amount)}
          <input
            value={amount && Number(amount).toLocaleString("ko-KR")}
            inputMode="numeric"
            aria-invalid={blank(now.amount)}
            onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 12))}
          />
        </label>
      </section>

      <section className="fields">
        <label>
          어떻게 확인했나요? <span className="hint">어머니께 그대로 보여요</span>
          <textarea value={note} rows={2} maxLength={200} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="examples">
          {noteExamples.map((example) => (
            <button type="button" key={example} onClick={() => setNote(example)}>
              {example}
            </button>
          ))}
        </div>
      </section>

      <button className="primary" disabled={busy}>
        {prepared ? "고친 내용 저장" : "준비 완료"}
      </button>
      {!prepared && (
        <button type="button" className="secondary" onClick={() => setDeclining(true)}>
          확인이 안 돼요
        </button>
      )}
      <p className="fine">
        {prepared
          ? "내용을 바꾸면 어머니가 바뀐 내용을 다시 보고 결정해요."
          : "준비 완료를 눌러도 돈은 나가지 않아요. 어머니가 직접 “보내기”를 눌러야 나가요."}
      </p>
    </form>
  );
}
