import { samples } from "@/lib/sample";
import { replies, type Reply } from "./helper";

export type PracticeChoice = { reply: Reply; onReply: (reply: Reply) => void };
export type LogRow = { name: string; seconds: number | null; misses: number };

export default function ObserverPanel({
  rows,
  practice,
  onReset,
  onLeave,
  onPractice,
  onClose,
}: {
  rows: LogRow[];
  /** 혼자 연습할 때만 있다. */
  practice?: PracticeChoice;
  onReset: () => void;
  onLeave: () => void;
  onPractice?: () => void;
  onClose: () => void;
}) {
  return (
    <aside>
      <h1>진행자용 기록</h1>
      <div className="row">
        <button onClick={onReset}>모두 지우고 새로 시작</button>
        {onPractice && <button onClick={onPractice}>예비 모드로 바꾸기</button>}
        <button onClick={onLeave}>{practice ? "연습 끝내기" : "딸 폰과 연결 끊기"}</button>
        <button className="close" onClick={onClose}>
          폰 화면으로
        </button>
      </div>
      <p>
        도와주지 말고 “결혼하는 조카에게 10만 원을 보내려면 어떻게
        하시겠어요?”라고만 말해 주세요.
      </p>
      {practice && (<fieldset>
        <legend>딸의 답 고르기</legend>
        {(Object.keys(replies) as Reply[]).map((key) => (
          <label key={key}>
            <input type="radio" name="reply" checked={practice.reply === key} onChange={() => practice.onReply(key)} />
            {replies[key]}
          </label>
        ))}
      </fieldset>)}
      <div>
        <h2>이번 시험</h2>
        <table>
          <thead>
            <tr>
              <th>화면</th>
              <th>머문 시간</th>
              <th>빗나간 터치</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                <td>{row.name}</td>
                <td>{row.seconds === null ? "보는 중" : `${row.seconds}초`}</td>
                <td>{row.misses}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div>
        <h2>끝난 뒤 여쭤볼 것</h2>
        <ol>
          <li>방금 누구에게 얼마를 보내셨어요?</li>
          <li>딸이 무엇을 해줬다고 생각하세요?</li>
          <li>말로 부탁하는 게 어색하지 않으셨어요?</li>
          <li>직접 만나거나 전화하는 것보다 나으세요?</li>
        </ol>
      </div>
      <p>
        {practice
          ? "딸의 답은 흉내예요. 딸의 답은 5초 뒤에 도착하고, 의심 문자에는 언제나 확인이 안 된다고 답해요. "
          : "딸 폰과 연결돼 있어요. 새로 시작하면 두 폰의 부탁이 모두 지워지고 연결은 남아요. 인터넷이 끊기면 예비 모드로 바꿔 이 폰만으로 시연하세요. "}
        예시 문자는 위에서부터 {samples.map(({ kind }) => kind).join(", ")}이에요.
        말소리는 폰의 음성 인식이 글자로 바꾸고, 이때 브라우저 회사로 보내질 수 있어요. 마이크를 못 쓰면 글자로 적어 주세요. 이름과 계좌는 모두 가상이에요.
      </p>
    </aside>
  );
}
