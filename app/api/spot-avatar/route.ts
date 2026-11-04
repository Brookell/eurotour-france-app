import { and, eq } from "drizzle-orm";
import { spotAvatars, spots } from "../../../db/schema";
import { getReadyDb, routeError, sha256 } from "../../../db/request";
import { spotIdPrefix } from "../../sharing";

const avatarPattern = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;
const maxAvatarLength = 150_000;

// The sharer's profile photo for a shared place. Hidden places don't serve one.
export async function GET(request: Request) {
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) return new Response("Not found", { status: 404 });
    const db = await getReadyDb();
    const [row] = await db
      .select({ dataUrl: spotAvatars.dataUrl })
      .from(spotAvatars)
      .innerJoin(spots, eq(spots.id, spotAvatars.spotId))
      .where(and(eq(spotAvatars.spotId, id), eq(spots.hidden, 0)));
    const base64 = row?.dataUrl.split(",")[1];
    if (!base64) return new Response("Not found", { status: 404 });
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    // The URL carries a version, so a changed avatar gets a new URL and this can be cached long.
    return new Response(bytes, { headers: { "content-type": "image/jpeg", "cache-control": "public, max-age=604800" } });
  } catch (error) {
    return routeError(error);
  }
}

// After someone changes their profile photo, their phone sends it with the edit keys of
// everything it shared, and those shares get the new photo (or none, if avatar is "").
export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as { avatar?: unknown; spots?: unknown } | null;
    const avatar = typeof body?.avatar === "string" ? body.avatar : "";
    if (avatar && (avatar.length > maxAvatarLength || !avatarPattern.test(avatar))) return Response.json({ error: "avatar" }, { status: 400 });
    const owned = Array.isArray(body?.spots) ? body.spots.slice(0, 100) : [];
    const db = await getReadyDb();
    const version = Math.floor(Date.now() / 1000);
    let updated = 0;
    for (const item of owned as { id?: unknown; editKey?: unknown }[]) {
      const id = Number(String(item?.id ?? "").slice(spotIdPrefix.length));
      const key = typeof item?.editKey === "string" ? item.editKey : "";
      if (!Number.isInteger(id) || id <= 0 || key.length < 20) continue;
      const [row] = await db.select({ editKeyHash: spots.editKeyHash }).from(spots).where(eq(spots.id, id));
      if (!row?.editKeyHash || row.editKeyHash !== (await sha256(key))) continue;
      await db.delete(spotAvatars).where(eq(spotAvatars.spotId, id));
      if (avatar) await db.insert(spotAvatars).values({ spotId: id, dataUrl: avatar });
      await db.update(spots).set({ avatarVersion: avatar ? version : 0 }).where(eq(spots.id, id));
      updated += 1;
    }
    return Response.json({ updated });
  } catch (error) {
    return routeError(error);
  }
}
