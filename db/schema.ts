import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

// Places shared by students. `hidden` lets us take content down without deleting it.
export const spots = sqliteTable(
  "spots",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    country: text("country").notNull(),
    city: text("city").notNull(),
    name: text("name").notNull(),
    // Optional Chinese name, shown under the original name in the Chinese UI.
    nameZh: text("name_zh").notNull().default(""),
    category: text("category").notNull(),
    // Free-text category when the student picked "Other".
    categoryLabel: text("category_label").notNull().default(""),
    // A themed collection the sharer picked ("ugly", "adult", …), or "".
    collection: text("collection").notNull().default(""),
    address: text("address").notNull().default(""),
    cost: text("cost").notNull().default(""),
    studentDeal: text("student_deal").notNull().default(""),
    tip: text("tip").notNull(),
    tags: text("tags").notNull().default("[]"),
    visitedMonth: text("visited_month").notNull().default(""),
    // Photo URL and its Wikimedia Commons file name (for credit). Only set by us for now:
    // the share form has no photo upload yet, and the API ignores images sent by users.
    image: text("image").notNull().default(""),
    imageFile: text("image_file").notNull().default(""),
    author: text("author").notNull(),
    clientHash: text("client_hash").notNull(),
    // SHA-256 of the secret edit key handed to the sharer's phone; only that phone can edit.
    editKeyHash: text("edit_key_hash").notNull().default(""),
    // Bumped whenever the sharer's avatar changes (0 = no avatar), so phones refetch it.
    avatarVersion: integer("avatar_version").notNull().default(0),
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
    // Overall score (1-5). Nullable only because reviews written before ratings existed have none.
    rating: integer("rating"),
    // JSON object of per-aspect scores, e.g. {"overall":5,"value":4,"food":5,"atmosphere":4}.
    aspects: text("aspects").notNull().default("{}"),
    text: text("text").notNull(),
    tags: text("tags").notNull().default("[]"),
    author: text("author").notNull(),
    // How many photos the review has (0 = none). The first is in review_photos, the rest in
    // review_extra_photos; they show only with the review.
    hasPhoto: integer("has_photo").notNull().default(0),
    // 0 when the writer chose to keep it off the Feed (it still shows on the place).
    inFeed: integer("in_feed").notNull().default(1),
    clientHash: text("client_hash").notNull(),
    hidden: integer("hidden").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("reviews_place_idx").on(table.placeId, table.createdAt), index("reviews_client_idx").on(table.clientHash, table.createdAt)],
);

// Reports on shared places and reviews, plus general feedback about the app (target "app").
// Three reports from different people hide a place or review automatically until someone looks.
export const reports = sqliteTable(
  "reports",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    targetType: text("target_type").notNull(),
    targetId: text("target_id").notNull().default(""),
    reason: text("reason").notNull(),
    note: text("note").notNull().default(""),
    clientHash: text("client_hash").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("reports_target_idx").on(table.targetType, table.targetId), index("reports_client_idx").on(table.clientHash, table.createdAt)],
);

// Anonymous usage counts: "visit" (at most once a day per browser) and "join" (finished
// onboarding, with the exchange city they picked). No names, nothing from the phone's data;
// the IP hash only caps how many events one address can send.
export const events = sqliteTable(
  "events",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    type: text("type").notNull(),
    city: text("city").notNull().default(""),
    // The name typed at setup, on "join" events only, so the owner can see who joined.
    name: text("name").notNull().default(""),
    lang: text("lang").notNull().default(""),
    clientHash: text("client_hash").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("events_type_idx").on(table.type, table.createdAt), index("events_client_idx").on(table.clientHash, table.createdAt)],
);

// Photos students upload with a public place: one per place, a JPEG/WebP data URL already
// shrunk on the phone (which also drops the photo's GPS data). Served by /api/spot-photo.
// A reply to a review. Reported replies get hidden like reviews do.
export const reviewReplies = sqliteTable(
  "review_replies",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    text: text("text").notNull(),
    author: text("author").notNull(),
    clientHash: text("client_hash").notNull(),
    hidden: integer("hidden").notNull().default(0),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("review_replies_review_idx").on(table.reviewId, table.createdAt), index("review_replies_client_idx").on(table.clientHash, table.createdAt)],
);

// A photo attached to a review, same format as spot_photos. Served by /api/review-photo.
export const reviewPhotos = sqliteTable("review_photos", {
  reviewId: integer("review_id").primaryKey(),
  dataUrl: text("data_url").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// A review's 2nd, 3rd… photo (position 1, 2…), same format. Served by /api/review-photo?n=.
export const reviewExtraPhotos = sqliteTable(
  "review_extra_photos",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    reviewId: integer("review_id").notNull(),
    position: integer("position").notNull(),
    dataUrl: text("data_url").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("review_extra_photos_review_idx").on(table.reviewId, table.position)],
);

export const spotPhotos = sqliteTable("spot_photos", {
  spotId: integer("spot_id").primaryKey(),
  dataUrl: text("data_url").notNull(),
  createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
});

// The sharer's profile photo for a place (256px JPEG data URL), kept apart so the list of
// places stays small. Served by /api/spot-avatar and updated when they change their avatar.
export const spotAvatars = sqliteTable("spot_avatars", {
  spotId: integer("spot_id").primaryKey(),
  dataUrl: text("data_url").notNull(),
});

// Automatic backups of what a phone keeps to itself (saved places, journal, private places…).
// Everything is encrypted on the phone with its recovery code, which is never stored here:
// `id` is the hash of a lookup key worked out from that code, `manifest` and the parts are
// unreadable without it. Only the phone holding the writer secret can change a backup;
// restoring on another phone hands that over, so two phones never overwrite each other.
export const backups = sqliteTable(
  "backups",
  {
    id: text("id").primaryKey(),
    writerHash: text("writer_hash").notNull(),
    // Which parts make up the backup, encrypted. Empty until the first save has finished.
    manifest: text("manifest").notNull().default(""),
    clientHash: text("client_hash").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
    updatedAt: text("updated_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("backups_client_idx").on(table.clientHash, table.createdAt), index("backups_updated_idx").on(table.updatedAt)],
);

// The encrypted pieces. `size` sits before `data` so adding sizes up never reads the data.
export const backupParts = sqliteTable(
  "backup_parts",
  {
    backupId: text("backup_id").notNull(),
    partId: text("part_id").notNull(),
    size: integer("size").notNull(),
    data: text("data").notNull(),
  },
  (table) => [primaryKey({ columns: [table.backupId, table.partId] }), index("backup_parts_size_idx").on(table.size)],
);

// Recovery codes made by the Been There team (see /api/admin-restore): what the server knows
// about someone's posts, parked under a short code that works once and expires after
// `ttlMinutes`.
export const transfers = sqliteTable(
  "transfers",
  {
    code: text("code").primaryKey(),
    payload: text("payload").notNull(),
    ttlMinutes: integer("ttl_minutes").notNull().default(15),
    clientHash: text("client_hash").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("transfers_client_idx").on(table.clientHash, table.createdAt)],
);

// Admin page sign-in attempts, so a 6-digit password can't be guessed by trying them all:
// failures are counted per network and in total over the last hour.
export const adminLogins = sqliteTable(
  "admin_logins",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ok: integer("ok").notNull().default(0),
    clientHash: text("client_hash").notNull(),
    createdAt: text("created_at").notNull().default(sql`CURRENT_TIMESTAMP`),
  },
  (table) => [index("admin_logins_client_idx").on(table.clientHash, table.createdAt)],
);
