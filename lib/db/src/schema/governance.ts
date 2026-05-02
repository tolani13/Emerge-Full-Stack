import {
  pgTable,
  serial,
  text,
  integer,
  jsonb,
  timestamp,
  boolean,
} from "drizzle-orm/pg-core";
import { createInsertSchema, createSelectSchema } from "drizzle-zod";
import { objectsTable } from "./objects";
import { linksTable } from "./links";

/**
 * governance_flags — issues detected by the governance scan engine.
 *
 * severity: critical | high | medium | low | informational
 * category: duplicate | incomplete | stale | low_confidence | topology | governance | data_quality
 * status: open | reviewed | snoozed | resolved | dismissed
 *
 * The scan engine uses (category + fingerprintKey) as a uniqueness key so
 * re-running the scan never creates duplicates for the same open issue.
 */
export const governanceFlagsTable = pgTable("governance_flags", {
  id: serial("id").primaryKey(),
  severity: text("severity").notNull().default("medium"),
  category: text("category").notNull(),
  title: text("title").notNull(),
  explanation: text("explanation").notNull(),
  suggestedRemediation: text("suggested_remediation").notNull(),
  status: text("status").notNull().default("open"),
  owner: text("owner"),
  affectedObjectId: integer("affected_object_id").references(() => objectsTable.id, { onDelete: "set null" }),
  affectedLinkId: integer("affected_link_id").references(() => linksTable.id, { onDelete: "set null" }),
  affectedObjectName: text("affected_object_name"),
  affectedTypeKey: text("affected_type_key"),
  fingerprintKey: text("fingerprint_key").notNull(),
  detectionRule: text("detection_rule").notNull(),
  metaJson: jsonb("meta_json").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  snoozedUntil: timestamp("snoozed_until", { withTimezone: true }),
});

export const insertGovernanceFlagSchema = createInsertSchema(governanceFlagsTable).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});
export const selectGovernanceFlagSchema = createSelectSchema(governanceFlagsTable);

/**
 * governance_proposals — bundles of governance flags proposed for cleanup.
 *
 * status: draft | pending_review | approved | rejected | completed
 */
export const governanceProposalsTable = pgTable("governance_proposals", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  proposedBy: text("proposed_by").notNull().default("system"),
  reviewer: text("reviewer"),
  status: text("status").notNull().default("draft"),
  riskLevel: text("risk_level").notNull().default("low"),
  proposedChanges: text("proposed_changes"),
  metaJson: jsonb("meta_json").$type<Record<string, unknown>>().notNull().default({}),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
  completedAt: timestamp("completed_at", { withTimezone: true }),
});

export const insertGovernanceProposalSchema = createInsertSchema(governanceProposalsTable).omit({
  id: true, createdAt: true, updatedAt: true,
});
export const selectGovernanceProposalSchema = createSelectSchema(governanceProposalsTable);

/**
 * governance_proposal_items — junction between proposals and flags.
 */
export const governanceProposalItemsTable = pgTable("governance_proposal_items", {
  id: serial("id").primaryKey(),
  proposalId: integer("proposal_id").notNull().references(() => governanceProposalsTable.id, { onDelete: "cascade" }),
  flagId: integer("flag_id").notNull().references(() => governanceFlagsTable.id, { onDelete: "cascade" }),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
