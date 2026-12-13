
import { sql } from "drizzle-orm";

import {
  sqliteTable,
  text,
  integer,
  blob,
  index,
  uniqueIndex,
  check,
} from "drizzle-orm/sqlite-core";

/**
 * Users table
 */
export const users = sqliteTable(
  "users",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    email: text("email").notNull().unique(),
    authSubject: text("auth_subject"),
    passwordHash: text("password_hash"),
    name: text("name"),
    avatarUrl: text("avatar_url"),
    oauthProvider: text("oauth_provider"),

    emailVerified: integer("email_verified", {
      mode: "boolean",
    }).default(false),

    createdAt: integer("created_at", {
      mode: "timestamp_ms",
    }).default(sql`(unixepoch() * 1000)`),

    updatedAt: integer("updated_at", {
      mode: "timestamp_ms",
    }).default(sql`(unixepoch() * 1000)`),

    lastLogin: integer("last_login", {
      mode: "timestamp_ms",
    }),

    verificationToken: text("verification_token"),

    verificationTokenExpires: integer(
      "verification_token_expires",
      { mode: "timestamp_ms" }
    ),

    role: text("role").default("user"),
  },
  (table) => ({
    authSubjectUnique: uniqueIndex(
      "users_auth_subject_unique"
    ).on(table.authSubject),
  })
);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;


/**
 * Documents table
 */
export const documents = sqliteTable(
  "documents",
  {
    id: text("id")
      .primaryKey()
      .$defaultFn(() => crypto.randomUUID()),

    documentId: text("document_id").notNull().unique(),

    ownerId: text("owner_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),

    description: text("description").default("Untitled Document"),
    content: text("content"),
    status: text("status").default("draft"),

    createdAt: integer("created_at", {
      mode: "timestamp_ms",
    }).default(sql`(unixepoch() * 1000)`),

    updatedAt: integer("updated_at", {
      mode: "timestamp_ms",
    }).default(sql`(unixepoch() * 1000)`),

    topic: text("topic").default("system-design"),
    category: text("category").default("introduction"),
    format: text("format").notNull().default("mdx"),

    ydocState: blob("ydoc_state", {
      mode: "buffer",
    }),

    forkedFromDocumentId: text("forked_from_document_id"),

    publishedAt: integer("published_at", {
      mode: "timestamp_ms",
    }),

    reviewedBy: text("reviewed_by")
      .references(() => users.id, { onDelete: "set null" }),

    reviewedAt: integer("reviewed_at", {
      mode: "timestamp_ms",
    }),

    title: text("title").default("Introduction To System Design"),
  },
  (table) => ({
    ownerUpdated: index("documents_owner_updated_idx").on(
      table.ownerId,
      table.updatedAt
    ),

    forkedFrom: index("documents_forked_from_idx").on(
      table.forkedFromDocumentId
    ),

    statusCheck: check(
      "documents_status_check",
      sql`${table.status} IN ('draft', 'review', 'approved', 'rejected', 'published')`
    ),
  })
);

export type Document = typeof documents.$inferSelect;
export type InsertDocument = typeof documents.$inferInsert;
