/**
 * Ontology Governance Center API
 *
 * GET  /api/governance/summary
 * GET  /api/governance/flags
 * GET  /api/governance/flags/:id
 * POST /api/governance/scan
 * POST /api/governance/flags/:id/review
 * POST /api/governance/flags/:id/snooze
 * POST /api/governance/flags/:id/dismiss
 * POST /api/governance/flags/:id/resolve
 * POST /api/governance/flags/:id/assign-owner
 * GET  /api/governance/proposals
 * POST /api/governance/proposals
 * PATCH /api/governance/proposals/:id
 */
import { Router } from "express";
import { and, desc, eq, ilike, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";
import { writeAuditEvent } from "../services/auditService";
import { runGovernanceScan, getGovernanceSummary } from "../services/governanceService";

const router = Router();

// ── GET /api/governance/summary ───────────────────────────────────────────────

router.get("/summary", async (_req, res) => {
  const summary = await getGovernanceSummary();
  res.json(summary);
});

// ── GET /api/governance/flags ─────────────────────────────────────────────────

router.get("/flags", async (req, res) => {
  const q = req.query as Record<string, string>;
  const limit = Math.min(parseInt(q.limit ?? "100", 10), 500);
  const offset = Math.max(parseInt(q.offset ?? "0", 10), 0);

  const conditions: any[] = [];

  if (q.severity) conditions.push(inArray(schema.governanceFlagsTable.severity, q.severity.split(",")));
  if (q.category) conditions.push(inArray(schema.governanceFlagsTable.category, q.category.split(",")));
  if (q.status) {
    conditions.push(inArray(schema.governanceFlagsTable.status, q.status.split(",")));
  } else {
    conditions.push(inArray(schema.governanceFlagsTable.status, ["open", "reviewed", "snoozed"]));
  }
  if (q.typeKey) conditions.push(inArray(schema.governanceFlagsTable.affectedTypeKey, q.typeKey.split(",")));
  if (q.owner) conditions.push(eq(schema.governanceFlagsTable.owner, q.owner));
  if (q.search) {
    const term = `%${q.search.trim()}%`;
    conditions.push(
      or(
        ilike(schema.governanceFlagsTable.title, term),
        ilike(schema.governanceFlagsTable.explanation, term),
        ilike(schema.governanceFlagsTable.affectedObjectName, term),
      )
    );
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRows] = await Promise.all([
    db.select()
      .from(schema.governanceFlagsTable)
      .where(where)
      .orderBy(
        sql`CASE severity WHEN 'critical' THEN 1 WHEN 'high' THEN 2 WHEN 'medium' THEN 3 WHEN 'low' THEN 4 ELSE 5 END`,
        desc(schema.governanceFlagsTable.createdAt)
      )
      .limit(limit)
      .offset(offset),
    db.select({ count: sql<number>`cast(count(*) as int)` })
      .from(schema.governanceFlagsTable)
      .where(where),
  ]);

  res.json({ flags: rows, total: countRows[0]?.count ?? 0, limit, offset });
});

// ── GET /api/governance/flags/:id ─────────────────────────────────────────────

router.get("/flags/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const [flag] = await db.select().from(schema.governanceFlagsTable).where(eq(schema.governanceFlagsTable.id, id));
  if (!flag) return res.status(404).json({ error: "Flag not found" });

  let affectedObject = null;
  if (flag.affectedObjectId) {
    const [obj] = await db.select().from(schema.objectsTable).where(eq(schema.objectsTable.id, flag.affectedObjectId));
    affectedObject = obj ?? null;
  }

  let affectedLink = null;
  if (flag.affectedLinkId) {
    const [lnk] = await db.select().from(schema.linksTable).where(eq(schema.linksTable.id, flag.affectedLinkId));
    affectedLink = lnk ?? null;
  }

  const recentAuditEvents = await db.select()
    .from(schema.auditEventsTable)
    .where(
      flag.affectedObjectId
        ? eq(schema.auditEventsTable.objectId, flag.affectedObjectId)
        : sql`false`
    )
    .orderBy(desc(schema.auditEventsTable.createdAt))
    .limit(5);

  const proposalItems = await db.select()
    .from(schema.governanceProposalItemsTable)
    .where(eq(schema.governanceProposalItemsTable.flagId, id));

  res.json({ ...flag, affectedObject, affectedLink, recentAuditEvents, proposalItemCount: proposalItems.length });
});

// ── POST /api/governance/scan ─────────────────────────────────────────────────

router.post("/scan", async (req, res) => {
  const actor = (req.body?.actor as string) ?? "system";
  const result = await runGovernanceScan(actor);
  res.json({ success: true, ...result });
});

// ── Flag action helpers ───────────────────────────────────────────────────────

async function flagAction(
  req: any, res: any,
  action: "reviewed" | "snoozed" | "dismissed" | "resolved",
  auditEventType: string,
  auditSummaryFn: (flag: any) => string,
  extraUpdate?: (body: any) => Record<string, unknown>
) {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const [flag] = await db.select().from(schema.governanceFlagsTable).where(eq(schema.governanceFlagsTable.id, id));
  if (!flag) return res.status(404).json({ error: "Flag not found" });

  const updates: Record<string, unknown> = {
    status: action,
    updatedAt: new Date(),
    ...(action === "resolved" ? { resolvedAt: new Date() } : {}),
    ...(extraUpdate ? extraUpdate(req.body) : {}),
  };

  const [updated] = await db
    .update(schema.governanceFlagsTable)
    .set(updates as any)
    .where(eq(schema.governanceFlagsTable.id, id))
    .returning();

  await writeAuditEvent({
    eventType: auditEventType,
    actor: req.body?.actor ?? "user",
    summary: auditSummaryFn(flag),
    objectId: flag.affectedObjectId ?? undefined,
    after: { flagId: id, status: action },
  });

  res.json(updated);
}

