/**
 * governanceService — deterministic ontology quality-control scan engine.
 *
 * Runs 19 detection rules across 7 categories:
 *   duplicate | incomplete | stale | low_confidence | topology | governance | data_quality
 *
 * The engine is idempotent: re-running the scan never creates duplicates.
 * Each rule generates a (category + fingerprintKey) that is unique per issue.
 * If an open flag with that fingerprint already exists, the scan skips it.
 * If a flag that was previously open is no longer detected, it is left as-is
 * (the user must resolve/dismiss it manually).
 */

import { and, desc, eq, inArray, lt, ne, sql } from "drizzle-orm";
import { db, schema } from "./db";
import { writeAuditEvent } from "./auditService";
import { getObjectTypeMap } from "./objectTypeService";

// ── Types ─────────────────────────────────────────────────────────────────────

type Severity = "critical" | "high" | "medium" | "low" | "informational";
type Category = "duplicate" | "incomplete" | "stale" | "low_confidence" | "topology" | "governance" | "data_quality";

interface FlagSpec {
  severity: Severity;
  category: Category;
  title: string;
  explanation: string;
  suggestedRemediation: string;
  affectedObjectId?: number;
  affectedLinkId?: number;
  affectedObjectName?: string;
  affectedTypeKey?: string;
  fingerprintKey: string;
  detectionRule: string;
  meta?: Record<string, unknown>;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function typeKeyOf(typeId: number, typeMap: Map<number, { slug: string; name: string }>): string {
  return typeMap.get(typeId)?.slug ?? "unknown";
}

function daysSince(date: Date | string | null): number {
  if (!date) return 0;
  const d = typeof date === "string" ? new Date(date) : date;
  return Math.floor((Date.now() - d.getTime()) / 86_400_000);
}

// ── Main scan ─────────────────────────────────────────────────────────────────

export async function runGovernanceScan(actor = "system"): Promise<{ created: number; skipped: number; total: number }> {
  const [allObjects, allLinks, allAuditEvents, typeMap, importRows] = await Promise.all([
    db.select().from(schema.objectsTable),
    db.select().from(schema.linksTable),
    db.select().from(schema.auditEventsTable).orderBy(desc(schema.auditEventsTable.createdAt)).limit(2000),
    getObjectTypeMap(),
    db.select().from(schema.importRowsTable).catch(() => [] as any[]),
  ]);

  const flags: FlagSpec[] = [];
  const typeM = new Map([...typeMap.entries()].map(([id, t]) => [id, { slug: t.slug, name: t.name }]));
  const objById = new Map(allObjects.map((o) => [o.id, o]));
  const linksFrom = (id: number) => allLinks.filter((l) => l.fromObjectId === id);
  const linksTo = (id: number) => allLinks.filter((l) => l.toObjectId === id);
  const allLinks_ = allLinks;

  // ── RULE 1: Duplicate object names within same type ────────────────────────
  const nameBucket = new Map<string, typeof allObjects>();
  for (const o of allObjects) {
    const key = `${o.objectTypeId}|${o.name.toLowerCase().trim()}`;
    const bucket = nameBucket.get(key) ?? [];
    bucket.push(o);
    nameBucket.set(key, bucket);
  }
  for (const [, dupes] of nameBucket) {
    if (dupes.length < 2) continue;
    const typeKey = typeKeyOf(dupes[0].objectTypeId, typeM);
    for (const o of dupes) {
      flags.push({
        severity: "high",
        category: "duplicate",
        title: `Duplicate name: "${o.name}" (${typeKey})`,
        explanation: `${dupes.length} objects share the name "${o.name}" within the same type "${typeKey}". Duplicate names cause ambiguity in dependency analysis and graph traversal.`,
        suggestedRemediation: `Review all objects named "${o.name}" of type "${typeKey}" and rename or merge duplicates. Assign unique external IDs to each.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `dup-name:${o.objectTypeId}:${o.name.toLowerCase().trim()}:${o.id}`,
        detectionRule: "duplicate_object_name_same_type",
        meta: { duplicateCount: dupes.length, objectIds: dupes.map((d) => d.id) },
      });
    }
  }

  // ── RULE 2: Objects with unknown status ────────────────────────────────────
  const knownStatuses = new Set([
    "active", "warning", "critical", "down", "blocked", "delayed",
    "pending", "inactive", "archived", "proposed", "draft", "approved",
    "completed", "rejected", "open", "resolved", "investigating",
  ]);
  for (const o of allObjects) {
    if (!knownStatuses.has(o.status)) {
      const typeKey = typeKeyOf(o.objectTypeId, typeM);
      flags.push({
        severity: "medium",
        category: "data_quality",
        title: `Unknown status: "${o.status}" on ${o.name}`,
        explanation: `The object "${o.name}" (${typeKey}) has an unrecognized status value "${o.status}". Unrecognized statuses break risk scoring and dashboard metrics.`,
        suggestedRemediation: `Update the status of "${o.name}" to a recognized value: active, warning, critical, down, blocked, delayed, pending, inactive, or archived.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `unknown-status:${o.id}:${o.status}`,
        detectionRule: "unknown_status",
        meta: { status: o.status },
      });
    }
  }

  // ── RULE 3: Objects missing owner ─────────────────────────────────────────
  const ownerRequiredTypes = new Set(["machine", "work_center", "risk", "incident", "decision", "production_order", "sales_order"]);
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (ownerRequiredTypes.has(typeKey) && !o.owner && o.status !== "archived") {
      flags.push({
        severity: "medium",
        category: "incomplete",
        title: `Missing owner: ${o.name}`,
        explanation: `The ${typeKey} "${o.name}" has no assigned owner. Ownership is required for accountability, change management, and incident response.`,
        suggestedRemediation: `Assign an owner to "${o.name}". For machines and work centers, this is typically the department head or maintenance lead.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `missing-owner:${o.id}`,
        detectionRule: "missing_owner",
      });
    }
  }

  // ── RULE 4: Objects with low confidence score ─────────────────────────────
  for (const o of allObjects) {
    if (o.confidenceScore < 60 && o.status !== "archived") {
      const typeKey = typeKeyOf(o.objectTypeId, typeM);
      flags.push({
        severity: o.confidenceScore < 40 ? "high" : "medium",
        category: "low_confidence",
        title: `Low confidence: ${o.name} (${o.confidenceScore}%)`,
        explanation: `The object "${o.name}" has a confidence score of ${o.confidenceScore}%, below the 60% threshold. Low confidence means the data may be stale, unverified, or imported without validation.`,
        suggestedRemediation: `Review and verify the data for "${o.name}". Update properties, verify external ID, confirm links are current, and raise the confidence score once validated.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `low-confidence-obj:${o.id}`,
        detectionRule: "low_confidence_object",
        meta: { confidenceScore: o.confidenceScore },
      });
    }
  }

