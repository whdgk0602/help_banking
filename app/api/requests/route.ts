import { concernsFor } from "@/lib/sample";
import { readJson, respond, service } from "@/lib/requests/http";

export function POST(request: Request) {
  return respond(request, async (actor) => service.create(actor, await readJson(request), concernsFor), {
    status: 201,
  });
}

export function GET(request: Request) {
  return respond(request, (actor) => service.list(actor));
}
