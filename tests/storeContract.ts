import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, expect, test } from "vitest";
import type { Store } from "@/lib/requests/store";
import type { TransferRequest } from "@/lib/requests/types";

/** 어떤 저장소든 지켜야 하는 약속. 메모리와 Supabase에 똑같이 돌린다. */
export function storeContract(makeStore: () => Store) {
  let store: Store;
  const families: string[] = [];
  beforeAll(() => {
    store = makeStore();
  });
  afterAll(async () => {
    for (const id of families) await store.deleteFamily(id);
  });

  const code = () => String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
  const inMinutes = (n: number) => new Date(Date.now() + n * 60_000).toISOString();
  async function family(over: object = {}) {
    const made = { id: randomUUID(), code: null, codeExpiresAt: null, paired: false, practice: false, ...over };
    expect(await store.createFamily(made)).toBe(true);
    families.push(made.id);
    return made;
  }
  const request = (familyId: string, over: Partial<TransferRequest> = {}): TransferRequest => ({
    id: randomUUID(),
    familyId,
    version: 1,
    originalText: "문자\n둘째 줄",
    spokenText: "10만 원 보내줘",
    recipient: "김민준",
    bank: "가상은행",
    account: "000-00-000000",
    amount: 100000,
    concerns: ["저장되지 않은 번호"],
    daughterNote: null,
    asked: null,
    status: "draft",
    ...over,
  });

  test("저장한 부탁을 그대로 돌려준다", async () => {
    const { id } = await family();
    const full = request(id, { asked: { recipient: null, bank: null, account: null, amount: 5 }, daughterNote: "메모" });
    const blank = request(id, { recipient: null, bank: null, account: null, amount: null });
    await store.insert(full);
    await store.insert(blank);
    expect(await store.find(id, full.id)).toEqual(full);
    expect(await store.find(id, blank.id)).toEqual(blank);
    expect(await store.list(id)).toEqual([blank, full]);
  });

  test("가족의 부탁만 모두 지운다", async () => {
    const [mine, other] = [await family(), await family()];
    const kept = request(other.id);
    for (const r of [request(mine.id), request(mine.id), kept]) await store.insert(r);
    await store.deleteRequests(mine.id);
    expect(await store.list(mine.id)).toEqual([]);
    expect(await store.list(other.id)).toEqual([kept]);
    expect(await store.findFamily(mine.id)).not.toBeNull();
  });

  test("다른 가족의 부탁과 이상한 번호는 없는 것으로 나온다", async () => {
    const [mine, other] = [await family(), await family()];
    const saved = request(mine.id);
    await store.insert(saved);
    expect(await store.find(other.id, saved.id)).toBeNull();
    expect(await store.list(other.id)).toEqual([]);
    expect(await store.find(mine.id, "not-a-uuid")).toBeNull();
  });

  test("동시에 바꾸면 하나만 성공한다", async () => {
    const { id } = await family();
    const before = request(id, { status: "prepared" });
    await store.insert(before);
    const results = await Promise.all([
      store.replace(before, { ...before, status: "approved" }),
      store.replace(before, { ...before, account: "111", version: 2 }),
      store.replace(before, { ...before, status: "approved" }),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
  });

  test("표식으로 사람을 찾고, 지우면 못 찾는다", async () => {
    const { id } = await family();
    const [m, d] = [randomUUID(), randomUUID()];
    await store.addMember(m, { familyId: id, role: "mother" });
    await store.addMember(d, { familyId: id, role: "daughter" });
    expect(await store.findActor(m)).toEqual({ familyId: id, role: "mother" });
    await store.removeDaughters(id);
    expect(await store.findActor(d)).toBeNull();
    await store.removeMember(m);
    expect(await store.findActor(m)).toBeNull();
  });

  test("가족 번호는 동시에 써도 한 번만 통한다", async () => {
    const made = await family({ code: code(), codeExpiresAt: inMinutes(10) });
    const joined = await Promise.all([store.useCode(made.code!), store.useCode(made.code!)]);
    expect(joined.filter(Boolean)).toEqual([made.id]);
    expect(await store.findFamily(made.id)).toMatchObject({ code: null, codeExpiresAt: null, paired: true });
  });

  test("시간이 지난 번호는 통하지 않는다", async () => {
    const made = await family({ code: code(), codeExpiresAt: inMinutes(-1) });
    expect(await store.useCode(made.code!)).toBeNull();
  });

  test("시도 횟수를 주소별로, 정한 시각 이후 것만 센다", async () => {
    const [a, b] = [randomUUID(), randomUUID()];
    const ago = inMinutes(-10);
    expect(await store.countAttempt(a, ago)).toBe(1);
    expect(await store.countAttempt(a, ago)).toBe(2);
    expect(await store.countAttempt(b, ago)).toBe(1);
    expect(await store.countAttempt(a, inMinutes(1))).toBe(0);
  });

  test("이미 쓰는 번호로는 만들거나 바꿀 수 없다", async () => {
    const first = await family({ code: code(), codeExpiresAt: inMinutes(10) });
    expect(await store.createFamily({ ...first, id: randomUUID() })).toBe(false);
    const second = await family();
    expect(await store.setCode(second.id, first.code!, inMinutes(10))).toBe(false);
    const fresh = code();
    expect(await store.setCode(second.id, fresh, inMinutes(10))).toBe(true);
    expect((await store.findFamily(second.id))?.code).toBe(fresh);
  });
}
