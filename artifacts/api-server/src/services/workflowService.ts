/**
 * workflowService — Workflow Studio runtime engine.
 *
 * Evaluates workflow definitions against live ontology data and generates
 * deduped, auditable task items for the operational work queue.
 *
 * Source types:
 *   ontology_objects  → objects table, filtered by typeKey/status/priority/riskScore
 *   risk_findings     → objects of type "risk"
 *   governance_flags  → governance_flags table
 *   actions           → workflow_actions table
 *   incidents         → objects of type "incident"
 *   decisions         → objects of type "decision"
 */

import { and, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { writeAuditEvent } from "./auditService";
import { getObjectTypeMap } from "./objectTypeService";

// ── Seed templates ─────────────────────────────────────────────────────────────

const SEED_TEMPLATES = [
  {
    name: "Machine Downtime Triage",
    description: "Work queue for machines in a down or blocked state. Surfaces affected orders and suggests routing alternatives.",
    sourceType: "ontology_objects",
    filterConfigJson: { typeKey: "machine", status: ["down", "blocked"] },
    visibleFieldsJson: ["name", "status", "location", "owner", "riskScore"],
    allowedActionsJson: ["assign_owner", "mark_in_progress", "create_action", "complete", "dismiss"],
    escalationRulesJson: { autoEscalateAfterDays: 1, escalateTo: "Plant Manager" },
    status: "active",
    isTemplate: true,
  },
  {
    name: "Blocked Order Review",
    description: "Production and sales orders in a blocked state. Connects each blocked order to the downstream risk exposure.",
    sourceType: "ontology_objects",
    filterConfigJson: { typeKey: ["production_order", "sales_order"], status: ["blocked", "delayed"] },
    visibleFieldsJson: ["name", "status", "priority", "owner", "riskScore"],
    allowedActionsJson: ["assign_owner", "mark_in_progress", "create_action", "complete", "dismiss"],
    escalationRulesJson: { autoEscalateAfterDays: 2, escalateTo: "Operations Lead" },
    status: "active",
    isTemplate: true,
  },
  {
    name: "Supplier Dependency Cleanup",
    description: "Supplier records with low confidence scores or missing qualification links. Review and remediate before they cause supply gaps.",
    sourceType: "ontology_objects",
    filterConfigJson: { typeKey: "supplier", confidenceScoreMax: 80 },
    visibleFieldsJson: ["name", "status", "confidenceScore", "owner"],
    allowedActionsJson: ["assign_owner", "mark_in_progress", "create_action", "complete", "dismiss"],
    escalationRulesJson: {},
    status: "active",
    isTemplate: true,
  },
  {
    name: "Missing Material Link Cleanup",
    description: "Governance flags for manufactured parts with no material links and materials with no supplier. Each flag is a supply chain gap.",
    sourceType: "governance_flags",
    filterConfigJson: { category: ["incomplete"], status: ["open", "reviewed"] },
    visibleFieldsJson: ["title", "severity", "category", "affectedObjectName", "owner"],
    allowedActionsJson: ["assign_owner", "mark_in_progress", "create_action", "complete", "dismiss"],
    escalationRulesJson: {},
    status: "active",
    isTemplate: true,
  },
  {
    name: "Risk Escalation Review",
    description: "Critical and high-severity risk objects that require owner assignment or mitigation action.",
    sourceType: "risk_findings",
    filterConfigJson: { severity: ["critical", "high"], status: ["open"] },
    visibleFieldsJson: ["name", "status", "priority", "owner", "riskScore"],
    allowedActionsJson: ["assign_owner", "mark_in_progress", "create_action", "complete", "dismiss"],
    escalationRulesJson: { autoEscalateAfterDays: 1, escalateTo: "Risk Officer" },
    status: "active",
    isTemplate: true,
  },
  {
    name: "Incident Resolution Review",
    description: "Open incidents requiring triage, owner assignment, and resolution tracking.",
    sourceType: "incidents",
    filterConfigJson: { status: ["active", "open"] },
    visibleFieldsJson: ["name", "status", "priority", "owner"],
    allowedActionsJson: ["assign_owner", "mark_in_progress", "create_action", "complete", "dismiss"],
    escalationRulesJson: { autoEscalateAfterDays: 3, escalateTo: "Site Manager" },
    status: "active",
    isTemplate: true,
  },
  {
    name: "Decision Approval Queue",
    description: "Workflow actions pending review. Surfaces each pending decision with context for the approver.",
    sourceType: "actions",
    filterConfigJson: { status: ["pending_review"] },
    visibleFieldsJson: ["status", "requestedBy", "createdAt"],
    allowedActionsJson: ["mark_in_progress", "create_action", "complete", "dismiss"],
    escalationRulesJson: { autoEscalateAfterDays: 2, escalateTo: "Approver" },
    status: "active",
    isTemplate: true,
  },
  {
    name: "Governance Cleanup Queue",
    description: "All open governance flags grouped for systematic remediation. Run after each governance scan to populate the work queue.",
    sourceType: "governance_flags",
    filterConfigJson: { status: ["open"] },
    visibleFieldsJson: ["title", "severity", "category", "affectedObjectName", "owner", "detectionRule"],
    allowedActionsJson: ["assign_owner", "mark_in_progress", "create_action", "complete", "dismiss"],
    escalationRulesJson: { autoEscalateAfterDays: 7, escalateTo: "Data Steward" },
    status: "active",
    isTemplate: true,
  },
] as const;

let _seeded = false;

export async function ensureWorkflowTemplates(): Promise<void> {
  if (_seeded) return;
  const existing = await db.select({ id: schema.workflowDefinitionsTable.id })
    .from(schema.workflowDefinitionsTable)
    .limit(1);
  if (existing.length === 0) {
    for (const t of SEED_TEMPLATES) {
      await db.insert(schema.workflowDefinitionsTable).values({
        name: t.name,
        description: t.description,
        sourceType: t.sourceType,
        filterConfigJson: t.filterConfigJson as Record<string, unknown>,
        visibleFieldsJson: t.visibleFieldsJson as unknown as string[],
        allowedActionsJson: t.allowedActionsJson as unknown as string[],
        escalationRulesJson: t.escalationRulesJson as Record<string, unknown>,
        status: t.status,
        isTemplate: t.isTemplate,
      });
    }
  }
  _seeded = true;
}

// ── Severity helpers ───────────────────────────────────────────────────────────

function riskScoreToSeverity(score: number): string {
  if (score >= 80) return "critical";
  if (score >= 60) return "high";
  if (score >= 40) return "medium";
  if (score >= 20) return "low";
  return "informational";
}

function priorityToSeverity(priority: string | null): string {
  const map: Record<string, string> = {
    critical: "critical", high: "high", urgent: "high",
    medium: "medium", normal: "medium",
    low: "low", informational: "informational",
  };
  return priority ? (map[priority.toLowerCase()] ?? "medium") : "medium";
}

// ── Source record loaders ──────────────────────────────────────────────────────

interface TaskSpec {
  sourceRecordType: string;
  sourceRecordId: number;
  title: string;
  explanation: string;
  severity: string;
  recommendedAction: string;
  meta: Record<string, unknown>;
}

async function loadOntologyObjectCandidates(
  filter: Record<string, unknown>
): Promise<TaskSpec[]> {
  const typeMap = await getObjectTypeMap();
  const typeKeyFilter = filter.typeKey
    ? (Array.isArray(filter.typeKey) ? filter.typeKey : [filter.typeKey]) as string[]
    : null;
  const statusFilter = filter.status
    ? (Array.isArray(filter.status) ? filter.status : [filter.status]) as string[]
    : null;
  const priorityFilter = filter.priority
    ? (Array.isArray(filter.priority) ? filter.priority : [filter.priority]) as string[]
    : null;
  const riskScoreMin = typeof filter.riskScoreMin === "number" ? filter.riskScoreMin : null;
  const confidenceScoreMax = typeof filter.confidenceScoreMax === "number" ? filter.confidenceScoreMax : null;

  const slugToId = new Map<string, number>();
  for (const [id, t] of typeMap.entries()) slugToId.set(t.slug, id);

  const conditions: any[] = [];
  if (typeKeyFilter) {
    const ids = typeKeyFilter.map((k) => slugToId.get(k)).filter(Boolean) as number[];
    if (ids.length > 0) conditions.push(inArray(schema.objectsTable.objectTypeId, ids));
    else return [];
  }
  if (statusFilter) conditions.push(inArray(schema.objectsTable.status, statusFilter));
  if (priorityFilter) conditions.push(inArray(schema.objectsTable.priority as any, priorityFilter));

  const rows = conditions.length > 0
    ? await db.select().from(schema.objectsTable).where(and(...conditions))
    : await db.select().from(schema.objectsTable);

  return rows
    .filter((r) => {
      if (riskScoreMin !== null && r.riskScore < riskScoreMin) return false;
      if (confidenceScoreMax !== null && r.confidenceScore > confidenceScoreMax) return false;
      return true;
    })
    .map((r) => {
      const typeKey = typeMap.get(r.objectTypeId)?.name ?? "Object";
      return {
        sourceRecordType: "ontology_objects",
        sourceRecordId: r.id,
        title: `${r.status?.toUpperCase()}: ${r.name}`,
        explanation: `${typeKey} "${r.name}" has status "${r.status}"${r.owner ? `, owner: ${r.owner}` : " with no owner assigned"}.`,
        severity: r.riskScore > 0 ? riskScoreToSeverity(r.riskScore) : priorityToSeverity(r.priority),
        recommendedAction: r.status === "down"
          ? "Assess repair timeline and identify routing alternatives."
          : r.status === "blocked"
          ? "Identify the blocking dependency and escalate for resolution."
          : "Review record and assign owner if missing.",
        meta: { name: r.name, status: r.status, typeKey: typeMap.get(r.objectTypeId)?.slug, riskScore: r.riskScore },
      };
    });
}

async function loadRiskFindingCandidates(
  filter: Record<string, unknown>
): Promise<TaskSpec[]> {
  const typeMap = await getObjectTypeMap();
  const riskTypeId = [...typeMap.entries()].find(([, t]) => t.slug === "risk")?.[0];
  if (!riskTypeId) return [];

  const statusFilter = filter.status
    ? (Array.isArray(filter.status) ? filter.status : [filter.status]) as string[]
    : ["active", "open"];
  const severityFilter = filter.severity as string[] | undefined;

  const rows = await db.select().from(schema.objectsTable)
    .where(and(
      eq(schema.objectsTable.objectTypeId, riskTypeId),
      inArray(schema.objectsTable.status, statusFilter)
    ));

  return rows
    .filter((r) => {
      if (severityFilter) {
        const sev = riskScoreToSeverity(r.riskScore);
        if (!severityFilter.includes(sev)) return false;
      }
      return true;
    })
    .map((r) => ({
      sourceRecordType: "risk_findings",
      sourceRecordId: r.id,
      title: `Risk: ${r.name}`,
      explanation: `Risk "${r.name}" is ${r.status} with risk score ${r.riskScore}/100.${r.owner ? ` Owner: ${r.owner}.` : " No owner assigned."}`,
      severity: riskScoreToSeverity(r.riskScore),
      recommendedAction: "Assign an owner, document mitigation steps, and escalate if score exceeds 75.",
      meta: { name: r.name, status: r.status, riskScore: r.riskScore, owner: r.owner },
    }));
}

async function loadGovernanceFlagCandidates(
  filter: Record<string, unknown>
): Promise<TaskSpec[]> {
  const statusFilter = filter.status
    ? (Array.isArray(filter.status) ? filter.status : [filter.status]) as string[]
    : ["open"];
  const categoryFilter = filter.category
    ? (Array.isArray(filter.category) ? filter.category : [filter.category]) as string[]
    : null;
  const severityFilter = filter.severity
    ? (Array.isArray(filter.severity) ? filter.severity : [filter.severity]) as string[]
    : null;

  const conditions: any[] = [inArray(schema.governanceFlagsTable.status, statusFilter)];
  if (categoryFilter) conditions.push(inArray(schema.governanceFlagsTable.category, categoryFilter));
  if (severityFilter) conditions.push(inArray(schema.governanceFlagsTable.severity, severityFilter));

  const rows = await db.select().from(schema.governanceFlagsTable).where(and(...conditions));

  return rows.map((r) => ({
    sourceRecordType: "governance_flags",
    sourceRecordId: r.id,
    title: r.title,
    explanation: r.explanation,
    severity: r.severity,
    recommendedAction: r.suggestedRemediation,
    meta: {
      category: r.category,
      detectionRule: r.detectionRule,
      affectedObjectName: r.affectedObjectName,
      affectedTypeKey: r.affectedTypeKey,
    },
  }));
}

async function loadActionCandidates(
  filter: Record<string, unknown>
): Promise<TaskSpec[]> {
  const statusFilter = filter.status
    ? (Array.isArray(filter.status) ? filter.status : [filter.status]) as string[]
    : ["pending_review"];

  const rows = await db.select().from(schema.workflowActionsTable)
    .where(inArray(schema.workflowActionsTable.status, statusFilter));

  return rows.map((r) => ({
    sourceRecordType: "actions",
    sourceRecordId: r.id,
    title: `Action #${r.id} — ${r.status.replace("_", " ")} (requested by ${r.requestedBy})`,
    explanation: `Workflow action #${r.id} submitted by ${r.requestedBy} is in "${r.status}" state and requires review.`,
    severity: "medium",
    recommendedAction: "Review the action payload, approve or reject with a reason.",
    meta: { requestedBy: r.requestedBy, status: r.status },
  }));
}

async function loadObjectByTypeCandidates(
  typeSlug: string,
  filter: Record<string, unknown>
): Promise<TaskSpec[]> {
  const typeMap = await getObjectTypeMap();
  const typeEntry = [...typeMap.entries()].find(([, t]) => t.slug === typeSlug);
  if (!typeEntry) return [];
  const [typeId, typeMeta] = typeEntry;

  const statusFilter = filter.status
    ? (Array.isArray(filter.status) ? filter.status : [filter.status]) as string[]
    : ["active"];

  const rows = await db.select().from(schema.objectsTable)
    .where(and(
      eq(schema.objectsTable.objectTypeId, typeId),
      inArray(schema.objectsTable.status, statusFilter)
    ));

  return rows.map((r) => ({
    sourceRecordType: typeSlug + "s",
    sourceRecordId: r.id,
    title: `${typeMeta.name}: ${r.name}`,
    explanation: `${typeMeta.name} "${r.name}" has status "${r.status}".${r.owner ? ` Owner: ${r.owner}.` : " No owner assigned."}`,
    severity: r.riskScore > 0 ? riskScoreToSeverity(r.riskScore) : priorityToSeverity(r.priority),
    recommendedAction: `Review ${typeMeta.name.toLowerCase()} record and assign owner if missing.`,
    meta: { name: r.name, status: r.status, riskScore: r.riskScore },
  }));
}

// ── Run workflow ───────────────────────────────────────────────────────────────

export async function runWorkflow(
  workflowId: number,
  actor = "system"
): Promise<{ created: number; skipped: number; total: number }> {
  const [wf] = await db.select()
    .from(schema.workflowDefinitionsTable)
    .where(eq(schema.workflowDefinitionsTable.id, workflowId));

  if (!wf) throw new Error(`Workflow ${workflowId} not found`);

  const filter = (wf.filterConfigJson ?? {}) as Record<string, unknown>;

  let candidates: TaskSpec[] = [];

  switch (wf.sourceType) {
    case "ontology_objects":
      candidates = await loadOntologyObjectCandidates(filter);
      break;
    case "risk_findings":
      candidates = await loadRiskFindingCandidates(filter);
      break;
    case "governance_flags":
      candidates = await loadGovernanceFlagCandidates(filter);
      break;
    case "actions":
      candidates = await loadActionCandidates(filter);
      break;
    case "incidents":
      candidates = await loadObjectByTypeCandidates("incident", filter);
      break;
    case "decisions":
      candidates = await loadObjectByTypeCandidates("decision", filter);
      break;
    default:
      candidates = [];
  }

  // Fetch existing active tasks for dedup
  const activeTasks = await db.select({
    sourceRecordType: schema.workflowTasksTable.sourceRecordType,
    sourceRecordId: schema.workflowTasksTable.sourceRecordId,
  })
    .from(schema.workflowTasksTable)
    .where(and(
      eq(schema.workflowTasksTable.workflowId, workflowId),
      inArray(schema.workflowTasksTable.status, ["open", "in_progress", "waiting_review"])
    ));

  const activeSet = new Set(activeTasks.map((t) => `${t.sourceRecordType}::${t.sourceRecordId}`));

  let created = 0;
  let skipped = 0;

  for (const c of candidates) {
    const key = `${c.sourceRecordType}::${c.sourceRecordId}`;
    if (activeSet.has(key)) {
      skipped++;
      continue;
    }
    await db.insert(schema.workflowTasksTable).values({
      workflowId,
      sourceRecordType: c.sourceRecordType,
      sourceRecordId: c.sourceRecordId,
      title: c.title,
      explanation: c.explanation,
      severity: c.severity,
      status: "open",
      recommendedAction: c.recommendedAction,
      metaJson: c.meta,
    });
    activeSet.add(key);
    created++;
  }

  // Update workflow last run stats
  await db.update(schema.workflowDefinitionsTable)
    .set({ lastRunAt: new Date(), lastRunCount: created, updatedAt: new Date() })
    .where(eq(schema.workflowDefinitionsTable.id, workflowId));

  await writeAuditEvent({
    eventType: "workflow.run",
    summary: `Workflow "${wf.name}" run: ${created} tasks created, ${skipped} skipped.`,
    actor,
  });

  return { created, skipped, total: created + skipped };
}

// ── Task summary ───────────────────────────────────────────────────────────────

export async function getWorkflowInboxSummary() {
  const [open, inProgress, waitingReview, completed] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(schema.workflowTasksTable)
      .where(eq(schema.workflowTasksTable.status, "open")),
    db.select({ count: sql<number>`count(*)::int` }).from(schema.workflowTasksTable)
      .where(eq(schema.workflowTasksTable.status, "in_progress")),
    db.select({ count: sql<number>`count(*)::int` }).from(schema.workflowTasksTable)
      .where(eq(schema.workflowTasksTable.status, "waiting_review")),
    db.select({ count: sql<number>`count(*)::int` }).from(schema.workflowTasksTable)
      .where(eq(schema.workflowTasksTable.status, "completed")),
  ]);

  const bySeverity = await db
    .select({ severity: schema.workflowTasksTable.severity, count: sql<number>`count(*)::int` })
    .from(schema.workflowTasksTable)
    .where(inArray(schema.workflowTasksTable.status, ["open", "in_progress", "waiting_review"]))
    .groupBy(schema.workflowTasksTable.severity);

  const bySourceType = await db
    .select({ sourceRecordType: schema.workflowTasksTable.sourceRecordType, count: sql<number>`count(*)::int` })
    .from(schema.workflowTasksTable)
    .where(inArray(schema.workflowTasksTable.status, ["open", "in_progress", "waiting_review"]))
    .groupBy(schema.workflowTasksTable.sourceRecordType);

  const sevMap: Record<string, number> = { critical: 0, high: 0, medium: 0, low: 0, informational: 0 };
  bySeverity.forEach((r) => { sevMap[r.severity] = (sevMap[r.severity] ?? 0) + r.count; });

  return {
    open: open[0]?.count ?? 0,
    inProgress: inProgress[0]?.count ?? 0,
    waitingReview: waitingReview[0]?.count ?? 0,
    completed: completed[0]?.count ?? 0,
    bySeverity: sevMap,
    bySourceType,
  };
}
