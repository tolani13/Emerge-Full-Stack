/**
 * Workflow Studio API
 *
 * GET  /api/workflows                  — list all workflow definitions
 * POST /api/workflows                  — create a new workflow
 * GET  /api/workflows/:id              — get workflow detail
 * PATCH /api/workflows/:id             — update workflow
 * POST /api/workflows/:id/run          — run workflow (generate tasks)
 * GET  /api/workflows/:id/tasks        — tasks for a specific workflow
 * GET  /api/workflow-tasks             — all tasks (inbox view)
 * PATCH /api/workflow-tasks/:id        — update task fields (owner, status, etc.)
 * POST /api/workflow-tasks/:id/complete — complete a task
 * POST /api/workflow-tasks/:id/dismiss  — dismiss a task
 * GET  /api/workflow-tasks/summary     — inbox summary metrics
 */

import { Router } from "express";
import { and, desc, eq, inArray, ilike, or } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";
import { writeAuditEvent } from "../services/auditService";
import { runWorkflow, ensureWorkflowTemplates, getWorkflowInboxSummary } from "../services/workflowService";

const router = Router();
const taskRouter = Router();

// ── GET /api/workflows ────────────────────────────────────────────────────────

router.get("/", async (req, res) => {
  await ensureWorkflowTemplates();

  const q = req.query as Record<string, string>;
  const rows = await db.select().from(schema.workflowDefinitionsTable)
    .orderBy(desc(schema.workflowDefinitionsTable.updatedAt));

  // Attach open task counts
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return res.json([]);

  const taskCounts = await db
    .select({
      workflowId: schema.workflowTasksTable.workflowId,
    })
    .from(schema.workflowTasksTable)
    .where(and(
      inArray(schema.workflowTasksTable.workflowId, ids),
      inArray(schema.workflowTasksTable.status, ["open", "in_progress", "waiting_review"])
    ));

  const countMap: Record<number, number> = {};
  taskCounts.forEach((t) => { countMap[t.workflowId] = (countMap[t.workflowId] ?? 0) + 1; });

  return res.json(rows.map((r) => ({
    ...r,
    openTaskCount: countMap[r.id] ?? 0,
  })));
});

// ── POST /api/workflows ────────────────────────────────────────────────────────

const createWorkflowSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  sourceType: z.string().min(1),
  filterConfigJson: z.record(z.unknown()).optional().default({}),
  visibleFieldsJson: z.array(z.string()).optional().default([]),
  allowedActionsJson: z.array(z.string()).optional().default([]),
  escalationRulesJson: z.record(z.unknown()).optional().default({}),
  status: z.enum(["active", "paused", "archived"]).optional().default("active"),
  owner: z.string().optional(),
});

router.post("/", async (req, res) => {
  const parsed = createWorkflowSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body", details: parsed.error.flatten() });

  const [row] = await db.insert(schema.workflowDefinitionsTable)
    .values({ ...parsed.data, isTemplate: false })
    .returning();

  await writeAuditEvent({
    eventType: "workflow.created",
    summary: `Workflow "${row.name}" created (sourceType: ${row.sourceType}).`,
    actor: (req.body.actor as string) ?? "user",
  });

  return res.status(201).json(row);
});

// ── GET /api/workflows/:id ─────────────────────────────────────────────────────

router.get("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const [wf] = await db.select().from(schema.workflowDefinitionsTable)
    .where(eq(schema.workflowDefinitionsTable.id, id));
  if (!wf) return res.status(404).json({ error: "Not found" });

  const tasks = await db.select().from(schema.workflowTasksTable)
    .where(eq(schema.workflowTasksTable.workflowId, id))
    .orderBy(desc(schema.workflowTasksTable.createdAt))
    .limit(5);

  return res.json({ ...wf, recentTasks: tasks });
});

// ── PATCH /api/workflows/:id ───────────────────────────────────────────────────

const updateWorkflowSchema = z.object({
  name: z.string().optional(),
  description: z.string().optional(),
  sourceType: z.string().optional(),
  filterConfigJson: z.record(z.unknown()).optional(),
  visibleFieldsJson: z.array(z.string()).optional(),
  allowedActionsJson: z.array(z.string()).optional(),
  escalationRulesJson: z.record(z.unknown()).optional(),
  status: z.enum(["active", "paused", "archived"]).optional(),
  owner: z.string().optional(),
});

router.patch("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const parsed = updateWorkflowSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const [updated] = await db.update(schema.workflowDefinitionsTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(schema.workflowDefinitionsTable.id, id))
    .returning();

  if (!updated) return res.status(404).json({ error: "Not found" });

  await writeAuditEvent({
    eventType: "workflow.updated",
    summary: `Workflow "${updated.name}" updated.`,
    actor: (req.body.actor as string) ?? "user",
  });

  return res.json(updated);
});

// ── POST /api/workflows/:id/run ────────────────────────────────────────────────

router.post("/:id/run", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const result = await runWorkflow(id, (req.body?.actor as string) ?? "user");
  return res.json({ success: true, ...result });
});

// ── GET /api/workflows/:id/tasks ──────────────────────────────────────────────