router.post("/flags/:id/review", (req, res) =>
  flagAction(req, res, "reviewed", "governance.flag_reviewed",
    (f) => `Governance flag reviewed: "${f.title}"`)
);

router.post("/flags/:id/snooze", (req, res) => {
  const snoozeDays = parseInt(req.body?.days ?? "7", 10);
  const snoozedUntil = new Date(Date.now() + snoozeDays * 86_400_000);
  return flagAction(req, res, "snoozed", "governance.flag_snoozed",
    (f) => `Governance flag snoozed for ${snoozeDays} days: "${f.title}"`,
    () => ({ snoozedUntil })
  );
});

router.post("/flags/:id/dismiss", (req, res) =>
  flagAction(req, res, "dismissed", "governance.flag_dismissed",
    (f) => `Governance flag dismissed: "${f.title}"`)
);

router.post("/flags/:id/resolve", (req, res) =>
  flagAction(req, res, "resolved", "governance.flag_resolved",
    (f) => `Governance flag resolved: "${f.title}"`)
);

router.post("/flags/:id/assign-owner", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const owner = req.body?.owner as string;
  if (!owner?.trim()) return res.status(400).json({ error: "owner is required" });

  const [flag] = await db.select().from(schema.governanceFlagsTable).where(eq(schema.governanceFlagsTable.id, id));
  if (!flag) return res.status(404).json({ error: "Flag not found" });

  const [updated] = await db
    .update(schema.governanceFlagsTable)
    .set({ owner: owner.trim(), updatedAt: new Date() })
    .where(eq(schema.governanceFlagsTable.id, id))
    .returning();

  await writeAuditEvent({
    eventType: "governance.owner_assigned",
    actor: req.body?.actor ?? "user",
    summary: `Owner "${owner}" assigned to governance flag: "${flag.title}"`,
    objectId: flag.affectedObjectId ?? undefined,
    after: { flagId: id, owner },
  });

  res.json(updated);
});

// ── GET /api/governance/proposals ─────────────────────────────────────────────

router.get("/proposals", async (_req, res) => {
  const proposals = await db.select()
    .from(schema.governanceProposalsTable)
    .orderBy(desc(schema.governanceProposalsTable.createdAt));

  const withCounts = await Promise.all(proposals.map(async (p) => {
    const items = await db.select()
      .from(schema.governanceProposalItemsTable)
      .where(eq(schema.governanceProposalItemsTable.proposalId, p.id));
    return { ...p, flagCount: items.length };
  }));

  res.json(withCounts);
});

// ── POST /api/governance/proposals ───────────────────────────────────────────

const CreateProposalSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  proposedBy: z.string().default("user"),
  reviewer: z.string().optional(),
  riskLevel: z.enum(["low", "medium", "high", "critical"]).default("low"),
  proposedChanges: z.string().optional(),
  flagIds: z.array(z.number()).min(1).max(50),
});

router.post("/proposals", async (req, res) => {
  const parsed = CreateProposalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const { flagIds, ...proposalData } = parsed.data;

  const [proposal] = await db.insert(schema.governanceProposalsTable)
    .values({ ...proposalData, status: "draft" })
    .returning();

  await db.insert(schema.governanceProposalItemsTable).values(
    flagIds.map((flagId) => ({ proposalId: proposal.id, flagId }))
  );

  await writeAuditEvent({
    eventType: "governance.proposal_created",
    actor: parsed.data.proposedBy,
    summary: `Cleanup proposal created: "${proposal.name}" covering ${flagIds.length} governance flags.`,
    after: { proposalId: proposal.id, flagCount: flagIds.length },
  });

  res.status(201).json({ ...proposal, flagCount: flagIds.length });
});

// ── PATCH /api/governance/proposals/:id ──────────────────────────────────────

const UpdateProposalSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  reviewer: z.string().optional(),
  riskLevel: z.enum(["low", "medium", "high", "critical"]).optional(),
  proposedChanges: z.string().optional(),
  status: z.enum(["draft", "pending_review", "approved", "rejected", "completed"]).optional(),
  actor: z.string().optional(),
});

router.patch("/proposals/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const parsed = UpdateProposalSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const [existing] = await db.select().from(schema.governanceProposalsTable).where(eq(schema.governanceProposalsTable.id, id));
  if (!existing) return res.status(404).json({ error: "Proposal not found" });

  const { actor, status, ...rest } = parsed.data;
  const updates: Record<string, unknown> = { ...rest, updatedAt: new Date() };
  if (status) {
    updates.status = status;
    if (status === "approved" || status === "rejected") updates.reviewedAt = new Date();
    if (status === "completed") updates.completedAt = new Date();
  }

  const [updated] = await db
    .update(schema.governanceProposalsTable)
    .set(updates as any)
    .where(eq(schema.governanceProposalsTable.id, id))
    .returning();

  if (status) {
    const eventMap: Record<string, string> = {
      approved: "governance.proposal_approved",
      rejected: "governance.proposal_rejected",
      completed: "governance.proposal_completed",
      pending_review: "governance.proposal_submitted",
    };
    const eventType = eventMap[status] ?? "governance.proposal_updated";
    await writeAuditEvent({
      eventType,
      actor: actor ?? "user",
      summary: `Cleanup proposal "${existing.name}" status changed to "${status}".`,
      after: { proposalId: id, status },
    });
  }

  res.json(updated);
});

export default router;
