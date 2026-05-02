/**
 * GET /api/briefing — Executive Briefing
 *
 * Computes a full operational intelligence summary from live DB state.
 * All logic is deterministic and rule-based. Zero AI.
 *
 * Sections:
 *  1. operationalState   — headline metrics
 *  2. attentionItems     — top findings plain-English
 *  3. dependencyExposure — bottlenecks & single points of failure
 *  4. dataConfidence     — completeness gaps
 *  5. decisionQueue      — pending decisions, actions, incidents
 *  6. executiveSummary   — generated narrative text
 */
import { Router } from "express";
import { and, desc, eq, gt, lt, lte, or, sql } from "drizzle-orm";
import { db, schema } from "../services/db";
import { enrichObjects } from "../services/objectService";
import { getObjectTypeMap } from "../services/objectTypeService";
import { getRiskFindings } from "../services/riskService";

const router = Router();

router.get("/", async (_req, res) => {
  const typeMap = await getObjectTypeMap();

  const [allObjects, allLinks, pendingActions, approvedActions, findings] = await Promise.all([
    db.select().from(schema.objectsTable),
    db.select().from(schema.linksTable),
    db.select().from(schema.workflowActionsTable)
      .where(eq(schema.workflowActionsTable.status, "pending_review")),
    db.select().from(schema.workflowActionsTable)
      .where(eq(schema.workflowActionsTable.status, "approved")),
    getRiskFindings(),
  ]);

  const getTypeSlug = (obj: typeof allObjects[0]) => typeMap.get(obj.objectTypeId)?.slug ?? "unknown";

  // ── 1. Operational State ──────────────────────────────────────────────────
  const machineObjs   = allObjects.filter((o) => getTypeSlug(o) === "machine");
  const wcObjs        = allObjects.filter((o) => getTypeSlug(o) === "work_center");
  const facilityObjs  = allObjects.filter((o) => getTypeSlug(o) === "facility");
  const incidentObjs  = allObjects.filter((o) => getTypeSlug(o) === "incident");
  const decisionObjs  = allObjects.filter((o) => getTypeSlug(o) === "decision");
  const riskObjs      = allObjects.filter((o) => getTypeSlug(o) === "risk");
  const orderObjs     = allObjects.filter((o) => ["production_order", "work_order"].includes(getTypeSlug(o)));
  const supplierObjs  = allObjects.filter((o) => getTypeSlug(o) === "supplier");
  const materialObjs  = allObjects.filter((o) => ["material", "purchased_component"].includes(getTypeSlug(o)));

  const machinesDown          = machineObjs.filter((o) => o.status === "down");
  const blockedOrders         = orderObjs.filter((o) => o.status === "blocked" || o.status === "delayed");
  const activeWorkCenters     = wcObjs.filter((o) => !["inactive", "archived"].includes(o.status ?? ""));
  const highPriorityRisks     = riskObjs.filter((o) => o.priority === "critical" || o.priority === "high" || o.riskScore >= 70);
  const unresolvedIncidents   = incidentObjs.filter((o) => o.status !== "complete" && o.lifecycleState !== "archived");
  const supplierDependencyGaps = findings.filter((f) => f.category === "Supplier Dependency Gaps");

  // Build link count map
  const linkCounts = new Map<number, number>();
  for (const lnk of allLinks) {
    linkCounts.set(lnk.fromObjectId, (linkCounts.get(lnk.fromObjectId) ?? 0) + 1);
    if (lnk.toObjectId) linkCounts.set(lnk.toObjectId, (linkCounts.get(lnk.toObjectId) ?? 0) + 1);
  }

  const operationalState = {
    totalFacilities: facilityObjs.length,
    activeWorkCenters: activeWorkCenters.length,
    totalMachines: machineObjs.length,
    machinesDown: machinesDown.length,
    machinesDownNames: machinesDown.map((o) => o.name),
    blockedOrders: blockedOrders.length,
    blockedOrderNames: blockedOrders.map((o) => o.name),
    highPriorityRisks: highPriorityRisks.length,
    unresolvedIncidents: unresolvedIncidents.length,
    supplierDependencyGaps: supplierDependencyGaps.length,
    pendingActionCount: pendingActions.length,
    approvedActionCount: approvedActions.length,
  };

  // ── 2. Attention Items (top findings) ─────────────────────────────────────
  const SEVERITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3, informational: 4 };
  const topFindings = [...findings]
    .sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 9) - (SEVERITY_ORDER[b.severity] ?? 9))
    .slice(0, 10)
    .map((f) => ({
      id: f.id,
      severity: f.severity,
      category: f.category,
      title: f.title,
      description: f.description,
      recommendedAction: f.recommendedAction,
      objectId: f.objectId,
      objectName: f.objectName,
      affectedObjectNames: f.affectedObjectNames.slice(0, 3),
      confidence: f.confidence,
    }));

  // ── 3. Dependency Exposure ────────────────────────────────────────────────
  // Work centers with most downstream connections
  const wcExposure = wcObjs
    .map((o) => {
      const outbound = allLinks.filter((l) => l.fromObjectId === o.id).length;
      const inbound  = allLinks.filter((l) => l.toObjectId === o.id).length;
      return { id: o.id, name: o.name, status: o.status, linkCount: linkCounts.get(o.id) ?? 0, outbound, inbound };
    })
    .sort((a, b) => b.linkCount - a.linkCount)
    .slice(0, 5);

  // Suppliers with most material/component relationships
  const supplierExposure = supplierObjs.map((sup) => {
    const suppliedMaterials = allLinks
      .filter((l) => l.fromObjectId === sup.id)
      .map((l) => allObjects.find((o) => o.id === l.toObjectId))
      .filter(Boolean)
      .filter((o) => ["material", "purchased_component"].includes(getTypeSlug(o!)));
    return {
      id: sup.id,
      name: sup.name,
      status: sup.status,
      suppliedCount: suppliedMaterials.length,
      suppliedNames: suppliedMaterials.slice(0, 3).map((o) => o!.name),
    };
  }).sort((a, b) => b.suppliedCount - a.suppliedCount);

  // Materials/orders missing critical links
  const materialsWithoutSupplier = materialObjs.filter((m) => {
    const hasSupplierLink = allLinks.some(
      (l) => l.toObjectId === m.id && getTypeSlug(allObjects.find((o) => o.id === l.fromObjectId) ?? m) === "supplier"
    );
    return !hasSupplierLink;
  });

  // Machines affecting active customer work (machine → work center → order)
  const criticalMachines = machineObjs
    .filter((m) => m.status === "down" || m.status === "critical" || m.riskScore >= 70)
    .map((m) => {
      const affectedWCs = allLinks
        .filter((l) => l.fromObjectId === m.id || l.toObjectId === m.id)
        .map((l) => l.fromObjectId === m.id ? l.toObjectId : l.fromObjectId)
        .map((id) => allObjects.find((o) => o.id === id))
        .filter((o) => o && getTypeSlug(o) === "work_center")
        .map((o) => o!.name);
      return { id: m.id, name: m.name, status: m.status, riskScore: m.riskScore, affectedWorkCenters: affectedWCs };
    });

  const dependencyExposure = {
    topWorkCenters: wcExposure,
    supplierConcentration: supplierExposure,
    materialsWithoutSupplier: materialsWithoutSupplier.map((m) => ({
      id: m.id, name: m.name, typeKey: getTypeSlug(m),
    })),
    criticalMachines,
  };

  // ── 4. Data Confidence ────────────────────────────────────────────────────
  const weakLinks = allLinks.filter((l) => (l.confidenceScore ?? 100) < 60);
  const unknownStatusObjects = allObjects.filter((o) => !o.status || o.status === "unknown");
  const isolatedObjects = allObjects.filter((o) => (linkCounts.get(o.id) ?? 0) === 0);

  const STALE_DAYS = 90;
  const staleThreshold = new Date(Date.now() - STALE_DAYS * 86400000);
  const staleObjects = allObjects.filter(
    (o) => o.updatedAt && new Date(o.updatedAt) < staleThreshold && o.lifecycleState !== "archived"
  );

  // Object types with no outbound links (by type)
  const typeLinkCounts = new Map<string, number>();
  for (const obj of allObjects) {
    const slug = getTypeSlug(obj);
    const lc = linkCounts.get(obj.id) ?? 0;
    typeLinkCounts.set(slug, (typeLinkCounts.get(slug) ?? 0) + lc);
  }

  const dataConfidence = {
    weakLinkCount: weakLinks.length,
    unknownStatusCount: unknownStatusObjects.length,
    isolatedObjectCount: isolatedObjects.length,
    staleObjectCount: staleObjects.length,
    isolatedObjects: isolatedObjects.slice(0, 5).map((o) => ({
      id: o.id, name: o.name, typeKey: getTypeSlug(o),
    })),
    coverageScore: Math.max(
      0,
      Math.round(100 - (weakLinks.length * 5) - (unknownStatusObjects.length * 3) - (isolatedObjects.length * 2))
    ),
  };

  // ── 5. Decision Queue ─────────────────────────────────────────────────────
  const actionTypes = await db.select().from(schema.actionTypesTable);
  const atMap = new Map(actionTypes.map((a) => [a.id, a]));

  const pendingWithDetails = await Promise.all(
    pendingActions.slice(0, 10).map(async (wa) => {
      const at = wa.actionTypeId ? atMap.get(wa.actionTypeId) : null;
      const obj = wa.targetObjectId ? allObjects.find((o) => o.id === wa.targetObjectId) : null;
      return {
        id: wa.id,
        actionTypeName: at?.name ?? "Unknown",
        targetObjectName: obj?.name ?? null,
        targetObjectId: wa.targetObjectId ?? null,
        requestedBy: wa.requestedBy,
        createdAt: wa.createdAt,
      };
    })
  );

  const proposedDecisions = decisionObjs.filter(
    (d) => d.lifecycleState === "draft" || d.lifecycleState === "proposed"
  );

  const risksWithoutOwner = riskObjs.filter((r) => !r.owner && (r.priority === "critical" || r.priority === "high"));

  const decisionQueue = {
    pendingActions: pendingWithDetails,
    approvedReadyCount: approvedActions.length,
    proposedDecisions: proposedDecisions.map((d) => ({
      id: d.id, name: d.name, status: d.status, lifecycleState: d.lifecycleState,
    })),
    unresolvedIncidents: unresolvedIncidents.map((i) => ({
      id: i.id, name: i.name, status: i.status, priority: i.priority,
    })),
    risksWithoutOwner: risksWithoutOwner.map((r) => ({
      id: r.id, name: r.name, priority: r.priority, riskScore: r.riskScore,
    })),
  };

  // ── 6. Executive Summary ──────────────────────────────────────────────────
  const executiveSummary = buildExecutiveSummary(
    operationalState, findings, dataConfidence, decisionQueue
  );

  res.json({
    generatedAt: new Date().toISOString(),
    operationalState,
    attentionItems: topFindings,
    dependencyExposure,
    dataConfidence,
    decisionQueue,
    executiveSummary,
  });
});

