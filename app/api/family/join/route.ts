import { notifyFamily } from "@/lib/realtime";
import { families, guard, readJson, sessionCookie } from "@/lib/requests/http";

/** Vercel이 채워 주는 접속 주소. 번호를 넣어본 횟수를 셀 때만 쓰고, 해시로 저장한다. */
const ipOf = (request: Request) =>
  request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "unknown";

/** 딸 폰: 어머니 폰에 보이는 번호로 연결하기 */
export function POST(request: Request) {
  return guard(async () => {
    const { familyId, token } = await families.join(await readJson(request), ipOf(request));
    await notifyFamily(familyId);
    return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie("daughter", token) } });
  });
}
