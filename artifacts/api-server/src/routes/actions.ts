/**
 * Audit Events + Workflow Actions routes.
 *
 * GET  /api/audit-events         — immutable audit log (filtered)
 * GET  /api/audit-events/:id     — single audit event
 * GET  /api/action-types         — workflow action type definitions
 * GET  /api/workflow-actions     — workflow action queue
 * POST /api/workflow-actions     — submit a workflow action
 * POST /api/workflow-actions/:id/review  — approve or reject
 * POST /api/workflow-actions/:id/execute — execute an approved action
 */
import { Router } from "express";
import { eq, desc, and, gte, lte, or, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";
import { writeAuditEvent } from "../services/auditService";
import { getObjectById } from "../services/objectService";

export const auditRouter = Router();
export const workflowRouter = Router();
export const actionTypesRouter = Router();

// ─── Audit Events ────────────────────────────────────────────────────────────

const auditListHandler = async (req: any, res: any) => {
  const objectId   = req.query.objectId  ? parseInt(req.query.objectId  as string, 10) : undefined;
  const eventType  = req.query.eventType as string | undefined;
  const actor      = req.query.actor     as string | undefined;
  const actionType = req.query.actionType as string | undefined;
  const dateFrom   = req.query.dateFrom  as string | undefined;
  const dateTo     = req.query.dateTo    as string | undefined;
  const limit  = Math.min(parseInt((req.query.limit  as string) ?? "50",  10), 200);
  const offset = Math.max(parseInt((req.query.offset as string) ?? "0",   10), 0);

  const conditions: any[] = [];
  if (objectId  !== undefined) conditions.push(eq(schema.auditEventsTable.objectId, objectId));
  if (eventType) conditions.push(eq(schema.auditEventsTable.eventType, eventType));
  if (actionType && !eventType) conditions.push(eq(schema.auditEventsTable.eventType, actionType));
  if (actor)    conditions.push(eq(schema.auditEventsTable.actor, actor));
  if (dateFrom) conditions.push(gte(schema.auditEventsTable.createdAt, new Date(dateFrom)));
  if (dateTo)   conditions.push(lte(schema.auditEventsTable.createdAt, new Date(dateTo)));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select()
    .from(schema.auditEventsTable)
    .where(where)
    .orderBy(desc(schema.auditEventsTable.createdAt))
    .limit(limit)
    .offset(offset);

  const enriched = rows.map((r) => ({
    ...r,
    actionType: r.eventType,
    description: r.summary,
    metadata: r.afterJson ?? {},
  }));

  res.json(enriched);
};

auditRouter.get("/", auditListHandler);

auditRouter.get("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
  const rows = await db
    .select()
    .from(schema.auditEventsTable)
    .where(eq(schema.auditEventsTable.id, id));
  if (!rows[0]) return res.status(404).json({ error: "Audit event not found" });
  res.json({ ...rows[0], actionType: rows[0].eventType, description: rows[0].summary });
});

// ─── Action Types ─────────────────────────────────────────────────────────────

actionTypesRouter.get("/", async (_req, res) => {
  const types = await db
    .select()
    .from(schema.actionTypesTable)
    .orderBy(schema.actionTypesTable.name);
  res.json(types);
});

// ─── Workflow Actions ─────────────────────────────────────────────────────────

const CreateWorkflowActionBody = z.object({
  actionTypeSlug: z.string().min(1),
  targetObjectId: z.number().int().positive(),
  requestedBy: z.string().min(1).default("operator"),
  payloadJson: z.record(z.unknown()).optional().default({}),
});

const ReviewBody = z.object({
  decision: z.enum(["approve", "reject"]),
  reviewedBy: z.string().min(1),
  notes: z.string().optional(),
});

