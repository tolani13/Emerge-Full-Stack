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
 * action_types — defines every controlled operation a user can invoke
 * that modifies ontology state. Actions may require a review step
 * before execution (requiresReview=true), enabling a maker-checker
 * workflow for high-impact changes.
 */
export const actionTypesTable = pgTable("action_types", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  targetObjectTypeId: integer("target_object_type_id").references(
    () => objectTypesTable.id,
    { onDelete: "set null" }
  ),
  requiresReview: boolean("requires_review").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertActionTypeSchema = createInsertSchema(actionTypesTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const selectActionTypeSchema = createSelectSchema(actionTypesTable);

export type InsertActionType = z.infer<typeof insertActionTypeSchema>;
export type SelectActionType = typeof actionTypesTable.$inferSelect;
