import ChangeList from "@/components/ChangeList";
import { formatWon } from "@/lib/money";
import { changesByDaughter } from "@/lib/requests/changes";
import type { Status, TransferRequest } from "@/lib/requests/types";

const texts: Record<Exclude<Status, "draft" | "requested">, [string, string]> = {
  prepared: ["준비를 마쳤어요", "아직 돈은 나가지 않았어요. 어머니가 내용을 보고 결정해요."],
  declined: ["확인이 안 된다고 알렸어요", "돈은 나가지 않았어요. 어머니께 전화로 이유를 설명해 드리세요."],
  approved: ["어머니가 돈을 보냈어요", "연습이라 실제로 나간 돈은 없어요."],
  rejected: ["어머니가 보내지 않기로 했어요", "돈은 나가지 않았어요."],
  cancelled: ["어머니가 부탁을 그만뒀어요", "돈은 나가지 않았어요."],
};

export default function StatusView({
  request,
  onFix,
}: {
  request: TransferRequest;
  onFix: () => void;
}) {
  const [title, detail] = texts[request.status as keyof typeof texts];
  return (
    <>
      <h1>{title}</h1>
      <p>{detail}</p>
      <dl>
        <div>
          <dt>받는 사람</dt>
          <dd>{request.recipient ?? "빈칸"}</dd>
        </div>
        <div>
          <dt>받는 계좌</dt>
          <dd>
            {request.bank ?? "은행 빈칸"} {request.account ?? "계좌 빈칸"}
          </dd>
        </div>
        <div>
          <dt>보낼 돈</dt>
          <dd>{request.amount === null ? "빈칸" : formatWon(request.amount)}</dd>
        </div>
        {request.daughterNote && (
          <div>
            <dt>내가 남긴 말</dt>
            <dd>{request.daughterNote}</dd>
          </div>
        )}
      </dl>
      <ChangeList title="내가 고친 곳 (어머니께도 보여요)" changes={changesByDaughter(request)} />
      {request.status === "prepared" && (
        <button className="secondary" onClick={onFix}>
          내용 고치기
        </button>
      )}
    </>
  );
}
