import { useEffect, useRef, useState } from "react";
import { toMotherView, type MotherView } from "@/lib/motherView";
import { makeApi, type FamilyInfo } from "@/lib/requests/client";
import { newer } from "@/lib/requests/merge";
import type { TransferRequest } from "@/lib/requests/types";
import { concernsFor, sampleRequest } from "@/lib/sample";
import { useSync } from "@/lib/useSync";

/** 어머니 화면이 부탁을 다루는 방법. 연습은 가짜로, 연결된 폰은 서버로 처리한다. */
export type Helper = {
  view: MotherView;
  /** 딸의 답. 아직 없으면 null */
  answer: "confirmed" | "declined" | "silent" | null;
  create: () => Promise<void>;
  ask: () => Promise<void>;
  /** 어머니가 본 버전을 함께 보낸다. */
  approve: (seenVersion: number) => Promise<void>;
  reject: () => Promise<void>;
  cancel: () => Promise<void>;
  refresh: () => Promise<void>;
  /** 끝난 부탁을 치우고 처음으로 돌아간다. */
  clear: () => void;
};

const emptyRequest: TransferRequest = {
  ...sampleRequest,
  id: "",
  familyId: "",
  version: 1,
  concerns: concernsFor(sampleRequest.originalText),
  daughterNote: null,
  asked: null,
  status: "draft",
};

/* ── 혼자 연습 ── */

export const replies = {
  confirmed: "확인했어요",
  fixed: "계좌를 고쳤어요",
  declined: "확인이 안 돼요",
  silent: "답이 없어요",
} as const;
export type Reply = keyof typeof replies;

const REPLY_AFTER_MS = 5000;

export function usePracticeHelper(reply: Reply): Helper {
  const [answered, setAnswered] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => {
    clearTimeout(timer.current);
    setAnswered(false);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const request: TransferRequest = {
    ...emptyRequest,
    asked: sampleRequest,
    daughterNote: "조카와 통화해서 계좌가 맞는지 확인했어요",
    account: answered && reply === "fixed" ? "000-00-111111" : sampleRequest.account,
  };
  const done = async () => {};
  return {
    view: toMotherView(request, "조카"),
    answer: !answered ? null : reply === "fixed" ? "confirmed" : reply,
    create: done,
    ask: async () => {
      stop();
      timer.current = setTimeout(() => setAnswered(true), REPLY_AFTER_MS);
    },
    approve: done,
    reject: done,
    cancel: async () => stop(),
    refresh: done,
    clear: stop,
  };
}

/* ── 딸 폰과 연결 ── */

const api = makeApi("mother");
const SILENT_AFTER_MS = 3 * 60_000;
const SEEN_KEY = "butak-seen-request";

/** 페이지를 다시 열었을 때 이어서 볼 부탁. 거절된 답은 어머니가 볼 때까지 남겨 둔다. */
export function unfinished([latest]: TransferRequest[]): TransferRequest | null {
  if (!latest) return null;
  if (latest.status === "requested" || latest.status === "prepared") return latest;
  return latest.status === "declined" && localStorage.getItem(SEEN_KEY) !== latest.id ? latest : null;
}

export function useLiveHelper(family: FamilyInfo, resumed: TransferRequest | null): Helper {
  const [request, setRequest] = useState(resumed ?? emptyRequest);
  const [silent, setSilent] = useState(false);
  const waiting = request.status === "requested";

  useEffect(() => {
    setSilent(false);
    if (!waiting) return;
    const timer = setTimeout(() => setSilent(true), SILENT_AFTER_MS);
    return () => clearTimeout(timer);
  }, [waiting, request.id]);

  const receive = (next: TransferRequest) =>
    setRequest((now) => (now.id === next.id ? newer(now, next) : now));

  async function refresh() {
    if (!request.id) return;
    const next = (await api.list()).find(({ id }) => id === request.id);
    if (next) receive(next);
  }
  useSync(family.realtime, refresh);

  const act = async (...args: Parameters<typeof api.act>) => receive(await api.act(...args));
  return {
    view: toMotherView(request),
    answer:
      request.status === "prepared"
        ? "confirmed"
        : request.status === "declined"
          ? "declined"
          : waiting && silent
            ? "silent"
            : null,
    create: async () => setRequest(await api.create(sampleRequest)),
    ask: () => act(request.id, "ask"),
    approve: (seenVersion) => act(request.id, "approve", seenVersion),
    reject: () => act(request.id, "reject"),
    cancel: () => act(request.id, "cancel"),
    refresh,
    clear: () => {
      localStorage.setItem(SEEN_KEY, request.id);
      setRequest(emptyRequest);
    },
  };
}
