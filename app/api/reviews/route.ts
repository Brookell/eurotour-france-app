import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { reviewExtraPhotos, reviewPhotos, reviewReplies, reviews, spots } from "../../../db/schema";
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
  type SharedReply,
  type SharedReview,
} from "../../sharing";

const maxReviewsPerHour = 20;
// Same rules as share photos: shrunk on the phone to ~330 KB, capped here.
const maxPhotoLength = 1_000_000;
const photoPattern = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
// Up to this many photos per review.
const maxPhotos = 6;
const placeIdPattern = /^[a-z0-9-]{1,40}$/;

// Attaches each review's visible replies, oldest first.
async function withReplies(rows: (typeof reviews.$inferSelect)[]) {
  if (rows.length === 0) return [];
  const db = await getReadyDb();
  const replyRows = await db
    .select()
    .from(reviewReplies)
    .where(and(inArray(reviewReplies.reviewId, rows.map((row) => row.id)), eq(reviewReplies.hidden, 0)))
    .orderBy(asc(reviewReplies.createdAt), asc(reviewReplies.id));
  const byReview = new Map<number, SharedReply[]>();
  for (const reply of replyRows) {
    byReview.set(reply.reviewId, [...(byReview.get(reply.reviewId) ?? []), { id: String(reply.id), text: reply.text, author: reply.author, createdAt: reply.createdAt }]);
  }
  return rows.map((row) => toSharedReview(row, byReview.get(row.id) ?? []));
}

function toSharedReview(row: typeof reviews.$inferSelect, replies: SharedReply[] = []): SharedReview {
  return {
    id: String(row.id),
    placeId: row.placeId,
    rating: row.rating,
    aspects: parseAspects(row.aspects),
    text: row.text,
    tags: parseJsonList(row.tags) as ReviewTag[],
    author: row.author,
    photo: row.hasPhoto ? `/api/review-photo?id=${row.id}` : "",
    photos: Array.from({ length: row.hasPhoto }, (_, n) => (n === 0 ? `/api/review-photo?id=${row.id}` : `/api/review-photo?id=${row.id}&n=${n}`)),
    replies,
    createdAt: row.createdAt,
  };
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    // ?latest=1: the newest reviews anywhere, for the home feed.
    if (params.get("latest") !== null) {
      const db = await getReadyDb();
      const rows = await db
        .select()
        .from(reviews)
        .where(and(eq(reviews.hidden, 0), eq(reviews.inFeed, 1)))
        .orderBy(desc(reviews.createdAt), desc(reviews.id))
        .limit(20);
      return Response.json({ reviews: await withReplies(rows) });
    }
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
      return Response.json({ reviews: await withReplies(rows) });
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
    return Response.json({ reviews: await withReplies(rows) });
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

    // "photos" (a list) from current phones; "photo" (one) from pages opened before the update.
    const sent = Array.isArray(body.photos) ? body.photos : typeof body.photo === "string" && body.photo ? [body.photo] : [];
    if (sent.length > maxPhotos) return Response.json({ error: "photo" }, { status: 400 });
    const photos: string[] = [];
    for (const photo of sent) {
      if (typeof photo !== "string" || photo.length > maxPhotoLength || !photoPattern.test(photo)) return Response.json({ error: "photo" }, { status: 400 });
      photos.push(photo);
    }

    const db = await getReadyDb();
    // Star ratings are optional (a review can be just words). Any that are sent must be
    // aspects this kind of place has: shared spots tell us their category; example places
    // live only in the page code, so for those any known aspect is fine.
    let allowed: readonly RatingAspect[] = ratingAspects;
    if (placeId.startsWith(spotIdPrefix)) {
      const spotId = Number(placeId.slice(spotIdPrefix.length));
      const [spot] = Number.isInteger(spotId)
        ? await db.select({ id: spots.id, category: spots.category }).from(spots).where(and(eq(spots.id, spotId), eq(spots.hidden, 0)))
        : [];
      if (!spot) return Response.json({ error: "placeId" }, { status: 404 });
      allowed = aspectsForCategory(spot.category);
    }
    const aspects: AspectRatings = {};
    for (const aspect of allowed) {
      if (isRating(submitted[aspect])) aspects[aspect] = submitted[aspect];
    }

    const hash = await clientHash(request);
    if (await isRateLimited(reviews, hash, maxReviewsPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });

    const [row] = await db
      .insert(reviews)
      .values({
        placeId,
        rating: aspects.overall ?? null,
        aspects: JSON.stringify(aspects),
        text,
        tags: JSON.stringify(Array.from(new Set(tags))),
        author,
        hasPhoto: photos.length,
        inFeed: body.inFeed === false ? 0 : 1,
        clientHash: hash,
      })
      .returning();
    if (photos.length > 0) await db.insert(reviewPhotos).values({ reviewId: row.id, dataUrl: photos[0] });
    for (const [index, photo] of photos.slice(1).entries()) {
      await db.insert(reviewExtraPhotos).values({ reviewId: row.id, position: index + 1, dataUrl: photo });
    }
    return Response.json({ review: toSharedReview(row) }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}
