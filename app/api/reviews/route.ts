import { and, desc, eq } from "drizzle-orm";
import { reviews, spots } from "../../../db/schema";
import { cleanLine, cleanText, clientHash, getReadyDb, isRateLimited, parseJsonList, routeError } from "../../../db/request";
import { limits, reviewTags, spotIdPrefix, type ReviewTag, type SharedReview } from "../../sharing";

const maxReviewsPerHour = 20;
const placeIdPattern = /^[a-z0-9-]{1,40}$/;

function toSharedReview(row: typeof reviews.$inferSelect): SharedReview {
  return {
    id: String(row.id),
    placeId: row.placeId,
    text: row.text,
    tags: parseJsonList(row.tags) as ReviewTag[],
    author: row.author,
    createdAt: row.createdAt,
  };
}

export async function GET(request: Request) {
  try {
    const placeId = new URL(request.url).searchParams.get("placeId") ?? "";
    if (!placeIdPattern.test(placeId)) return Response.json({ error: "placeId" }, { status: 400 });
    const db = await getReadyDb();
    const rows = await db
      .select()
      .from(reviews)
      .where(and(eq(reviews.placeId, placeId), eq(reviews.hidden, 0)))
      .orderBy(desc(reviews.createdAt), desc(reviews.id))
      .limit(100);
    return Response.json({ reviews: rows.map(toSharedReview) });
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });

    const placeId = cleanLine(body.placeId, 40);
    const text = cleanText(body.text, limits.review);
    const author = cleanLine(body.author, limits.nickname);
    const tags = Array.isArray(body.tags) ? body.tags.filter((tag): tag is ReviewTag => reviewTags.includes(tag as ReviewTag)) : [];

    if (!placeIdPattern.test(placeId)) return Response.json({ error: "placeId" }, { status: 400 });
    if (text.length < limits.reviewMin || !author) return Response.json({ error: "missing" }, { status: 400 });

    const db = await getReadyDb();
    if (placeId.startsWith(spotIdPrefix)) {
      const spotId = Number(placeId.slice(spotIdPrefix.length));
      const [spot] = Number.isInteger(spotId)
        ? await db.select({ id: spots.id }).from(spots).where(and(eq(spots.id, spotId), eq(spots.hidden, 0)))
        : [];
      if (!spot) return Response.json({ error: "placeId" }, { status: 404 });
    }

    const hash = await clientHash(request);
    if (await isRateLimited(reviews, hash, maxReviewsPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });

    const [row] = await db
      .insert(reviews)
      .values({ placeId, text, tags: JSON.stringify(Array.from(new Set(tags))), author, clientHash: hash })
      .returning();
    return Response.json({ review: toSharedReview(row) }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}
