import { randomUUID } from "node:crypto";
import { beforeEach, expect, test } from "vitest";
import * as list from "@/app/api/requests/route";
import * as one from "@/app/api/requests/[id]/route";
import * as action from "@/app/api/requests/[id]/[action]/route";
import { hashToken } from "@/lib/family/token";
import { store } from "@/lib/requests/store";

let mother: string;
let daughter: string;
beforeEach(async () => {
  const familyId = randomUUID();
  mother = randomUUID();
  daughter = randomUUID();
  await store.addMember(hashToken(mother), { familyId, role: "mother" });
  await store.addMember(hashToken(daughter), { familyId, role: "daughter" });
});

function call(token: string | null, method: string, body?: unknown) {
  return new Request("http://localhost/api/requests", {
    method,
    headers: {
      "x-screen": token === daughter ? "daughter" : "mother",
      cookie: token ? `other=1; mother_session=${token}; daughter_session=${token}` : "",
    },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}
const ctx = <T extends object>(params: T) => ({ params: Promise.resolve(params) });
const act = (token: string, id: string, name: string, body?: unknown) =>
  action.POST(call(token, "POST", body), ctx({ id, action: name }));

const filled = {
  originalText: "문자",
  spokenText: "10만 원 보내줘",
  recipient: "김민준",
  bank: "가상은행",
  account: "000-00-000000",
  amount: 100000,
};
async function create() {
  const response = await list.POST(call(mother, "POST", filled));
  expect(response.status).toBe(201);
  return (await response.json()).id as string;
}

test("부탁부터 승인까지 서버 주소로 끝낼 수 있다", async () => {
  const id = await create();
  expect((await act(mother, id, "ask")).status).toBe(200);
  const edited = await one.PATCH(call(daughter, "PATCH", { daughterNote: "통화했어요" }), ctx({ id }));
  expect(edited.status).toBe(200);
  const prepared = await (await act(daughter, id, "prepare")).json();
  expect((await act(mother, id, "approve", { version: prepared.version })).status).toBe(200);
  const seen = await one.GET(call(daughter, "GET"), ctx({ id }));
  expect(await seen.json()).toMatchObject({ status: "approved", daughterNote: "통화했어요" });
});

test("딸이 승인 주소를 직접 불러도 403이다", async () => {
  const id = await create();
  await act(mother, id, "ask");
  await act(daughter, id, "prepare");
  const response = await act(daughter, id, "approve", { version: 1 });
  expect(response.status).toBe(403);
  expect(await response.json()).toEqual({ error: "forbidden" });
});

test.each([null, "made-up-token"])("신분을 확인할 수 없으면 401이다 (%s)", async (token) => {
  expect((await list.POST(call(token, "POST", filled))).status).toBe(401);
});

test("다른 가족의 부탁은 404다", async () => {
  const id = await create();
  const stranger = randomUUID();
  await store.addMember(hashToken(stranger), { familyId: randomUUID(), role: "mother" });
  expect((await one.GET(call(stranger, "GET"), ctx({ id }))).status).toBe(404);
});

test("깨진 내용은 400이다", async () => {
  expect((await list.POST(call(mother, "POST", "{깨짐"))).status).toBe(400);
});

test.each(["send", "constructor"])("없는 동작 %s은(는) 404다", async (name) => {
  const id = await create();
  expect((await act(mother, id, name)).status).toBe(404);
});
