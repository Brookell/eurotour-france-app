import { and, eq } from "drizzle-orm";
import { reviewReplies, reviews } from "../../../db/schema";
import { cleanLine, cleanText, clientHash, getReadyDb, isRateLimited, routeError } from "../../../db/request";
import { limits, type SharedReply } from "../../sharing";

const maxRepliesPerHour = 30;

// Reply to someone's review. Replies show under the review for everyone.
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });
    const reviewId = Number(body.reviewId);
    const text = cleanText(body.text, limits.reply);
    const author = cleanLine(body.author, limits.nickname);
    if (!Number.isInteger(reviewId) || reviewId <= 0) return Response.json({ error: "invalid" }, { status: 400 });
    if (!text || !author) return Response.json({ error: "missing" }, { status: 400 });

    const db = await getReadyDb();
    const [review] = await db.select({ id: reviews.id }).from(reviews).where(and(eq(reviews.id, reviewId), eq(reviews.hidden, 0)));
    if (!review) return Response.json({ error: "invalid" }, { status: 404 });

    const hash = await clientHash(request);
    if (await isRateLimited(reviewReplies, hash, maxRepliesPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });

    const [row] = await db.insert(reviewReplies).values({ reviewId, text, author, clientHash: hash }).returning();
    const reply: SharedReply = { id: String(row.id), text: row.text, author: row.author, createdAt: row.createdAt };
    return Response.json({ reply }, { status: 201 });
  } catch (error) {
    return routeError(error);
  }
}
