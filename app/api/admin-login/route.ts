import { env } from "cloudflare:workers";
import { and, eq, gte, sql } from "drizzle-orm";
import { adminLogins } from "../../../db/schema";
import { clientHash, getReadyDb, routeError } from "../../../db/request";

// Sign in to the private /stats page with a short password (the ADMIN_PIN secret: a Cloudflare
// secret in production, .dev.vars locally). A correct password hands back the stats key, which
// the page keeps and sends with its requests as before. A 6-digit password is easy to guess by
// trying them all, so wrong tries are limited: 5 per network and 30 in total per hour.

const maxFailuresPerNetwork = 5;
const maxFailuresTotal = 30;

async function failuresInLastHour(hash?: string) {
  const db = await getReadyDb();
  const recent = gte(adminLogins.createdAt, sql`datetime('now', '-1 hour')`);
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(adminLogins)
    .where(hash ? and(eq(adminLogins.ok, 0), eq(adminLogins.clientHash, hash), recent) : and(eq(adminLogins.ok, 0), recent));
  return row?.count ?? 0;
}

// Same time whatever the input, so the answer can't be guessed digit by digit from timing.
function sameText(a: string, b: string) {
  const left = new TextEncoder().encode(a);
  const right = new TextEncoder().encode(b);
  let diff = left.length ^ right.length;
  for (let index = 0; index < Math.max(left.length, right.length); index += 1) diff |= (left[index] ?? 0) ^ (right[index] ?? 0);
  return diff === 0;
}

export async function POST(request: Request) {
  try {
    const { ADMIN_PIN: pin, STATS_KEY: key } = env as { ADMIN_PIN?: string; STATS_KEY?: string };
    if (!pin || !key) return new Response("Not found", { status: 404 });
    const body = (await request.json().catch(() => null)) as { pin?: unknown } | null;
    const tried = typeof body?.pin === "string" ? body.pin.trim().slice(0, 32) : "";

    const hash = await clientHash(request);
    if ((await failuresInLastHour(hash)) >= maxFailuresPerNetwork || (await failuresInLastHour()) >= maxFailuresTotal) {
      return Response.json({ error: "locked" }, { status: 429 });
    }
    const ok = sameText(tried, pin);
    const db = await getReadyDb();
    await db.insert(adminLogins).values({ ok: ok ? 1 : 0, clientHash: hash });
    if (!ok) return Response.json({ error: "wrong" }, { status: 401 });
    return Response.json({ key }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return routeError(error);
  }
}
