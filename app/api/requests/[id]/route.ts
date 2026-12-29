import { readJson, respond, service } from "@/lib/requests/http";

type Context = { params: Promise<{ id: string }> };

export function GET(request: Request, { params }: Context) {
  return respond(request, async (actor) => service.get(actor, (await params).id));
}

export function PATCH(request: Request, { params }: Context) {
  return respond(
    request,
    async (actor) => service.edit(actor, (await params).id, await readJson(request)),
    { notify: true },
  );
}
