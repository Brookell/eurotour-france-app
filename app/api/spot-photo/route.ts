import { and, eq } from "drizzle-orm";
import { spotPhotos, spots } from "../../../db/schema";
import { getReadyDb, routeError } from "../../../db/request";

// Serves a student's photo for a shared place. Hidden (reported) places stop showing theirs.
export async function GET(request: Request) {
  try {
    const id = Number(new URL(request.url).searchParams.get("id"));
    if (!Number.isInteger(id) || id <= 0) return new Response("Not found", { status: 404 });
    const db = await getReadyDb();
    const [row] = await db
      .select({ dataUrl: spotPhotos.dataUrl })
      .from(spotPhotos)
      .innerJoin(spots, eq(spots.id, spotPhotos.spotId))
      .where(and(eq(spotPhotos.spotId, id), eq(spots.hidden, 0)));
    if (!row) return new Response("Not found", { status: 404 });
    const [, mime, base64] = row.dataUrl.match(/^data:(image\/[a-z]+);base64,(.+)$/) ?? [];
    if (!mime || !base64) return new Response("Not found", { status: 404 });
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    return new Response(bytes, {
      headers: { "content-type": mime, "cache-control": "public, max-age=3600" },
    });
  } catch (error) {
    return routeError(error);
  }
}
