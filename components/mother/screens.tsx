import { useState, type ReactNode } from "react";
import ChangeList from "@/components/ChangeList";
import { approvalSpeech, type MotherView } from "@/lib/motherView";
import { message } from "@/lib/sample";
import { speak } from "@/lib/speech";
import type { Helper } from "./helper";

export const screenNames = {
  message: "문자 보기",
  say: "말로 부탁",
  check: "부탁 확인",
  wait: "기다리기",
  approve: "송금 승인",
  finger: "지문 확인",
  done: "완료",
  rejected: "보내지 않음",
  cancelled: "부탁 그만둠",
  declined: "딸이 확인 못 함",
} as const;

export type ScreenId = keyof typeof screenNames;

type ScreenProps = {
  go: (id: ScreenId) => void;
  /** 서버 일이 성공하면 다음 화면으로 간다. */
  act: (work: () => Promise<void>, next: ScreenId) => void;
  reset: () => void;
  helper: Helper;
  seenVersion: number;
};

export function Screen({
  children,
  actions,
  center = false,
}: {
  children: ReactNode;
  actions: ReactNode;
  center?: boolean;
}) {
  return (
    <section className={center ? "screen center" : "screen"}>
      <div className="content">{children}</div>
      <div className="actions">{actions}</div>
    </section>
  );
}

const NotSentYet = () => (
  <p className="notSent">아직 돈은 나가지 않았어요.</p>
);

const BankAccount = ({ view }: { view: MotherView }) => (
  <dd className="account">
    {view.bank} <span>{view.account}</span>
  </dd>
);

function MessageScreen({ go }: ScreenProps) {
  return (
    <Screen
      actions={
        <button className="big" onClick={() => go("say")}>
          딸에게 부탁
        </button>
      }
    >
      <div className="from">
        <b>{message.from}</b>
        <span>{message.info}</span>
      </div>
      <div className="bubble">
        <p>{message.greeting}</p>
        <p className="lines">{message.accountLines.join("\n")}</p>
      </div>
    </Screen>
  );
}

function SayScreen({ go, act, helper }: ScreenProps) {
  const [listening, setListening] = useState(false);
  return (
    <Screen
      center
      actions={
        <>
          {listening && (
            <button className="big" onClick={() => act(helper.create, "check")}>
              다 말했어요
            </button>
          )}
          <button className="sub" onClick={() => go("message")}>
            뒤로
          </button>
        </>
      }
    >
      <h2 aria-live="polite">
        {listening ? (
          "듣고 있어요"
        ) : (
          <>
            딸에게 부탁할 말을
            <br />
            말씀하세요
          </>
        )}
      </h2>
      <p>예: “10만 원 보내줘”</p>
      <button
        className={listening ? "round mic live" : "round mic"}
        aria-label="눌러서 말하기"
        onClick={() => setListening(true)}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <rect x="9" y="2.5" width="6" height="12" rx="3" fill="#fff" />
          <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22M8.5 22h7" />
        </svg>
      </button>
      <p>
        <b>
          {listening
            ? "말씀이 끝나면 아래를 누르세요"
            : "가운데를 누르고 말씀하세요"}
        </b>
      </p>
    </Screen>
  );
}

function CheckScreen({ go, act, helper }: ScreenProps) {
  const { view } = helper;
  return (
    <Screen
      actions={
        <>
          <button className="big" onClick={() => act(helper.ask, "wait")}>
            딸에게 부탁하기
          </button>
          <button className="sub" onClick={() => go("say")}>
            다시 말하기
          </button>
        </>
      }
    >
      <h2>
        딸에게 이렇게
        <br />
        부탁할까요?
      </h2>
      <NotSentYet />
      <dl className="facts">
        <div>
          <dt>받는 사람</dt>
          <dd>{view.recipient}</dd>
        </div>
        <div>
          <dt>보낼 돈</dt>
          <dd className="amount">{view.amountText}</dd>
        </div>
        <div>
          <dt>받는 계좌</dt>
          <BankAccount view={view} />
        </div>
      </dl>
      <p className="warn">{view.concern}</p>
    </Screen>
  );
}

