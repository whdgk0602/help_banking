import { z } from "zod";
import { RequestError } from "./errors";

const blankToNull = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? null : value;

const fields = {
  recipient: z.preprocess(blankToNull, z.string().trim().max(30).nullable()),
  // 연습용이므로 진짜 은행 이름은 받지 않는다.
  bank: z.preprocess(blankToNull, z.literal("가상은행").nullable()),
  account: z.preprocess(blankToNull, z.string().trim().regex(/^[0-9-]{1,30}$/).nullable()),
  amount: z.number().int().positive().nullable(),
};

// strictObject: status, version처럼 화면이 정하면 안 되는 값이 섞여 오면 거부한다.
export const createInput = z.strictObject({
  originalText: z.string().max(2000),
  spokenText: z.string().max(500),
  recipient: fields.recipient.default(null),
  bank: fields.bank.default(null),
  account: fields.account.default(null),
  amount: fields.amount.default(null),
});

export const editInput = z
  .strictObject({
    ...fields,
    daughterNote: z.preprocess(blankToNull, z.string().trim().max(200).nullable()),
  })
  .partial();

export const approveInput = z.object({ version: z.number().int() });

export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (!result.success) throw new RequestError("invalid_input");
  return result.data;
}
