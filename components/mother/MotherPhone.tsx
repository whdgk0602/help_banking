import { useEffect, useRef, useState, type MouseEvent } from "react";
import { approvalSpeech } from "@/lib/motherView";
import { errorMessage } from "@/lib/requests/client";
import { sampleText } from "@/lib/sample";
import { speak, stopSpeaking } from "@/lib/speech";
import { useOnline } from "@/lib/useOnline";
import type { Helper } from "./helper";
import ObserverPanel, { type LogRow, type PracticeChoice } from "./ObserverPanel";
import { screenNames, screens, type ScreenId } from "./screens";

// 두 번 연달아 누르면 두 번째 터치가 새 화면의 버튼에 닿을 수 있어 잠깐 무시한다.
const TAP_GUARD_MS = 500;

export default function MotherPhone({
  helper,
  start = "message",
  practice,
  onLeave,
  onPractice,
}: {
  helper: Helper;
  start?: ScreenId;
  practice?: PracticeChoice;
  onLeave: () => void;
  /** 인터넷이 끊겼을 때 이 폰만으로 이어서 시연한다. 이미 연습 중이면 없다. */
  onPractice?: () => void;
}) {
  const [current, setCurrent] = useState<ScreenId>(start);
  const [log, setLog] = useState<LogRow[]>([]);
  const [misses, setMisses] = useState(0);
  const [observing, setObserving] = useState(false);
  const [problem, setProblem] = useState("");
  const [seenVersion, setSeenVersion] = useState(0);
  const [text, setText] = useState(sampleText);
  const [working, setWorking] = useState(false);
  const online = useOnline();
  const shownAt = useRef(0);
  const changedAt = useRef(0);
  const busy = useRef(false);

  useEffect(() => {
    shownAt.current = Date.now();
    return stopSpeaking;
  }, []);

  function show(id: ScreenId) {
    stopSpeaking();
    shownAt.current = Date.now();
    ignoreTaps();
    setMisses(0);
    setProblem("");
    setCurrent(id);
    if (id === "approve") {
      setSeenVersion(helper.view.version);
      // 휴대폰은 누른 직후에만 소리를 허용하므로 여기서 바로 읽는다.
      speak(approvalSpeech(helper.view));
    }
  }

  function go(id: ScreenId) {
    const seconds = Math.round((Date.now() - shownAt.current) / 1000);
    setLog((rows) => [...rows, { name: screenNames[current], seconds, misses }]);
    show(id);
  }

  // 승인하려는 사이 딸이 내용을 고치면, 바뀐 내용을 처음부터 다시 보여준다.
  const deciding = current === "approve" || current === "finger";
  useEffect(() => {
    if (!deciding || helper.view.version === seenVersion) return;
    go("approve");
    setProblem("따님이 방금 내용을 바꿨어요. 다시 봐 주세요.");
  }, [deciding, helper.view.version, seenVersion]);

  /** 서버 일이 성공했을 때만 다음 화면으로 간다. */
  async function act(work: () => Promise<void>, next: ScreenId) {
    if (busy.current) return;
    busy.current = true;
    setProblem("");
    // 금방 끝나면 깜빡이지 않게, 조금 걸릴 때만 알린다.
    const slow = setTimeout(() => setWorking(true), 400);
    try {
      await work();
      go(next);
    } catch (e) {
      setProblem(errorMessage(e));
      await helper.refresh().catch(() => {});
    } finally {
      clearTimeout(slow);
      setWorking(false);
      busy.current = false;
    }
  }

  function reset() {
    helper.clear();
    setText(sampleText);
    setLog([]);
    setObserving(false);
    show("message");
  }

  async function wipe() {
    if (busy.current) return;
    busy.current = true;
    try {
      await helper.wipe();
      reset();
    } catch (e) {
      setObserving(false);
      setProblem(errorMessage(e));
    } finally {
      busy.current = false;
    }
  }

  /** 버튼이 바뀐 직후의 터치는 앞 화면을 보고 누른 것일 수 있다. */
  function ignoreTaps() {
    changedAt.current = Date.now();
  }

  function guardDoubleTap(e: MouseEvent) {
    if (Date.now() - changedAt.current < TAP_GUARD_MS) e.stopPropagation();
  }

  function countMiss(e: MouseEvent) {
    if (!(e.target as Element).closest("button")) setMisses((n) => n + 1);
  }

  const CurrentScreen = screens[current];

  return (
    <main className={observing ? "observing" : undefined}>
      <div className="phone" onClickCapture={guardDoubleTap} onClick={countMiss}>
        <div className="strip">
          <span>연습용 화면, 실제 송금 안 됨</span>
          <button onClick={() => setObserving(true)}>진행자</button>
        </div>
        {!practice && !online && (
          <p className="problem" role="alert">
            인터넷이 끊겼어요. 다시 연결되면 이어져요.
          </p>
        )}
        {working && (
          <p className="working" role="status">
            잠시만 기다려 주세요.
          </p>
        )}
        {problem && (
          <p className="problem" role="alert">
            {problem}
          </p>
        )}
        <CurrentScreen
          key={current}
          helper={helper}
          seenVersion={seenVersion}
          text={text}
          setText={setText}
          go={go}
          act={act}
          reset={reset}
          ignoreTaps={ignoreTaps}
        />
      </div>
      <ObserverPanel
        rows={[...log, { name: screenNames[current], seconds: null, misses }]}
        practice={practice}
        onReset={wipe}
        onPractice={onPractice}
        onLeave={onLeave}
        onClose={() => setObserving(false)}
      />
    </main>
  );
}
