// 인터넷이 끊겨도 화면이 열리게, 페이지와 그 페이지가 쓰는 파일만 폰에 남겨 둔다.
// 부탁 내용이 오가는 /api는 저장하지 않는다.
const CACHE = "butak-v1";
const PAGES = ["/", "/daughter"];
const PAGE_WAIT_MS = 5000;

/** 페이지가 쓰는 파일을 먼저 받아 두고 페이지를 바꿔야, 저장된 페이지가 언제나 온전하다. */
async function savePage(path, response) {
  if (!response.ok) return;
  const cache = await caches.open(CACHE);
  const html = await response.clone().text();
  const files = new Set(html.match(/\/_next\/static\/[^"'\\\s<>]+?\.(?:js|css)(?:\?[^"'\\\s<>]*)?/g));
  await Promise.all(
    [...files].map(async (file) => {
      if (!(await cache.match(file))) await cache.add(file);
    }),
  );
  await cache.put(path, response);
}

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    Promise.all(
      PAGES.map(async (path) => savePage(path, await fetch(path, { cache: "no-store" }))),
    ),
  );
});

self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

async function openPage(event, path) {
  try {
    const response = await fetch(event.request, { signal: AbortSignal.timeout(PAGE_WAIT_MS) });
    event.waitUntil(savePage(path, response.clone()).catch(() => {}));
    return response;
  } catch (error) {
    const saved = await caches.match(path);
    if (saved) return saved;
    throw error;
  }
}

async function openFile(request) {
  const saved = await caches.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(CACHE);
    await cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate" && PAGES.includes(url.pathname))
    event.respondWith(openPage(event, url.pathname));
  else if (url.pathname.startsWith("/_next/static/")) event.respondWith(openFile(request));
});
