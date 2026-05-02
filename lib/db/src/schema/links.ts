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
import { objectsTable } from "./objects";

export const linksTable = pgTable("links", {
  id: serial("id").primaryKey(),
  linkTypeKey: text("link_type_key").notNull(),
  fromObjectId: integer("from_object_id")
    .notNull()
    .references(() => objectsTable.id, { onDelete: "cascade" }),
  toObjectId: integer("to_object_id")
    .notNull()
    .references(() => objectsTable.id, { onDelete: "cascade" }),
  properties: jsonb("properties").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertLinkSchema = createInsertSchema(linksTable).omit({
  id: true,
  createdAt: true,
});

export type InsertLink = z.infer<typeof insertLinkSchema>;
export type SelectLink = typeof linksTable.$inferSelect;
