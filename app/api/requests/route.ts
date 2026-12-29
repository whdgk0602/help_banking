import { fillFields } from "@/lib/extract/server";
import { ipOf, readJson, respond, service } from "@/lib/requests/http";

/** 어머니의 문자와 말로 부탁 만들기 */
export function POST(request: Request) {
  return respond(
    request,
    async (actor) => {
      if (actor.role !== "mother") return service.create(actor, null);
      return service.create(actor, await fillFields(await readJson(request), ipOf(request)));
    },
    { status: 201 },
  );
}

export function GET(request: Request) {
  return respond(request, (actor) => service.list(actor));
}

/** 시연 초기화. 가족의 부탁을 모두 지운다. */
export function DELETE(request: Request) {
  return respond(
    request,
    async (actor) => {
      await service.clear(actor);
      return {};
    },
    { notify: true },
  );
}
