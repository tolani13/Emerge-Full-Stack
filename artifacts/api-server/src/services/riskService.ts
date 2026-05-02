/**
 * riskService — deterministic, explainable operational risk intelligence.
 * Zero AI. All logic is rule-based and traceable.
 *
 * Ten finding categories:
 *  1. Blocked Orders
 *  2. Machine Downtime Impact
 *  3. Supplier Dependency Gaps
 *  4. Missing Material Links
 *  5. Bottleneck Work Centers
 *  6. High-Priority Risks
 *  7. Unknown Status Objects
 *  8. Unresolved Incidents
 *  9. Stale Decisions
 * 10. Weak Confidence Links
 */

import { desc, eq, gt } from "drizzle-orm";
import { db, schema } from "./db";
import { enrichObjects } from "./objectService";
import { getObjectTypeMap } from "./objectTypeService";
import { getLinkTypeMap } from "./linkTypeService";

// ── Config ────────────────────────────────────────────────────────────────────
const BOTTLENECK_THRESHOLD = 3;
const STALE_DECISION_DAYS = 30;
const WEAK_CONFIDENCE_THRESHOLD = 60;

// ── Types ─────────────────────────────────────────────────────────────────────
type Severity = "critical" | "high" | "medium" | "low" | "informational";

export interface RiskFinding {
  id: string;
  category: string;
  severity: Severity;
  title: string;
  description: string;
  recommendedAction: string;
  confidence: number;
  detectedAt: string;
  objectId?: number;
  objectName?: string;
  typeKey?: string;
  affectedObjectIds: number[];
  affectedObjectNames: string[];
  triggerReason: string;
}

type ObjRow = typeof schema.objectsTable.$inferSelect;
type LinkRow = typeof schema.linksTable.$inferSelect;

// ── Helpers ───────────────────────────────────────────────────────────────────
function buildById(objects: ObjRow[]): Map<number, ObjRow> {
  const m = new Map<number, ObjRow>();
  for (const o of objects) m.set(o.id, o);
  return m;
}

function linksOf(id: number, links: LinkRow[]): LinkRow[] {
  return links.filter((l) => l.fromObjectId === id || l.toObjectId === id);
}

function neighborsOf(id: number, links: LinkRow[]): number[] {
  return linksOf(id, links).map((l) => (l.fromObjectId === id ? l.toObjectId : l.fromObjectId));
}

function linksFrom(id: number, links: LinkRow[]): LinkRow[] {
  return links.filter((l) => l.fromObjectId === id);
}

function linksTo(id: number, links: LinkRow[]): LinkRow[] {
  return links.filter((l) => l.toObjectId === id);
}

