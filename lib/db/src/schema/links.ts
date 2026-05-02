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
import { objectsTable } from "./objects";
import { linkTypesTable } from "./linkTypes";

/**
 * links — directed or undirected edges between object instances.
 * Every link has a type (from link_types), source, and target.
 *
 * strength — 0–100 indicating how strong/certain the relationship is
 * confidence_score — how confident we are this link is real and current
 */
export const linksTable = pgTable("links", {
  id: serial("id").primaryKey(),
  linkTypeId: integer("link_type_id")
    .notNull()
    .references(() => linkTypesTable.id, { onDelete: "restrict" }),
  fromObjectId: integer("from_object_id")
    .notNull()
    .references(() => objectsTable.id, { onDelete: "cascade" }),
  toObjectId: integer("to_object_id")
    .notNull()
    .references(() => objectsTable.id, { onDelete: "cascade" }),
  description: text("description"),
  strength: integer("strength").notNull().default(100),
  confidenceScore: integer("confidence_score").notNull().default(100),
  sourceSystem: text("source_system"),
  propertiesJson: jsonb("properties_json").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertLinkSchema = createInsertSchema(linksTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const selectLinkSchema = createSelectSchema(linksTable);

export type InsertLink = z.infer<typeof insertLinkSchema>;
export type SelectLink = typeof linksTable.$inferSelect;
