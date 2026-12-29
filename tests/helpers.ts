import { randomUUID } from "node:crypto";
import type { Role } from "@/lib/requests/types";

/** 폰 한 대. 서버가 준 쿠키를 기억했다가 다음 요청에 붙인다. */
export class Phone {
  cookies = new Map<string, string>();
  /** 폰마다 다른 인터넷 주소 */
  ip: string = randomUUID();
  constructor(private screen: Role) {}

  request(method = "GET", body?: unknown) {
    return new Request("http://localhost/api", {
      method,
      headers: {
        "x-screen": this.screen,
        "x-forwarded-for": this.ip,
        cookie: [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "),
      },
      body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
    });
  }

  async send(handler: (request: Request) => Promise<Response>, method = "GET", body?: unknown) {
    const response = await handler(this.request(method, body));
    for (const cookie of response.headers.getSetCookie()) {
      const [name, value] = cookie.split(";")[0].split("=");
      this.cookies.set(name, value);
    }
    return { status: response.status, body: await response.json(), headers: response.headers };
  }
}
