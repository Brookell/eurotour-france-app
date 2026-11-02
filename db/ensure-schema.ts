/// <reference types="vite/client" />
import { env } from "cloudflare:workers";

// In local dev nothing applies Drizzle migrations to the Miniflare D1 database, so we
// replay the CREATE statements from drizzle/*.sql once per worker. Deployed databases
// get migrations from the hosting platform instead, so this is a no-op outside dev.
const migrations = import.meta.glob("../drizzle/*.sql", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

let ready: Promise<void> | null = null;

export function ensureLocalSchema() {
  if (!import.meta.env.DEV) return Promise.resolve();
  ready ??= (async () => {
    const statements = Object.keys(migrations)
      .sort()
      .flatMap((file) => migrations[file].split("--> statement-breakpoint"))
      .map((statement) => statement.trim())
      .filter((statement) => /^CREATE (TABLE|INDEX)/.test(statement))
      .map((statement) => statement.replace(/^CREATE (TABLE|INDEX) /, "CREATE $1 IF NOT EXISTS "));
    for (const statement of statements) await env.DB.prepare(statement).run();
  })().catch((error) => {
    ready = null;
    throw error;
  });
  return ready;
}