router.get("/:id/tasks", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const q = req.query as Record<string, string>;
  const limit = Math.min(parseInt(q.limit ?? "100", 10), 500);
  const offset = Math.max(parseInt(q.offset ?? "0", 10), 0);
  const statusFilter = q.status ? q.status.split(",") : ["open", "in_progress", "waiting_review"];

  const conditions: any[] = [
    eq(schema.workflowTasksTable.workflowId, id),
    inArray(schema.workflowTasksTable.status, statusFilter),
  ];
  if (q.severity) conditions.push(inArray(schema.workflowTasksTable.severity, q.severity.split(",")));

  const tasks = await db.select().from(schema.workflowTasksTable).where(and(...conditions))
    .orderBy(desc(schema.workflowTasksTable.createdAt))
    .limit(limit).offset(offset);

  return res.json({ tasks, total: tasks.length });
});

// ── GET /api/workflow-tasks/summary ───────────────────────────────────────────

taskRouter.get("/summary", async (_req, res) => {
  const summary = await getWorkflowInboxSummary();
  return res.json(summary);
});

// ── GET /api/workflow-tasks ────────────────────────────────────────────────────

taskRouter.get("/", async (req, res) => {
  const q = req.query as Record<string, string>;
  const limit = Math.min(parseInt(q.limit ?? "100", 10), 500);
  const offset = Math.max(parseInt(q.offset ?? "0", 10), 0);
  const statusFilter = q.status ? q.status.split(",") : ["open", "in_progress", "waiting_review"];

  const conditions: any[] = [inArray(schema.workflowTasksTable.status, statusFilter)];
  if (q.severity) conditions.push(inArray(schema.workflowTasksTable.severity, q.severity.split(",")));
  if (q.workflowId) conditions.push(eq(schema.workflowTasksTable.workflowId, parseInt(q.workflowId, 10)));
  if (q.sourceType) conditions.push(inArray(schema.workflowTasksTable.sourceRecordType, q.sourceType.split(",")));
  if (q.owner) conditions.push(eq(schema.workflowTasksTable.owner, q.owner));
  if (q.search) {
    const term = `%${q.search.trim()}%`;
    conditions.push(or(
      ilike(schema.workflowTasksTable.title, term),
      ilike(schema.workflowTasksTable.explanation, term),
    ));
  }

  const tasks = await db.select().from(schema.workflowTasksTable)
    .where(and(...conditions))
    .orderBy(desc(schema.workflowTasksTable.createdAt))
    .limit(limit).offset(offset);

  // Attach workflow names
  const wfIds = [...new Set(tasks.map((t) => t.workflowId))];
  const wfRows = wfIds.length > 0
    ? await db.select({ id: schema.workflowDefinitionsTable.id, name: schema.workflowDefinitionsTable.name })
        .from(schema.workflowDefinitionsTable)
        .where(inArray(schema.workflowDefinitionsTable.id, wfIds))
    : [];
  const wfMap: Record<number, string> = {};
  wfRows.forEach((w) => { wfMap[w.id] = w.name; });

  return res.json({
    tasks: tasks.map((t) => ({ ...t, workflowName: wfMap[t.workflowId] ?? "Unknown" })),
    total: tasks.length,
  });
});

// ── PATCH /api/workflow-tasks/:id ─────────────────────────────────────────────

const updateTaskSchema = z.object({
  status: z.enum(["open", "in_progress", "waiting_review", "completed", "dismissed"]).optional(),
  owner: z.string().optional(),
  dueDate: z.string().optional(),
  actor: z.string().optional(),
});

taskRouter.patch("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const parsed = updateTaskSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: "Invalid body" });

  const { actor, ...updates } = parsed.data;
  const updatePayload: Record<string, unknown> = { ...updates, updatedAt: new Date() };
  if (updates.dueDate) updatePayload.dueDate = new Date(updates.dueDate);

  const [updated] = await db.update(schema.workflowTasksTable)
    .set(updatePayload as any)
    .where(eq(schema.workflowTasksTable.id, id))
    .returning();

  if (!updated) return res.status(404).json({ error: "Not found" });

  if (updates.status) {
    await writeAuditEvent({
      eventType: "workflow_task.status_changed",
      summary: `Task #${id} status changed to "${updates.status}".`,
      actor: actor ?? "user",
    });
  }
  if (updates.owner) {
    await writeAuditEvent({
      eventType: "workflow_task.owner_assigned",
      summary: `Task #${id} assigned to "${updates.owner}".`,
      actor: actor ?? "user",
    });
  }

  return res.json(updated);
});

// ── POST /api/workflow-tasks/:id/complete ─────────────────────────────────────

taskRouter.post("/:id/complete", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const [updated] = await db.update(schema.workflowTasksTable)
    .set({ status: "completed", completedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.workflowTasksTable.id, id))
    .returning();

  if (!updated) return res.status(404).json({ error: "Not found" });

  await writeAuditEvent({
    eventType: "workflow_task.completed",
    summary: `Task #${id} "${updated.title}" completed.`,
    actor: (req.body?.actor as string) ?? "user",
  });

  return res.json(updated);
});

// ── POST /api/workflow-tasks/:id/dismiss ──────────────────────────────────────

taskRouter.post("/:id/dismiss", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });

  const [updated] = await db.update(schema.workflowTasksTable)
    .set({ status: "dismissed", updatedAt: new Date() })
    .where(eq(schema.workflowTasksTable.id, id))
    .returning();

  if (!updated) return res.status(404).json({ error: "Not found" });

  await writeAuditEvent({
    eventType: "workflow_task.dismissed",
    summary: `Task #${id} dismissed.`,
    actor: (req.body?.actor as string) ?? "user",
  });

  return res.json(updated);
});

export { taskRouter };
export default router;
