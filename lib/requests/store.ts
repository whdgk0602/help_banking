import type { Family } from "@/lib/family/types";
import { SupabaseStore } from "./supabaseStore";
import { supabaseConfig } from "@/lib/supabase";
import type { Actor, TransferRequest } from "./types";

export interface RequestStore {
  insert(request: TransferRequest): Promise<void>;
  /** 다른 가족의 부탁은 없는 것처럼 null을 돌려준다. */
  find(familyId: string, id: string): Promise<TransferRequest | null>;
  /** 가족의 부탁을 새것부터 돌려준다. */
  list(familyId: string): Promise<TransferRequest[]>;
  /**
   * 저장된 부탁의 상태와 버전이 before와 같을 때만 after로 바꾼다.
   * 그사이 바뀌었으면 false. 비교와 저장은 한 번에 일어나야 한다.
   */
  replace(before: TransferRequest, after: TransferRequest): Promise<boolean>;
  /** 가족의 부탁을 모두 지운다. */
  deleteRequests(familyId: string): Promise<void>;
}

export interface FamilyStore {
  /** 이미 쓰는 번호면 false */
  createFamily(family: Family): Promise<boolean>;
  findFamily(id: string): Promise<Family | null>;
  /** 이미 쓰는 번호면 false */
  setCode(id: string, code: string, expiresAt: string): Promise<boolean>;
  /** 쓸 수 있는 번호면 지우고 가족 id를 돌려준다. 확인과 지우기는 한 번에 일어나야 한다. */
  useCode(code: string): Promise<string | null>;
  deleteFamily(id: string): Promise<void>;
  addMember(tokenHash: string, actor: Actor): Promise<void>;
  findActor(tokenHash: string): Promise<Actor | null>;
  removeMember(tokenHash: string): Promise<void>;
  removeDaughters(familyId: string): Promise<void>;
  /** 이번 시도를 먼저 기록한 뒤, since 이후의 시도 횟수를 돌려준다. */
  countAttempt(source: string, since: string): Promise<number>;
}

export type Store = RequestStore & FamilyStore;

/** 서버가 꺼지면 사라지는 저장소. 테스트와, Supabase 설정이 없을 때 쓴다. */
export class MemoryStore implements Store {
  private families = new Map<string, Family>();
  private members = new Map<string, Actor>();
  private requests = new Map<string, TransferRequest>();
  private attempts = new Map<string, number[]>();

  async insert(request: TransferRequest) {
    this.requests.set(request.id, structuredClone(request));
  }

  async find(familyId: string, id: string) {
    const request = this.requests.get(id);
    return request?.familyId === familyId ? structuredClone(request) : null;
  }

  async list(familyId: string) {
    return [...this.requests.values()]
      .filter((request) => request.familyId === familyId)
      .reverse()
      .map((request) => structuredClone(request));
  }

  async replace(before: TransferRequest, after: TransferRequest) {
    const saved = this.requests.get(before.id);
    if (saved?.status !== before.status || saved.version !== before.version) return false;
    this.requests.set(before.id, structuredClone(after));
    return true;
  }

  async deleteRequests(familyId: string) {
    for (const [key, request] of this.requests)
      if (request.familyId === familyId) this.requests.delete(key);
  }

  private codeTaken(code: string | null) {
    return code !== null && [...this.families.values()].some((family) => family.code === code);
  }

  async createFamily(family: Family) {
    if (this.codeTaken(family.code)) return false;
    this.families.set(family.id, { ...family });
    return true;
  }

  async findFamily(id: string) {
    const family = this.families.get(id);
    return family ? { ...family } : null;
  }

  async setCode(id: string, code: string, codeExpiresAt: string) {
    const family = this.families.get(id);
    if (!family || this.codeTaken(code)) return false;
    this.families.set(id, { ...family, code, codeExpiresAt });
    return true;
  }

  async useCode(code: string) {
    const family = [...this.families.values()].find((f) => f.code === code);
    if (!family?.codeExpiresAt || Date.parse(family.codeExpiresAt) <= Date.now()) return null;
    this.families.set(family.id, { ...family, code: null, codeExpiresAt: null, paired: true });
    return family.id;
  }

  async deleteFamily(id: string) {
    this.families.delete(id);
    for (const [key, actor] of this.members) if (actor.familyId === id) this.members.delete(key);
    await this.deleteRequests(id);
  }

  async addMember(tokenHash: string, actor: Actor) {
    this.members.set(tokenHash, { ...actor });
  }

  async findActor(tokenHash: string) {
    return this.members.get(tokenHash) ?? null;
  }

  async removeMember(tokenHash: string) {
    this.members.delete(tokenHash);
  }

  async removeDaughters(familyId: string) {
    for (const [key, actor] of this.members)
      if (actor.familyId === familyId && actor.role === "daughter") this.members.delete(key);
  }

  async countAttempt(source: string, since: string) {
    const times = [...(this.attempts.get(source) ?? []), Date.now()];
    this.attempts.set(source, times);
    return times.filter((time) => time >= Date.parse(since)).length;
  }
}

function openStore(): Store {
  const config = supabaseConfig();
  return config ? new SupabaseStore(config) : new MemoryStore();
}

// Next.js는 주소마다 이 파일을 따로 불러올 수 있어, 저장소 하나를 함께 쓰도록 전역에 둔다.
const shared = globalThis as typeof globalThis & { butakStore?: Store };
export const store: Store = (shared.butakStore ??= openStore());
