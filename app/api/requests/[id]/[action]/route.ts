import { RequestError } from "@/lib/requests/errors";
import { readJson, respond, service } from "@/lib/requests/http";
import { transitions } from "@/lib/requests/rules";
import type { Action } from "@/lib/requests/types";

type Context = { params: Promise<{ id: string; action: string }> };

const isAction = (name: string): name is Action => Object.hasOwn(transitions, name);

export function POST(request: Request, { params }: Context) {
  return respond(
    request,
    async (actor) => {
      const { id, action } = await params;
      if (!isAction(action)) throw new RequestError("not_found");
      return service.act(actor, id, action, await readJson(request));
    },
    { notify: true },
  );
}
