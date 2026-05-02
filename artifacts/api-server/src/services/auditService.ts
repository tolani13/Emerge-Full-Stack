/**
 * auditService — writes immutable audit events.
 * Call after every state-changing operation.
 */
import { db } from "./db";
import { schema } from "./db";

export type AuditEventType =
  | "object.created"
  | "object.updated"
  | "object.deleted"
  | "object.status_changed"
  | "link.created"
  | "link.deleted"
  | "action.submitted"
  | "action.approved"
  | "action.rejected"
  | "action.executed"
  | "import.completed"
  | "seed.completed";

interface WriteAuditOpts {
  eventType: AuditEventType | string;
  summary: string;
  actor?: string;
  objectId?: number;
  linkId?: number;
  actionId?: number;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

export async function writeAuditEvent(opts: WriteAuditOpts) {
  await db.insert(schema.auditEventsTable).values({
    eventType: opts.eventType,
    actor: opts.actor ?? "system",
    summary: opts.summary,
    objectId: opts.objectId ?? null,
    linkId: opts.linkId ?? null,
    actionId: opts.actionId ?? null,
    beforeJson: opts.before ?? null,
    afterJson: opts.after ?? null,
  });
}
