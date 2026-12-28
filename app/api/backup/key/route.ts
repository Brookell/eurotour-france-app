// Remembers a phone's recovery code in a cookie only this address receives. Safari empties a
// website's own storage after a week without a visit but leaves cookies set by the server, so
// the app can ask for the code again and restore itself. The code is handed back, never stored.

const cookieName = "bt_backup";
const maxAgeSeconds = 400 * 24 * 60 * 60; // the longest browsers allow

function sameSite(request: Request) {
  const origin = request.headers.get("origin");
  return !origin || origin === new URL(request.url).origin || new URL(origin).host === request.headers.get("host");
}

function cookie(request: Request, value: string, maxAge: number) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `${cookieName}=${value}; Path=/api/backup/key; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${secure}`;
}

function answer(body: unknown, setCookie?: string) {
  const headers = new Headers({ "cache-control": "no-store" });
  if (setCookie) headers.set("set-cookie", setCookie);
  return Response.json(body, { headers });
}

export function GET(request: Request) {
  const code = (request.headers.get("cookie") ?? "").match(new RegExp(`(?:^|;\\s*)${cookieName}=([A-Z0-9]{12})(?:;|$)`))?.[1] ?? "";
  return answer({ code });
}

export async function POST(request: Request) {
  const body = (await request.json().catch(() => null)) as { code?: unknown } | null;
  if (!sameSite(request) || typeof body?.code !== "string" || !/^[A-Z0-9]{12}$/.test(body.code)) return Response.json({ error: "invalid" }, { status: 400 });
  return answer({ ok: true }, cookie(request, body.code, maxAgeSeconds));
}

export function DELETE(request: Request) {
  if (!sameSite(request)) return Response.json({ error: "invalid" }, { status: 400 });
  return answer({ ok: true }, cookie(request, "", 0));
}
