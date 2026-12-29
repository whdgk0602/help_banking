"use client";

import { useEffect, useState } from "react";
import { formatWon } from "@/lib/money";
import { errorMessage, makeApi, type Edit, type FamilyInfo } from "@/lib/requests/client";
import { newer } from "@/lib/requests/merge";
import type { Status, TransferRequest } from "@/lib/requests/types";
import { useSync } from "@/lib/useSync";
import { useOnline } from "@/lib/useOnline";
import JoinForm from "./JoinForm";
import ReviewForm from "./ReviewForm";
import StatusView from "./StatusView";

const api = makeApi("daughter");

const statusText: Record<Status, string> = {
  draft: "",
  requested: "확인해 주세요",
  prepared: "어머니 차례예요",
  declined: "확인 안 됨",
  approved: "보냄",
  rejected: "안 보냄",
  cancelled: "그만둠",
};

export default function DaughterApp() {
  // undefined는 아직 불러오는 중, null은 연결되지 않은 폰
  const [family, setFamily] = useState<FamilyInfo | null>();
  const [list, setList] = useState<TransferRequest[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [fixing, setFixing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const online = useOnline();

  async function load() {
    const info = await api.family();
    const requests = info ? await api.list() : [];
    if (!info) setOpenId(null);
    setFamily(info);
    setList((old) =>
      requests.map((r) => {
        const known = old.find(({ id }) => id === r.id);
        return known ? newer(known, r) : r;
      }),
    );
  }
  useSync(family?.realtime, load);

  /** 한 번에 하나만 처리한다. 실패하면 이유를 보여주고 서버의 지금 상태를 다시 불러온다. */
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
      await load().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void run(load);
    // 처음 열 때 한 번만 불러온다.
  }, []);

  const save = (updated: TransferRequest) =>
    setList((all) => all.map((r) => (r.id === updated.id ? newer(r, updated) : r)));

  const startPractice = () =>
    run(async () => {
      await api.practice();
      await load();
    });

  const join = (code: string) =>
    run(async () => {
      await api.join(code);
      await load();
    });

  const leave = () =>
    run(async () => {
      await api.leave();
      await load();
    });

  const submit = (request: TransferRequest, edit: Edit) =>
    run(async () => {
      let latest = request;
      if (Object.keys(edit).length) save((latest = await api.edit(request.id, edit)));
      if (latest.status === "requested") save(await api.act(request.id, "prepare"));
      setFixing(false);
    });

  const decline = (request: TransferRequest) =>
    run(async () => save(await api.act(request.id, "decline")));

  function open(id: string | null) {
    setOpenId(id);
    setFixing(false);
    setError("");
  }

  const current = list.find((r) => r.id === openId);
  const editing =
    current && (current.status === "requested" || (current.status === "prepared" && fixing));

  return (
    <main>
      <div className="phone daughter">
        <div className="strip">
          <span>연습용 화면, 실제 송금 안 됨</span>
        </div>
        <div className="page" key={`${openId}-${current?.status}-${fixing}`}>
          {current && (
            <button className="back" onClick={() => (editing && fixing ? setFixing(false) : open(null))}>
              ← {editing && fixing ? "고치지 않고 돌아가기" : "받은 부탁"}
            </button>
          )}
          {!online && (
            <p className="error" role="alert">
              인터넷이 끊겼어요. 다시 연결되면 이어져요.
            </p>
          )}
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          {current && editing && (
            <ReviewForm
              request={current}
              busy={busy}
              onSubmit={(edit) => submit(current, edit)}
              onDecline={() => decline(current)}
            />
          )}
          {current && !editing && <StatusView request={current} onFix={() => setFixing(true)} />}

          {!current && family && (
            <>
              <h1>받은 부탁</h1>
              <ul className="inbox">
                {list.map((r) => (
                  <li key={r.id}>
                    <button onClick={() => open(r.id)}>
                      <span className={r.status === "requested" ? "badge now" : "badge"}>
                        {statusText[r.status]}
                      </span>
                      <b>
                        {r.recipient ?? "받는 사람 빈칸"}, {r.amount === null ? "금액 빈칸" : formatWon(r.amount)}
                      </b>
                      <span className="quote">어머니: “{r.spokenText}”</span>
                    </button>
                  </li>
                ))}
              </ul>
              {!list.length && <p>아직 받은 부탁이 없어요. 어머니가 부탁하면 여기에 바로 나타나요.</p>}
              {family.practice && (
                <button className="secondary" disabled={busy} onClick={startPractice}>
                  연습용 부탁 하나 더 받기
                </button>
              )}
              <button className="quiet" disabled={busy} onClick={leave}>
                {family.practice ? "연습 끝내기" : "어머니 폰과 연결 끊기"}
              </button>
            </>
          )}

          {family === null && <JoinForm busy={busy} onJoin={join} onPractice={startPractice} />}
          {family === undefined &&
            (busy || !error ? (
              <p>불러오는 중이에요.</p>
            ) : (
              <button className="primary" onClick={() => run(load)}>
                다시 불러오기
              </button>
            ))}
        </div>
      </div>
    </main>
  );
}