  // ── RULE 5: Links with low confidence ─────────────────────────────────────
  for (const l of allLinks_) {
    if (l.confidenceScore < 60) {
      const from = objById.get(l.fromObjectId);
      const to = objById.get(l.toObjectId);
      flags.push({
        severity: "low",
        category: "low_confidence",
        title: `Low-confidence link: ${from?.name ?? l.fromObjectId} → ${to?.name ?? l.toObjectId}`,
        explanation: `The link from "${from?.name}" to "${to?.name}" has a confidence score of ${l.confidenceScore}%. Weak links distort dependency analysis and risk propagation.`,
        suggestedRemediation: `Verify the relationship between "${from?.name}" and "${to?.name}". If the link is valid, raise the confidence score. If uncertain, flag for review or remove.`,
        affectedLinkId: l.id,
        affectedObjectId: l.fromObjectId,
        affectedObjectName: from?.name ?? `Link #${l.id}`,
        fingerprintKey: `low-confidence-link:${l.id}`,
        detectionRule: "low_confidence_link",
        meta: { confidenceScore: l.confidenceScore, fromObjectId: l.fromObjectId, toObjectId: l.toObjectId },
      });
    }
  }

  // ── RULE 6: Active objects with no incoming links ─────────────────────────
  const leafTypes = new Set(["risk", "incident", "metric", "document", "decision"]);
  for (const o of allObjects) {
    if (o.status === "archived" || o.status === "inactive") continue;
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (leafTypes.has(typeKey)) continue;
    if (linksTo(o.id).length === 0) {
      flags.push({
        severity: "low",
        category: "topology",
        title: `No incoming links: ${o.name} (${typeKey})`,
        explanation: `The active object "${o.name}" (${typeKey}) has no incoming links. It cannot be reached from any other node, making its operational context invisible to dependency analysis.`,
        suggestedRemediation: `Add at least one inbound link to "${o.name}" that places it in context (e.g., part of a facility, department, or order chain).`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `no-incoming:${o.id}`,
        detectionRule: "active_no_incoming_links",
      });
    }
  }

