import type { SupabaseClient } from "@supabase/supabase-js";
import type { Family } from "@/lib/family/types";
import { serverClient, type SupabaseConfig } from "@/lib/supabase";
import type { Store } from "./store";
import type { Actor, TransferRequest } from "./types";

const isUuid = (id: string) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id);
const DUPLICATE = "23505";

const requestColumns =
  "id, familyId:family_id, version, originalText:original_text, spokenText:spoken_text, recipient, bank, account, amount, concerns, daughterNote:daughter_note, asked, status";
const familyColumns = "id, code, codeExpiresAt:code_expires_at, paired, practice";

const requestRow = (r: TransferRequest) => ({
  id: r.id,
  family_id: r.familyId,
  version: r.version,
  original_text: r.originalText,
  spoken_text: r.spokenText,
  recipient: r.recipient,
  bank: r.bank,
  account: r.account,
  amount: r.amount,
  concerns: r.concerns,
  daughter_note: r.daughterNote,
  asked: r.asked,
  status: r.status,
});

type Result<T> = { data: T; error: { message: string; code?: string } | null };

/** 실패를 조용히 넘기지 않고 서버 기록에 남도록 던진다. */
function dataOf<T>({ data, error }: Result<T>): T {
  if (error) throw new Error(`Supabase: ${error.message} (${error.code})`);
  return data;
}

export class SupabaseStore implements Store {
  private db: SupabaseClient;
  constructor(config: SupabaseConfig) {
    this.db = serverClient(config);
  }

  async insert(request: TransferRequest) {
    dataOf(await this.db.from("requests").insert(requestRow(request)));
  }

  async find(familyId: string, id: string) {
    if (!isUuid(id)) return null;
    return dataOf(
      await this.db
        .from("requests")
        .select(requestColumns)
        .eq("id", id)
        .eq("family_id", familyId)
        .maybeSingle<TransferRequest>(),
    );
  }

  async list(familyId: string) {
    const rows = dataOf(
      await this.db
        .from("requests")
        .select(requestColumns)
        .eq("family_id", familyId)
        .order("seq", { ascending: false })
        .limit(50)
        .returns<TransferRequest[]>(),
    );
    return rows ?? [];
  }

  async replace(before: TransferRequest, after: TransferRequest) {
    // 조건과 저장이 UPDATE 한 번에 일어나므로 동시에 눌러도 하나만 성공한다.
    const rows = dataOf(
      await this.db
        .from("requests")
        .update(requestRow(after))
        .eq("id", before.id)
        .eq("family_id", before.familyId)
        .eq("status", before.status)
        .eq("version", before.version)
        .select("id"),
    );
    return rows?.length === 1;
  }

  async deleteRequests(familyId: string) {
    dataOf(await this.db.from("requests").delete().eq("family_id", familyId));
  }

  async createFamily({ id, code, codeExpiresAt, paired, practice }: Family) {
    const result = await this.db
      .from("families")
      .insert({ id, code, code_expires_at: codeExpiresAt, paired, practice });
    if (result.error?.code === DUPLICATE) return false;
    dataOf(result);
    return true;
  }

  async findFamily(id: string) {
    return dataOf(
      await this.db.from("families").select(familyColumns).eq("id", id).maybeSingle<Family>(),
    );
  }

  async setCode(id: string, code: string, expiresAt: string) {
    const result = await this.db
      .from("families")
      .update({ code, code_expires_at: expiresAt })
      .eq("id", id)
      .select("id");
    if (result.error?.code === DUPLICATE) return false;
    return dataOf(result)?.length === 1;
  }

  async useCode(code: string) {
    const rows = dataOf(
      await this.db
        .from("families")
        .update({ code: null, code_expires_at: null, paired: true })
        .eq("code", code)
        .gt("code_expires_at", new Date().toISOString())
        .select("id"),
    );
    return (rows?.[0]?.id as string | undefined) ?? null;
  }

  async deleteFamily(id: string) {
    dataOf(await this.db.from("families").delete().eq("id", id));
  }

  async addMember(tokenHash: string, { familyId, role }: Actor) {
    dataOf(
      await this.db.from("members").insert({ token_hash: tokenHash, family_id: familyId, role }),
    );
  }

  async findActor(tokenHash: string) {
    return dataOf(
      await this.db
        .from("members")
        .select("familyId:family_id, role")
        .eq("token_hash", tokenHash)
        .maybeSingle<Actor>(),
    );
  }

  async removeMember(tokenHash: string) {
    dataOf(await this.db.from("members").delete().eq("token_hash", tokenHash));
  }

  async removeDaughters(familyId: string) {
    dataOf(await this.db.from("members").delete().eq("family_id", familyId).eq("role", "daughter"));
  }

  async countAttempt(source: string, since: string) {
    const attempts = () => this.db.from("join_attempts");
    // 먼저 기록하고 세야, 한꺼번에 여러 번 보내도 빠져나가지 못한다.
    dataOf(await attempts().insert({ source }));
    const dayAgo = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    dataOf(await attempts().delete().lt("attempted_at", dayAgo));
    const { count, error } = await attempts()
      .select("*", { count: "exact", head: true })
      .eq("source", source)
      .gte("attempted_at", since);
    if (error || count === null) throw new Error(`Supabase: 시도 횟수를 세지 못했습니다. ${error?.message}`);
    return count;
  }
}
