import { and, eq } from "drizzle-orm";
import { reviewExtraPhotos, reviewPhotos, reviews } from "../../../db/schema";
import { getReadyDb, routeError } from "../../../db/request";

// Serves a review's photos: ?id=12 is the first, ?id=12&n=1 the second, and so on. Hidden
// (reported) reviews stop showing theirs.
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const id = Number(params.get("id"));
    const n = Number(params.get("n") ?? 0);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(n) || n < 0) return new Response("Not found", { status: 404 });
    const db = await getReadyDb();
    const [row] =
      n === 0
        ? await db
            .select({ dataUrl: reviewPhotos.dataUrl })
            .from(reviewPhotos)
            .innerJoin(reviews, eq(reviews.id, reviewPhotos.reviewId))
            .where(and(eq(reviewPhotos.reviewId, id), eq(reviews.hidden, 0)))
        : await db
            .select({ dataUrl: reviewExtraPhotos.dataUrl })
            .from(reviewExtraPhotos)
            .innerJoin(reviews, eq(reviews.id, reviewExtraPhotos.reviewId))
            .where(and(eq(reviewExtraPhotos.reviewId, id), eq(reviewExtraPhotos.position, n), eq(reviews.hidden, 0)));
    if (!row) return new Response("Not found", { status: 404 });
    const [, mime, base64] = row.dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/) ?? [];
    if (!mime || !base64) return new Response("Not found", { status: 404 });
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    // A review's photo never changes, so phones may keep it for a day.
    return new Response(bytes, { headers: { "content-type": mime, "cache-control": "public, max-age=86400" } });
  } catch (error) {
    return routeError(error);
  }
}
