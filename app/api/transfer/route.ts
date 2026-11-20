import { eq, lt, sql } from "drizzle-orm";
import { transfers } from "../../../db/schema";
import { clientHash, getReadyDb, isRateLimited, routeError } from "../../../db/request";

// Moving your data to another device. "create" parks this phone's local data under a short
// code; "claim" hands it to the new phone once and deletes it. A move code lasts 15 minutes
// (recovery codes made in the admin page last longer), and no account or contact detail is involved.

const codeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no 0/O, 1/I/L
const codeLength = 8;
const maxPayloadLength = 1_800_000;
const maxCodesPerHour = 10;

function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(codeLength));
  return Array.from(bytes, (byte) => codeAlphabet[byte % codeAlphabet.length]).join("");
}

// Only our own localStorage entries, as strings: anything else isn't a transfer.
function isValidPayload(payload: string) {
  try {
    const parsed: unknown = JSON.parse(payload);
    return (
      typeof parsed === "object" &&
      parsed !== null &&
      !Array.isArray(parsed) &&
      Object.entries(parsed).every(([key, value]) => key.startsWith("eurotour:") && typeof value === "string")
    );
  } catch {
    return false;
  }
}

async function dropExpired() {
  const db = await getReadyDb();
  await db.delete(transfers).where(lt(transfers.createdAt, sql`datetime('now', '-' || ${transfers.ttlMinutes} || ' minutes')`));
  return db;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });

    if (body.action === "create") {
      const payload = typeof body.payload === "string" ? body.payload : "";
      if (payload.length > maxPayloadLength) return Response.json({ error: "too_big" }, { status: 413 });
      if (!isValidPayload(payload)) return Response.json({ error: "payload" }, { status: 400 });
      const hash = await clientHash(request);
      if (await isRateLimited(transfers, hash, maxCodesPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });
      const db = await dropExpired();
      const code = newCode();
      await db.insert(transfers).values({ code, payload, clientHash: hash });
      return Response.json({ code, expiresInMinutes: 15 }, { status: 201 });
    }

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
