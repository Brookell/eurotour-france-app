import { and, eq, gte, sql } from "drizzle-orm";
import type { SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { isRating, ratingAspects, type AspectRatings, type RatingAspect } from "../app/sharing";
import { getDb } from ".";
import { ensureLocalSchema } from "./ensure-schema";

export async function getReadyDb() {
  await ensureLocalSchema();
  return getDb();
}

// We never store raw IP addresses; a hash is enough to rate-limit repeat posters.
export async function clientHash(request: Request) {
  const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`eurotour:${ip}`));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function isRateLimited(
  table: SQLiteTable & { clientHash: SQLiteColumn; createdAt: SQLiteColumn },
  hash: string,
  maxPerHour: number,
) {
  const db = await getReadyDb();
  const [row] = await db
    .select({ count: sql<number>`count(*)` })
    .from(table)
    .where(and(eq(table.clientHash, hash), gte(table.createdAt, sql`datetime('now', '-1 hour')`)));
  return (row?.count ?? 0) >= maxPerHour;
}

export function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().replace(/\s+\n/g, "\n").slice(0, max) : "";
}

export function parseJsonList(value: string) {
  try {
    const parsed: unknown = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : [];
  } catch {
    return [];
  }
}

export function routeError(error: unknown) {
  console.error(error);
  return Response.json({ error: "Something went wrong. Please try again." }, { status: 500 });
}

export function cleanLine(value: unknown, max: number) {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim().slice(0, max) : "";
}

export function parseAspects(value: string): AspectRatings {
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(
      Object.entries(parsed).filter(([key, score]) => ratingAspects.includes(key as RatingAspect) && isRating(score)),
    ) as AspectRatings;
  } catch {
    return {};
  }
}

export async function sha256(text: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
