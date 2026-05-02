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
import { actionTypesTable } from "./actionTypes";
import { objectsTable } from "./objects";

/**
 * actions — user-initiated workflow actions that modify ontology state.
 * Unlike audit_events (which are immutable records), actions have a
 * lifecycle: draft → pending_review → approved/rejected → completed/failed.
 *
 * High-impact actions (action_type.requires_review=true) require
 * a reviewer to approve before execution.
 */
export const workflowActionsTable = pgTable("workflow_actions", {
  id: serial("id").primaryKey(),
  actionTypeId: integer("action_type_id").references(() => actionTypesTable.id, {
    onDelete: "set null",
  }),
  targetObjectId: integer("target_object_id").references(() => objectsTable.id, {
    onDelete: "set null",
  }),
  status: text("status").notNull().default("pending_review"),
  requestedBy: text("requested_by").notNull(),
  reviewedBy: text("reviewed_by"),
  payloadJson: jsonb("payload_json").$type<Record<string, unknown>>().notNull().default({}),
  resultJson: jsonb("result_json").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const insertWorkflowActionSchema = createInsertSchema(workflowActionsTable).omit({
  id: true,
  createdAt: true,
  reviewedAt: true,
  completedAt: true,
});

export const selectWorkflowActionSchema = createSelectSchema(workflowActionsTable);

export type InsertWorkflowAction = z.infer<typeof insertWorkflowActionSchema>;
export type SelectWorkflowAction = typeof workflowActionsTable.$inferSelect;
