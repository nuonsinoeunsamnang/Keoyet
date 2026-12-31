import { sql } from "drizzle-orm";
import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const requests = sqliteTable("sourcing_requests", {
  reference: text("reference").primaryKey(),
  // An individual form may be retried if a client loses connectivity.
  submissionId: text("submission_id").notNull().unique(),
  receivedAt: text("received_at")
    .notNull()
    .default(sql`CURRENT_TIMESTAMP`),
  status: text("status").notNull().default("new"),
  name: text("name").notNull(),
  contact: text("contact").notNull(),
  organization: text("organization"),
  locale: text("locale").notNull(),
  description: text("description").notNull(),
  delivery: text("delivery"),
  neededBy: text("needed_by"),
  files: text("attachments", { mode: "json" })
    .notNull()
    .$type<{ name: string; bytes: number; path: string }[]>(),
});

export const updates = sqliteTable("pilot_updates", {
  id: text("id").primaryKey(),
  reference: text("reference")
    .notNull()
    .references(() => requests.reference),
  created: text("created")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  entry: text("entry", { mode: "json" })
    .notNull()
    .$type<import("../lib/pilot").Entry>(),
});

export type PhotoRef = {
  line: number;
  label: string;
  key: string;
  contentType: "image/jpeg" | "image/png";
};

// Each request has at most one research result. A queued write is single-use.
export const researchJobs = sqliteTable("research_jobs", {
  reference: text("reference")
    .primaryKey()
    .references(() => requests.reference),
  writeKey: text("write_key"),
  report: text("report", { mode: "json" }).$type<
    import("../lib/research").Research
  >(),
  // Research photo references stored in private R2 so base64 bytes stay out of D1.
  photoKeys: text("photo_keys", { mode: "json" }).$type<PhotoRef[]>(),
  completed: text("completed"),
});

// What a research result held before each change, so a mistake can be undone.
export const researchCopies = sqliteTable("research_copies", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  reference: text("reference")
    .notNull()
    .references(() => requests.reference),
  // When this version was replaced.
  replaced: text("replaced")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  report: text("report", { mode: "json" })
    .notNull()
    .$type<import("../lib/research").Research>(),
  photoKeys: text("photo_keys", { mode: "json" }).$type<PhotoRef[]>(),
});

// Suppliers known from outside the desk's requests, such as older chats. Those on
// a request are read from the request itself.
export const suppliers = sqliteTable("suppliers", {
  // The name as supplierKey writes it, so one shop has one row.
  key: text("key").primaryKey(),
  updated: text("updated")
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ','now'))`),
  record: text("record", { mode: "json" })
    .notNull()
    .$type<import("../lib/book").KnownSupplier>(),
});