  // ── RULE 7: Active objects with no outgoing links ─────────────────────────
  const rootTypes = new Set(["facility", "department", "supplier", "customer"]);
  for (const o of allObjects) {
    if (o.status === "archived" || o.status === "inactive") continue;
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (rootTypes.has(typeKey)) continue;
    if (linksFrom(o.id).length === 0) {
      flags.push({
        severity: "low",
        category: "topology",
        title: `No outgoing links: ${o.name} (${typeKey})`,
        explanation: `The active object "${o.name}" (${typeKey}) has no outgoing links. It is a leaf node with no downstream dependencies documented.`,
        suggestedRemediation: `Review whether "${o.name}" should reference downstream objects. If it is truly standalone, mark it archived or add a "standalone" tag.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `no-outgoing:${o.id}`,
        detectionRule: "active_no_outgoing_links",
      });
    }
  }

  // ── RULE 8: Risks with no owner ───────────────────────────────────────────
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "risk") continue;
    if (!o.owner && o.status !== "archived") {
      flags.push({
        severity: "high",
        category: "governance",
        title: `Unowned risk: ${o.name}`,
        explanation: `The risk "${o.name}" has no assigned owner. Unowned risks cannot be escalated, tracked, or resolved through the governance workflow.`,
        suggestedRemediation: `Assign an owner to the risk "${o.name}". The owner is responsible for tracking mitigation actions and updating the risk status.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `unowned-risk:${o.id}`,
        detectionRule: "risk_no_owner",
      });
    }
  }