// ── Main findings engine ──────────────────────────────────────────────────────
export async function getRiskFindings(): Promise<RiskFinding[]> {
  const typeMap = await getObjectTypeMap();
  const ltMap = await getLinkTypeMap();

  const allObjects = await db.select().from(schema.objectsTable);
  const allLinks = await db.select().from(schema.linksTable);

  const getSlug = (id: number) => typeMap.get(id)?.slug ?? "unknown";

  const ltSlugById = new Map<number, string>();
  for (const [, lt] of ltMap) ltSlugById.set(lt.id, lt.slug);

  const objById = buildById(allObjects);
  const findings: RiskFinding[] = [];
  const now = new Date().toISOString();
  const severityOrder: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, informational: 4 };

  // ── 1. Blocked Orders ────────────────────────────────────────────────────────
  const blockedStatuses = new Set(["blocked", "delayed", "warning"]);
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (slug !== "production_order" && slug !== "work_order") continue;
    if (!blockedStatuses.has(obj.status)) continue;

    const neighbors = neighborsOf(obj.id, allLinks).map((id) => objById.get(id)).filter((n): n is ObjRow => !!n);
    const affectedCustomers = neighbors.filter((n) => getSlug(n.objectTypeId) === "customer");
    const severity: Severity = obj.status === "blocked" ? "critical" : obj.status === "delayed" ? "high" : "medium";

    findings.push({
      id: `blocked-order-${obj.id}`,
      category: "Blocked Orders",
      severity,
      title: `${slug === "production_order" ? "Production" : "Work"} Order ${obj.status.toUpperCase()}: ${obj.name}`,
      description: `Order "${obj.name}" has status "${obj.status}" and cannot proceed.${affectedCustomers.length > 0 ? ` ${affectedCustomers.length} customer(s) may be impacted.` : ""}`,
      recommendedAction: obj.status === "blocked"
        ? "Identify the blocking constraint and escalate. Review upstream work orders and machine availability."
        : "Review schedule and update delivery commitment with affected customer(s).",
      confidence: 100,
      detectedAt: now,
      objectId: obj.id,
      objectName: obj.name,
      typeKey: slug,
      affectedObjectIds: neighbors.map((n) => n.id),
      affectedObjectNames: neighbors.map((n) => n.name),
      triggerReason: `Object type is "${slug}" and status is "${obj.status}", which is a blocking operational state.`,
    });
  }

  // ── 2. Machine Downtime Impact ────────────────────────────────────────────────
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (slug !== "machine" || obj.status !== "down") continue;

    const directNeighborIds = neighborsOf(obj.id, allLinks);
    const hop2Ids = new Set<number>();
    for (const nId of directNeighborIds) {
      for (const id2 of neighborsOf(nId, allLinks)) {
        if (id2 !== obj.id) hop2Ids.add(id2);
      }
    }
    const reachableIds = [...new Set([...directNeighborIds, ...hop2Ids])];
    const reachable = reachableIds.map((id) => objById.get(id)).filter((n): n is ObjRow => !!n);
    const directNeighbors = directNeighborIds.map((id) => objById.get(id)).filter((n): n is ObjRow => !!n);

    const activeOrders = reachable.filter(
      (n) => (getSlug(n.objectTypeId) === "production_order" || getSlug(n.objectTypeId) === "work_order") && n.status === "active"
    );
    const affectedWorkCenters = directNeighbors.filter((n) => getSlug(n.objectTypeId) === "work_center");
    const affectedAll = [...new Map([...directNeighbors, ...activeOrders].map((o) => [o.id, o])).values()];
    const severity: Severity = activeOrders.length > 0 ? "critical" : "high";

    findings.push({
      id: `machine-down-${obj.id}`,
      category: "Machine Downtime Impact",
      severity,
      title: `Machine DOWN: ${obj.name}`,
      description: `${obj.name} is offline. ${activeOrders.length > 0 ? `${activeOrders.length} active production order(s) are impacted.` : "No active orders directly impacted, but capacity is reduced."}${affectedWorkCenters.length > 0 ? ` Work center: ${affectedWorkCenters.map((w) => w.name).join(", ")}.` : ""}`,
      recommendedAction: activeOrders.length > 0
        ? "Initiate emergency maintenance. Re-route production to a backup machine. Notify production scheduler and customer."
        : "Schedule maintenance. Monitor order queue to prevent future impact.",
      confidence: 95,
      detectedAt: now,
      objectId: obj.id,
      objectName: obj.name,
      typeKey: slug,
      affectedObjectIds: affectedAll.map((n) => n.id),
      affectedObjectNames: affectedAll.map((n) => n.name),
      triggerReason: `Machine status is "down". ${activeOrders.length} active order(s) found within 2-hop graph traversal.`,
    });
  }

  // ── 3. Supplier Dependency Gaps ───────────────────────────────────────────────
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (slug !== "material" && slug !== "purchased_component") continue;

    const hasSupplierLink = linksOf(obj.id, allLinks).some((l) => {
      const peer = l.fromObjectId === obj.id ? objById.get(l.toObjectId) : objById.get(l.fromObjectId);
      return peer && getSlug(peer.objectTypeId) === "supplier";
    });
    if (hasSupplierLink) continue;

    const dependentParts = allObjects.filter((o) => {
      const oSlug = getSlug(o.objectTypeId);
      return (oSlug === "manufactured_part" || oSlug === "purchased_component") && neighborsOf(o.id, allLinks).includes(obj.id);
    });

    findings.push({
      id: `supplier-gap-${obj.id}`,
      category: "Supplier Dependency Gaps",
      severity: "high",
      title: `No Supplier Linked: ${obj.name}`,
      description: `${obj.name} (${slug}) has no supplier relationship.${dependentParts.length > 0 ? ` ${dependentParts.length} part(s) depend on it: ${dependentParts.slice(0, 3).map((p) => p.name).join(", ")}.` : ""}`,
      recommendedAction: "Add a 'sources_from' or 'supplies_to' relationship linking this material to an approved supplier. Verify procurement records in ERP.",
      confidence: 90,
      detectedAt: now,
      objectId: obj.id,
      objectName: obj.name,
      typeKey: slug,
      affectedObjectIds: dependentParts.map((p) => p.id),
      affectedObjectNames: dependentParts.map((p) => p.name),
      triggerReason: `Object type is "${slug}" but has zero links to any object of type "supplier".`,
    });
  }

  // ── 4. Missing Material Links ─────────────────────────────────────────────────
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (slug !== "manufactured_part") continue;

    const hasMatOrComp = neighborsOf(obj.id, allLinks).some((id) => {
      const peer = objById.get(id);
      if (!peer) return false;
      const pSlug = getSlug(peer.objectTypeId);
      return pSlug === "material" || pSlug === "purchased_component";
    });

    if (!hasMatOrComp) {
      findings.push({
        id: `missing-material-${obj.id}`,
        category: "Missing Material Links",
        severity: "medium",
        title: `Part Has No Bill of Materials: ${obj.name}`,
        description: `Manufactured part "${obj.name}" has no link to any Material or Purchased Component. It has no Bill of Materials in the ontology.`,
        recommendedAction: "Add 'requires_material' links to the materials this part consumes. Import BOM data from ERP.",
        confidence: 85,
        detectedAt: now,
        objectId: obj.id,
        objectName: obj.name,
        typeKey: slug,
        affectedObjectIds: [],
        affectedObjectNames: [],
        triggerReason: `Object type is "manufactured_part" with no links to objects of type "material" or "purchased_component".`,
      });
    }
  }

  // ── 5. Bottleneck Work Centers ────────────────────────────────────────────────
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (slug !== "work_center") continue;

    const activeOrders = neighborsOf(obj.id, allLinks)
      .map((id) => objById.get(id))
      .filter((n): n is ObjRow => !!n)
      .filter((n) => {
        const nSlug = getSlug(n.objectTypeId);
        return (nSlug === "production_order" || nSlug === "work_order") && (n.status === "active" || n.status === "warning");
      });

    if (activeOrders.length < BOTTLENECK_THRESHOLD) continue;

    const severity: Severity = activeOrders.length >= BOTTLENECK_THRESHOLD * 2 ? "critical" : "high";
    findings.push({
      id: `bottleneck-wc-${obj.id}`,
      category: "Bottleneck Work Centers",
      severity,
      title: `Bottleneck Work Center: ${obj.name}`,
      description: `${obj.name} is connected to ${activeOrders.length} active/warning production order(s), exceeding the bottleneck threshold of ${BOTTLENECK_THRESHOLD}. This is a capacity constraint.`,
      recommendedAction: "Review work center schedule. Redistribute load to parallel work centers or negotiate delivery timeline with affected customers.",
      confidence: 90,
      detectedAt: now,
      objectId: obj.id,
      objectName: obj.name,
      typeKey: slug,
      affectedObjectIds: activeOrders.map((o) => o.id),
      affectedObjectNames: activeOrders.map((o) => o.name),
      triggerReason: `Work center connected to ${activeOrders.length} active orders, exceeding bottleneck threshold of ${BOTTLENECK_THRESHOLD}.`,
    });
  }

  // ── 6. High-Priority Risks Connected to Operations ────────────────────────────
  const operationalTypes = new Set(["sales_order", "production_order", "customer", "shipment", "work_center", "work_order"]);
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (slug !== "risk") continue;
    if (obj.status === "archived" || obj.status === "complete") continue;

    const isHighPriority = obj.priority === "critical" || obj.priority === "high" || obj.riskScore >= 70;
    if (!isHighPriority) continue;

    const operationalNeighbors = neighborsOf(obj.id, allLinks)
      .map((id) => objById.get(id))
      .filter((n): n is ObjRow => !!n)
      .filter((n) => operationalTypes.has(getSlug(n.objectTypeId)));

    if (operationalNeighbors.length === 0) continue;

    const severity: Severity = obj.priority === "critical" || obj.riskScore >= 85 ? "critical" : "high";
    findings.push({
      id: `high-priority-risk-${obj.id}`,
      category: "High-Priority Risks",
      severity,
      title: `${obj.priority === "critical" ? "Critical" : "High"} Risk Affecting Operations: ${obj.name}`,
      description: `Risk "${obj.name}" (score: ${obj.riskScore}/100, priority: ${obj.priority ?? "unset"}) is connected to ${operationalNeighbors.length} operational object(s): ${operationalNeighbors.slice(0, 3).map((n) => n.name).join(", ")}.`,
      recommendedAction: obj.priority === "critical"
        ? "Escalate immediately. Assign owner and create mitigation action. Brief executive team."
        : "Assign owner. Create mitigation plan within 48 hours. Monitor weekly.",
      confidence: 95,
      detectedAt: now,
      objectId: obj.id,
      objectName: obj.name,
      typeKey: slug,
      affectedObjectIds: operationalNeighbors.map((n) => n.id),
      affectedObjectNames: operationalNeighbors.map((n) => n.name),
      triggerReason: `Risk object has priority "${obj.priority}" (score ${obj.riskScore}/100) linked to ${operationalNeighbors.length} operational object(s).`,
    });
  }

  // ── 7. Unknown Status Objects ─────────────────────────────────────────────────
  const activeLifecycleTypes = new Set([
    "machine", "work_center", "process", "production_order", "work_order",
    "supplier", "customer", "material", "manufactured_part", "purchased_component",
  ]);
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (!activeLifecycleTypes.has(slug) || obj.status !== "unknown") continue;

    findings.push({
      id: `unknown-status-${obj.id}`,
      category: "Unknown Status Objects",
      severity: "medium",
      title: `Unknown Status: ${obj.name}`,
      description: `${obj.name} (${slug}) has status "unknown". Its current operational state cannot be determined, masking downstream risks.`,
      recommendedAction: "Verify current operational state in the source system (ERP/MES) and update status. Assign an owner to confirm.",
      confidence: 100,
      detectedAt: now,
      objectId: obj.id,
      objectName: obj.name,
      typeKey: slug,
      affectedObjectIds: [],
      affectedObjectNames: [],
      triggerReason: `Object of active-lifecycle type "${slug}" has status field set to "unknown".`,
    });
  }

  // ── 8. Unresolved Incidents ───────────────────────────────────────────────────
  const resolvedStatuses = new Set(["complete", "resolved", "archived", "closed"]);
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (slug !== "incident" || resolvedStatuses.has(obj.status)) continue;

    const activeNeighbors = neighborsOf(obj.id, allLinks)
      .map((id) => objById.get(id))
      .filter((n): n is ObjRow => !!n)
      .filter((n) => n.status === "active" || n.status === "warning");

    const severity: Severity = activeNeighbors.length > 0 ? "high" : "medium";
    findings.push({
      id: `unresolved-incident-${obj.id}`,
      category: "Unresolved Incidents",
      severity,
      title: `Open Incident: ${obj.name}`,
      description: `Incident "${obj.name}" is unresolved (status: "${obj.status}").${activeNeighbors.length > 0 ? ` Connected to ${activeNeighbors.length} active operational object(s).` : ""}`,
      recommendedAction: "Assign owner. Set target resolution date. Create a workflow action to track to closure.",
      confidence: 100,
      detectedAt: now,
      objectId: obj.id,
      objectName: obj.name,
      typeKey: slug,
      affectedObjectIds: activeNeighbors.map((n) => n.id),
      affectedObjectNames: activeNeighbors.map((n) => n.name),
      triggerReason: `Incident status is "${obj.status}", not in resolved set [complete, resolved, archived, closed].`,
    });
  }

  // ── 9. Stale Decisions ────────────────────────────────────────────────────────
  const staleDecisionMs = STALE_DECISION_DAYS * 24 * 60 * 60 * 1000;
  const nowTs = Date.now();
  for (const obj of allObjects) {
    const slug = getSlug(obj.objectTypeId);
    if (slug !== "decision") continue;
    if (obj.status !== "proposed" && obj.status !== "draft" && obj.lifecycleState !== "proposed") continue;

    const ageMs = nowTs - new Date(obj.createdAt).getTime();
    if (ageMs < staleDecisionMs) continue;

    const ageDays = Math.floor(ageMs / (24 * 60 * 60 * 1000));
    findings.push({
      id: `stale-decision-${obj.id}`,
      category: "Stale Decisions",
      severity: ageDays > STALE_DECISION_DAYS * 2 ? "high" : "low",
      title: `Stale Decision: ${obj.name}`,
      description: `Decision "${obj.name}" has been in "${obj.status}" state for ${ageDays} days (threshold: ${STALE_DECISION_DAYS} days). Unresolved decisions create planning uncertainty.`,
      recommendedAction: "Schedule decision review. Assign a decision owner. Either approve, reject, or archive this decision.",
      confidence: 100,
      detectedAt: now,
      objectId: obj.id,
      objectName: obj.name,
      typeKey: slug,
      affectedObjectIds: [],
      affectedObjectNames: [],
      triggerReason: `Decision in "${obj.status}"/"${obj.lifecycleState}" state for ${ageDays} days, exceeding stale threshold of ${STALE_DECISION_DAYS} days.`,
    });
  }

  // ── 10. Weak Confidence Links ─────────────────────────────────────────────────
  const operationalLinkTypeSlugs = new Set([
    "produces", "requires_material", "sources_from", "supplies_to",
    "depends_on", "routes_through", "executes", "operates", "assigned_to",
  ]);
  for (const link of allLinks) {
    if (link.confidenceScore >= WEAK_CONFIDENCE_THRESHOLD) continue;
    const ltSlugVal = ltSlugById.get(link.linkTypeId);
    if (!ltSlugVal || !operationalLinkTypeSlugs.has(ltSlugVal)) continue;

    const fromObj = objById.get(link.fromObjectId);
    const toObj = objById.get(link.toObjectId);
    if (!fromObj || !toObj) continue;

    findings.push({
      id: `weak-link-${link.id}`,
      category: "Weak Confidence Links",
      severity: link.confidenceScore < 30 ? "medium" : "low",
      title: `Low-Confidence Link: ${fromObj.name} → ${toObj.name}`,
      description: `The "${ltSlugVal}" relationship between "${fromObj.name}" and "${toObj.name}" has confidence score ${link.confidenceScore}/100 (threshold: ${WEAK_CONFIDENCE_THRESHOLD}). Decisions using this link may be unreliable.`,
      recommendedAction: "Verify this relationship in the source system (ERP/MES). If confirmed, update confidence score. If incorrect, delete the link.",
      confidence: link.confidenceScore,
      detectedAt: now,
      objectId: fromObj.id,
      objectName: fromObj.name,
      typeKey: getSlug(fromObj.objectTypeId),
      affectedObjectIds: [toObj.id],
      affectedObjectNames: [toObj.name],
      triggerReason: `Operational link "${ltSlugVal}" has confidence score ${link.confidenceScore}, below threshold of ${WEAK_CONFIDENCE_THRESHOLD}.`,
    });
  }

  return findings.sort((a, b) => {
    const diff = severityOrder[a.severity] - severityOrder[b.severity];
    return diff !== 0 ? diff : b.confidence - a.confidence;
  });
}

