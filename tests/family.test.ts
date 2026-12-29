import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import * as family from "@/app/api/family/route";
import * as join from "@/app/api/family/join/route";
import * as practice from "@/app/api/practice/route";
import * as list from "@/app/api/requests/route";
import * as one from "@/app/api/requests/[id]/route";
import * as action from "@/app/api/requests/[id]/[action]/route";
import { sampleText } from "@/lib/sample";
import { Phone } from "./helpers";

const draft = {
  originalText: "문자",
  spokenText: "10만 원 보내줘",
  recipient: "김민준",
  bank: "가상은행",
  account: "000-00-000000",
  amount: 100000,
};

let mother: Phone;
let daughter: Phone;
beforeEach(() => {
  mother = new Phone("mother");
  daughter = new Phone("daughter");
});
afterEach(() => {
  vi.useRealTimers();
});
const start = async (phone = mother) => (await phone.send(family.POST, "POST")).body.code as string;
const info = (phone: Phone) => phone.send(family.GET);
const enter = (phone: Phone, code: unknown) => phone.send(join.POST, "POST", { code });
const act = (phone: Phone, id: string, name: string, body?: unknown) =>
  phone.send((r) => action.POST(r, { params: Promise.resolve({ id, action: name }) }), "POST", body);

describe("두 폰 연결", () => {
  test("어머니 폰의 6자리 번호를 딸이 넣으면 연결된다", async () => {
    const code = await start();
    expect(code).toMatch(/^\d{6}$/);
    expect((await info(mother)).body).toMatchObject({ role: "mother", code, paired: false });
    expect((await enter(daughter, code)).status).toBe(200);
    expect((await info(mother)).body).toMatchObject({ code: null, paired: true });
    expect((await info(daughter)).body).toMatchObject({ role: "daughter", paired: true });
  });

  test("띄어쓰기를 넣어도 통한다", async () => {
    const code = await start();
    expect((await enter(daughter, `${code.slice(0, 3)} ${code.slice(3)}`)).status).toBe(200);
  });

  test("어머니의 부탁이 딸에게 보이고, 딸의 준비가 어머니에게 보인다", async () => {
    await enter(daughter, await start());
    const { id } = (await mother.send(list.POST, "POST", draft)).body;
    expect((await daughter.send(list.GET)).body).toEqual([]);
    await act(mother, id, "ask");
    expect((await daughter.send(list.GET)).body).toHaveLength(1);
    await act(daughter, id, "prepare");
    expect((await mother.send(list.GET)).body[0].status).toBe("prepared");
  });

  test("한 번 쓴 번호는 다시 쓸 수 없다", async () => {
    const code = await start();
    await enter(daughter, code);
    expect((await enter(new Phone("daughter"), code)).status).toBe(404);
  });

  test("10분이 지나면 번호가 통하지 않고 어머니에게도 안 보인다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const code = await start();
    vi.setSystemTime(Date.now() + 10 * 60_000 + 1);
    expect((await info(mother)).body.code).toBeNull();
    expect((await enter(daughter, code)).status).toBe(404);
  });

  test("번호를 새로 받으면 전 번호는 통하지 않는다", async () => {
    const old = await start();
    const fresh = await start();
    expect(fresh).not.toBe(old);
    expect((await enter(daughter, old)).status).toBe(404);
    expect((await enter(daughter, fresh)).status).toBe(200);
  });

  test("딸 폰을 새로 연결하면 전 딸 폰은 끊긴다", async () => {
    await enter(daughter, await start());
    const newPhone = new Phone("daughter");
    await enter(newPhone, await start());
    expect((await info(daughter)).status).toBe(401);
    expect((await info(newPhone)).status).toBe(200);
  });

  test.each([undefined, "", "12345", "abcdef", 123456])("이상한 번호 %s은(는) 400이다", async (code) => {
    expect((await enter(daughter, code)).status).toBe(400);
  });

  test("딸에게는 가족 번호를 보여주지 않는다", async () => {
    await enter(daughter, await start());
    await start();
    expect((await info(daughter)).body.code).toBeNull();
  });

  test("딸은 가족 번호를 새로 만들 수 없다", async () => {
    await enter(daughter, await start());
    const daughterAsMother = new Phone("mother");
    daughterAsMother.cookies.set("mother_session", daughter.cookies.get("daughter_session")!);
    expect((await info(daughterAsMother)).status).toBe(401);
  });

  test("연결을 끊으면 더는 볼 수 없다", async () => {
    await enter(daughter, await start());
    const stolen = new Phone("daughter");
    stolen.cookies = new Map(daughter.cookies);
    expect((await daughter.send(family.DELETE, "DELETE")).status).toBe(200);
    expect((await info(stolen)).status).toBe(401);
  });

  test("한 브라우저에 두 화면을 띄워도 섞이지 않는다", async () => {
    const code = await start();
    daughter.cookies = mother.cookies;
    await enter(daughter, code);
    expect((await info(mother)).body.role).toBe("mother");
    expect((await info(daughter)).body.role).toBe("daughter");
  });
});

