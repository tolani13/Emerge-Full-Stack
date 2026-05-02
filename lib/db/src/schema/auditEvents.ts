import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * audit_events — immutable record of every state change in the platform.
 * Never updated or deleted. Every create/update/delete/link/action
 * generates an audit event with before/after snapshots.
 *
 * event_type examples: object.created, object.updated, object.deleted,
 *   link.created, link.deleted, action.submitted, action.approved,
 *   action.rejected, action.completed, import.completed
 */
export const auditEventsTable = pgTable("audit_events", {
  id: serial("id").primaryKey(),
  eventType: text("event_type").notNull(),
  actor: text("actor").notNull().default("system"),
  objectId: integer("object_id"),
  linkId: integer("link_id"),
  actionId: integer("action_id"),
  summary: text("summary").notNull(),
  beforeJson: jsonb("before_json").$type<Record<string, unknown>>(),
  afterJson: jsonb("after_json").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertAuditEventSchema = createInsertSchema(auditEventsTable).omit({
  id: true,
  createdAt: true,
});

export const selectAuditEventSchema = createSelectSchema(auditEventsTable);

export type InsertAuditEvent = z.infer<typeof insertAuditEventSchema>;
export type SelectAuditEvent = typeof auditEventsTable.$inferSelect;
