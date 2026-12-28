import { eq, lt, sql } from "drizzle-orm";
import { transfers } from "../../../db/schema";
import { getReadyDb, routeError } from "../../../db/request";

// Recovery codes made by the Been There team (see /api/admin-restore): "claim" hands over what
// was parked under the code once and deletes it. Phones back themselves up through /api/backup.

const codeLength = 8;

async function dropExpired() {
  const db = await getReadyDb();
  await db.delete(transfers).where(lt(transfers.createdAt, sql`datetime('now', '-' || ${transfers.ttlMinutes} || ' minutes')`));
  return db;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });

    if (body.action === "claim") {
      const code = String(body.code ?? "")
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, "");
      if (code.length !== codeLength) return Response.json({ error: "not_found" }, { status: 404 });
      const db = await dropExpired();
      const [row] = await db.select().from(transfers).where(eq(transfers.code, code));
      if (!row) return Response.json({ error: "not_found" }, { status: 404 });
      // One use only.
      await db.delete(transfers).where(eq(transfers.code, code));
      return Response.json({ payload: row.payload });
    }

    return Response.json({ error: "Invalid request." }, { status: 400 });
  } catch (error) {
    return routeError(error);
  }
}