workflowRouter.get("/", async (req, res) => {
  const status = req.query.status as string | undefined;
  const limit  = Math.min(parseInt((req.query.limit  as string) ?? "50", 10), 200);
  const offset = Math.max(parseInt((req.query.offset as string) ?? "0",  10), 0);

  const conditions: any[] = [];
  if (status) conditions.push(eq(schema.workflowActionsTable.status, status));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select()
    .from(schema.workflowActionsTable)
    .where(where)
    .orderBy(desc(schema.workflowActionsTable.createdAt))
    .limit(limit)
    .offset(offset);

  const actionTypes = await db.select().from(schema.actionTypesTable);
  const atMap = new Map(actionTypes.map((a) => [a.id, a]));

  const enriched = await Promise.all(
    rows.map(async (wa) => {
      const at  = wa.actionTypeId ? atMap.get(wa.actionTypeId) : null;
      const obj = wa.targetObjectId ? await getObjectById(wa.targetObjectId) : null;
      return {
        ...wa,
        actionTypeName: at?.name ?? null,
        actionTypeSlug: at?.slug ?? null,
        requiresReview: at?.requiresReview ?? null,
        targetObjectName: obj?.name ?? null,
        targetObjectType: obj?.objectTypeSlug ?? null,
      };
    })
  );

  res.json(enriched);
});

workflowRouter.post("/", async (req, res) => {
  const parsed = CreateWorkflowActionBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const [actionType] = await db
    .select()
    .from(schema.actionTypesTable)
    .where(eq(schema.actionTypesTable.slug, parsed.data.actionTypeSlug));
  if (!actionType) return res.status(400).json({ error: `Unknown action type: ${parsed.data.actionTypeSlug}` });

  const targetObj = await getObjectById(parsed.data.targetObjectId);
  if (!targetObj) return res.status(404).json({ error: "Target object not found" });

  const initialStatus = actionType.requiresReview ? "pending_review" : "approved";

  const [row] = await db
    .insert(schema.workflowActionsTable)
    .values({
      actionTypeId: actionType.id,
      targetObjectId: parsed.data.targetObjectId,
      requestedBy: parsed.data.requestedBy,
      payloadJson: parsed.data.payloadJson ?? {},
      status: initialStatus,
    })
    .returning();

  await writeAuditEvent({
    eventType: "action.submitted",
    summary: `Action submitted: "${actionType.name}" on "${targetObj.name}" by ${parsed.data.requestedBy}`,
    actionId: row.id,
    objectId: parsed.data.targetObjectId,
  });

  res.status(201).json({
    ...row,
    actionTypeName: actionType.name,
    actionTypeSlug: actionType.slug,
    requiresReview: actionType.requiresReview,
    targetObjectName: targetObj.name,
    targetObjectType: targetObj.objectTypeSlug,
  });
});

workflowRouter.post("/:id/review", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const parsed = ReviewBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const [existing] = await db
    .select()
    .from(schema.workflowActionsTable)
    .where(eq(schema.workflowActionsTable.id, id));
  if (!existing) return res.status(404).json({ error: "Workflow action not found" });
  if (existing.status !== "pending_review") {
    return res.status(409).json({ error: `Cannot review action in status: ${existing.status}` });
  }

  const newStatus = parsed.data.decision === "approve" ? "approved" : "rejected";
  const [updated] = await db
    .update(schema.workflowActionsTable)
    .set({
      status: newStatus,
      reviewedBy: parsed.data.reviewedBy,
      reviewedAt: new Date(),
      payloadJson: {
        ...((existing.payloadJson as Record<string, unknown>) ?? {}),
        reviewNotes: parsed.data.notes ?? null,
      },
    })
    .where(eq(schema.workflowActionsTable.id, id))
    .returning();

  await writeAuditEvent({
    eventType: parsed.data.decision === "approve" ? "action.approved" : "action.rejected",
    summary: `Action #${id} ${newStatus} by ${parsed.data.reviewedBy}${parsed.data.notes ? `: ${parsed.data.notes}` : ""}`,
    actionId: id,
    objectId: existing.targetObjectId ?? undefined,
    actor: parsed.data.reviewedBy,
  });

  res.json(updated);
});

// ─── Execute Engine ───────────────────────────────────────────────────────────

