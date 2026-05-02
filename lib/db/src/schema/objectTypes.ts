import {
  pgTable,
  serial,
  text,
  boolean,
  jsonb,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { z } from "zod/v4";

/**
 * object_types — defines every category of operational entity in the ontology.
 * These are system-defined (is_system_type=true) or user-created types.
 * Each object instance in `objects` references one type here.
 */
export const objectTypesTable = pgTable("object_types", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  category: text("category"),
  icon: text("icon"),
  color: text("color").notNull().default("#6B7280"),
  propertySchema: jsonb("property_schema").$type<Record<string, unknown>>().default({}),
  isSystemType: boolean("is_system_type").notNull().default(true),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertObjectTypeSchema = createInsertSchema(objectTypesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const selectObjectTypeSchema = createSelectSchema(objectTypesTable);

export type InsertObjectType = z.infer<typeof insertObjectTypeSchema>;
export type SelectObjectType = typeof objectTypesTable.$inferSelect;
