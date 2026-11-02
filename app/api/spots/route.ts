import { desc, eq, sql } from "drizzle-orm";
import { reviews, spots } from "../../../db/schema";
import { cleanLine, cleanText, clientHash, getReadyDb, isRateLimited, parseJsonList, routeError } from "../../../db/request";
import { countries, limits, spotCategories, spotIdPrefix, spotTags, type SharedSpot, type SpotCategory, type SpotTag } from "../../sharing";

const maxSpotsPerHour = 5;

function toSharedSpot(row: typeof spots.$inferSelect): SharedSpot {
  return {
    id: `${spotIdPrefix}${row.id}`,
    country: row.country as SharedSpot["country"],
    city: row.city,
    name: row.name,
    category: row.category as SpotCategory,
    address: row.address,
    cost: row.cost,
    studentDeal: row.studentDeal,
    tip: row.tip,
    tags: parseJsonList(row.tags) as SpotTag[],
    visitedMonth: row.visitedMonth,
    author: row.author,
    createdAt: row.createdAt,
  };
}

export async function GET() {
  try {
    const db = await getReadyDb();
    const rows = await db.select().from(spots).where(eq(spots.hidden, 0)).orderBy(desc(spots.createdAt), desc(spots.id)).limit(300);
    const counts = await db
      .select({ placeId: reviews.placeId, count: sql<number>`count(*)` })
      .from(reviews)
      .where(eq(reviews.hidden, 0))
      .groupBy(reviews.placeId);
    return Response.json({
      spots: rows.map(toSharedSpot),
      reviewCounts: Object.fromEntries(counts.map((row) => [row.placeId, row.count])),
    });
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

    const hash = await clientHash(request);
    if (await isRateLimited(spots, hash, maxSpotsPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });

    const db = await getReadyDb();
    const [row] = await db.insert(spots).values({ ...spot, clientHash: hash }).returning();
    return Response.json({ spot: toSharedSpot(row) }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}