async function executeActionBehavior(
  slug: string,
  targetObjectId: number,
  payload: Record<string, unknown>,
  actionId: number,
  requestedBy: string
): Promise<{ resultJson: Record<string, unknown>; auditSummary: string }> {
  const before = await getObjectById(targetObjectId);
  if (!before) throw new Error("Target object not found");

  let resultJson: Record<string, unknown> = { targetObjectId, targetObjectName: before.name };
  let auditSummary = "";

  switch (slug) {

    // 1. Mark Machine Down
    case "mark_machine_down": {
      if (before.objectTypeSlug !== "machine") throw new Error("Target must be a Machine");
      const prev = before.status;
      await db.update(schema.objectsTable)
        .set({ status: "down", updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      const downstream = await getDownstreamObjects(targetObjectId);
      resultJson = { previousStatus: prev, newStatus: "down", affectedObjects: downstream };
      auditSummary = `Machine marked DOWN: "${before.name}" (was: ${prev}). ${downstream.length} downstream object(s) affected.`;
      break;
    }

    // 2. Restore Machine
    case "restore_machine": {
      if (before.objectTypeSlug !== "machine") throw new Error("Target must be a Machine");
      const prev = before.status;
      await db.update(schema.objectsTable)
        .set({ status: "active", updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      resultJson = { previousStatus: prev, newStatus: "active" };
      auditSummary = `Machine restored to ACTIVE: "${before.name}" (was: ${prev})`;
      break;
    }

    // 3. Block Production Order
    case "block_production_order": {
      if (!["production_order", "work_order"].includes(before.objectTypeSlug ?? ""))
        throw new Error("Target must be a Production Order or Work Order");
      const prev = before.status;
      await db.update(schema.objectsTable)
        .set({ status: "blocked", updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      resultJson = { previousStatus: prev, newStatus: "blocked" };
      auditSummary = `Production order BLOCKED: "${before.name}" (was: ${prev})`;
      break;
    }

    // 4. Release Production Order
    case "release_production_order": {
      if (!["production_order", "work_order"].includes(before.objectTypeSlug ?? ""))
        throw new Error("Target must be a Production Order or Work Order");
      const prev = before.status;
      await db.update(schema.objectsTable)
        .set({ status: "active", updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      resultJson = { previousStatus: prev, newStatus: "active" };
      auditSummary = `Production order RELEASED: "${before.name}" (was: ${prev})`;
      break;
    }

    // 5. Escalate Risk
    case "escalate_risk": {
      if (before.objectTypeSlug !== "risk") throw new Error("Target must be a Risk");
      const prevPriority = before.priority;
      const prevStatus   = before.status;
      await db.update(schema.objectsTable)
        .set({ priority: "critical", status: "active", updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      resultJson = { previousPriority: prevPriority, newPriority: "critical", previousStatus: prevStatus, newStatus: "active" };
      auditSummary = `Risk ESCALATED to critical: "${before.name}" (priority was: ${prevPriority})`;
      break;
    }

    // 6. Resolve Risk
    case "resolve_risk": {
      if (before.objectTypeSlug !== "risk") throw new Error("Target must be a Risk");
      const prev = before.status;
      await db.update(schema.objectsTable)
        .set({ status: "complete", lifecycleState: "archived", updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      resultJson = { previousStatus: prev, newStatus: "complete", lifecycleState: "archived" };
      auditSummary = `Risk RESOLVED: "${before.name}" — marked complete and archived`;
      break;
    }

    // 7. Assign Owner
    case "assign_owner": {
      const newOwner = payload.owner as string;
      if (!newOwner) throw new Error("payload.owner is required");
      const prevOwner = before.owner;
      await db.update(schema.objectsTable)
        .set({ owner: newOwner, updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      resultJson = { previousOwner: prevOwner, newOwner };
      auditSummary = `Owner assigned on "${before.name}": ${prevOwner ?? "none"} → ${newOwner}`;
      break;
    }

    // 8. Add Supplier Dependency
    case "add_supplier_dependency": {
      if (!["material", "purchased_component"].includes(before.objectTypeSlug ?? ""))
        throw new Error("Target must be a Material or Purchased Component");
      const supplierObjectId = payload.supplierObjectId as number;
      if (!supplierObjectId) throw new Error("payload.supplierObjectId is required");
      const supplier = await getObjectById(supplierObjectId);
      if (!supplier) throw new Error("Supplier object not found");
      const [suppliesLinkType] = await db.select().from(schema.linkTypesTable)
        .where(eq(schema.linkTypesTable.slug, "supplies_to"));
      if (!suppliesLinkType) throw new Error("Link type 'supplies_to' not found");
      const [newLink] = await db.insert(schema.linksTable).values({
        linkTypeId: suppliesLinkType.id,
        fromObjectId: supplierObjectId,
        toObjectId: targetObjectId,
        confidence: 90,
        createdBy: requestedBy,
      }).returning();
      await writeAuditEvent({
        eventType: "link.created",
        summary: `Supplier link added: "${supplier.name}" → "${before.name}" via action #${actionId}`,
        actionId,
        objectId: targetObjectId,
        linkId: newLink.id,
        actor: requestedBy,
      });
      resultJson = { linkId: newLink.id, supplierObjectId, supplierName: supplier.name, targetName: before.name };
      auditSummary = `Supplier dependency added: "${supplier.name}" now supplies "${before.name}"`;
      break;
    }

    // 9. Approve Decision
    case "approve_decision": {
      if (before.objectTypeSlug !== "decision") throw new Error("Target must be a Decision");
      const prev = before.lifecycleState;
      await db.update(schema.objectsTable)
        .set({ lifecycleState: "approved", status: "active", updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      resultJson = { previousLifecycleState: prev, newLifecycleState: "approved", newStatus: "active" };
      auditSummary = `Decision APPROVED: "${before.name}" — lifecycle state set to approved`;
      break;
    }

    // 10. Archive Object
    case "archive_object": {
      const prev = before.lifecycleState;
      await db.update(schema.objectsTable)
        .set({ lifecycleState: "archived", updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, targetObjectId));
      resultJson = { previousLifecycleState: prev, newLifecycleState: "archived" };
      auditSummary = `Object ARCHIVED: "${before.name}" (${before.objectTypeSlug}) — record preserved`;
      break;
    }

    default:
      throw new Error(`No execution handler for action type: ${slug}`);
  }

  return { resultJson, auditSummary };
}

async function getDownstreamObjects(objectId: number): Promise<{ id: number; name: string; objectTypeSlug: string | null }[]> {
  const links = await db.select().from(schema.linksTable)
    .where(eq(schema.linksTable.fromObjectId, objectId));
  if (links.length === 0) return [];
  const ids = links.map((l) => l.toObjectId).filter(Boolean) as number[];
  if (ids.length === 0) return [];
  const objs = await db.select({
    id: schema.objectsTable.id,
    name: schema.objectsTable.name,
    objectTypeId: schema.objectsTable.objectTypeId,
  }).from(schema.objectsTable).where(inArray(schema.objectsTable.id, ids));
  return objs.map((o) => ({ id: o.id, name: o.name, objectTypeSlug: null }));
}

workflowRouter.post("/:id/execute", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const [wa] = await db
    .select()
    .from(schema.workflowActionsTable)
    .where(eq(schema.workflowActionsTable.id, id));
  if (!wa) return res.status(404).json({ error: "Workflow action not found" });
  if (wa.status !== "approved") {
    return res.status(409).json({ error: `Cannot execute action in status: ${wa.status}. Must be approved first.` });
  }
  if (!wa.targetObjectId) return res.status(400).json({ error: "Workflow action has no target object" });

  const [actionType] = wa.actionTypeId
    ? await db.select().from(schema.actionTypesTable).where(eq(schema.actionTypesTable.id, wa.actionTypeId))
    : [null];
  if (!actionType) return res.status(400).json({ error: "Action type not found" });

  try {
    const { resultJson, auditSummary } = await executeActionBehavior(
      actionType.slug,
      wa.targetObjectId,
      (wa.payloadJson as Record<string, unknown>) ?? {},
      id,
      wa.requestedBy
    );

    const [completed] = await db
      .update(schema.workflowActionsTable)
      .set({ status: "completed", resultJson, completedAt: new Date() })
      .where(eq(schema.workflowActionsTable.id, id))
      .returning();

    await writeAuditEvent({
      eventType: "action.executed",
      summary: auditSummary,
      actionId: id,
      objectId: wa.targetObjectId,
      before: { status: "approved" },
      after: resultJson,
      actor: wa.requestedBy,
    });

    res.json({ ...completed, resultJson, actionTypeName: actionType.name });
  } catch (err: any) {
    await db
      .update(schema.workflowActionsTable)
      .set({ status: "failed", resultJson: { error: err.message }, completedAt: new Date() })
      .where(eq(schema.workflowActionsTable.id, id));

    await writeAuditEvent({
      eventType: "action.failed",
      summary: `Action FAILED: "${actionType.name}" on object #${wa.targetObjectId} — ${err.message}`,
      actionId: id,
      objectId: wa.targetObjectId,
      actor: wa.requestedBy,
    });

    res.status(422).json({ error: err.message });
  }
});

export default auditRouter;
