import { beforeEach, describe, expect, test } from "vitest";
import { RequestService } from "@/lib/requests/service";
import { MemoryStore } from "@/lib/requests/store";
import type { Action, Actor, Role, Status } from "@/lib/requests/types";

const mother: Actor = { familyId: "family-1", role: "mother" };
const daughter: Actor = { familyId: "family-1", role: "daughter" };
const actors = { mother, daughter };

const filled = {
  originalText: "이모, 저 민준이에요. 다음 달에 결혼합니다.",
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

const rejectsWith = (promise: Promise<unknown>, code: string) =>
  expect(promise).rejects.toMatchObject({ code });

/** 정상적인 길을 따라 원하는 상태의 부탁을 만든다. */
async function requestIn(status: Status, input: object = filled) {
  const { id } = await service.create(mother, input);
  if (status === "draft") return id;
  await service.act(mother, id, "ask");
  if (status === "requested") return id;
  if (status === "declined") {
    await service.act(daughter, id, "decline");
    return id;
  }
  const { version } = await service.act(daughter, id, "prepare");
  if (status === "approved") await service.act(mother, id, "approve", { version });
  if (status === "rejected") await service.act(mother, id, "reject");
  if (status === "cancelled") await service.act(mother, id, "cancel");
  return id;
}

describe("부탁 만들기", () => {
  test("어머니가 만든 부탁은 draft로 저장된다", async () => {
    const created = await service.create(mother, filled);
    expect(created).toMatchObject({ ...filled, familyId: "family-1", status: "draft", version: 1 });
    expect(await service.get(mother, created.id)).toEqual(created);
  });

  test("딸은 새 송금을 만들 수 없다", () =>
    rejectsWith(service.create(daughter, filled), "forbidden"));

  test("찾지 못한 값과 빈 글자는 빈칸(null)으로 둔다", async () => {
    const created = await service.create(mother, { originalText: "문자", spokenText: "", account: "  " });
    expect(created).toMatchObject({ recipient: null, bank: null, account: null, amount: null });
  });

  test.each([
    ["가상은행이 아닌 은행", { bank: "진짜은행" }],
    ["0원", { amount: 0 }],
    ["음수 금액", { amount: -100000 }],
    ["소수 금액", { amount: 100.5 }],
    ["글자로 된 금액", { amount: "100000" }],
    ["숫자가 아닌 계좌", { account: "계좌번호" }],
    ["화면이 정한 상태", { status: "approved" }],
    ["화면이 정한 가족", { familyId: "family-2" }],
  ])("%s은(는) 거부한다", (_name, wrong) =>
    rejectsWith(service.create(mother, { ...filled, ...wrong }), "invalid_input"));
});

describe("상태 전이", () => {
  const allowed: [Status, Role, Action, Status][] = [
    ["draft", "mother", "ask", "requested"],
    ["requested", "daughter", "prepare", "prepared"],
    ["requested", "daughter", "decline", "declined"],
    ["prepared", "mother", "approve", "approved"],
    ["prepared", "mother", "reject", "rejected"],
    ["requested", "mother", "cancel", "cancelled"],
    ["prepared", "mother", "cancel", "cancelled"],
  ];

  test.each(allowed)("%s에서 %s의 %s → %s", async (from, role, action, to) => {
    const id = await requestIn(from);
    const { version } = await service.get(mother, id);
    await service.act(actors[role], id, action, { version });
    expect((await service.get(mother, id)).status).toBe(to);
  });

  const statuses: Status[] = ["draft", "requested", "prepared", "declined", "approved", "rejected", "cancelled"];
  const actions: Action[] = ["ask", "prepare", "decline", "approve", "reject", "cancel"];
  const forbidden = statuses.flatMap((from) =>
    (["mother", "daughter"] as const).flatMap((role) =>
      actions
        .filter((action) => !allowed.some(([f, r, a]) => f === from && r === role && a === action))
        .map((action) => [from, role, action] as const),
    ),
  );

  test.each(forbidden)("%s에서 %s의 %s은(는) 거부되고 그대로다", async (from, role, action) => {
    const id = await requestIn(from);
    const before = await service.get(mother, id);
    await expect(service.act(actors[role], id, action, { version: before.version })).rejects.toMatchObject({
      code: expect.stringMatching(/^(forbidden|not_found|invalid_transition)$/),
    });
    expect(await service.get(mother, id)).toEqual(before);
  });

  test("딸의 권한으로 승인을 시도하면 거부된다", async () => {
    const id = await requestIn("prepared");
    await rejectsWith(service.act(daughter, id, "approve", { version: 1 }), "forbidden");
  });

  test.each(["recipient", "bank", "account", "amount"])("%s이(가) 빈칸이면 준비 완료가 되지 않는다", async (field) => {
    const id = await requestIn("requested", { ...filled, [field]: null });
    await rejectsWith(service.act(daughter, id, "prepare"), "missing_fields");
    expect((await service.get(mother, id)).status).toBe("requested");
  });
});

describe("고치기", () => {
  test("딸이 빈칸을 채우면 준비 완료할 수 있다", async () => {
    const id = await requestIn("requested", { ...filled, account: null });
    await service.edit(daughter, id, { account: "000-00-000000" });
    expect((await service.act(daughter, id, "prepare")).status).toBe("prepared");
  });

  test("준비 완료 뒤에는 빈칸으로 바꿀 수 없다", async () => {
    const id = await requestIn("prepared");
    await rejectsWith(service.edit(daughter, id, { account: "" }), "missing_fields");
  });

  test("어머니는 부탁하기 전에만 고칠 수 있다", async () => {
    const draft = await requestIn("draft");
    expect((await service.edit(mother, draft, { amount: 50000 })).amount).toBe(50000);
    const asked = await requestIn("requested");
    await rejectsWith(service.edit(mother, asked, { amount: 50000 }), "forbidden");
  });

  test("어머니는 딸의 메모를 쓸 수 없다", async () => {
    const id = await requestIn("draft");
    await rejectsWith(service.edit(mother, id, { daughterNote: "확인했어요" }), "forbidden");
  });

  test.each(["declined", "approved", "rejected", "cancelled"] as const)("%s 뒤에는 고칠 수 없다", async (status) => {
    const id = await requestIn(status);
    await rejectsWith(service.edit(daughter, id, { amount: 1 }), "invalid_transition");
  });

  test("상태나 버전은 고치기로 바꿀 수 없다", async () => {
    const id = await requestIn("requested");
    await rejectsWith(service.edit(daughter, id, { status: "approved" }), "invalid_input");
    await rejectsWith(service.edit(daughter, id, { version: 9 }), "invalid_input");
  });
});

describe("승인은 어머니가 본 내용에만 유효하다", () => {
  test.each([
    ["받는 사람", { recipient: "김철수" }],
    ["계좌", { account: "111-11-111111" }],
    ["금액", { amount: 900000 }],
    ["딸의 메모", { daughterNote: "다른 번호로 확인했어요" }],
  ])("%s이(가) 바뀌면 전에 본 내용으로는 승인되지 않는다", async (_name, change) => {
    const id = await requestIn("prepared");
    const seen = await service.get(mother, id);
    const changed = await service.edit(daughter, id, change);
    await rejectsWith(service.act(mother, id, "approve", { version: seen.version }), "stale_version");
    expect((await service.act(mother, id, "approve", { version: changed.version })).status).toBe("approved");
  });

  test("같은 값으로 저장하면 버전이 바뀌지 않는다", async () => {
    const id = await requestIn("prepared");
    const seen = await service.get(mother, id);
    expect((await service.edit(daughter, id, { amount: filled.amount })).version).toBe(seen.version);
  });

  test("본 버전을 보내지 않으면 승인되지 않는다", async () => {
    const id = await requestIn("prepared");
    await rejectsWith(service.act(mother, id, "approve"), "invalid_input");
  });
});

describe("동시에 눌렀을 때", () => {
  test("승인을 두 번 눌러도 한 번만 처리된다", async () => {
    const id = await requestIn("prepared");
    const { version } = await service.get(mother, id);
    const approve = () => service.act(mother, id, "approve", { version });
    const results = await Promise.allSettled([approve(), approve()]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await rejectsWith(approve(), "invalid_transition");
  });

  test("승인과 계좌 변경이 겹쳐도 어머니가 못 본 계좌는 승인되지 않는다", async () => {
    const id = await requestIn("prepared");
    const { version } = await service.get(mother, id);
    await Promise.allSettled([
      service.edit(daughter, id, { account: "111-11-111111" }),
      service.act(mother, id, "approve", { version }),
    ]);
    const after = await service.get(mother, id);
    expect([after.status, after.account]).not.toEqual(["approved", "111-11-111111"]);
  });
});

describe("볼 수 있는 범위", () => {
  test.each(["mother", "daughter"] as const)("다른 가족의 %s은(는) 부탁을 보거나 바꿀 수 없다", async (role) => {
    const id = await requestIn("prepared");
    const outsider: Actor = { familyId: "family-2", role };
    await rejectsWith(service.get(outsider, id), "not_found");
    await rejectsWith(service.edit(outsider, id, { amount: 1 }), "not_found");
    await rejectsWith(service.act(outsider, id, "cancel"), "not_found");
  });

  test("딸은 어머니가 아직 부탁하지 않은 내용을 볼 수 없다", async () => {
    const id = await requestIn("draft");
    await rejectsWith(service.get(daughter, id), "not_found");
  });
});
