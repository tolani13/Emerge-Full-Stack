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

export const objectsTable = pgTable("objects", {
  id: serial("id").primaryKey(),
  typeKey: text("type_key").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  status: text("status").notNull().default("active"),
  owner: text("owner"),
  tags: jsonb("tags").$type<string[]>().notNull().default([]),
  properties: jsonb("properties").$type<Record<string, unknown>>().notNull().default({}),
  riskScore: integer("risk_score").notNull().default(0),
  linkCount: integer("link_count").notNull().default(0),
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
