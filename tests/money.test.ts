import { expect, test } from "vitest";
import { formatWon } from "@/lib/money";

test.each([
  [100000, "10만 원"],
  [5000, "5,000원"],
  [1050000, "105만 원"],
  [1234567, "123만 4,567원"],
  [100000000, "1억 원"],
  [120500000, "1억 2,050만 원"],
])("%i은(는) %s으로 읽는다", (amount, text) => {
  expect(formatWon(amount)).toBe(text);
});
