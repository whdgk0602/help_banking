import { formatWon } from "@/lib/money";
import type { TransferFields, TransferRequest } from "./types";

export type Change = { label: string; before: string; after: string };

const labels: Record<keyof TransferFields, string> = {
  recipient: "받는 사람",
  bank: "은행",
  account: "계좌",
  amount: "보낼 돈",
};

const show = (value: string | number | null) =>
  value === null ? "빈칸" : typeof value === "number" ? formatWon(value) : value;

/** 어머니가 부탁한 내용과 지금 내용이 다른 곳 */
export function changesByDaughter({ asked, ...now }: TransferRequest): Change[] {
  if (!asked) return [];
  return (Object.keys(labels) as (keyof TransferFields)[])
    .filter((key) => asked[key] !== now[key])
    .map((key) => ({ label: labels[key], before: show(asked[key]), after: show(now[key]) }));
}
