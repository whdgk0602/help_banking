import { RequestError } from "@/lib/requests/errors";
import { families, findActor, guard, service, sessionCookie } from "@/lib/requests/http";
import { readByRules } from "@/lib/extract/rules";
import { sampleSpoken, sampleText } from "@/lib/sample";
import type { Actor } from "@/lib/requests/types";

// 어머니 폰 없이 딸 화면을 혼자 연습하기 위한 주소.
// 언제나 새로 만든 가상 가족으로만 들어가므로 남의 부탁은 볼 수 없다.

export function POST(request: Request) {
  return guard(async () => {
    const headers = new Headers();
    let daughter = await findActor(request);
    if (!daughter) {
      const started = await families.startPractice();
      daughter = started.actor;
      headers.set("set-cookie", sessionCookie("daughter", started.token));
    }
    // 진짜 어머니와 연결된 가족에는 부탁을 만들지 않는다. 부탁은 어머니만 시작할 수 있다.
    if (daughter.role !== "daughter" || !(await families.info(daughter)).practice)
      throw new RequestError("forbidden");

    const mother: Actor = { familyId: daughter.familyId, role: "mother" };
    const { id } = await service.create(mother, {
      originalText: sampleText,
      spokenText: sampleSpoken,
      ...readByRules(sampleText, sampleSpoken),
    });
    await service.act(mother, id, "ask");
    return Response.json({ id }, { status: 201, headers });
  });
}