function WaitScreen({ go, act, helper }: ScreenProps) {
  const { answer } = helper;
  return (
    <Screen
      center
      actions={
        answer !== "declined" && (
          <button className="sub" onClick={() => act(helper.cancel, "cancelled")}>
            그만두기
          </button>
        )
      }
    >
      <div className="noteSlot" aria-live="polite">
        {answer === "silent" && (
          <p className="note">
            <b>딸이 아직 못 봤나 봐요</b>
            <span>급하면 딸에게 전화해 보세요</span>
          </p>
        )}
        {answer && answer !== "silent" && (
          <button className="note" onClick={() => go(answer === "declined" ? "declined" : "approve")}>
            <b>{answer === "declined" ? "따님이 답을 보냈어요" : "따님이 확인했어요"}</b>
            <span>여기를 눌러 보세요</span>
          </button>
        )}
      </div>
      <div className="middle">
        <h2>딸에게 부탁했어요</h2>
        <p>딸이 확인하면 알려드릴게요.</p>
        <NotSentYet />
      </div>
    </Screen>
  );
}

function ApproveScreen({ go, act, helper }: ScreenProps) {
  const { view } = helper;
  return (
    <Screen
      actions={
        <>
          <button className="big" onClick={() => go("finger")}>
            보내기
          </button>
          <button className="sub" onClick={() => act(helper.reject, "rejected")}>
            안 보내기
          </button>
        </>
      }
    >
      <h2>
        {view.recipient}에게
        <br />
        {view.amountText}을 보낼까요?
      </h2>
      <NotSentYet />
      <ChangeList title="따님이 고친 곳이 있어요" changes={view.changes} />
      <dl className="facts">
        <div>
          <dt>내 통장에서 나갈 돈</dt>
          <dd className="amount">{view.amountText}</dd>
        </div>
        <div>
          <dt>받는 계좌</dt>
          <BankAccount view={view} />
        </div>
        <div>
          <dt>따님이 확인한 내용</dt>
          <dd className="note-text">{view.note ?? "남긴 말이 없어요"}</dd>
        </div>
      </dl>
      <button className="sub" onClick={() => speak(approvalSpeech(view))}>
        소리로 다시 듣기
      </button>
    </Screen>
  );
}

function FingerScreen({ go, act, helper, seenVersion }: ScreenProps) {
  return (
    <Screen
      center
      actions={
        <button className="sub" onClick={() => go("approve")}>
          뒤로
        </button>
      }
    >
      <h2>
        지문을 대면
        <br />
        {helper.view.amountText}을 보내요
      </h2>
      <NotSentYet />
      <button
        className="round finger"
        aria-label="지문 대기"
        onClick={() => act(() => helper.approve(seenVersion), "done")}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="#12437a" strokeWidth="1.6" strokeLinecap="round" aria-hidden>
          <path d="M5 9a7.5 7.5 0 0 1 14 0M4.5 13.5c0-1 .1-2 .5-2.8M19.5 11.5c.2 2.5 0 4.6-.5 6.5M8 19c-.8-2-1-4-1-6a5 5 0 0 1 10 0c0 3-.3 5.3-1 7.5M11.5 21.5C10 19 9.5 16 9.5 13a2.5 2.5 0 0 1 5 0c0 3-.2 5.5-1 8M12 13c0 2.5.1 4.5.6 6.5" />
        </svg>
      </button>
      <p>동그라미에 손가락을 대세요</p>
    </Screen>
  );
}

function EndScreen({
  title,
  detail = "딸에게도 알렸어요.",
  reset,
}: {
  title: ReactNode;
  detail?: ReactNode;
  reset: () => void;
}) {
  return (
    <Screen
      center
      actions={
        <button className="sub" onClick={reset}>
          처음으로
        </button>
      }
    >
      <div className="middle">
        <h2>{title}</h2>
        <p>{detail}</p>
      </div>
    </Screen>
  );
}

export const screens: Record<ScreenId, (props: ScreenProps) => ReactNode> = {
  message: MessageScreen,
  say: SayScreen,
  check: CheckScreen,
  wait: WaitScreen,
  approve: ApproveScreen,
  finger: FingerScreen,
  done: ({ reset, helper: { view } }) => (
    <EndScreen
      reset={reset}
      title={
        <>
          {view.recipient}에게
          <br />
          {view.amountText}을 보냈어요
        </>
      }
    />
  ),
  rejected: ({ reset }) => (
    <EndScreen
      reset={reset}
      title={
        <>
          돈을 보내지
          <br />
          않았어요
        </>
      }
    />
  ),
  cancelled: ({ reset }) => (
    <EndScreen
      reset={reset}
      title={
        <>
          부탁을 그만뒀어요.
          <br />
          돈은 나가지 않았어요
        </>
      }
    />
  ),
  declined: ({ reset }) => (
    <EndScreen
      reset={reset}
      title={
        <>
          딸이 확인하지
          <br />
          못했어요
        </>
      }
      detail={
        <>
          돈은 나가지 않았어요.
          <br />
          딸에게 전화해 보세요.
        </>
      }
    />
  ),
};
