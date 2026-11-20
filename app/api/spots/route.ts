import { desc, eq, inArray } from "drizzle-orm";
import { reviewPhotos, reviewReplies, reviews, spotAvatars, spotPhotos, spots } from "../../../db/schema";
import { cleanLine, cleanText, clientHash, getReadyDb, isRateLimited, parseAspects, parseJsonList, routeError, sha256 } from "../../../db/request";
import {
  countries,
  limits,
  normalizeCategory,
  ratingAspects,
  spotCategories,
  spotIdPrefix,
  spotTags,
  type ReviewStats,
  type SharedSpot,
  type SpotCategory,
  type SpotTag,
} from "../../sharing";

const maxSpotsPerHour = 5;
// The phone shrinks photos to at most ~330 KB (450k characters) before sending; this cap
// leaves headroom and stops anyone pushing huge files into the database.
const maxPhotoLength = 1_000_000;
const photoPattern = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/;
// Avatars are 256px JPEGs, a few tens of KB.
const maxAvatarLength = 150_000;

function toSharedSpot(row: typeof spots.$inferSelect): SharedSpot {
  return {
    id: `${spotIdPrefix}${row.id}`,
    country: row.country as SharedSpot["country"],
    city: row.city,
    name: row.name,
    nameZh: row.nameZh,
    category: normalizeCategory(row.category),
    categoryLabel: row.categoryLabel,
    address: row.address,
    cost: row.cost,
    studentDeal: row.studentDeal,
    tip: row.tip,
    tags: parseJsonList(row.tags) as SpotTag[],
    visitedMonth: row.visitedMonth,
    image: row.image,
    imageFile: row.imageFile,
    author: row.author,
    authorAvatar: row.avatarVersion ? `/api/spot-avatar?id=${row.id}&v=${row.avatarVersion}` : "",
    collection: row.collection,
    createdAt: row.createdAt,
  };
}

function average(values: number[]) {
  return values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : null;
}

// Fine while there are hundreds of reviews; move to SQL aggregates if this grows a lot.
function summarizeReviews(rows: { placeId: string; rating: number | null; aspects: string }[]) {
  const grouped = new Map<string, typeof rows>();
  for (const row of rows) grouped.set(row.placeId, [...(grouped.get(row.placeId) ?? []), row]);
  const stats: Record<string, ReviewStats> = {};
  for (const [placeId, placeRows] of grouped) {
    const parsed = placeRows.map((row) => parseAspects(row.aspects));
    const aspects: ReviewStats["aspects"] = {};
    for (const aspect of ratingAspects) {
      const score = average(parsed.flatMap((item) => (item[aspect] === undefined ? [] : [item[aspect]])));
      if (score !== null) aspects[aspect] = score;
    }
    stats[placeId] = {
      count: placeRows.length,
      rating: average(placeRows.flatMap((row) => (row.rating === null ? [] : [row.rating]))),
      aspects,
    };
  }
  return stats;
}

export async function GET() {
  try {
    const db = await getReadyDb();
    const rows = await db.select().from(spots).where(eq(spots.hidden, 0)).orderBy(desc(spots.createdAt), desc(spots.id)).limit(300);
    const reviewRows = await db
      .select({ placeId: reviews.placeId, rating: reviews.rating, aspects: reviews.aspects })
      .from(reviews)
      .where(eq(reviews.hidden, 0));
    return Response.json({ spots: rows.map(toSharedSpot), reviewStats: summarizeReviews(reviewRows) });
  } catch (error) {
    return routeError(error);
  }
}

// Reads and checks the fields of a share (shared by publishing and editing).
function readSpot(body: Record<string, unknown>) {
  const country = cleanLine(body.country, 2);
  const category = cleanLine(body.category, 20);
  const spot = {
    country,
    city: cleanLine(body.city, limits.city),
    name: cleanLine(body.name, limits.name),
    nameZh: cleanLine(body.nameZh, limits.name),
    category,
    categoryLabel: category === "Other" ? cleanLine(body.categoryLabel, limits.categoryLabel) : "",
    // A built-in collection id, or the name of one a student made.
    collection: cleanLine(body.collection, limits.collectionName),
    address: cleanLine(body.address, limits.address),
    cost: cleanLine(body.cost, limits.cost),
    studentDeal: cleanLine(body.studentDeal, limits.studentDeal),
    tip: cleanText(body.tip, limits.tip),
    tags: JSON.stringify(
      Array.isArray(body.tags) ? body.tags.filter((tag): tag is SpotTag => spotTags.includes(tag as SpotTag)).slice(0, spotTags.length) : [],
    ),
    visitedMonth: /^\d{4}-\d{2}$/.test(String(body.visitedMonth ?? "")) ? String(body.visitedMonth) : "",
    author: cleanLine(body.author, limits.nickname),
  };
  if (!countries.some((item) => item.code === country)) return { error: "country" as const };
  if (!spotCategories.includes(category as SpotCategory)) return { error: "category" as const };
  // No description is required: what the sharer says goes in as the place's first review.
  if (!spot.city || !spot.name || !spot.author || (category === "Other" && !spot.categoryLabel)) {
    return { error: "missing" as const };
  }
  const photo = typeof body.photo === "string" ? body.photo : "";
  if (photo && (photo.length > maxPhotoLength || !photoPattern.test(photo))) return { error: "photo" as const };
  return { spot, photo };
}

