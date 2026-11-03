import { and, desc, eq, inArray } from "drizzle-orm";
import { reviews, spots } from "../../../db/schema";
import { cleanLine, cleanText, clientHash, getReadyDb, isRateLimited, parseAspects, parseJsonList, routeError } from "../../../db/request";
import {
  aspectsForCategory,
  isRating,
  limits,
  ratingAspects,
  reviewTags,
  spotIdPrefix,
  type AspectRatings,
  type RatingAspect,
  type ReviewTag,
  type SharedReview,
} from "../../sharing";

const maxReviewsPerHour = 20;
const placeIdPattern = /^[a-z0-9-]{1,40}$/;

function toSharedReview(row: typeof reviews.$inferSelect): SharedReview {
  return {
    id: String(row.id),
    placeId: row.placeId,
    rating: row.rating,
    aspects: parseAspects(row.aspects),
    text: row.text,
    tags: parseJsonList(row.tags) as ReviewTag[],
    author: row.author,
    createdAt: row.createdAt,
  };
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    // ?ids=1,2,3 returns those reviews: the profile's "my reviews" list, whose ids live in the browser.
    const idsParam = params.get("ids");
    if (idsParam !== null) {
      const ids = idsParam
        .split(",")
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0)
        .slice(0, 100);
      if (ids.length === 0) return Response.json({ reviews: [] });
      const db = await getReadyDb();
      const rows = await db
        .select()
        .from(reviews)
        .where(and(inArray(reviews.id, ids), eq(reviews.hidden, 0)))
        .orderBy(desc(reviews.createdAt), desc(reviews.id));
      return Response.json({ reviews: rows.map(toSharedReview) });
    }
    const placeId = params.get("placeId") ?? "";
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
    const submitted = (body.aspects && typeof body.aspects === "object" ? body.aspects : {}) as Record<string, unknown>;

    if (!placeIdPattern.test(placeId)) return Response.json({ error: "placeId" }, { status: 400 });
    if (text.length < limits.reviewMin || !author) return Response.json({ error: "missing" }, { status: 400 });

    const db = await getReadyDb();
    // Shared spots tell us their category, so we know exactly which aspects must be rated.
    // Example places live only in the page code, so for those we require overall + value
    // and accept any other known aspects.
    let required: RatingAspect[] = ["overall", "value"];
    let allowed: readonly RatingAspect[] = ratingAspects;
    if (placeId.startsWith(spotIdPrefix)) {
      const spotId = Number(placeId.slice(spotIdPrefix.length));
      const [spot] = Number.isInteger(spotId)
        ? await db.select({ id: spots.id, category: spots.category }).from(spots).where(and(eq(spots.id, spotId), eq(spots.hidden, 0)))
        : [];
      if (!spot) return Response.json({ error: "placeId" }, { status: 404 });
      required = aspectsForCategory(spot.category);
      allowed = required;
    }
    const aspects: AspectRatings = {};
    for (const aspect of allowed) {
      if (isRating(submitted[aspect])) aspects[aspect] = submitted[aspect];
    }
    if (required.some((aspect) => aspects[aspect] === undefined)) return Response.json({ error: "rating" }, { status: 400 });

    const hash = await clientHash(request);
    if (await isRateLimited(reviews, hash, maxReviewsPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });

    const [row] = await db
      .insert(reviews)
      .values({
        placeId,
        rating: aspects.overall,
        aspects: JSON.stringify(aspects),
        text,
        tags: JSON.stringify(Array.from(new Set(tags))),
        author,
        clientHash: hash,
      })
      .returning();
    return Response.json({ review: toSharedReview(row) }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}
