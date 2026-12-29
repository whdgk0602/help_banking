import { randomBytes, randomInt, randomUUID } from "node:crypto";
import { z } from "zod";
import { RequestError } from "@/lib/requests/errors";
import { parse } from "@/lib/requests/input";
import type { Store } from "@/lib/requests/store";
import type { Actor } from "@/lib/requests/types";
import { hashToken } from "./token";

const CODE_LIFE_MS = 10 * 60_000;
/** 번호가 살아 있는 10분 동안 한 곳에서 넣어볼 수 있는 횟수 */
const MAX_ATTEMPTS = 10;

const joinInput = z.object({
  code: z
    .string()
    .transform((code) => code.replace(/\s/g, ""))
    .pipe(z.string().regex(/^\d{6}$/)),
});

export class FamilyService {
  constructor(private store: Store) {}

  /** 어머니 폰에서 시작한다. 이미 가족이 있으면 번호만 새로 받는다. */
  async start(known: Actor | null): Promise<{ code: string; token: string | null }> {
    if (known) {
      const code = await this.issueCode((code, expires) => this.store.setCode(known.familyId, code, expires));
      return { code, token: null };
    }
    const id = randomUUID();
    const code = await this.issueCode((code, codeExpiresAt) =>
      this.store.createFamily({ id, code, codeExpiresAt, paired: false, practice: false }),
    );
    return { code, token: await this.issueToken({ familyId: id, role: "mother" }) };
  }

  /** 딸이 번호를 넣는다. 딸 폰은 하나만 연결되므로 전에 연결한 폰은 끊는다. */
  async join(input: unknown, ip: string): Promise<{ familyId: string; token: string }> {
    const { code } = parse(joinInput, input);
    const since = new Date(Date.now() - CODE_LIFE_MS).toISOString();
    if ((await this.store.countAttempt(hashToken(ip), since)) > MAX_ATTEMPTS)
      throw new RequestError("too_many");
    const familyId = await this.store.useCode(code);
    if (!familyId) throw new RequestError("not_found");
    await this.store.removeDaughters(familyId);
    return { familyId, token: await this.issueToken({ familyId, role: "daughter" }) };
  }

  async startPractice(): Promise<{ actor: Actor; token: string }> {
    const id = randomUUID();
    await this.store.createFamily({ id, code: null, codeExpiresAt: null, paired: true, practice: true });
    const actor: Actor = { familyId: id, role: "daughter" };
    return { actor, token: await this.issueToken(actor) };
  }

  async info(actor: Actor) {
    const family = await this.store.findFamily(actor.familyId);
    if (!family) throw new RequestError("unauthorized");
    const { code, codeExpiresAt, paired, practice } = family;
    const usable = actor.role === "mother" && codeExpiresAt && Date.parse(codeExpiresAt) > Date.now();
    return { role: actor.role, code: usable ? code : null, paired, practice };
  }

  private async issueToken(actor: Actor) {
    const token = randomBytes(32).toString("base64url");
    await this.store.addMember(hashToken(token), actor);
    return token;
  }

  /** 다른 가족이 쓰는 번호와 겹치면 다시 뽑는다. */
  private async issueCode(save: (code: string, expiresAt: string) => Promise<boolean>) {
    for (let i = 0; i < 10; i++) {
      const code = String(randomInt(1_000_000)).padStart(6, "0");
      if (await save(code, new Date(Date.now() + CODE_LIFE_MS).toISOString())) return code;
    }
    throw new Error("가족 번호를 만들지 못했습니다.");
  }
}
