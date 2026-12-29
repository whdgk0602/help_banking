import { useEffect, useRef } from "react";
import type { Realtime } from "./requests/client";

/**
 * 다른 폰에서 바뀐 내용을 따라간다. "바뀌었어요" 신호를 받으면 바로, 신호를 놓쳐도 몇 초 안에 refresh를 부른다.
 * realtime: undefined면 아직 연결 전이라 쉬고, null이면 신호 없이 주기적으로만 확인한다.
 */
export function useSync(realtime: Realtime | undefined, refresh: () => Promise<unknown>) {
  const latest = useRef(refresh);
  useEffect(() => {
    latest.current = refresh;
  });

  const on = realtime !== undefined;
  const channel = realtime?.channel;

  useEffect(() => {
    if (!on) return;
    // 실패해도 다음 차례에 다시 확인하므로 넘어간다.
    const check = () => {
      if (!document.hidden) latest.current().catch(() => {});
    };
    const timer = setInterval(check, channel ? 5000 : 2000);
    document.addEventListener("visibilitychange", check);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [on, channel]);

  useEffect(() => {
    if (!realtime) return;
    let stopped = false;
    let stop = () => {};
    import("@supabase/supabase-js")
      .then(({ createClient }) => {
        if (stopped) return;
        const client = createClient(realtime.url, realtime.key, {
          auth: { persistSession: false, autoRefreshToken: false },
        });
        client
          .channel(realtime.channel)
          .on("broadcast", { event: "changed" }, () => {
            latest.current().catch(() => {});
          })
          .subscribe();
        stop = () => void client.removeAllChannels();
      })
      .catch(() => {});
    return () => {
      stopped = true;
      stop();
    };
    // 채널이 같으면 url과 key도 같다.
  }, [channel]);
}
