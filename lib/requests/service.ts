import { randomUUID } from "node:crypto";
import { RequestError } from "./errors";
import { approveInput, createInput, editInput, parse } from "./input";
import { editable, hasBlank, isFinished, transitions } from "./rules";
import type { RequestStore } from "./store";
import type { Action, Actor, TransferFields, TransferRequest } from "./types";

/** 어머니가 부탁하기 전의 내용은 딸에게 없는 것으로 보인다. */
const canSee = (actor: Actor, request: TransferRequest) =>
  actor.role === "mother" || request.status !== "draft";

export class RequestService {
  /** 확인이 필요한 점은 화면이 보낸 값을 쓰지 않고 서버가 findConcerns로 판단한다. */
  constructor(
    private store: RequestStore,
    private findConcerns: (originalText: string, fields: TransferFields) => string[] = () => [],
  ) {}

  async create(actor: Actor, input: unknown): Promise<TransferRequest> {
    if (actor.role !== "mother") throw new RequestError("forbidden");
    const draft = parse(createInput, input);
    const request: TransferRequest = {
      ...draft,
      id: randomUUID(),
      familyId: actor.familyId,
      version: 1,
      concerns: this.findConcerns(draft.originalText, draft),
      daughterNote: null,
      asked: null,
      status: "draft",
    };
    await this.store.insert(request);
    return request;
  }

  async list(actor: Actor): Promise<TransferRequest[]> {
    const requests = await this.store.list(actor.familyId);
    return requests.filter((request) => canSee(actor, request));
  }

  async get(actor: Actor, id: string): Promise<TransferRequest> {
    const request = await this.store.find(actor.familyId, id);
    if (!request || !canSee(actor, request)) throw new RequestError("not_found");
    return request;
  }

  async edit(actor: Actor, id: string, input: unknown): Promise<TransferRequest> {
    const before = await this.get(actor, id);
    const changes = parse(editInput, input);
    if (isFinished(before.status)) throw new RequestError("invalid_transition");
    if (!editable[actor.role].includes(before.status)) throw new RequestError("forbidden");
    if (actor.role === "mother" && "daughterNote" in changes) throw new RequestError("forbidden");

    const after = { ...before, ...changes };
    if (before.status === "prepared" && hasBlank(after)) throw new RequestError("missing_fields");
    const keys = Object.keys(changes) as (keyof typeof changes)[];
    if (keys.every((key) => before[key] === after[key])) return before;
    // 버전이 올라가면 어머니가 전에 본 내용으로는 승인할 수 없다.
    const concerns = this.findConcerns(before.originalText, after);
    return this.save(before, { ...after, concerns, version: before.version + 1 });
  }

  async act(actor: Actor, id: string, action: Action, input?: unknown): Promise<TransferRequest> {
    const before = await this.get(actor, id);
    const rule = transitions[action];
    if (actor.role !== rule.by) throw new RequestError("forbidden");
    if (!rule.from.includes(before.status)) throw new RequestError("invalid_transition");
    if (action === "prepare" && hasBlank(before)) throw new RequestError("missing_fields");
    if (action === "approve" && parse(approveInput, input).version !== before.version)
      throw new RequestError("stale_version");
    const after = { ...before, status: rule.to };
    if (action === "ask") {
      const { recipient, bank, account, amount } = before;
      after.asked = { recipient, bank, account, amount };
    }
    return this.save(before, after);
  }

  /** 시연을 처음부터 다시 하려고 가족의 부탁을 모두 지운다. */
  async clear(actor: Actor): Promise<void> {
    if (actor.role !== "mother") throw new RequestError("forbidden");
    await this.store.deleteRequests(actor.familyId);
  }

  private async save(before: TransferRequest, after: TransferRequest) {
    if (!(await this.store.replace(before, after))) throw new RequestError("conflict");
    return after;
  }
}
