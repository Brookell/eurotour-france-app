import { and, desc, eq, inArray } from "drizzle-orm";
import { reviewReplies, reviews } from "../../../db/schema";
import { getReadyDb, routeError } from "../../../db/request";
import { spotIdPrefix } from "../../sharing";

// "Something happened to your stuff", without accounts: the phone sends the ids of the
// places it shared and the reviews it wrote (all public anyway), and gets back the newest
// reviews on those places and replies to those reviews.
export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const spots = (params.get("spots") ?? "")
      .split(",")
      .filter((id) => new RegExp(`^${spotIdPrefix}\\d+$`).test(id))
      .slice(0, 100);
    const reviewIds = (params.get("reviews") ?? "")
      .split(",")
      .map(Number)
      .filter((id) => Number.isInteger(id) && id > 0)
      .slice(0, 100);
    const db = await getReadyDb();
    const onMyPlaces = spots.length
      ? await db
          .select({ id: reviews.id, placeId: reviews.placeId, author: reviews.author, text: reviews.text, createdAt: reviews.createdAt })
          .from(reviews)
          .where(and(inArray(reviews.placeId, spots), eq(reviews.hidden, 0)))
          .orderBy(desc(reviews.createdAt), desc(reviews.id))
          .limit(30)
      : [];
    const toMyReviews = reviewIds.length
      ? await db
          .select({
            id: reviewReplies.id,
            reviewId: reviewReplies.reviewId,
            placeId: reviews.placeId,
            author: reviewReplies.author,
            text: reviewReplies.text,
            createdAt: reviewReplies.createdAt,
          })
          .from(reviewReplies)
          .innerJoin(reviews, eq(reviews.id, reviewReplies.reviewId))
          .where(and(inArray(reviewReplies.reviewId, reviewIds), eq(reviewReplies.hidden, 0), eq(reviews.hidden, 0)))
          .orderBy(desc(reviewReplies.createdAt), desc(reviewReplies.id))
          .limit(30)
      : [];
    const items = [
      ...onMyPlaces.map((row) => ({ kind: "review" as const, id: `review-${row.id}`, placeId: row.placeId, author: row.author, text: row.text.slice(0, 80), createdAt: row.createdAt })),
      ...toMyReviews.map((row) => ({ kind: "reply" as const, id: `reply-${row.id}`, placeId: row.placeId, author: row.author, text: row.text.slice(0, 80), createdAt: row.createdAt })),
    ].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    return Response.json({ items }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return routeError(error);
  }
}