describe("번호를 마구 넣어 보는 것 막기", () => {
  const wrong = (code: string) => (code === "000000" ? "111111" : "000000");

  test("10분에 10번까지만 넣어볼 수 있고, 그 뒤에는 맞는 번호도 막는다", async () => {
    const code = await start();
    for (let i = 0; i < 10; i++) expect((await enter(daughter, wrong(code))).status).toBe(404);
    expect((await enter(daughter, code)).status).toBe(429);
  });

  test("한꺼번에 넣어도 10번만 통과한다", async () => {
    const code = await start();
    const all = await Promise.all(Array.from({ length: 30 }, () => enter(daughter, wrong(code))));
    expect(all.filter(({ status }) => status === 404)).toHaveLength(10);
  });

  test("쿠키를 지우고 새 폰인 척해도 같은 인터넷 주소면 막는다", async () => {
    const code = await start();
    for (let i = 0; i < 10; i++) await enter(daughter, wrong(code));
    const disguised = new Phone("daughter");
    disguised.ip = daughter.ip;
    expect((await enter(disguised, code)).status).toBe(429);
  });

  test("다른 사람은 영향을 받지 않는다", async () => {
    const code = await start();
    for (let i = 0; i < 12; i++) await enter(daughter, wrong(code));
    expect((await enter(new Phone("daughter"), code)).status).toBe(200);
  });

  test("10분이 지나면 다시 넣을 수 있다", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    for (let i = 0; i < 12; i++) await enter(daughter, "000000");
    vi.setSystemTime(Date.now() + 10 * 60_000 + 1);
    expect((await enter(daughter, await start())).status).toBe(200);
  });
});

describe("혼자 연습", () => {
  test("실제로 연결된 가족에는 연습용 부탁을 만들지 않는다", async () => {
    await enter(daughter, await start());
    expect((await daughter.send(practice.POST, "POST")).status).toBe(403);
    expect((await mother.send(list.GET)).body).toEqual([]);
  });

  test("연습 가족이라고 알려준다", async () => {
    await daughter.send(practice.POST, "POST");
    expect((await info(daughter)).body.practice).toBe(true);
  });
});

describe("문자로 부탁 만들기", () => {
  test("문자와 말만 보내면 서버가 정리한다", async () => {
    await enter(daughter, await start());
    const { body } = await mother.send(list.POST, "POST", { originalText: sampleText, spokenText: "십만 원 보내줘" });
    expect(body).toMatchObject({ recipient: "김민준", account: "000-00-000000", amount: 100000, status: "draft" });
  });

  test("진짜 은행 계좌가 든 문자는 저장하지 않는다", async () => {
    await start();
    const response = await mother.send(list.POST, "POST", {
      originalText: "국민은행 123456-01-123456 김민준",
      spokenText: "",
    });
    expect(response).toMatchObject({ status: 400, body: { error: "real_bank" } });
    expect((await mother.send(list.GET)).body).toEqual([]);
  });

  test("금액을 고치면 확인할 점도 다시 판단한다", async () => {
    await start();
    const { id } = (await mother.send(list.POST, "POST", { originalText: sampleText, spokenText: "10만 원" })).body;
    const edited = await mother.send(
      (r) => one.PATCH(r, { params: Promise.resolve({ id }) }),
      "PATCH",
      { amount: 5000000 },
    );
    expect(edited.body.concerns.join()).toContain("큰돈");
  });
});

describe("시연 초기화", () => {
  const make = (phone: Phone) =>
    phone.send(list.POST, "POST", { originalText: sampleText, spokenText: "10만 원" });

  test("어머니가 지우면 두 폰의 목록이 비고, 연결은 남는다", async () => {
    await enter(daughter, await start());
    const { id } = (await make(mother)).body;
    await mother.send(
      (r) => action.POST(r, { params: Promise.resolve({ id, action: "ask" }) }),
      "POST",
    );
    expect((await daughter.send(list.GET)).body).toHaveLength(1);
    expect((await mother.send(list.DELETE, "DELETE")).status).toBe(200);
    expect((await mother.send(list.GET)).body).toEqual([]);
    expect(await daughter.send(list.GET)).toMatchObject({ status: 200, body: [] });
  });

  test("딸은 지울 수 없다", async () => {
    await enter(daughter, await start());
    await make(mother);
    expect((await daughter.send(list.DELETE, "DELETE")).status).toBe(403);
    expect((await mother.send(list.GET)).body).toHaveLength(1);
  });
});
