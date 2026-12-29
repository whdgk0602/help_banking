import { findConcerns } from "@/lib/extract/concerns";
import { FamilyService } from "@/lib/family/service";
import { hashToken } from "@/lib/family/token";
import { notifyFamily } from "@/lib/realtime";
import { RequestError } from "./errors";
import { RequestService } from "./service";
import { store } from "./store";
import type { Actor, Role } from "./types";

export const service = new RequestService(store, findConcerns);
export const families = new FamilyService(store);

const cookieName = (role: Role) => `${role}_session`;

export const sessionCookie = (role: Role, token: string) =>
  `${cookieName(role)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${60 * 60 * 24 * 30}`;
export const clearedCookie = (role: Role) =>
  `${cookieName(role)}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;

/** 한 브라우저에 두 화면을 띄울 수 있어, 어느 화면인지에 따라 쿠키를 고른다. 역할은 저장소가 정한다. */
function readSession(request: Request) {
  const role: Role = request.headers.get("x-screen") === "daughter" ? "daughter" : "mother";
  const cookies = request.headers.get("cookie") ?? "";
  const token = cookies.match(new RegExp(`(?:^|;\\s*)${cookieName(role)}=([^;]+)`))?.[1];
  return { role, tokenHash: token ? hashToken(token) : null };
}

export async function findActor(request: Request): Promise<Actor | null> {
  const { role, tokenHash } = readSession(request);
  const actor = tokenHash ? await store.findActor(tokenHash) : null;
  return actor?.role === role ? actor : null;
}

async function requireActor(request: Request): Promise<Actor> {
  const actor = await findActor(request);
  if (!actor) throw new RequestError("unauthorized");
  return actor;
}

export async function signOut(request: Request) {
  const { role, tokenHash } = readSession(request);
  if (tokenHash) await store.removeMember(tokenHash);
  return clearedCookie(role);
}

/** 규칙에 걸리면 오류 이름만 돌려준다. 그 밖의 오류는 서버 기록에만 자세히 남긴다. */
export async function guard(work: () => Promise<Response>): Promise<Response> {
  try {
    return await work();
  } catch (error) {
    if (error instanceof RequestError)
      return Response.json({ error: error.code }, { status: error.httpStatus });
    console.error(error);
    return Response.json({ error: "server" }, { status: 500 });
  }
}

/** 누구인지 확인한 뒤 일을 처리한다. notify면 가족의 다른 폰에도 알린다. */
export const respond = (
  request: Request,
  work: (actor: Actor) => Promise<unknown>,
  { status = 200, notify = false } = {},
) =>
  guard(async () => {
    const actor = await requireActor(request);
    const result = await work(actor);
    if (notify) await notifyFamily(actor.familyId);
    return Response.json(result, { status });
  });

/** Vercel이 채워 주는 접속 주소. 횟수를 셀 때만 쓰고, 해시로 저장한다. */
export const ipOf = (request: Request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    throw new RequestError("invalid_input");
  }
}
