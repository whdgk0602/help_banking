import { families, findActor, guard, respond, sessionCookie, signOut } from "@/lib/requests/http";
import { realtimeInfo } from "@/lib/realtime";
import { RequestError } from "@/lib/requests/errors";

export function GET(request: Request) {
  return respond(request, async (actor) => ({
    ...(await families.info(actor)),
    realtime: realtimeInfo(actor.familyId),
  }));
}

/** 어머니 폰: 가족 번호 받기 */
export function POST(request: Request) {
  return guard(async () => {
    if (request.headers.get("x-screen") === "daughter") throw new RequestError("forbidden");
    const { code, token } = await families.start(await findActor(request));
    const headers = new Headers();
    if (token) headers.set("set-cookie", sessionCookie("mother", token));
    return Response.json({ code }, { status: 201, headers });
  });
}

/** 이 폰의 연결 끊기 */
export function DELETE(request: Request) {
  return guard(async () =>
    Response.json({ ok: true }, { headers: { "set-cookie": await signOut(request) } }),
  );
}