  // ── RULE 9: Risks with no linked affected object ──────────────────────────
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "risk") continue;
    if (o.status === "archived") continue;
    const hasLinks = linksFrom(o.id).length > 0 || linksTo(o.id).length > 0;
    if (!hasLinks) {
      flags.push({
        severity: "high",
        category: "incomplete",
        title: `Unlinked risk: ${o.name}`,
        explanation: `The risk "${o.name}" is not linked to any affected object. Unlinked risks cannot propagate risk scores or appear in entity impact analysis.`,
        suggestedRemediation: `Link "${o.name}" to the objects it affects (machines, orders, suppliers, customers) so the risk engine can propagate scores correctly.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `unlinked-risk:${o.id}`,
        detectionRule: "risk_no_affected_object",
      });
    }
  }

  // ── RULE 10: Incidents with no owner ─────────────────────────────────────
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "incident") continue;
    if (!o.owner && o.status !== "archived") {
      flags.push({
        severity: "high",
        category: "governance",
        title: `Unowned incident: ${o.name}`,
        explanation: `The incident "${o.name}" has no assigned owner. Incidents without owners cannot be properly tracked, escalated, or resolved.`,
        suggestedRemediation: `Assign an owner to incident "${o.name}". Typically this is the department manager or shift supervisor responsible for the affected area.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `unowned-incident:${o.id}`,
        detectionRule: "incident_no_owner",
      });
    }
  }

  // ── RULE 11: Incidents not linked to machine/work_center/order/risk ───────
  const incidentContextTypes = new Set(["machine", "work_center", "production_order", "sales_order", "risk"]);
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "incident") continue;
    if (o.status === "archived") continue;
    const neighborIds = [
      ...linksFrom(o.id).map((l) => l.toObjectId),
      ...linksTo(o.id).map((l) => l.fromObjectId),
    ];
    const hasContextLink = neighborIds.some((nid) => {
      const neighbor = objById.get(nid);
      if (!neighbor) return false;
      return incidentContextTypes.has(typeKeyOf(neighbor.objectTypeId, typeM));
    });
    if (!hasContextLink) {
      flags.push({
        severity: "medium",
        category: "incomplete",
        title: `Incident lacks context links: ${o.name}`,
        explanation: `The incident "${o.name}" is not linked to any machine, work center, order, or risk. Without these links, incident impact cannot be assessed.`,
        suggestedRemediation: `Link "${o.name}" to the machine, work center, or order it affected. If it caused a risk, link it to the relevant risk object.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `incident-no-context:${o.id}`,
        detectionRule: "incident_no_context_link",
      });
    }
  }

  // ── RULE 12: Decisions stuck in proposed/draft ────────────────────────────
  const staleDecisionDays = 14;
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "decision") continue;
    if (!["proposed", "draft"].includes(o.status)) continue;
    const age = daysSince(o.createdAt);
    if (age >= staleDecisionDays) {
      flags.push({
        severity: age >= 30 ? "high" : "medium",
        category: "stale",
        title: `Stale decision (${age}d): ${o.name}`,
        explanation: `The decision "${o.name}" has been in "${o.status}" status for ${age} days. Decisions stuck in draft or proposed state indicate unresolved governance issues.`,
        suggestedRemediation: `Review the decision "${o.name}". Approve, reject, or reschedule it. If obsolete, archive it so it no longer appears in the governance dashboard.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `stale-decision:${o.id}`,
        detectionRule: "stale_decision",
        meta: { ageDays: age, status: o.status },
      });
    }
  }

  // ── RULE 13: Archived objects with active links ───────────────────────────
  const archivedIds = new Set(allObjects.filter((o) => o.status === "archived").map((o) => o.id));
  for (const l of allLinks_) {
    const fromArchived = archivedIds.has(l.fromObjectId);
    const toArchived = archivedIds.has(l.toObjectId);
    if (fromArchived || toArchived) {
      const archivedObj = objById.get(fromArchived ? l.fromObjectId : l.toObjectId);
      const otherObj = objById.get(fromArchived ? l.toObjectId : l.fromObjectId);
      if (!archivedObj) continue;
      const typeKey = typeKeyOf(archivedObj.objectTypeId, typeM);
      flags.push({
        severity: "medium",
        category: "stale",
        title: `Archived object has active link: ${archivedObj.name}`,
        explanation: `The archived object "${archivedObj.name}" still has a link to "${otherObj?.name ?? "unknown"}". Links from archived objects can distort graph topology and risk analysis.`,
        suggestedRemediation: `Remove the link between "${archivedObj.name}" and "${otherObj?.name}". Archived objects should not participate in active relationship graphs.`,
        affectedObjectId: archivedObj.id,
        affectedLinkId: l.id,
        affectedObjectName: archivedObj.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `archived-active-link:${l.id}`,
        detectionRule: "archived_object_active_link",
        meta: { linkId: l.id, otherObjectId: otherObj?.id },
      });
    }
  }

  // ── RULE 14: Production orders with no linked sales order ─────────────────
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "production_order") continue;
    if (o.status === "archived") continue;
    const neighborIds = [...linksFrom(o.id).map((l) => l.toObjectId), ...linksTo(o.id).map((l) => l.fromObjectId)];
    const hasSalesOrder = neighborIds.some((nid) => {
      const neighbor = objById.get(nid);
      return neighbor && typeKeyOf(neighbor.objectTypeId, typeM) === "sales_order";
    });
    if (!hasSalesOrder) {
      flags.push({
        severity: "medium",
        category: "incomplete",
        title: `Production order without sales order: ${o.name}`,
        explanation: `The production order "${o.name}" is not linked to any sales order. Without this link, customer delivery risk cannot be assessed from production status.`,
        suggestedRemediation: `Link production order "${o.name}" to its corresponding sales order. If it is a speculative/stock order, add a tag to exempt it from this check.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `po-no-so:${o.id}`,
        detectionRule: "production_order_no_sales_order",
      });
    }
  }

  // ── RULE 15: Manufactured parts with no material/component links ──────────
  const materialTypes = new Set(["material", "component", "raw_material"]);
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "manufactured_part") continue;
    if (o.status === "archived") continue;
    const neighborIds = [...linksFrom(o.id).map((l) => l.toObjectId), ...linksTo(o.id).map((l) => l.fromObjectId)];
    const hasMaterial = neighborIds.some((nid) => {
      const neighbor = objById.get(nid);
      return neighbor && materialTypes.has(typeKeyOf(neighbor.objectTypeId, typeM));
    });
    if (!hasMaterial) {
      flags.push({
        severity: "medium",
        category: "incomplete",
        title: `Manufactured part missing material links: ${o.name}`,
        explanation: `The manufactured part "${o.name}" has no links to any material or component. Without Bill of Materials links, supply chain risk cannot be assessed for this part.`,
        suggestedRemediation: `Add material/component links to "${o.name}" to build its Bill of Materials. This enables supplier dependency analysis.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `manuf-no-material:${o.id}`,
        detectionRule: "manufactured_part_no_material",
      });
    }
  }

  // ── RULE 16: Materials with no supplier ───────────────────────────────────
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (!materialTypes.has(typeKey)) continue;
    if (o.status === "archived") continue;
    const neighborIds = [...linksFrom(o.id).map((l) => l.toObjectId), ...linksTo(o.id).map((l) => l.fromObjectId)];
    const hasSupplier = neighborIds.some((nid) => {
      const neighbor = objById.get(nid);
      return neighbor && typeKeyOf(neighbor.objectTypeId, typeM) === "supplier";
    });
    if (!hasSupplier) {
      flags.push({
        severity: "high",
        category: "incomplete",
        title: `Material with no supplier: ${o.name}`,
        explanation: `The material "${o.name}" has no linked supplier. This creates a blind spot in supply chain risk analysis — if this material is needed, there's no sourcing record.`,
        suggestedRemediation: `Link material "${o.name}" to its primary supplier. If multiple suppliers exist, link all of them and note the primary source in properties.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `material-no-supplier:${o.id}`,
        detectionRule: "material_no_supplier",
      });
    }
  }

  // ── RULE 17: Work centers with no machine ─────────────────────────────────
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "work_center") continue;
    if (o.status === "archived") continue;
    const neighborIds = [...linksFrom(o.id).map((l) => l.toObjectId), ...linksTo(o.id).map((l) => l.fromObjectId)];
    const hasMachine = neighborIds.some((nid) => {
      const neighbor = objById.get(nid);
      return neighbor && typeKeyOf(neighbor.objectTypeId, typeM) === "machine";
    });
    if (!hasMachine) {
      flags.push({
        severity: "medium",
        category: "incomplete",
        title: `Work center without machines: ${o.name}`,
        explanation: `The work center "${o.name}" has no linked machines. Work centers without machines cannot surface capacity or downtime risk.`,
        suggestedRemediation: `Link all machines located in "${o.name}" using the "Located In" relationship. This enables capacity and downtime analysis.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `wc-no-machine:${o.id}`,
        detectionRule: "work_center_no_machine",
      });
    }
  }

  // ── RULE 18: Machines not assigned to a work center ───────────────────────
  for (const o of allObjects) {
    const typeKey = typeKeyOf(o.objectTypeId, typeM);
    if (typeKey !== "machine") continue;
    if (o.status === "archived") continue;
    const neighborIds = [...linksFrom(o.id).map((l) => l.toObjectId), ...linksTo(o.id).map((l) => l.fromObjectId)];
    const hasWorkCenter = neighborIds.some((nid) => {
      const neighbor = objById.get(nid);
      return neighbor && typeKeyOf(neighbor.objectTypeId, typeM) === "work_center";
    });
    if (!hasWorkCenter) {
      flags.push({
        severity: "medium",
        category: "topology",
        title: `Machine not in any work center: ${o.name}`,
        explanation: `The machine "${o.name}" is not linked to any work center. Unassigned machines cannot be included in capacity analysis or location-based risk assessment.`,
        suggestedRemediation: `Link "${o.name}" to its work center using the "Located In" relationship. If the machine is decommissioned, archive it.`,
        affectedObjectId: o.id,
        affectedObjectName: o.name,
        affectedTypeKey: typeKey,
        fingerprintKey: `machine-no-wc:${o.id}`,
        detectionRule: "machine_no_work_center",
      });
    }
  }

  // ── RULE 19: Import rows with repeated validation errors ──────────────────
  if (importRows && importRows.length > 0) {
    const errorRows = importRows.filter((r: any) => r.status === "error" || r.validationErrors?.length > 0);
    const importBuckets = new Map<number, any[]>();
    for (const r of errorRows) {
      const bucket = importBuckets.get(r.importId) ?? [];
      bucket.push(r);
      importBuckets.set(r.importId, bucket);
    }
    for (const [importId, rows] of importBuckets) {
      if (rows.length >= 3) {
        flags.push({
          severity: "informational",
          category: "data_quality",
          title: `Import #${importId} has ${rows.length} validation errors`,
          explanation: `Import batch #${importId} contains ${rows.length} rows with repeated validation errors. These rows were not imported and may represent data quality issues in the source system.`,
          suggestedRemediation: `Review the failed rows in Data Pipeline Center. Fix the source data and re-import, or dismiss these errors if the rows are intentionally excluded.`,
          fingerprintKey: `import-errors:${importId}`,
          detectionRule: "import_repeated_validation_errors",
          meta: { importId, errorCount: rows.length },
        });
      }
    }
  }

  // ── Persist new flags (skip existing open flags for same fingerprint) ─────
  const existingOpen = await db
    .select({ fingerprintKey: schema.governanceFlagsTable.fingerprintKey })
    .from(schema.governanceFlagsTable)
    .where(inArray(schema.governanceFlagsTable.status, ["open", "reviewed", "snoozed"]));
  const existingFingerprints = new Set(existingOpen.map((r) => r.fingerprintKey));

  const newFlags = flags.filter((f) => !existingFingerprints.has(f.fingerprintKey));

  if (newFlags.length > 0) {
    await db.insert(schema.governanceFlagsTable).values(
      newFlags.map((f) => ({
        severity: f.severity,
        category: f.category,
        title: f.title,
        explanation: f.explanation,
        suggestedRemediation: f.suggestedRemediation,
        affectedObjectId: f.affectedObjectId ?? null,
        affectedLinkId: f.affectedLinkId ?? null,
        affectedObjectName: f.affectedObjectName ?? null,
        affectedTypeKey: f.affectedTypeKey ?? null,
        fingerprintKey: f.fingerprintKey,
        detectionRule: f.detectionRule,
        metaJson: f.meta ?? {},
        status: "open",
      }))
    );
  }

  await writeAuditEvent({
    eventType: "governance.scan_completed",
    actor,
    summary: `Governance scan completed. ${newFlags.length} new flags created, ${flags.length - newFlags.length} existing issues skipped. Total issues detected: ${flags.length}.`,
    after: { totalDetected: flags.length, newFlags: newFlags.length, skipped: flags.length - newFlags.length },
  });

  const totalOpen = await db
    .select({ count: sql<number>`cast(count(*) as int)` })
    .from(schema.governanceFlagsTable)
    .where(inArray(schema.governanceFlagsTable.status, ["open", "reviewed", "snoozed"]));

  return {
    created: newFlags.length,
    skipped: flags.length - newFlags.length,
    total: totalOpen[0]?.count ?? 0,
  };
}

