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
import { objectTypesTable } from "./objectTypes";

/**
 * objects — every operational entity modeled in the ontology.
 * Each row is a single instance of an object_type: a specific machine,
 * a specific supplier, a specific risk, etc.
 *
 * status — operational state (active/blocked/down/etc.)
 * lifecycle_state — governance state (proposed/approved/active/deprecated/archived)
 * properties_json — arbitrary type-specific properties (flexible JSONB)
 * tags_json — free-form string tags for search and grouping
 * risk_score — computed 0–100 integer updated by the risk engine
 * link_count — denormalized count of all inbound+outbound links
 * confidence_score — how confident we are the data is correct (0–100)
 */
export const objectsTable = pgTable("objects", {
  id: serial("id").primaryKey(),
  objectTypeId: integer("object_type_id")
    .notNull()
    .references(() => objectTypesTable.id, { onDelete: "restrict" }),
  externalId: text("external_id"),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").notNull().default("active"),
  lifecycleState: text("lifecycle_state").notNull().default("active"),
  priority: text("priority"),
  owner: text("owner"),
  location: text("location"),
  sourceSystem: text("source_system"),
  confidenceScore: integer("confidence_score").notNull().default(100),
  riskScore: integer("risk_score").notNull().default(0),
  linkCount: integer("link_count").notNull().default(0),
  propertiesJson: jsonb("properties_json").$type<Record<string, unknown>>().notNull().default({}),
  tagsJson: jsonb("tags_json").$type<string[]>().notNull().default([]),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertObjectSchema = createInsertSchema(objectsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  riskScore: true,
  linkCount: true,
});

export const selectObjectSchema = createSelectSchema(objectsTable);

export type InsertObject = z.infer<typeof insertObjectSchema>;
export type SelectObject = typeof objectsTable.$inferSelect;
