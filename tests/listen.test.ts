import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { readByRules } from "@/lib/extract/rules";
import { canListen, listen } from "@/lib/listen";

/** 브라우저 음성 인식을 흉내 낸다. 신호는 시험이 직접 보낸다. */
class FakeRecognition {
  static last: FakeRecognition;
  static failToStart = false;
  lang = "";
  interimResults = false;
  continuous = true;
  onstart?: () => void;
  onresult?: (event: unknown) => void;
  onerror?: (event: { error: string }) => void;
  onend?: () => void;
  stop = vi.fn();
  abort = vi.fn();
  constructor() {
    FakeRecognition.last = this;
  }
  start() {
    if (FakeRecognition.failToStart) throw new Error("InvalidStateError");
  }
  hear(...texts: string[]) {
    this.onresult?.({ results: texts.map((transcript) => [{ transcript }]) });
  }
}

const begin = () => {
  const handlers = { onStart: vi.fn(), onHeard: vi.fn(), onEnd: vi.fn() };
  const listening = listen(handlers);
  return { ...handlers, listening, browser: FakeRecognition.last };
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("window", { webkitSpeechRecognition: FakeRecognition });
  FakeRecognition.failToStart = false;
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("말 듣기", () => {
  test("한국어로 듣고, 들은 말을 중간중간 알린다", () => {
    const { browser, onStart, onHeard, onEnd } = begin();
    expect(browser).toMatchObject({ lang: "ko-KR", interimResults: true, continuous: false });
    browser.onstart?.();
    expect(onStart).toHaveBeenCalledOnce();
    browser.hear("10만");
    browser.hear("10만 원 보내 줘");
    expect(onHeard.mock.calls).toEqual([["10만"], ["10만 원 보내 줘"]]);
    expect(onEnd).not.toHaveBeenCalled();
    browser.onend?.();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ text: "10만 원 보내 줘" });
  });

  test("나눠 들은 말은 잇고, 같은 말이 쌓여 와도 되풀이하지 않는다", () => {
    const { browser, onHeard } = begin();
    browser.hear("민준이한테", " 10만 원 보내 줘");
    expect(onHeard).toHaveBeenLastCalledWith("민준이한테 10만 원 보내 줘");
    browser.hear("10만", "10만 원", "10만 원 보내 줘");
    expect(onHeard).toHaveBeenLastCalledWith("10만 원 보내 줘");
  });

  test.each([
    ["no-speech", "silent"],
    ["aborted", "silent"],
    ["not-allowed", "blocked"],
    ["service-not-allowed", "blocked"],
    ["audio-capture", "broken"],
    ["network", "broken"],
    ["language-not-supported", "broken"],
  ])("%s 오류 → %s, 한 번만 알린다", (error, problem) => {
    const { browser, onEnd } = begin();
    browser.onerror?.({ error });
    browser.onend?.();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ problem });
  });

  test("들은 말이 있으면 오류가 나도 버리지 않는다", () => {
    const { browser, onEnd } = begin();
    browser.hear("10만 원 보내 줘");
    browser.onerror?.({ error: "network" });
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ text: "10만 원 보내 줘" });
  });

  test("아무 말도 없이 끝나면 못 들은 것이다", () => {
    const { browser, onEnd } = begin();
    browser.onend?.();
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ problem: "silent" });
  });

  test("다 말했다고 했는데 브라우저가 답이 없으면 들은 데까지로 끝낸다", () => {
    const { browser, listening, onEnd } = begin();
    browser.hear("10만 원");
    listening.finish();
    expect(browser.stop).toHaveBeenCalled();
    browser.hear("10만 원 보내 줘");
    vi.advanceTimersByTime(3000);
    expect(onEnd).toHaveBeenCalledExactlyOnceWith({ text: "10만 원 보내 줘" });
    expect(browser.abort).toHaveBeenCalled();
  });

  test("그만두면 아무것도 알리지 않고 마이크를 끈다", () => {
    const { browser, listening, onEnd, onHeard } = begin();
    listening.cancel();
    expect(browser.abort).toHaveBeenCalled();
    browser.hear("늦게 온 말");
    browser.onend?.();
    vi.advanceTimersByTime(5000);
    expect(onHeard).not.toHaveBeenCalled();
    expect(onEnd).not.toHaveBeenCalled();
  });

  test("시작하지 못하거나 지원하지 않으면 못 쓴다고 알린다", () => {
    FakeRecognition.failToStart = true;
    expect(begin().onEnd).toHaveBeenCalledExactlyOnceWith({ problem: "broken" });
    vi.stubGlobal("window", {});
    expect(canListen()).toBe(false);
    expect(begin().onEnd).toHaveBeenCalledExactlyOnceWith({ problem: "broken" });
  });
});

test.each([
  ["10만 원 보내 줘", 100000],
  ["10만원만 보내 줘", 100000],
  ["민준이한테 십만 원 보내 줘", 100000],
  ["어 그 10 만 원 보내 줘", 100000],
  ["삼십만 원 부쳐 줘", 300000],
  ["조카한테 5만원 보내 달라고 해", 50000],
])("음성 인식이 적는 말: %s → %i", (spoken, amount) =>
  expect(readByRules("", spoken).amount).toBe(amount));
