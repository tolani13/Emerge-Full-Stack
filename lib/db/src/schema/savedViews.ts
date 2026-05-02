import {
  pgTable,
  serial,
  text,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * saved_views — persisted filter/query configurations for the UI.
 * view_type maps to the application layer: "entity_registry", "graph",
 * "risk_review", "relationship_manager", etc.
 * config_json stores the full filter state: type filters, status,
 * search text, sort, layout options, etc.
 */
export const savedViewsTable = pgTable("saved_views", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  viewType: text("view_type").notNull(),
  configJson: jsonb("config_json").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertSavedViewSchema = createInsertSchema(savedViewsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const selectSavedViewSchema = createSelectSchema(savedViewsTable);

export type InsertSavedView = z.infer<typeof insertSavedViewSchema>;
export type SelectSavedView = typeof savedViewsTable.$inferSelect;