// ── Summary Text Generator ────────────────────────────────────────────────────

function buildExecutiveSummary(
  ops: any,
  findings: any[],
  confidence: any,
  queue: any
): { level: string; headline: string; body: string[]; timestamp: string } {
  const criticalCount = findings.filter((f) => f.severity === "critical").length;
  const highCount     = findings.filter((f) => f.severity === "high").length;

  let level = "nominal";
  if (criticalCount > 0 || ops.machinesDown > 0 || ops.blockedOrders > 0) level = "critical";
  else if (highCount > 0 || ops.highPriorityRisks > 0) level = "elevated";
  else if (ops.supplierDependencyGaps > 0 || confidence.weakLinkCount > 2) level = "caution";

  const headline = buildHeadline(level, ops, criticalCount, highCount);
  const body: string[] = [];

  // Production state
  if (ops.machinesDown > 0) {
    body.push(
      `${ops.machinesDown} machine${ops.machinesDown > 1 ? "s are" : " is"} currently offline (${ops.machinesDownNames.slice(0, 2).join(", ")}${ops.machinesDownNames.length > 2 ? ` and ${ops.machinesDownNames.length - 2} more` : ""}). Production capacity in affected work centers is reduced.`
    );
  }
  if (ops.blockedOrders > 0) {
    body.push(
      `${ops.blockedOrders} production order${ops.blockedOrders > 1 ? "s are" : " is"} blocked and cannot proceed until upstream dependencies are resolved.`
    );
  }

  // Risk posture
  if (criticalCount > 0 || highCount > 0) {
    body.push(
      `The risk register contains ${criticalCount} critical and ${highCount} high-severity finding${(criticalCount + highCount) !== 1 ? "s" : ""}. Immediate attention is required on ${criticalCount > 0 ? "critical items" : "high-severity items"}.`
    );
  }

  // Supply chain
  if (ops.supplierDependencyGaps > 0) {
    body.push(
      `${ops.supplierDependencyGaps} material${ops.supplierDependencyGaps > 1 ? "s" : ""} or purchased component${ops.supplierDependencyGaps > 1 ? "s have" : " has"} no approved supplier linked in the ontology. This represents unquantified supply chain exposure.`
    );
  }

  // Incidents
  if (ops.unresolvedIncidents > 0) {
    body.push(
      `${ops.unresolvedIncidents} incident${ops.unresolvedIncidents > 1 ? "s remain" : " remains"} open and unresolved, connected to active operations.`
    );
  }

  // Pending actions
  if (ops.pendingActionCount > 0) {
    body.push(
      `${ops.pendingActionCount} workflow action${ops.pendingActionCount > 1 ? "s are" : " is"} awaiting review before execution.`
    );
  }
  if (ops.approvedActionCount > 0) {
    body.push(
      `${ops.approvedActionCount} approved action${ops.approvedActionCount > 1 ? "s are" : " is"} ready to execute and will change object state when triggered.`
    );
  }

  // Data quality
  if (confidence.coverageScore < 80) {
    body.push(
      `Data confidence score is ${confidence.coverageScore}%. ${confidence.isolatedObjectCount} object${confidence.isolatedObjectCount !== 1 ? "s have" : " has"} no relationships — risk analysis may be incomplete for these entities.`
    );
  }

  if (body.length === 0) {
    body.push("All monitored systems are within normal operational parameters. No critical findings detected.");
  }

  return { level, headline, body, timestamp: new Date().toISOString() };
}

function buildHeadline(level: string, ops: any, criticalCount: number, highCount: number): string {
  if (level === "critical") {
    const parts: string[] = [];
    if (ops.machinesDown > 0) parts.push(`${ops.machinesDown} machine${ops.machinesDown > 1 ? "s" : ""} down`);
    if (ops.blockedOrders > 0) parts.push(`${ops.blockedOrders} order${ops.blockedOrders > 1 ? "s" : ""} blocked`);
    if (criticalCount > 0) parts.push(`${criticalCount} critical finding${criticalCount > 1 ? "s" : ""}`);
    return `Operational risk is CRITICAL — ${parts.join(", ")}.`;
  }
  if (level === "elevated") {
    return `Operational risk is ELEVATED — ${highCount} high-severity finding${highCount !== 1 ? "s" : ""} require attention.`;
  }
  if (level === "caution") {
    return `Operations are running with CAUTION — supply chain and data gaps detected.`;
  }
  return `Operations are NOMINAL — all monitored systems within expected parameters.`;
}

export default router;
