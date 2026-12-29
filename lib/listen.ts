// 브라우저 음성 인식. 브라우저마다 신호의 순서와 횟수가 달라서, 끝은 여기서 한 번만 알린다.

export type Heard = { text: string } | { problem: "silent" | "blocked" | "broken" };

export type Listening = {
  /** 다 말했을 때. 들은 말은 onEnd로 온다. */
  finish: () => void;
  /** 그만둘 때. 더는 아무것도 알리지 않는다. */
  cancel: () => void;
};

type Handlers = {
  /** 마이크가 켜졌을 때 */
  onStart: () => void;
  /** 지금까지 들은 말 */
  onHeard: (text: string) => void;
  onEnd: (heard: Heard) => void;
};

// TypeScript가 이 기능의 형식을 제공하지 않아 쓰는 것만 적는다.
type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onstart: () => void;
  onresult: (event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
  onerror: (event: { error: string }) => void;
  onend: () => void;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type RecognitionClass = new () => Recognition;

const FINISH_WAIT_MS = 2500;

function recognitionClass(): RecognitionClass | undefined {
  const browser = window as unknown as Record<string, RecognitionClass | undefined>;
  return browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
}

export const canListen = () => recognitionClass() !== undefined;

const problems: Record<string, "silent" | "blocked"> = {
  "no-speech": "silent",
  aborted: "silent",
  "not-allowed": "blocked",
  "service-not-allowed": "blocked",
};

/** 나눠 들은 말을 잇는다. 앞의 말을 포함해 다시 보내는 휴대폰이 있어 겹치면 바꿔 쓴다. */
function join(results: ArrayLike<ArrayLike<{ transcript: string }>>) {
  return Array.from(results, (result) => result[0].transcript.trim()).reduce(
    (all, next) => (next.startsWith(all) ? next : `${all} ${next}`.trim()),
    "",
  );
}

export function listen({ onStart, onHeard, onEnd }: Handlers): Listening {
  let text = "";
  let over = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let recognition: Recognition | undefined;

  const close = () => {
    over = true;
    clearTimeout(timer);
    try {
      recognition?.abort();
    } catch {}
  };
  const end = (problem: "silent" | "blocked" | "broken") => {
    if (over) return;
    close();
    onEnd(text ? { text } : { problem });
  };

  try {
    const Class = recognitionClass();
    if (!Class) throw new Error("unsupported");
    recognition = new Class();
    recognition.lang = "ko-KR";
    recognition.interimResults = true;
    recognition.continuous = false;
    recognition.onstart = () => {
      if (!over) onStart();
    };
    recognition.onresult = ({ results }) => {
      if (over) return;
      text = join(results);
      onHeard(text);
    };
    recognition.onerror = ({ error }) => end(problems[error] ?? "broken");
    recognition.onend = () => end("silent");
    recognition.start();
  } catch {
    end("broken");
  }

  return {
    finish() {
      if (over) return;
      timer = setTimeout(() => end("silent"), FINISH_WAIT_MS);
      try {
        recognition?.stop();
      } catch {}
    },
    cancel: close,
  };
}
