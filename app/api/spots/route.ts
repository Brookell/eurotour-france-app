import { desc, eq } from "drizzle-orm";
import { reviews, spotPhotos, spots } from "../../../db/schema";
import { cleanLine, cleanText, clientHash, getReadyDb, isRateLimited, parseAspects, parseJsonList, routeError } from "../../../db/request";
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
// The phone shrinks photos to roughly 200 KB before sending; this cap leaves room for that
// and stops anyone pushing huge files into the database.
const maxPhotoLength = 700_000;
const photoPattern = /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

function toSharedSpot(row: typeof spots.$inferSelect): SharedSpot {
  return {
    id: `${spotIdPrefix}${row.id}`,
    country: row.country as SharedSpot["country"],
    city: row.city,
    name: row.name,
    nameZh: row.nameZh,
    category: normalizeCategory(row.category),
    address: row.address,
    cost: row.cost,
    studentDeal: row.studentDeal,
    tip: row.tip,
    tags: parseJsonList(row.tags) as SpotTag[],
    visitedMonth: row.visitedMonth,
    image: row.image,
    imageFile: row.imageFile,
    author: row.author,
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

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });

    const country = cleanLine(body.country, 2);
    const category = cleanLine(body.category, 20);
    const spot = {
      country,
      city: cleanLine(body.city, limits.city),
      name: cleanLine(body.name, limits.name),
      nameZh: cleanLine(body.nameZh, limits.name),
      category,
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

    if (!countries.some((item) => item.code === country)) return Response.json({ error: "country" }, { status: 400 });
    if (!spotCategories.includes(category as SpotCategory)) return Response.json({ error: "category" }, { status: 400 });
    if (!spot.city || !spot.name || !spot.author || spot.tip.length < limits.tipMin) {
      return Response.json({ error: "missing" }, { status: 400 });
    }

    const photo = typeof body.photo === "string" ? body.photo : "";
    if (photo && (photo.length > maxPhotoLength || !photoPattern.test(photo))) return Response.json({ error: "photo" }, { status: 400 });

    const hash = await clientHash(request);
    if (await isRateLimited(spots, hash, maxSpotsPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });

    const db = await getReadyDb();
    let [row] = await db.insert(spots).values({ ...spot, clientHash: hash }).returning();
    if (photo) {
      await db.insert(spotPhotos).values({ spotId: row.id, dataUrl: photo });
      [row] = await db.update(spots).set({ image: `/api/spot-photo?id=${row.id}` }).where(eq(spots.id, row.id)).returning();
    }
    return Response.json({ spot: toSharedSpot(row) }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}
