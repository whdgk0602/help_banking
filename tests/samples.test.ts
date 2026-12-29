import { describe, expect, test } from "vitest";
import { findConcerns } from "@/lib/extract/concerns";
import { readByRules } from "@/lib/extract/rules";
import { samples, textOf } from "@/lib/sample";

const read = (kind: string, spoken: string) => {
  const text = textOf(samples.find((sample) => sample.kind === kind)!);
  const fields = readByRules(text, spoken);
  return { text, fields, concerns: findConcerns(text, fields).join("\n") };
};

describe("시연용 예시 문자", () => {
  test("정상, 정보 누락, 의심 순서로 세 개", () =>
    expect(samples.map(({ kind }) => kind)).toEqual(["정상", "정보 누락", "의심"]));

  test("정상: 빈칸이 없다", () =>
    expect(read("정상", "10만 원 보내줘").fields).toEqual({
      recipient: "김민준",
      bank: "가상은행",
      account: "000-00-000000",
      amount: 100000,
    }));

  test("정보 누락: 계좌만 빈칸이다", () =>
    expect(read("정보 누락", "10만 원 보내줘").fields).toEqual({
      recipient: "김민준",
      bank: "가상은행",
      account: null,
      amount: 100000,
    }));

  test("의심: 확인할 점을 모두 짚는다", () => {
    const { fields, concerns } = read("의심", "보내줘");
    expect(fields).toMatchObject({ recipient: "박철수", amount: 1500000 });
    for (const word of ["저장되지 않은 번호", "링크", "재촉", "전화가 안", "이름이 달라요", "큰돈"])
      expect(concerns).toContain(word);
  });

  test("진짜 주소로 이어지는 링크를 쓰지 않는다", () => {
    for (const sample of samples)
      for (const [link] of textOf(sample).matchAll(/https?:\/\/\S+/g))
        expect(link).toMatch(/^https:\/\/example\.com\//);
  });
});
