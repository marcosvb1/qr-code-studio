import { sql } from "drizzle-orm";
import {
  index,
  integer,
  sqliteTable,
  text,
  uniqueIndex,
} from "drizzle-orm/sqlite-core";

const timestamp = (name: string) =>
  text(name)
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`);

/** A member as the app knows them: keyed by the Gateway's user id. */
export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull(),
  createdAt: timestamp("created_at"),
});

export const codes = sqliteTable(
  "qr_codes",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    name: text("name").notNull(),
    // website | pdf | card | links | wifi
    type: text("type").notNull(),
    // Lowercase; null for WiFi codes, which are static.
    slug: text("slug"),
    content: text("content").notNull(),
    design: text("design").notNull(),
    paused: integer("paused", { mode: "boolean" }).notNull().default(false),
    startsAt: text("starts_at"),
    endsAt: text("ends_at"),
    scanLimit: integer("scan_limit"),
    scanCount: integer("scan_count").notNull().default(0),
    passwordHash: text("password_hash"),
    createdAt: timestamp("created_at"),
    updatedAt: timestamp("updated_at"),
  },
  (t) => [
    uniqueIndex("qr_codes_slug").on(t.slug),
    index("qr_codes_user").on(t.userId, t.createdAt),
  ],
);

/** Uploaded content files (PDFs) and logos, stored in R2. */
export const files = sqliteTable(
  "files",
  {
    id: text("id").primaryKey(),
    userId: text("user_id").notNull(),
    // content | logo
    kind: text("kind").notNull(),
    key: text("r2_key").notNull(),
    filename: text("filename").notNull(),
    contentType: text("content_type").notNull(),
    size: integer("size").notNull(),
    createdAt: timestamp("created_at"),
  },
  (t) => [index("files_user").on(t.userId)],
);

/** One counted scan. No IP address is ever stored. */
export const scans = sqliteTable(
  "scans",
  {
    id: text("id").primaryKey(),
    codeId: text("code_id").notNull(),
    userId: text("user_id").notNull(),
    at: text("at").notNull(),
    day: text("day").notNull(),
    hour: integer("hour").notNull(),
    country: text("country"),
    city: text("city"),
    device: text("device").notNull(),
    os: text("os").notNull(),
    browser: text("browser").notNull(),
    visitor: text("visitor").notNull(),
  },
  (t) => [
    index("scans_code_day").on(t.codeId, t.day),
    index("scans_user_day").on(t.userId, t.day),
  ],
);

/** Proof a scanner entered a code's password; only the hash is kept. */
export const unlocks = sqliteTable(
  "unlock_tokens",
  {
    tokenHash: text("token_hash").primaryKey(),
    codeId: text("code_id").notNull(),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [index("unlock_tokens_code").on(t.codeId)],
);

/** The random salt behind each day's visitor hash; old ones are dropped. */
export const salts = sqliteTable("visitor_salts", {
  day: text("day").primaryKey(),
  salt: text("salt").notNull(),
});
