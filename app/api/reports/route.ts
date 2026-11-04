import { and, eq, sql } from "drizzle-orm";
import { reports, reviewReplies, reviews, spots } from "../../../db/schema";
import { cleanText, clientHash, getReadyDb, isRateLimited, routeError } from "../../../db/request";
import { spotIdPrefix } from "../../sharing";

const maxReportsPerHour = 10;
// Reports from this many different people hide a place or review until someone checks it.
const hideAfterReports = 3;
const reasons = ["spam", "wrong", "offensive", "other", "feedback"] as const;
const targetTypes = ["spot", "review", "reply", "app"] as const;

type TargetType = (typeof targetTypes)[number];

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body) return Response.json({ error: "Invalid request." }, { status: 400 });

    const targetType = body.targetType as TargetType;
    const reason = body.reason as (typeof reasons)[number];
    const note = cleanText(body.note, 500);
    if (!targetTypes.includes(targetType) || !reasons.includes(reason)) return Response.json({ error: "invalid" }, { status: 400 });
    if (targetType === "app" && note.length < 2) return Response.json({ error: "missing" }, { status: 400 });

    // Spots arrive as their place id ("spot-12"); reviews as their numeric id.
    const rawId = typeof body.targetId === "string" ? body.targetId : "";
    const numericId = Number(targetType === "spot" ? rawId.slice(spotIdPrefix.length) : rawId);
    if (targetType !== "app" && (!Number.isInteger(numericId) || numericId <= 0)) return Response.json({ error: "invalid" }, { status: 400 });
    const targetId = targetType === "app" ? "" : String(numericId);

    const hash = await clientHash(request);
    if (await isRateLimited(reports, hash, maxReportsPerHour)) return Response.json({ error: "rate_limited" }, { status: 429 });

    const db = await getReadyDb();
    if (targetType !== "app") {
      // One report per person per item; a second tap just says thanks again.
      const [existing] = await db
        .select({ id: reports.id })
        .from(reports)
        .where(and(eq(reports.targetType, targetType), eq(reports.targetId, targetId), eq(reports.clientHash, hash)));
      if (existing) return Response.json({ ok: true });
    }

    await db.insert(reports).values({ targetType, targetId, reason, note, clientHash: hash });

    if (targetType !== "app") {
      const [row] = await db
        .select({ count: sql<number>`count(distinct ${reports.clientHash})` })
        .from(reports)
        .where(and(eq(reports.targetType, targetType), eq(reports.targetId, targetId)));
      if ((row?.count ?? 0) >= hideAfterReports) {
        if (targetType === "spot") await db.update(spots).set({ hidden: 1 }).where(eq(spots.id, numericId));
        else if (targetType === "reply") await db.update(reviewReplies).set({ hidden: 1 }).where(eq(reviewReplies.id, numericId));
        else await db.update(reviews).set({ hidden: 1 }).where(eq(reviews.id, numericId));
      }
    }
    return Response.json({ ok: true });
  } catch (error) {
    return routeError(error);
  }
}
