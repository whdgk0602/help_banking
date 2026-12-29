import { beforeEach, describe, expect, test } from "vitest";
import * as list from "@/app/api/requests/route";
import * as practice from "@/app/api/practice/route";
import { changesByDaughter } from "@/lib/requests/changes";
import { RequestService } from "@/lib/requests/service";
import { MemoryStore } from "@/lib/requests/store";
import type { Actor } from "@/lib/requests/types";
import { Phone } from "./helpers";

const mother: Actor = { familyId: "family-1", role: "mother" };
const daughter: Actor = { familyId: "family-1", role: "daughter" };
const filled = {
  originalText: "문자",
  spokenText: "10만 원 보내줘",
  recipient: "김민준",
  bank: "가상은행",
  account: "000-00-000000",
  amount: 100000,
};

let service: RequestService;
beforeEach(() => {
  service = new RequestService(new MemoryStore());
});
async function asked(input: object = filled) {
  const { id } = await service.create(mother, input);
  await service.act(mother, id, "ask");
  return id;
}

describe("딸이 고친 곳", () => {
  test("고치지 않았으면 비어 있다", async () => {
    expect(changesByDaughter(await service.get(daughter, await asked()))).toEqual([]);
  });

  test("바꾼 계좌와 금액을 고치기 전과 함께 보여준다", async () => {
    const id = await asked();
    await service.edit(daughter, id, { account: "000-00-111111" });
    const edited = await service.edit(daughter, id, { amount: 50000 });
    expect(changesByDaughter(edited)).toEqual([
      { label: "계좌", before: "000-00-000000", after: "000-00-111111" },
      { label: "보낼 돈", before: "10만 원", after: "5만 원" },
    ]);
  });

  test("채운 빈칸도 고친 곳이다", async () => {
    const id = await asked({ ...filled, recipient: null });
    const edited = await service.edit(daughter, id, { recipient: "김민준" });
    expect(changesByDaughter(edited)).toEqual([{ label: "받는 사람", before: "빈칸", after: "김민준" }]);
  });

  test("원래대로 되돌리면 사라진다", async () => {
    const id = await asked();
    await service.edit(daughter, id, { amount: 50000 });
    expect(changesByDaughter(await service.edit(daughter, id, { amount: 100000 }))).toEqual([]);
  });

  test("준비 완료 뒤에 고친 것도 남는다", async () => {
    const id = await asked();
    await service.act(daughter, id, "prepare");
    await service.edit(daughter, id, { account: "000-00-111111" });
    expect(changesByDaughter(await service.get(mother, id))).toHaveLength(1);
  });

  test("어머니가 부탁 전에 고친 것은 들어가지 않는다", async () => {
    const { id } = await service.create(mother, filled);
    await service.edit(mother, id, { amount: 70000 });
    expect(changesByDaughter(await service.act(mother, id, "ask"))).toEqual([]);
  });

  test("고치기 전 값은 딸이 바꿀 수 없다", async () => {
    const id = await asked();
    await expect(service.edit(daughter, id, { asked: null })).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("받은 부탁 목록", () => {
  test("새것부터 보이고, 아직 부탁하지 않은 것은 딸에게 안 보인다", async () => {
    const first = await asked();
    const second = await asked();
    const draft = (await service.create(mother, filled)).id;
    expect((await service.list(daughter)).map((r) => r.id)).toEqual([second, first]);
    expect((await service.list(mother)).map((r) => r.id)).toEqual([draft, second, first]);
  });

  test("다른 가족의 부탁은 안 보인다", async () => {
    await asked();
    expect(await service.list({ familyId: "family-2", role: "daughter" })).toEqual([]);
  });
});

describe("연습 시작", () => {
  const begin = async (phone = new Phone("daughter")) => {
    const response = await phone.send(practice.POST, "POST");
    return { phone, response };
  };

  test("딸로 들어가고 확인할 부탁이 하나 와 있다", async () => {
    const { phone, response } = await begin();
    expect(response.status).toBe(201);
    expect(response.headers.get("set-cookie")).toMatch(/^daughter_session=.*HttpOnly/);
    const requests = (await phone.send(list.GET)).body;
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ status: "requested", bank: "가상은행", amount: 100000 });
    expect(requests[0].concerns).toHaveLength(1);
  });

  test("다시 누르면 같은 가족에 부탁이 하나 더 온다", async () => {
    const { phone } = await begin();
    await begin(phone);
    expect((await phone.send(list.GET)).body).toHaveLength(2);
  });

  test("따로 시작한 두 사람의 부탁은 섞이지 않는다", async () => {
    const [a, b] = [(await begin()).phone, (await begin()).phone];
    expect((await a.send(list.GET)).body[0].id).not.toBe((await b.send(list.GET)).body[0].id);
  });

  test("신분이 없으면 목록은 401이다", async () => {
    expect((await new Phone("daughter").send(list.GET)).status).toBe(401);
  });
});