// ── Impact Analysis ────────────────────────────────────────────────────────────
export async function getRiskImpact(objectId: number) {
  const typeMap = await getObjectTypeMap();
  const ltMap = await getLinkTypeMap();
  const allLinks = await db.select().from(schema.linksTable);
  const allObjects = await db.select().from(schema.objectsTable);
  const objById = buildById(allObjects);

  const ltSlugById = new Map<number, string>();
  for (const [, lt] of ltMap) ltSlugById.set(lt.id, lt.slug);

  const getSlug = (id: number) => typeMap.get(id)?.slug ?? "unknown";
  const root = objById.get(objectId);
  if (!root) return { rootObject: null };

  // BFS up to 3 hops
  const visited = new Set<number>([objectId]);
  const queue: Array<{ id: number; depth: number }> = [{ id: objectId, depth: 0 }];
  const subnetEdges: Array<{ from: number; to: number; linkTypeSlug: string }> = [];

  while (queue.length > 0) {
    const item = queue.shift()!;
    if (item.depth >= 3) continue;

    for (const link of linksOf(item.id, allLinks)) {
      const peerId = link.fromObjectId === item.id ? link.toObjectId : link.fromObjectId;
      const alreadyHave = subnetEdges.some((e) => e.from === link.fromObjectId && e.to === link.toObjectId);
      if (!alreadyHave) {
        subnetEdges.push({ from: link.fromObjectId, to: link.toObjectId, linkTypeSlug: ltSlugById.get(link.linkTypeId) ?? "related_to" });
      }
      if (!visited.has(peerId)) {
        visited.add(peerId);
        queue.push({ id: peerId, depth: item.depth + 1 });
      }
    }
  }

  const subnetNodes = [...visited];
  const subnetObjects = subnetNodes.map((id) => objById.get(id)).filter((o): o is ObjRow => !!o);

  const upstream = linksTo(objectId, allLinks).map((l) => {
    const peer = objById.get(l.fromObjectId);
    if (!peer) return null;
    return { id: peer.id, name: peer.name, typeKey: getSlug(peer.objectTypeId), status: peer.status, relationship: ltSlugById.get(l.linkTypeId) ?? "related_to" };
  }).filter((x): x is NonNullable<typeof x> => !!x);

  const downstream = linksFrom(objectId, allLinks).map((l) => {
    const peer = objById.get(l.toObjectId);
    if (!peer) return null;
    return { id: peer.id, name: peer.name, typeKey: getSlug(peer.objectTypeId), status: peer.status, relationship: ltSlugById.get(l.linkTypeId) ?? "related_to" };
  }).filter((x): x is NonNullable<typeof x> => !!x);

  const orderSlugs = new Set(["production_order", "work_order", "sales_order"]);
  const affectedOrders = subnetObjects
    .filter((o) => orderSlugs.has(getSlug(o.objectTypeId)) && o.id !== objectId)
    .map((o) => ({ id: o.id, name: o.name, status: o.status }));

  const affectedCustomers = subnetObjects
    .filter((o) => getSlug(o.objectTypeId) === "customer" && o.id !== objectId)
    .map((o) => ({ id: o.id, name: o.name, status: o.status }));

  const affectedRisks = subnetObjects
    .filter((o) => getSlug(o.objectTypeId) === "risk" && o.id !== objectId)
    .map((o) => ({ id: o.id, name: o.name, riskScore: o.riskScore, priority: o.priority }));

  // Deterministic action suggestions based on root object type + state
  const rootSlug = getSlug(root.objectTypeId);
  const suggestedActions: string[] = [];
  if (root.status === "down") suggestedActions.push("Restore machine — initiate maintenance work order");
  if (root.status === "blocked") suggestedActions.push("Remove blocking constraint — investigate root cause");
  if (root.status === "delayed") suggestedActions.push("Review schedule — negotiate delivery timeline with customer");
  if (!root.owner) suggestedActions.push("Assign owner — this object has no accountable owner");
  if (rootSlug === "risk") suggestedActions.push("Escalate risk — assign mitigation plan and owner");
  if (rootSlug === "incident") suggestedActions.push("Resolve incident — assign owner and set target closure date");
  if (rootSlug === "machine") suggestedActions.push("Review routing — check if work can move to backup machine");
  if (rootSlug === "supplier") suggestedActions.push("Add alternative supplier — link a backup source for continuity");
  if (rootSlug === "decision") suggestedActions.push("Review stale decision — approve, reject, or archive");
  if (rootSlug === "material" || rootSlug === "purchased_component") suggestedActions.push("Add missing supplier link — connect to an approved supplier");
  if (rootSlug === "manufactured_part") suggestedActions.push("Add BOM links — connect this part to its materials via requires_material");
  if (affectedOrders.some((o) => o.status === "blocked")) suggestedActions.push("Escalate blocked orders — halt further work on impacted orders");
  if (affectedCustomers.length > 0) suggestedActions.push("Notify customer — affected customer(s) may need an update");
  if (suggestedActions.length === 0) suggestedActions.push("Update status — verify current state and update ontology");

  const rootRows = await db.select().from(schema.objectsTable).where(eq(schema.objectsTable.id, objectId));
  const [rootEnriched] = await enrichObjects(rootRows, typeMap);

  return {
    rootObject: rootEnriched ?? null,
    upstream,
    downstream,
    affectedOrders,
    affectedCustomers,
    affectedRisks,
    suggestedActions,
    graphSubnetwork: { nodes: subnetNodes, edges: subnetEdges },
  };
}

