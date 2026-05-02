import {
  pgTable,
  serial,
  text,
  boolean,
  integer,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { objectTypesTable } from "./objectTypes";

/**
 * link_types — defines every relationship category between objects.
 * from_object_type_id and to_object_type_id constrain which object types
 * may participate (NULL means "any type").
 */
export const linkTypesTable = pgTable("link_types", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  fromObjectTypeId: integer("from_object_type_id").references(() => objectTypesTable.id, {
    onDelete: "set null",
  }),
  toObjectTypeId: integer("to_object_type_id").references(() => objectTypesTable.id, {
    onDelete: "set null",
  }),
  cardinality: text("cardinality").notNull().default("many_to_many"),
  isDirectional: boolean("is_directional").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertLinkTypeSchema = createInsertSchema(linkTypesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const selectLinkTypeSchema = createSelectSchema(linkTypesTable);

export type InsertLinkType = z.infer<typeof insertLinkTypeSchema>;
export type SelectLinkType = typeof linkTypesTable.$inferSelect;
