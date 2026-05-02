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
 * imports — tracks every data import operation.
 * Each import gets a header record here, with individual rows
 * tracked in import_rows.
 */
export const importsTable = pgTable("imports", {
  id: serial("id").primaryKey(),
  importType: text("import_type").notNull(),
  filename: text("filename"),
  status: text("status").notNull().default("pending"),
  rowsReceived: integer("rows_received").notNull().default(0),
  rowsValid: integer("rows_valid").notNull().default(0),
  rowsInvalid: integer("rows_invalid").notNull().default(0),
  errorJson: jsonb("error_json").$type<Record<string, unknown>>(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

/**
 * import_rows — each individual row within an import.
 * raw_json = the original CSV row as parsed.
 * normalized_json = the transformed version ready to insert.
 */
export const importRowsTable = pgTable("import_rows", {
  id: serial("id").primaryKey(),
  importId: integer("import_id")
    .notNull()
    .references(() => importsTable.id, { onDelete: "cascade" }),
  rowNumber: integer("row_number").notNull(),
  status: text("status").notNull().default("pending"),
  rawJson: jsonb("raw_json").$type<Record<string, unknown>>(),
  normalizedJson: jsonb("normalized_json").$type<Record<string, unknown>>(),
  errorMessage: text("error_message"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const insertImportSchema = createInsertSchema(importsTable).omit({
  id: true,
  createdAt: true,
  completedAt: true,
});

export const insertImportRowSchema = createInsertSchema(importRowsTable).omit({
  id: true,
  createdAt: true,
});

export const selectImportSchema = createSelectSchema(importsTable);
export const selectImportRowSchema = createSelectSchema(importRowsTable);

export type InsertImport = z.infer<typeof insertImportSchema>;
export type InsertImportRow = z.infer<typeof insertImportRowSchema>;
export type SelectImport = typeof importsTable.$inferSelect;
export type SelectImportRow = typeof importRowsTable.$inferSelect;
