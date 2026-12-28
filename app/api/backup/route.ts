import { and, eq, lt, notInArray, sql } from "drizzle-orm";
import { backupParts, backups } from "../../../db/schema";
import { clientHash, getReadyDb, isRateLimited, routeError, sha256 } from "../../../db/request";

// Encrypted backups (see app/backup.ts for the phone's side). The phone uploads its data in
// parts and then commits a manifest naming the parts in use, so a save that breaks off halfway
// leaves the previous backup whole. Nothing here can be read without the recovery code.

const maxPartLength = 900_000;
const maxManifestLength = 60_000;
const maxParts = 40;
// While saving, a backup briefly holds both its old and its new parts.
const maxBackupLength = 13_000_000;
// Backups may never crowd out places and reviews, which share this database.
const maxTotalLength = 300_000_000;
const maxNewPerHour = 40;
const keptDays = 730;

const isSecret = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{32}$/.test(value);
const isPartId = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{24}$/.test(value);
const fail = (error: string, status: number) => Response.json({ error }, { status, headers: { "cache-control": "no-store" } });
const reply = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "no-store" } });

async function findBackup(id: string) {
  const db = await getReadyDb();
  const [row] = await db.select().from(backups).where(eq(backups.id, id));
  return { db, row };
}

async function totalLength() {
  const db = await getReadyDb();
  const [row] = await db.select({ total: sql<number>`coalesce(sum(${backupParts.size}), 0)` }).from(backupParts);
  return row?.total ?? 0;
}

// GET: the manifest, or with ?part= one encrypted part. The lookup key travels in a header so
// it never ends up in an address or a log.
export async function GET(request: Request) {
  try {
    const key = request.headers.get("x-backup-id");
    if (!isSecret(key)) return fail("not_found", 404);
    const { db, row } = await findBackup(await sha256(key));
    if (!row?.manifest) return fail("not_found", 404);
    const partId = new URL(request.url).searchParams.get("part");
    if (partId === null) return reply({ manifest: row.manifest });
    const [part] = await db
      .select({ data: backupParts.data })
      .from(backupParts)
      .where(and(eq(backupParts.backupId, row.id), eq(backupParts.partId, partId)));
    if (!part) return fail("not_found", 404);
    return new Response(part.data, { headers: { "content-type": "text/plain", "cache-control": "no-store" } });
  } catch (error) {
    return routeError(error);
  }
}

// PUT ?part=: store one encrypted part. It only counts once a commit names it.
export async function PUT(request: Request) {
  try {
    const key = request.headers.get("x-backup-id");
    const writer = request.headers.get("x-backup-writer");
    const partId = new URL(request.url).searchParams.get("part");
    if (!isSecret(key) || !isSecret(writer) || !isPartId(partId)) return fail("invalid", 400);
    if (Number(request.headers.get("content-length") ?? 0) > maxPartLength) return fail("too_big", 413);
    const { db, row } = await findBackup(await sha256(key));
    if (!row) return fail("not_found", 404);
    if (row.writerHash !== (await sha256(writer))) return fail("taken", 409);
    const data = await request.text();
    if (!data || data.length > maxPartLength) return fail("too_big", 413);
    const [own] = await db
      .select({ total: sql<number>`coalesce(sum(${backupParts.size}), 0)`, count: sql<number>`count(*)` })
      .from(backupParts)
      .where(eq(backupParts.backupId, row.id));
    if ((own?.total ?? 0) + data.length > maxBackupLength || (own?.count ?? 0) >= maxParts * 2) return fail("too_big", 413);
    if (data.length > 50_000 && (await totalLength()) + data.length > maxTotalLength) return fail("full", 507);
    await db.insert(backupParts).values({ backupId: row.id, partId, size: data.length, data }).onConflictDoNothing();
    return reply({ ok: true }, 201);
  } catch (error) {
    return routeError(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || !isSecret(body.id) || !isSecret(body.writer)) return fail("invalid", 400);
    const { db, row } = await findBackup(await sha256(body.id));
    const writerHash = await sha256(body.writer);

    // A new backup, or carrying on with one this phone already owns.
    if (body.action === "start") {
      if (row) return row.writerHash === writerHash ? reply({ ok: true }) : fail("taken", 409);
      const hash = await clientHash(request);
      if (await isRateLimited(backups, hash, maxNewPerHour)) return fail("rate_limited", 429);
      if ((await totalLength()) > maxTotalLength) return fail("full", 507);
      // Long unused ones make room first.
      await db.batch([
        db.delete(backups).where(lt(backups.updatedAt, sql`datetime('now', '-' || ${keptDays} || ' days')`)),
        db.delete(backupParts).where(sql`${backupParts.backupId} not in (select ${backups.id} from ${backups})`),
      ]);
      await db.insert(backups).values({ id: await sha256(body.id), writerHash, clientHash: hash });
      return reply({ ok: true }, 201);
    }

    if (!row) return fail("not_found", 404);

    // Restored on another phone: from now on that phone saves here. The one before gets
    // "taken" on its next save and carries on under a new code of its own.
    if (body.action === "claim") {
      await db.update(backups).set({ writerHash, updatedAt: sql`CURRENT_TIMESTAMP` }).where(eq(backups.id, row.id));
      return reply({ ok: true });
    }

    if (row.writerHash !== writerHash) return fail("taken", 409);

    if (body.action === "commit") {
      const manifest = typeof body.manifest === "string" ? body.manifest : "";
      const parts = Array.isArray(body.parts) ? body.parts : [];
      if (!manifest || manifest.length > maxManifestLength || parts.length > maxParts || !parts.every(isPartId)) return fail("invalid", 400);
      const stored = await db.select({ partId: backupParts.partId }).from(backupParts).where(eq(backupParts.backupId, row.id));
      const known = new Set(stored.map((part) => part.partId));
      if (!parts.every((id) => known.has(id))) return fail("missing_parts", 422);
      await db.batch([
        db.update(backups).set({ manifest, updatedAt: sql`CURRENT_TIMESTAMP` }).where(eq(backups.id, row.id)),
        db.delete(backupParts).where(and(eq(backupParts.backupId, row.id), parts.length > 0 ? notInArray(backupParts.partId, parts) : undefined)),
      ]);
      return reply({ ok: true });
    }

    if (body.action === "delete") {
      await db.batch([db.delete(backupParts).where(eq(backupParts.backupId, row.id)), db.delete(backups).where(eq(backups.id, row.id))]);
      return reply({ ok: true });
    }

    return fail("invalid", 400);
  } catch (error) {
    return routeError(error);
  }
}
