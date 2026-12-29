import { notifyFamily } from "@/lib/realtime";
import { families, guard, ipOf, readJson, sessionCookie } from "@/lib/requests/http";

/** 딸 폰: 어머니 폰에 보이는 번호로 연결하기 */
export function POST(request: Request) {
  return guard(async () => {
    const { familyId, token } = await families.join(await readJson(request), ipOf(request));
    await notifyFamily(familyId);
    return Response.json({ ok: true }, { headers: { "set-cookie": sessionCookie("daughter", token) } });
  });
}