// ── Summary ───────────────────────────────────────────────────────────────────

export async function getGovernanceSummary() {
  const allFlags = await db
    .select()
    .from(schema.governanceFlagsTable)
    .orderBy(desc(schema.governanceFlagsTable.createdAt));

  const open = allFlags.filter((f) => f.status === "open");
  const critical = open.filter((f) => f.severity === "critical");
  const high = open.filter((f) => f.severity === "high");
  const medium = open.filter((f) => f.severity === "medium");
  const low = open.filter((f) => f.severity === "low");
  const info = open.filter((f) => f.severity === "informational");

  const byCat = new Map<string, number>();
  for (const f of open) byCat.set(f.category, (byCat.get(f.category) ?? 0) + 1);

  const byType = new Map<string, number>();
  for (const f of open) {
    if (f.affectedTypeKey) byType.set(f.affectedTypeKey, (byType.get(f.affectedTypeKey) ?? 0) + 1);
  }

  const byStatus = new Map<string, number>();
  for (const f of allFlags) byStatus.set(f.status, (byStatus.get(f.status) ?? 0) + 1);

  const now = Date.now();
  const aging = open.filter((f) => now - new Date(f.createdAt).getTime() > 7 * 86_400_000);

  return {
    totalOpen: open.length,
    totalAll: allFlags.length,
    bySeverity: { critical: critical.length, high: high.length, medium: medium.length, low: low.length, informational: info.length },
    byCategory: [...byCat.entries()].map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    byObjectType: [...byType.entries()].map(([typeKey, count]) => ({ typeKey, count })).sort((a, b) => b.count - a.count),
    byStatus: [...byStatus.entries()].map(([status, count]) => ({ status, count })),
    agingCount: aging.length,
    criticalItems: critical.slice(0, 5).map((f) => ({ id: f.id, title: f.title, affectedObjectName: f.affectedObjectName, detectionRule: f.detectionRule })),
    lastScanAt: allFlags[0]?.createdAt ?? null,
  };
}
