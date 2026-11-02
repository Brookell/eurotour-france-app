import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Places shared by students. `hidden` lets us take content down without deleting it.
export const spots = sqliteTable(
  "spots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    country: text("country").notNull(),
    city: text("city").notNull(),
    name: text("name").notNull(),
    category: text("category").notNull(),
    address: text("address").notNull().default(""),
    cost: text("cost").notNull().default(""),
    studentDeal: text("student_deal").notNull().default(""),
    tip: text("tip").notNull(),
    tags: text("tags").notNull().default("[]"),
    visitedMonth: text("visited_month").notNull().default(""),
    author: text("author").notNull(),
    clientHash: text("client_hash").notNull(),
    hidden: integer("hidden").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("spots_created_idx").on(table.createdAt), index("spots_client_idx").on(table.clientHash, table.createdAt)],
);

// Reviews can point at a shared spot ("spot-12") or a built-in example place ("orsay").
export const reviews = sqliteTable(
  "reviews",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    placeId: text("place_id").notNull(),
    text: text("text").notNull(),
    tags: text("tags").notNull().default("[]"),
    author: text("author").notNull(),
    clientHash: text("client_hash").notNull(),
    hidden: integer("hidden").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("reviews_place_idx").on(table.placeId, table.createdAt), index("reviews_client_idx").on(table.clientHash, table.createdAt)],
);