// ── Legacy helpers ─────────────────────────────────────────────────────────────

export async function getTopRisks(limit = 10) {
  const rows = await db
    .select()
    .from(schema.objectsTable)
    .where(gt(schema.objectsTable.riskScore, 0))
    .orderBy(desc(schema.objectsTable.riskScore))
    .limit(limit);
  return enrichObjects(rows);
}

export async function getRiskSummary() {
  const typeMap = await getObjectTypeMap();
  const allObjects = await db.select().from(schema.objectsTable);

  const high = allObjects.filter((o) => o.riskScore >= 70).length;
  const medium = allObjects.filter((o) => o.riskScore >= 40 && o.riskScore < 70).length;
  const low = allObjects.filter((o) => o.riskScore > 0 && o.riskScore < 40).length;

  const criticalRows = allObjects.filter((o) => o.status === "critical" || o.riskScore >= 70);
  const criticalObjects = await enrichObjects(criticalRows, typeMap);

  const riskByTypeMap = new Map<number, { scores: number[]; count: number }>();
  for (const obj of allObjects) {
    if (!riskByTypeMap.has(obj.objectTypeId)) riskByTypeMap.set(obj.objectTypeId, { scores: [], count: 0 });
    const entry = riskByTypeMap.get(obj.objectTypeId)!;
    entry.scores.push(obj.riskScore);
    entry.count++;
  }

  const riskByType = [...riskByTypeMap.entries()].map(([typeId, data]) => {
    const ot = typeMap.get(typeId);
    const avg = data.scores.reduce((a, b) => a + b, 0) / (data.scores.length || 1);
    return { typeKey: ot?.slug ?? "unknown", label: ot?.name ?? "Unknown", avgRiskScore: Math.round(avg), count: data.count };
  }).sort((a, b) => b.avgRiskScore - a.avgRiskScore);

  const missingLinks = await detectMissingLinks(typeMap);
  return { highRiskCount: high, mediumRiskCount: medium, lowRiskCount: low, criticalObjects, riskByType, missingLinks };
}

