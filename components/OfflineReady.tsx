"use client";

import { useEffect } from "react";

/** 한 번 연 폰에서는 인터넷이 없어도 페이지가 열리게 한다. 안 되는 브라우저는 그냥 넘어간다. */
export default function OfflineReady() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production")
      navigator.serviceWorker?.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
