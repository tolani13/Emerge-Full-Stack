import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const actionsTable = pgTable("actions", {
  id: serial("id").primaryKey(),
  actionType: text("action_type").notNull(),
  objectId: integer("object_id"),
  objectName: text("object_name"),
  objectType: text("object_type"),
  description: text("description").notNull(),
  actor: text("actor").notNull().default("system"),
  metadata: jsonb("metadata").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertActionSchema = createInsertSchema(actionsTable).omit({
  id: true,
  createdAt: true,
});

export type InsertAction = z.infer<typeof insertActionSchema>;
export type SelectAction = typeof actionsTable.$inferSelect;
