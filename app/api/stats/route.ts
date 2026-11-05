import { env } from "cloudflare:workers";
import { routeError } from "../../../db/request";
import { ensureLocalSchema } from "../../../db/ensure-schema";

// Numbers for the private /stats page. Needs the STATS_KEY secret (a Cloudflare secret in
// production, .dev.vars locally); without it this answers 404 so the page stays hidden.
const queries = {
  totals: `SELECT
      (SELECT COUNT(*) FROM events WHERE type = 'join') AS users,
      (SELECT COUNT(*) FROM events WHERE type = 'visit') AS visits,
      (SELECT COUNT(*) FROM spots WHERE hidden = 0) AS shares,
      (SELECT COUNT(*) FROM spot_photos) AS photos,
      (SELECT COUNT(*) FROM reviews WHERE hidden = 0) AS reviews,
      (SELECT COUNT(*) FROM reviews WHERE hidden = 0 AND has_photo = 1) AS reviewPhotos,
      (SELECT COUNT(*) FROM reviews WHERE hidden = 0 AND in_feed = 0) AS reviewsOffFeed,
      (SELECT COUNT(*) FROM review_replies WHERE hidden = 0) AS replies,
      (SELECT COUNT(*) FROM reports WHERE target_type != 'app') AS reports,
      (SELECT COUNT(*) FROM reports WHERE target_type = 'app') AS feedback,
      (SELECT COUNT(*) FROM spots WHERE hidden = 1) + (SELECT COUNT(*) FROM reviews WHERE hidden = 1)
        + (SELECT COUNT(*) FROM review_replies WHERE hidden = 1) AS hidden`,
  daily: `WITH RECURSIVE days(day) AS (
      SELECT date('now', '-29 days') UNION ALL SELECT date(day, '+1 day') FROM days WHERE day < date('now'))
    SELECT day,
      (SELECT COUNT(*) FROM events WHERE type = 'visit' AND date(created_at) = day) AS visitors,
      (SELECT COUNT(*) FROM events WHERE type = 'join' AND date(created_at) = day) AS users,
      (SELECT COUNT(*) FROM spots WHERE date(created_at) = day) AS shares,
      (SELECT COUNT(*) FROM reviews WHERE date(created_at) = day) AS reviews,
      (SELECT COUNT(*) FROM review_replies WHERE date(created_at) = day) AS replies
    FROM days ORDER BY day`,
  joins: `SELECT created_at, name, city, lang FROM events WHERE type = 'join' ORDER BY id DESC LIMIT 50`,
  cities: `SELECT city, COUNT(*) AS users FROM events WHERE type = 'join' AND city != '' GROUP BY city ORDER BY users DESC LIMIT 10`,
  langs: `SELECT lang, COUNT(*) AS users FROM events WHERE type = 'join' GROUP BY lang ORDER BY users DESC`,
  shareCountries: `SELECT country, COUNT(*) AS shares FROM spots WHERE hidden = 0 GROUP BY country ORDER BY shares DESC LIMIT 8`,
  collections: `SELECT collection, COUNT(*) AS places FROM spots WHERE hidden = 0 AND collection != '' GROUP BY collection ORDER BY places DESC LIMIT 8`,
  shares: `SELECT id, created_at, author, name, city, country, hidden,
      EXISTS (SELECT 1 FROM spot_photos p WHERE p.spot_id = spots.id) AS photo
    FROM spots ORDER BY id DESC LIMIT 20`,
  reviews: `SELECT created_at, author, place_id, rating, substr(text, 1, 80) AS text, hidden, has_photo FROM reviews ORDER BY id DESC LIMIT 20`,
  replies: `SELECT created_at, author, review_id, substr(text, 1, 80) AS text, hidden FROM review_replies ORDER BY id DESC LIMIT 20`,
  reports: `SELECT created_at, target_type, target_id, reason, substr(note, 1, 120) AS note FROM reports ORDER BY id DESC LIMIT 20`,
};

export async function GET(request: Request) {
  try {
    const secret = (env as { STATS_KEY?: string }).STATS_KEY;
    const key = request.headers.get("x-stats-key") ?? "";
    if (!secret) return new Response("Not found", { status: 404 });
    if (key !== secret) return Response.json({ error: "key" }, { status: 401 });
    await ensureLocalSchema();
    const results = Object.fromEntries(
      await Promise.all(Object.entries(queries).map(async ([name, query]) => [name, (await env.DB.prepare(query).all()).results] as const)),
    );
    return Response.json({ ...results, totals: results.totals[0], generatedAt: new Date().toISOString() }, { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return routeError(error);
  }
}
