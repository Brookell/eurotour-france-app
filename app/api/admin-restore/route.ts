import { env } from "cloudflare:workers";
import { and, desc, eq, inArray, like } from "drizzle-orm";
import { reviews, spots, transfers } from "../../../db/schema";
import { getReadyDb, routeError, sha256 } from "../../../db/request";
import { spotIdPrefix } from "../../sharing";

// Recovery codes, for the private /stats page. Someone who lost their phone's data asks the
// team for help; we look up what they posted under their nickname, tick what is theirs, and
// mint a code that gives those places and reviews back to them on their current device.
// Only what the server ever had can come back: saved places, journals and private places
// lived only on the lost phone. Needs the STATS_KEY secret, like the stats page.

const codeAlphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const recoveryTtlMinutes = 7 * 24 * 60;

function authorized(request: Request) {
  const secret = (env as { STATS_KEY?: string }).STATS_KEY;
  if (!secret) return new Response("Not found", { status: 404 });
  if ((request.headers.get("x-stats-key") ?? "") !== secret) return Response.json({ error: "key" }, { status: 401 });
  return null;
}

function randomHex(bytes: number) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

// GET ?author=name: everything posted under nicknames containing that text.
export async function GET(request: Request) {
  try {
    const denied = authorized(request);
    if (denied) return denied;
    const author = (new URL(request.url).searchParams.get("author") ?? "").trim().slice(0, 40);
    if (!author) return Response.json({ spots: [], reviews: [] });
    const pattern = `%${author.replace(/[%_]/g, "")}%`;
    const db = await getReadyDb();
    const foundSpots = await db
      .select({ id: spots.id, name: spots.name, city: spots.city, country: spots.country, author: spots.author, createdAt: spots.createdAt, hidden: spots.hidden })
      .from(spots)
      .where(like(spots.author, pattern))
      .orderBy(desc(spots.id))
      .limit(50);
    const foundReviews = await db
      .select({ id: reviews.id, placeId: reviews.placeId, text: reviews.text, author: reviews.author, createdAt: reviews.createdAt, hidden: reviews.hidden })
      .from(reviews)
      .where(like(reviews.author, pattern))
      .orderBy(desc(reviews.id))
      .limit(100);
    return Response.json(
      {
        spots: foundSpots.map((row) => ({ ...row, id: `${spotIdPrefix}${row.id}` })),
        reviews: foundReviews.map((row) => ({ ...row, id: String(row.id), text: row.text.slice(0, 80) })),
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    return routeError(error);
  }
}

// POST { spotIds, reviewIds, name }: new edit keys for those places (any old key stops
// working), packed with the review ids into a one-use recovery code that lasts 7 days.
export async function POST(request: Request) {
  try {
    const denied = authorized(request);
    if (denied) return denied;
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });
    const spotNumbers = (Array.isArray(body.spotIds) ? body.spotIds : [])
      .map((id) => Number(String(id).replace(spotIdPrefix, "")))
      .filter((id) => Number.isInteger(id) && id > 0)
      .slice(0, 50);
    const reviewNumbers = (Array.isArray(body.reviewIds) ? body.reviewIds : [])
      .map((id) => Number(id))
      .filter((id) => Number.isInteger(id) && id > 0)
      .slice(0, 100);
    const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
    if (spotNumbers.length === 0 && reviewNumbers.length === 0) return Response.json({ error: "empty" }, { status: 400 });

    const db = await getReadyDb();
    const editKeys: Record<string, string> = {};
    if (spotNumbers.length > 0) {
      const found = await db.select({ id: spots.id }).from(spots).where(inArray(spots.id, spotNumbers));
      for (const row of found) {
        const key = randomHex(24);
        await db.update(spots).set({ editKeyHash: await sha256(key) }).where(eq(spots.id, row.id));
        editKeys[`${spotIdPrefix}${row.id}`] = key;
      }
    }
    const foundReviews =
      reviewNumbers.length > 0 ? await db.select({ id: reviews.id }).from(reviews).where(and(inArray(reviews.id, reviewNumbers))) : [];
    const restore = { name, editKeys, reviewIds: foundReviews.map((row) => String(row.id)) };

    const code = Array.from(crypto.getRandomValues(new Uint8Array(8)), (byte) => codeAlphabet[byte % codeAlphabet.length]).join("");
    await db.insert(transfers).values({
      code,
      payload: JSON.stringify({ "eurotour:restore": JSON.stringify(restore) }),
      ttlMinutes: recoveryTtlMinutes,
      clientHash: "admin",
    });
    return Response.json({ code, places: Object.keys(editKeys).length, reviews: restore.reviewIds.length, expiresInDays: 7 }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}
