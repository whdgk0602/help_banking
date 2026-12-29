import { expect, test } from "vitest";
import * as family from "@/app/api/family/route";
import * as list from "@/app/api/requests/route";
import { newer } from "@/lib/requests/merge";
import type { TransferRequest } from "@/lib/requests/types";
import { sampleText } from "@/lib/sample";
import { Phone } from "./helpers";

const at = (version: number, status: string) => ({ id: "a", version, status }) as TransferRequest;

// 늦게 도착한 옛 응답이 화면을 되돌리지 않아야 한다.
test.each([
  [at(1, "prepared"), at(1, "requested")],
  [at(2, "requested"), at(1, "requested")],
  [at(1, "approved"), at(1, "prepared")],
])("더 나중 것을 남긴다 %#", (late, early) => {
  expect(newer(early, late)).toBe(late);
  expect(newer(late, early)).toBe(late);
});

test("예시 문자의 확인이 필요한 점은 서버가 붙인다", async () => {
  const mother = new Phone("mother");
  await mother.send(family.POST, "POST");
  const create = async (originalText: string) =>
    (await mother.send(list.POST, "POST", { originalText, spokenText: "" })).body.concerns;
  expect(await create(sampleText)).toEqual(["저장되지 않은 번호에서 온 문자예요."]);
  expect(await create("다른 문자")).toEqual(["누가 보낸 문자인지 아직 확인하지 않았어요."]);
});
