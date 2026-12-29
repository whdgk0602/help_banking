import { useEffect, useRef, useState, type ReactNode } from "react";
import ChangeList from "@/components/ChangeList";
import { approvalSpeech, type MotherView } from "@/lib/motherView";
import { formatWon } from "@/lib/money";
import { findSample, samples, sampleText, textOf } from "@/lib/sample";
import { canListen, listen, type Heard, type Listening } from "@/lib/listen";
import { speak, stopSpeaking } from "@/lib/speech";
import type { Helper } from "./helper";

export const screenNames = {
  message: "문자 보기",
  samples: "문자 고르기",
  paste: "문자 붙여넣기",
  say: "말로 부탁",
  check: "부탁 확인",
  write: "직접 적기",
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
  /** 부탁할 문자 */
  text: string;
  setText: (text: string) => void;
  /** 화면이 저절로 바뀔 때, 앞 버튼을 누르려던 터치를 잠깐 무시한다. */
  ignoreTaps: () => void;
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

function MessageScreen({ go, text, setText }: ScreenProps) {
  const sample = findSample(text) ?? samples[0];
  return (
    <Screen
      actions={
        <>
          <button
            className="big"
            onClick={() => {
              setText(textOf(sample));
              go("say");
            }}
          >
            딸에게 부탁
          </button>
          <button className="sub" onClick={() => go("samples")}>
            다른 문자 보기
          </button>
        </>
      }
    >
      <div className="from">
        <b>{sample.from}</b>
        <span>{sample.info}</span>
      </div>
      <div className="bubble">
        <p>{sample.greeting}</p>
        <p className="lines">{sample.lines.join("\n")}</p>
      </div>
    </Screen>
  );
}

function SamplesScreen({ go, setText }: ScreenProps) {
  return (
    <Screen
      actions={
        <>
          <button className="sub" onClick={() => go("paste")}>
            문자 붙여넣기
          </button>
          <button className="sub" onClick={() => go("message")}>
            뒤로
          </button>
        </>
      }
    >
      <h2>어떤 문자를 볼까요?</h2>
      {samples.map((sample) => (
        <button
          key={sample.from}
          className="letter"
          onClick={() => {
            setText(textOf(sample));
            go("message");
          }}
        >
          <b>{sample.from}</b>
          <span>{sample.greeting}</span>
        </button>
      ))}
    </Screen>
  );
}

function PasteScreen({ go, text, setText }: ScreenProps) {
  const [pasted, setPasted] = useState(findSample(text) ? "" : text);
  return (
    <Screen
      actions={
        <>
          <button
            className="big"
            disabled={!pasted.trim()}
            onClick={() => {
              setText(pasted.trim());
              go("say");
            }}
          >
            딸에게 부탁
          </button>
          <button className="sub" onClick={() => go("samples")}>
            뒤로
          </button>
        </>
      }
    >
      <h2>받은 문자를 붙여넣으세요</h2>
      <p className="warn">연습용이에요. 진짜 이름이나 계좌는 넣지 마세요.</p>
      <textarea
        aria-label="받은 문자"
        rows={6}
        maxLength={2000}
        value={pasted}
        placeholder="여기를 길게 누르면 붙여넣을 수 있어요"
        onChange={(e) => setPasted(e.target.value)}
      />
    </Screen>
  );
}

const sayTitles = {
  ready: "딸에게 부탁할 말을\n말씀하세요",
  starting: "마이크를 켜고 있어요",
  listening: "듣고 있어요",
};
const sayHints = {
  ready: "가운데를 누르고 말씀하세요",
  starting: "마이크를 써도 되냐고 물으면 “허용”을 누르세요",
  listening: "말씀이 끝나면 아래를 누르세요",
};

function SayScreen({ go, act, helper, text, ignoreTaps }: ScreenProps) {
  const [supported] = useState(canListen);
  const [way, setWay] = useState<keyof typeof sayTitles | "heard" | "typing">(
    supported ? "ready" : "typing",
  );
  const [said, setSaid] = useState("");
  const [notice, setNotice] = useState(supported ? "" : "이 폰에서는 말로 할 수 없어요.");
  const listening = useRef<Listening>(undefined);
  const silences = useRef(0);
  useEffect(() => () => listening.current?.cancel(), []);

  const back = () => go(findSample(text) ? "message" : "paste");
  const ask = () => act(() => helper.create(text, said.trim().slice(0, 500)), "check");

  function change(next: typeof way, message = "") {
    listening.current?.cancel();
    setNotice(message);
    setWay(next);
    ignoreTaps();
  }

  function startListening() {
    stopSpeaking(); // 안내 소리가 마이크로 들어가지 않게 한다.
    change("starting");
    setSaid("");
    listening.current = listen({
      onStart: () => setWay("listening"),
      onHeard: setSaid,
      onEnd: finishListening,
    });
  }

  function finishListening(heard: Heard) {
    if ("text" in heard) {
      silences.current = 0;
      setSaid(heard.text);
      return change("heard");
    }
    if (heard.problem === "blocked") return change("typing", "마이크를 쓸 수 없어요.");
    if (heard.problem === "broken") return change("typing", "지금은 말로 할 수 없어요.");
    silences.current += 1;
    if (silences.current >= 2) return change("typing", "말씀이 잘 안 들려요.");
    change("ready", "잘 못 들었어요. 다시 말씀해 주세요.");
  }

  if (way === "typing")
    return (
      <Screen
        actions={
          <>
            <button className="big" disabled={!said.trim()} onClick={ask}>
              다 적었어요
            </button>
            <button className="sub" onClick={supported ? () => change("ready") : back}>
              {supported ? "말로 하기" : "뒤로"}
            </button>
          </>
        }
      >
        {notice && (
          <p className="warn" role="status">
            {notice}
          </p>
        )}
        <h2>
          딸에게 부탁할 말을
          <br />
          적어 주세요
        </h2>
        <textarea
          aria-label="부탁할 말"
          rows={3}
          maxLength={500}
          value={said}
          placeholder="예: 10만 원 보내줘"
          onChange={(e) => setSaid(e.target.value)}
        />
      </Screen>
    );

  if (way === "heard")
    return (
      <Screen
        actions={
          <>
            <button className="big" onClick={ask}>
              맞아요
            </button>
            <button className="sub" onClick={startListening}>
              다시 말하기
            </button>
            <button className="sub" onClick={() => change("typing")}>
              글자로 고치기
            </button>
          </>
        }
      >
        <h2>이렇게 들었어요</h2>
        <p className="said" role="status">
          “{said}”
        </p>
        <p>맞는지 봐 주세요.</p>
      </Screen>
    );

  return (
    <Screen
      center
      actions={
        <>
          {way === "listening" ? (
            <button className="big" onClick={() => listening.current?.finish()}>
              다 말했어요
            </button>
          ) : (
            <button
              className="sub"
              onClick={() => {
                setSaid("");
                change("typing");
              }}
            >
              글자로 적기
            </button>
          )}
          <button className="sub" onClick={way === "ready" ? back : () => change("ready")}>
            {way === "ready" ? "뒤로" : "그만두기"}
          </button>
        </>
      }
    >
      <h2 className="lines" aria-live="polite">
        {sayTitles[way]}
      </h2>
      {notice ? (
        <p className="warn" role="status">
          {notice}
        </p>
      ) : (
        <p>{way === "listening" && said ? `“${said}”` : "예: “10만 원 보내줘”"}</p>
      )}
      <button
        className={way === "listening" ? "round mic live" : "round mic"}
        aria-label="눌러서 말하기"
        disabled={way !== "ready"}
        onClick={startListening}
      >
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" aria-hidden>
          <rect x="9" y="2.5" width="6" height="12" rx="3" fill="#fff" />
          <path d="M5 11.5a7 7 0 0 0 14 0M12 18.5V22M8.5 22h7" />
        </svg>
      </button>
      <p>
        <b>{sayHints[way]}</b>
      </p>
    </Screen>
  );
}

function WriteScreen({ go, act, helper }: ScreenProps) {
  const { fields } = helper.view;
  const [recipient, setRecipient] = useState(fields.recipient ?? "");
  const [account, setAccount] = useState(fields.account ?? "");
  const [amount, setAmount] = useState(fields.amount?.toString() ?? "");
  const save = () =>
    helper.fix({
      recipient: recipient.trim() || null,
      bank: account ? "가상은행" : fields.bank,
      account: account || null,
      amount: Number(amount) || null,
    });
  return (
    <Screen
      actions={
        <>
          <button className="big" onClick={() => act(save, "check")}>
            다 적었어요
          </button>
          <button className="sub" onClick={() => go("check")}>
            뒤로
          </button>
        </>
      }
    >
      <h2>아는 것만 적어 주세요</h2>
      <p>모르는 칸은 비워 두면 딸이 채워요.</p>
      <label>
        받는 사람
        <input value={recipient} maxLength={30} onChange={(e) => setRecipient(e.target.value)} />
      </label>
      <label>
        보낼 돈 {Number(amount) > 0 && <b>{formatWon(Number(amount))}</b>}
        <input
          value={amount && Number(amount).toLocaleString("ko-KR")}
          inputMode="numeric"
          onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 12))}
        />
      </label>
      <label>
        가상은행 계좌
        <input
          value={account}
          inputMode="numeric"
          maxLength={30}
          onChange={(e) => setAccount(e.target.value.replace(/[^0-9-]/g, ""))}
        />
      </label>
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
      {view.concerns.length > 1 && (
        <p className="warn">확인할 점이 {view.concerns.length}개 있어요. 아래에 적어 뒀어요.</p>
      )}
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
      {view.hasBlank && (
        <>
          <p>모르는 칸은 딸이 채워 줄 거예요.</p>
          <button className="sub" onClick={() => go("write")}>
            직접 적기
          </button>
        </>
      )}
      <div className="warn">
        <ul>
          {view.concerns.map((concern) => (
            <li key={concern}>{concern}</li>
          ))}
        </ul>
        <p>딸이 먼저 확인할게요.</p>
      </div>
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
  samples: SamplesScreen,
  paste: PasteScreen,
  say: SayScreen,
  check: CheckScreen,
  write: WriteScreen,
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