// Finds the share an edit or delete is about, and checks the phone holds its edit key.
async function ownedSpot(body: Record<string, unknown>) {
  const id = Number(String(body.id ?? "").slice(spotIdPrefix.length));
  const key = typeof body.editKey === "string" ? body.editKey : "";
  if (!Number.isInteger(id) || id <= 0 || key.length < 20) return null;
  const db = await getReadyDb();
  const [row] = await db.select().from(spots).where(eq(spots.id, id));
  if (!row || !row.editKeyHash || row.editKeyHash !== (await sha256(key))) return null;
  return row;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });
    const read = readSpot(body);
    if ("error" in read) return Response.json({ error: read.error }, { status: 400 });
    const { spot, photo } = read;
    // Every public place needs a photo.
    if (!photo) return Response.json({ error: "photo_required" }, { status: 400 });
    // What the sharer wrote becomes the first review, not the place's description: a new
    // place starts with just its name.
    const reviewText = cleanText(body.review, limits.review);
    if (reviewText.length < limits.reviewMin) return Response.json({ error: "missing" }, { status: 400 });

    const hash = await clientHash(request);
    if (await isRateLimited(spots, hash, maxSpotsPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });

    // A secret only the sharer's phone gets; we keep just its hash.
    const editKey = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) => byte.toString(16).padStart(2, "0")).join("");
    const db = await getReadyDb();
    let [row] = await db.insert(spots).values({ ...spot, tip: "", clientHash: hash, editKeyHash: await sha256(editKey) }).returning();
    if (photo) {
      await db.insert(spotPhotos).values({ spotId: row.id, dataUrl: photo });
      [row] = await db.update(spots).set({ image: `/api/spot-photo?id=${row.id}` }).where(eq(spots.id, row.id)).returning();
    }
    // The sharer's profile photo, if they have one, so others see it on the share.
    const avatar = typeof body.avatar === "string" ? body.avatar : "";
    if (avatar && avatar.length <= maxAvatarLength && photoPattern.test(avatar)) {
      await db.insert(spotAvatars).values({ spotId: row.id, dataUrl: avatar });
      [row] = await db.update(spots).set({ avatarVersion: Math.floor(Date.now() / 1000) }).where(eq(spots.id, row.id)).returning();
    }
    const [firstReview] = await db
      .insert(reviews)
      .values({
        placeId: `${spotIdPrefix}${row.id}`,
        rating: null,
        aspects: "{}",
        text: reviewText,
        tags: "[]",
        author: spot.author,
        hasPhoto: 0,
        inFeed: 1,
        clientHash: hash,
      })
      .returning();
    return Response.json({ spot: toSharedSpot(row), editKey, reviewId: String(firstReview.id) }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}

// Edit your own share: same checks as publishing, plus the edit key. A new photo replaces
// the old one; a share without a photo must get one when it's edited.
export async function PATCH(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });
    const existing = await ownedSpot(body);
    if (!existing) return Response.json({ error: "not_yours" }, { status: 403 });
    // Lets a phone check a claim key before keeping it, without changing the share.
    if (body.checkOnly === true) return Response.json({ ok: true });
    const read = readSpot(body);
    if ("error" in read) return Response.json({ error: read.error }, { status: 400 });
    const { spot, photo } = read;
    if (!photo && !existing.image) return Response.json({ error: "photo_required" }, { status: 400 });

    const db = await getReadyDb();
    let image = existing.image;
    if (photo) {
      // The place's reviews go with it (the first one is the sharer's own words), with their photos and replies.
    const placeId = `${spotIdPrefix}${existing.id}`;
    const reviewIds = (await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.placeId, placeId))).map((row) => row.id);
    if (reviewIds.length > 0) {
      await db.delete(reviewReplies).where(inArray(reviewReplies.reviewId, reviewIds));
      await db.delete(reviewPhotos).where(inArray(reviewPhotos.reviewId, reviewIds));
      await db.delete(reviews).where(inArray(reviews.id, reviewIds));
    }
    await db.delete(spotPhotos).where(eq(spotPhotos.spotId, existing.id));
      await db.insert(spotPhotos).values({ spotId: existing.id, dataUrl: photo });
      // A changing query string makes phones fetch the new photo instead of a cached one.
      image = `/api/spot-photo?id=${existing.id}&v=${Date.now()}`;
    }
    const [row] = await db.update(spots).set({ ...spot, image }).where(eq(spots.id, existing.id)).returning();
    return Response.json({ spot: toSharedSpot(row) });
  } catch (error) {
    return routeError(error);
  }
}

// Delete your own share (and its photo). Reviews others wrote about it stop showing with it.
export async function DELETE(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });
    const existing = await ownedSpot(body);
    if (!existing) return Response.json({ error: "not_yours" }, { status: 403 });
    const db = await getReadyDb();
    // The place's reviews go with it (the first one is the sharer's own words), with their photos and replies.
    const placeId = `${spotIdPrefix}${existing.id}`;
    const reviewIds = (await db.select({ id: reviews.id }).from(reviews).where(eq(reviews.placeId, placeId))).map((row) => row.id);
    if (reviewIds.length > 0) {
      await db.delete(reviewReplies).where(inArray(reviewReplies.reviewId, reviewIds));
      await db.delete(reviewPhotos).where(inArray(reviewPhotos.reviewId, reviewIds));
      await db.delete(reviews).where(inArray(reviews.id, reviewIds));
    }
    await db.delete(spotPhotos).where(eq(spotPhotos.spotId, existing.id));
    await db.delete(spotAvatars).where(eq(spotAvatars.spotId, existing.id));
    await db.delete(spots).where(eq(spots.id, existing.id));
    return Response.json({ ok: true });
  } catch (error) {
    return routeError(error);
  }
}
