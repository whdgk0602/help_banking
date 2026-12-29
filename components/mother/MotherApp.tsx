"use client";

import { useEffect, useState } from "react";
import { errorMessage, makeApi, type FamilyInfo } from "@/lib/requests/client";
import type { TransferRequest } from "@/lib/requests/types";
import { useSync } from "@/lib/useSync";
import { unfinished, useLiveHelper, usePracticeHelper, type Reply } from "./helper";
import MotherPhone from "./MotherPhone";
import { Screen } from "./screens";

const api = makeApi("mother");

type Mode =
  | { name: "loading" }
  | { name: "choose" }
  | { name: "practice" }
  | { name: "pairing"; family: FamilyInfo }
  | { name: "live"; family: FamilyInfo; resumed: TransferRequest | null };

export default function MotherApp() {
  const [mode, setMode] = useState<Mode>({ name: "loading" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    const family = await api.family();
    if (!family) return setMode({ name: "choose" });
    if (!family.paired) return setMode({ name: "pairing", family });
    setMode({ name: "live", family, resumed: unfinished(await api.list()) });
  }

  async function run(work: () => Promise<unknown>) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    void run(load);
    // 처음 열 때 한 번만 불러온다.
  }, []);

  // 번호를 보여주는 동안 딸 폰이 연결됐는지 지켜본다.
  useSync(mode.name === "pairing" ? mode.family.realtime : undefined, load);

  const leave = () =>
    run(async () => {
      await api.leave();
      setMode({ name: "choose" });
    });

  const practice = () => {
    setError("");
    setMode({ name: "practice" });
  };

  if (mode.name === "practice")
    return (
      <PracticePhone
        onLeave={() => {
          setMode({ name: "loading" });
          void run(load);
        }}
      />
    );
  if (mode.name === "live")
    return <LivePhone family={mode.family} resumed={mode.resumed} onLeave={leave} onPractice={practice} />;

  const alert = error && (
    <p className="problem" role="alert">
      {error}
    </p>
  );
  const practiceButton = (
    <button className="sub" onClick={practice}>
      혼자 연습하기
    </button>
  );
  const newCode = () =>
    run(async () => {
      await api.newCode();
      await load();
    });

  return (
    <main>
      <div className="phone">
        <div className="strip">
          <span>연습용 화면, 실제 송금 안 됨</span>
        </div>
        {mode.name === "loading" && (
          <Screen
            center
            actions={
              error && (
                <>
                  <button className="big" onClick={() => run(load)}>
                    다시 불러오기
                  </button>
                  {practiceButton}
                </>
              )
            }
          >
            <div className="middle">{alert || <p>불러오는 중이에요.</p>}</div>
          </Screen>
        )}
        {mode.name === "choose" && (
          <Screen
            center
            actions={
              <>
                <button className="big" disabled={busy} onClick={newCode}>
                  딸 폰과 연결하기
                </button>
                {practiceButton}
              </>
            }
          >
            <div className="middle">
              <h2>
                딸에게 부탁할
                <br />
                준비를 해요
              </h2>
              <p>처음 한 번만 하면 돼요.</p>
              {alert}
            </div>
          </Screen>
        )}
        {mode.name === "pairing" && (
          <Screen
            center
            actions={
              <>
                <button className="sub" disabled={busy} onClick={newCode}>
                  번호 새로 받기
                </button>
                <button className="sub" disabled={busy} onClick={leave}>
                  그만두기
                </button>
              </>
            }
          >
            <div className="middle">
              {mode.family.code ? (
                <>
                  <h2>
                    딸에게 이 번호를
                    <br />
                    알려주세요
                  </h2>
                  <p className="code">
                    {mode.family.code.slice(0, 3)} {mode.family.code.slice(3)}
                  </p>
                  <p>
                    딸 폰에서 이 주소를 열고
                    <br />
                    번호를 넣으면 연결돼요.
                  </p>
                  <p className="address">{location.host}/daughter</p>
                </>
              ) : (
                <>
                  <h2>시간이 지났어요</h2>
                  <p>아래에서 번호를 새로 받아 주세요.</p>
                </>
              )}
              {alert}
            </div>
          </Screen>
        )}
      </div>
    </main>
  );
}

function PracticePhone({ onLeave }: { onLeave: () => void }) {
  const [reply, setReply] = useState<Reply>("confirmed");
  const helper = usePracticeHelper(reply);
  return (
    <MotherPhone
      helper={helper}
      practice={{ reply, onReply: setReply }}
      onLeave={onLeave}
    />
  );
}

function LivePhone({
  family,
  resumed,
  onLeave,
  onPractice,
}: {
  family: FamilyInfo;
  resumed: TransferRequest | null;
  onLeave: () => void;
  onPractice: () => void;
}) {
  const helper = useLiveHelper(family, resumed);
  return (
    <MotherPhone
      helper={helper}
      start={resumed ? "wait" : "message"}
      onLeave={onLeave}
      onPractice={onPractice}
    />
  );
}
