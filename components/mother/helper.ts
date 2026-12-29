import { useEffect, useRef, useState } from "react";
import { toMotherView, type MotherView } from "@/lib/motherView";
import { findConcerns } from "@/lib/extract/concerns";
import { hasRealBankAccount, readByRules } from "@/lib/extract/rules";
import { ApiError, makeApi, type Edit, type FamilyInfo } from "@/lib/requests/client";
import { newer } from "@/lib/requests/merge";
import type { TransferRequest } from "@/lib/requests/types";
import { findSample, sampleSpoken, sampleText } from "@/lib/sample";
import { useSync } from "@/lib/useSync";

/** 어머니 화면이 부탁을 다루는 방법. 연습은 가짜로, 연결된 폰은 서버로 처리한다. */
export type Helper = {
  view: MotherView;
  /** 딸의 답. 아직 없으면 null */
  answer: "confirmed" | "declined" | "silent" | null;
  /** 문자와 말을 정리해 부탁을 만든다. */
  create: (originalText: string, spokenText: string) => Promise<void>;
  /** 부탁하기 전에 어머니가 직접 고친다. */
  fix: (edit: Edit) => Promise<void>;
  ask: () => Promise<void>;
  /** 어머니가 본 버전을 함께 보낸다. */
  approve: (seenVersion: number) => Promise<void>;
  reject: () => Promise<void>;
  cancel: () => Promise<void>;
  refresh: () => Promise<void>;
  /** 끝난 부탁을 치우고 처음으로 돌아간다. */
  clear: () => void;
  /** 시연을 다시 하려고 두 폰의 부탁을 모두 지운다. */
  wipe: () => Promise<void>;
};

function draftFrom(originalText: string, spokenText: string): TransferRequest {
  const fields = readByRules(originalText, spokenText);
  return {
    ...fields,
    id: "",
    familyId: "",
    version: 1,
    originalText,
    spokenText,
    concerns: findConcerns(originalText, fields),
    daughterNote: null,
    asked: null,
    status: "draft",
  };
}
const emptyRequest = draftFrom(sampleText, sampleSpoken);

/* ── 혼자 연습 ── */

export const replies = {
  confirmed: "확인했어요",
  fixed: "계좌를 고쳤어요",
  declined: "확인이 안 돼요",
  silent: "답이 없어요",
} as const;
export type Reply = keyof typeof replies;

const REPLY_AFTER_MS = 5000;

/** 서버 없이 이 폰 안에서만 돌아간다. 문자는 규칙으로만 정리한다. */
export function usePracticeHelper(reply: Reply): Helper {
  const [draft, setDraft] = useState(emptyRequest);
  const [answered, setAnswered] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const stop = () => {
    clearTimeout(timer.current);
    setAnswered(false);
  };
  const clear = () => {
    stop();
    setDraft(emptyRequest);
  };
  useEffect(() => () => clearTimeout(timer.current), []);

  const sample = findSample(draft.originalText);
  // 의심 문자를 딸이 확인해 준 것처럼 보이면 안 되므로, 확인이 안 됐다고 답한다.
  const answer = sample?.kind === "의심" && reply !== "silent" ? "declined" : reply;

  // 딸이 답한 뒤의 내용. 빈칸은 딸이 채워 준 것으로 흉내 낸다.
  const request: TransferRequest = !answered
    ? draft
    : {
        ...draft,
        asked: draft,
        recipient: draft.recipient ?? "김민준",
        bank: draft.bank ?? "가상은행",
        account: answer === "fixed" ? "000-00-111111" : (draft.account ?? "000-00-000000"),
        amount: draft.amount ?? 100000,
        daughterNote: "본인과 통화해서 계좌가 맞는지 확인했어요",
      };
  const done = async () => {};
  return {
    view: toMotherView(request, sample?.relation),
    answer: !answered ? null : answer === "fixed" ? "confirmed" : answer,
    create: async (originalText, spokenText) => {
      if (hasRealBankAccount(`${originalText}\n${spokenText}`)) throw new ApiError("real_bank");
      setDraft(draftFrom(originalText, spokenText));
    },
    fix: async (edit) =>
      setDraft((now) => {
        const next = { ...now, ...edit };
        return { ...next, concerns: findConcerns(next.originalText, next) };
      }),
    ask: async () => {
      stop();
      timer.current = setTimeout(() => setAnswered(true), REPLY_AFTER_MS);
    },
    approve: done,
    reject: done,
    cancel: async () => stop(),
    refresh: done,
    clear,
    wipe: async () => clear(),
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
    create: async (originalText, spokenText) =>
      setRequest(await api.create({ originalText, spokenText })),
    fix: async (edit) => receive(await api.edit(request.id, edit)),
    ask: () => act(request.id, "ask"),
    approve: (seenVersion) => act(request.id, "approve", seenVersion),
    reject: () => act(request.id, "reject"),
    cancel: () => act(request.id, "cancel"),
    refresh,
    clear: () => {
      localStorage.setItem(SEEN_KEY, request.id);
      setRequest(emptyRequest);
    },
    wipe: async () => {
      await api.clearAll();
      setRequest(emptyRequest);
    },
  };
}