async function detectMissingLinks(typeMap: Map<number, typeof schema.objectTypesTable.$inferSelect>) {
  const allObjects = await db.select().from(schema.objectsTable);
  const allLinks = await db.select().from(schema.linksTable);
  const objectLinkCounts = new Map<number, number>();
  for (const lnk of allLinks) {
    objectLinkCounts.set(lnk.fromObjectId, (objectLinkCounts.get(lnk.fromObjectId) ?? 0) + 1);
    objectLinkCounts.set(lnk.toObjectId, (objectLinkCounts.get(lnk.toObjectId) ?? 0) + 1);
  }
  const findings: { objectId: number; objectName: string; typeKey: string; issue: string }[] = [];
  for (const obj of allObjects) {
    const ot = typeMap.get(obj.objectTypeId);
    const typeSlug = ot?.slug ?? "unknown";
    if ((objectLinkCounts.get(obj.id) ?? 0) === 0) {
      findings.push({ objectId: obj.id, objectName: obj.name, typeKey: typeSlug, issue: "Object has no relationships" });
    }
  }
  return findings;
}

export async function getBottlenecks() {
  const typeMap = await getObjectTypeMap();
  const allLinks = await db.select().from(schema.linksTable);
  const allObjects = await db.select().from(schema.objectsTable);

  const linkCountByObject = new Map<number, number>();
  for (const lnk of allLinks) {
    linkCountByObject.set(lnk.fromObjectId, (linkCountByObject.get(lnk.fromObjectId) ?? 0) + 1);
    linkCountByObject.set(lnk.toObjectId, (linkCountByObject.get(lnk.toObjectId) ?? 0) + 1);
  }

  const getImpacted = (objectId: number) =>
    allLinks
      .filter((l) => l.fromObjectId === objectId || l.toObjectId === objectId)
      .map((l) => (l.fromObjectId === objectId ? l.toObjectId : l.fromObjectId));

  const bottlenecks = [];
  for (const obj of allObjects) {
    const lc = linkCountByObject.get(obj.id) ?? 0;
    const isCritical = obj.status === "critical" || obj.status === "down" || obj.status === "blocked";
    const isHighRisk = obj.riskScore >= 60;
    if ((isCritical || isHighRisk) && lc >= 3) {
      const ot = typeMap.get(obj.objectTypeId);
      const reasons: string[] = [];
      if (obj.status === "down") reasons.push("Machine is DOWN");
      if (obj.status === "blocked") reasons.push("Object is BLOCKED");
      if (obj.status === "critical") reasons.push("Critical status");
      if (isHighRisk) reasons.push(`High risk score (${obj.riskScore})`);
      reasons.push(`${lc} dependencies`);
      bottlenecks.push({
        objectId: obj.id, objectName: obj.name, typeKey: ot?.slug ?? "unknown",
        status: obj.status, linkCount: lc, riskScore: obj.riskScore,
        reason: reasons.join("; "), impactedObjectIds: getImpacted(obj.id),
      });
    }
  }
  return bottlenecks.sort((a, b) => b.riskScore - a.riskScore || b.linkCount - a.linkCount);
}
