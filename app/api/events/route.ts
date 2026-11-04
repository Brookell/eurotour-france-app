import { events } from "../../../db/schema";
import { limits } from "../../sharing";
import { cleanLine, clientHash, getReadyDb, isRateLimited, routeError } from "../../../db/request";

// Plenty for real use (one visit a day, one join); stops a script from inflating the counts.
const maxEventsPerHour = 20;
const eventTypes = ["visit", "join"] as const;

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    const type = body?.type as (typeof eventTypes)[number];
    if (!eventTypes.includes(type)) return Response.json({ error: "invalid" }, { status: 400 });

    const hash = await clientHash(request);
    // Over the limit we still answer OK: these counts are best effort, not worth an error.
    if (await isRateLimited(events, hash, maxEventsPerHour)) return Response.json({ ok: true });

    const db = await getReadyDb();
    await db.insert(events).values({
      type,
      city: type === "join" ? cleanLine(body?.city, 60) : "",
      name: type === "join" ? cleanLine(body?.name, limits.nickname) : "",
      lang: body?.lang === "zh" || body?.lang === "en" ? body.lang : "",
      clientHash: hash,
    });
    return Response.json({ ok: true });
  } catch (error) {
    return routeError(error);
  }
}
