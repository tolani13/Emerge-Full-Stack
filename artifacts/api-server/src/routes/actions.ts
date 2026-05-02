/**
 * Audit Events + Workflow Actions routes.
 *
 * GET  /api/actions            — audit events (backward compat alias)
 * GET  /api/audit-events       — immutable audit log
 * GET  /api/audit-events/:id   — single audit event
 * GET  /api/action-types       — workflow action type definitions
 * GET  /api/workflow-actions   — workflow action queue
 * POST /api/workflow-actions   — submit a workflow action
 * POST /api/workflow-actions/:id/approve — approve pending action
 * POST /api/workflow-actions/:id/reject  — reject pending action
 * POST /api/workflow-actions/:id/execute — execute an approved action
 */
import { Router } from "express";
import { eq, desc, and } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";
import { writeAuditEvent } from "../services/auditService";
import { getObjectById } from "../services/objectService";

export const auditRouter = Router();
export const workflowRouter = Router();
export const actionTypesRouter = Router();

// ─── Audit Events ────────────────────────────────────────────────────────────

// GET /api/audit-events   (also aliased to GET /api/actions for back-compat)
const auditListHandler = async (req: any, res: any) => {
  const objectId  = req.query.objectId  ? parseInt(req.query.objectId  as string, 10) : undefined;
  const eventType = req.query.eventType as string | undefined;
  const actor     = req.query.actor     as string | undefined;
  const actionType = req.query.actionType as string | undefined; // back-compat alias
  const limit  = Math.min(parseInt((req.query.limit  as string) ?? "50",  10), 200);
  const offset = Math.max(parseInt((req.query.offset as string) ?? "0",   10), 0);

  const conditions = [];
  if (objectId  !== undefined) conditions.push(eq(schema.auditEventsTable.objectId,  objectId));
  if (eventType) conditions.push(eq(schema.auditEventsTable.eventType, eventType));
  if (actionType && !eventType) conditions.push(eq(schema.auditEventsTable.eventType, actionType));
  if (actor)     conditions.push(eq(schema.auditEventsTable.actor, actor));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select()
    .from(schema.auditEventsTable)
    .where(where)
    .orderBy(desc(schema.auditEventsTable.createdAt))
    .limit(limit)
    .offset(offset);

  // Add back-compat aliases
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
  requestedBy: z.string().min(1),
  payloadJson: z.record(z.unknown()).optional().default({}),
});

const ReviewBody = z.object({
  decision: z.enum(["approve", "reject"]),
  reviewedBy: z.string().min(1),
  notes: z.string().optional(),
});

workflowRouter.get("/", async (req, res) => {
  const status = req.query.status as string | undefined;
  const limit = Math.min(parseInt((req.query.limit as string) ?? "50", 10), 200);

  const conditions = [];
  if (status) conditions.push(eq(schema.workflowActionsTable.status, status));
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = await db
    .select()
    .from(schema.workflowActionsTable)
    .where(where)
    .orderBy(desc(schema.workflowActionsTable.createdAt))
    .limit(limit);

  // Enrich with action type names
  const actionTypes = await db.select().from(schema.actionTypesTable);
  const atMap = new Map(actionTypes.map((a) => [a.id, a]));

  const enriched = await Promise.all(
    rows.map(async (wa) => {
      const at = wa.actionTypeId ? atMap.get(wa.actionTypeId) : null;
      const obj = wa.targetObjectId ? await getObjectById(wa.targetObjectId) : null;
      return {
        ...wa,
        actionTypeName: at?.name ?? null,
        targetObjectName: obj?.name ?? null,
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

  const initialStatus = actionType.requiresReview ? "pending_review" : "approved";

  const [row] = await db
    .insert(schema.workflowActionsTable)
    .values({
      actionTypeId: actionType.id,
      targetObjectId: parsed.data.targetObjectId,
      requestedBy: parsed.data.requestedBy,
      payloadJson: parsed.data.payloadJson,
      status: initialStatus,
    })
    .returning();

  await writeAuditEvent({
    eventType: "action.submitted",
    summary: `Workflow action submitted: ${actionType.name} by ${parsed.data.requestedBy}`,
    actionId: row.id,
    objectId: parsed.data.targetObjectId,
  });

  res.status(201).json({ ...row, actionTypeName: actionType.name });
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
    .set({ status: newStatus, reviewedBy: parsed.data.reviewedBy, reviewedAt: new Date() })
    .where(eq(schema.workflowActionsTable.id, id))
    .returning();

  await writeAuditEvent({
    eventType: `action.${parsed.data.decision === "approve" ? "approved" : "rejected"}`,
    summary: `Workflow action ${newStatus} by ${parsed.data.reviewedBy}`,
    actionId: id,
  });

  res.json(updated);
});

workflowRouter.post("/:id/execute", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const [wa] = await db
    .select()
    .from(schema.workflowActionsTable)
    .where(eq(schema.workflowActionsTable.id, id));
  if (!wa) return res.status(404).json({ error: "Workflow action not found" });
  if (wa.status !== "approved") {
    return res.status(409).json({ error: `Cannot execute action in status: ${wa.status}` });
  }

  const [actionType] = wa.actionTypeId
    ? await db.select().from(schema.actionTypesTable).where(eq(schema.actionTypesTable.id, wa.actionTypeId))
    : [null];

  let resultJson: Record<string, unknown> = {};
  let newObjectStatus: string | null = null;

  if (wa.targetObjectId && actionType) {
    const before = await getObjectById(wa.targetObjectId);
    if (!before) return res.status(404).json({ error: "Target object not found" });

    const slug = actionType.slug;
    if (slug === "mark_machine_down")        newObjectStatus = "down";
    else if (slug === "restore_machine")     newObjectStatus = "active";
    else if (slug === "block_production_order") newObjectStatus = "blocked";
    else if (slug === "release_production_order") newObjectStatus = "active";
    else if (slug === "archive_object") {
      await db.update(schema.objectsTable).set({ lifecycleState: "archived", updatedAt: new Date() }).where(eq(schema.objectsTable.id, wa.targetObjectId));
    }

    if (newObjectStatus) {
      await db
        .update(schema.objectsTable)
        .set({ status: newObjectStatus, updatedAt: new Date() })
        .where(eq(schema.objectsTable.id, wa.targetObjectId));
      resultJson = { previousStatus: before.status, newStatus: newObjectStatus };
    }
  }

  const [completed] = await db
    .update(schema.workflowActionsTable)
    .set({ status: "completed", resultJson, completedAt: new Date() })
    .where(eq(schema.workflowActionsTable.id, id))
    .returning();

  await writeAuditEvent({
    eventType: "action.executed",
    summary: `Executed: ${actionType?.name ?? "workflow action"} — ${JSON.stringify(resultJson)}`,
    actionId: id,
    objectId: wa.targetObjectId ?? undefined,
    after: resultJson,
  });

  res.json(completed);
});

export default auditRouter;
