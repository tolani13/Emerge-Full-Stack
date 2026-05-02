/**
 * riskService — risk detection and analysis.
 * Computes risk findings, bottlenecks, and impact chains
 * from the live object/link graph without a separate risk model.
 */
import { desc, eq, or, sql, and, gt, inArray } from "drizzle-orm";
import { db, schema } from "./db";
import { enrichObjects } from "./objectService";
import { getObjectTypeMap } from "./objectTypeService";
import { getLinkTypeMap } from "./linkTypeService";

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
    if (!riskByTypeMap.has(obj.objectTypeId)) {
      riskByTypeMap.set(obj.objectTypeId, { scores: [], count: 0 });
    }
    const entry = riskByTypeMap.get(obj.objectTypeId)!;
    entry.scores.push(obj.riskScore);
    entry.count++;
  }

  const riskByType = [...riskByTypeMap.entries()].map(([typeId, data]) => {
    const ot = typeMap.get(typeId);
    const avg = data.scores.reduce((a, b) => a + b, 0) / (data.scores.length || 1);
    return {
      typeKey: ot?.slug ?? "unknown",
      label: ot?.name ?? "Unknown",
      avgRiskScore: Math.round(avg),
      count: data.count,
    };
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
    const linkCount = objectLinkCounts.get(obj.id) ?? 0;

    if (linkCount === 0) {
      findings.push({
        objectId: obj.id,
        objectName: obj.name,
        typeKey: typeSlug,
        issue: "Object has no relationships",
      });
    } else if (typeSlug === "risk" && obj.status !== "archived") {
      const toLinks = allLinks.filter((l) => l.fromObjectId === obj.id);
      if (toLinks.length === 0) {
        findings.push({ objectId: obj.id, objectName: obj.name, typeKey: typeSlug, issue: "Risk has no affected objects" });
      }
    } else if (typeSlug === "machine" && obj.status === "down") {
      const processLinks = allLinks.filter((l) => l.fromObjectId === obj.id || l.toObjectId === obj.id);
      if (processLinks.length > 0) {
        findings.push({ objectId: obj.id, objectName: obj.name, typeKey: typeSlug, issue: "Machine is DOWN with active process connections" });
      }
    } else if (typeSlug === "production_order" && obj.status === "blocked") {
      findings.push({ objectId: obj.id, objectName: obj.name, typeKey: typeSlug, issue: "Production order is BLOCKED" });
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

  const getImpacted = (objectId: number) => {
    return allLinks
      .filter((l) => l.fromObjectId === objectId || l.toObjectId === objectId)
      .map((l) => (l.fromObjectId === objectId ? l.toObjectId : l.fromObjectId));
  };

  const bottlenecks = [];
  for (const obj of allObjects) {
    const lc = linkCountByObject.get(obj.id) ?? 0;
    const isCritical = obj.status === "critical" || obj.status === "down" || obj.status === "blocked";
    const isHighRisk = obj.riskScore >= 60;
    const isHighlyConnected = lc >= 3;

    if ((isCritical || isHighRisk) && isHighlyConnected) {
      const ot = typeMap.get(obj.objectTypeId);
      const reasons: string[] = [];
      if (obj.status === "down") reasons.push("Machine is DOWN");
      if (obj.status === "blocked") reasons.push("Object is BLOCKED");
      if (obj.status === "critical") reasons.push("Critical status");
      if (isHighRisk) reasons.push(`High risk score (${obj.riskScore})`);
      if (isHighlyConnected) reasons.push(`${lc} dependencies`);

      bottlenecks.push({
        objectId: obj.id,
        objectName: obj.name,
        typeKey: ot?.slug ?? "unknown",
        status: obj.status,
        linkCount: lc,
        riskScore: obj.riskScore,
        reason: reasons.join("; "),
        impactedObjectIds: getImpacted(obj.id),
      });
    }
  }

  return bottlenecks.sort((a, b) => b.riskScore - a.riskScore || b.linkCount - a.linkCount);
}

export async function getRiskFindings() {
  const typeMap = await getObjectTypeMap();
  const ltMap = await getLinkTypeMap();
  const allObjects = await db.select().from(schema.objectsTable);
  const allLinks = await db.select().from(schema.linksTable);

  const findings: {
    id: string;
    severity: "critical" | "high" | "medium" | "low";
    category: string;
    title: string;
    description: string;
    objectId?: number;
    objectName?: string;
    typeKey?: string;
  }[] = [];

  const getTypeSlug = (id: number) => typeMap.get(id)?.slug ?? "unknown";
  const getLinkedIds = (objId: number) => {
    const toIds = allLinks.filter((l) => l.fromObjectId === objId).map((l) => l.toObjectId);
    const fromIds = allLinks.filter((l) => l.toObjectId === objId).map((l) => l.fromObjectId);
    return [...toIds, ...fromIds];
  };

  for (const obj of allObjects) {
    const slug = getTypeSlug(obj.objectTypeId);

    // Down machines with active process connections
    if ((slug === "machine") && obj.status === "down") {
      const connectedIds = getLinkedIds(obj.id);
      const connectedActive = allObjects.filter(
        (o) => connectedIds.includes(o.id) && getTypeSlug(o.objectTypeId) === "production_order" && o.status === "active"
      );
      if (connectedActive.length > 0) {
        findings.push({
          id: `machine-down-${obj.id}`,
          severity: "critical",
          category: "Machine Downtime",
          title: `Machine DOWN: ${obj.name}`,
          description: `${obj.name} is down and is connected to ${connectedActive.length} active production order(s)`,
          objectId: obj.id,
          objectName: obj.name,
          typeKey: slug,
        });
      } else {
        findings.push({
          id: `machine-down-${obj.id}`,
          severity: "high",
          category: "Machine Downtime",
          title: `Machine DOWN: ${obj.name}`,
          description: `${obj.name} is down and may impact production capacity`,
          objectId: obj.id,
          objectName: obj.name,
          typeKey: slug,
        });
      }
    }

    // Blocked production orders
    if (slug === "production_order" && obj.status === "blocked") {
      findings.push({
        id: `blocked-order-${obj.id}`,
        severity: "critical",
        category: "Blocked Work",
        title: `Production Order BLOCKED: ${obj.name}`,
        description: `Production order ${obj.name} is blocked and cannot proceed`,
        objectId: obj.id,
        objectName: obj.name,
        typeKey: slug,
      });
    }

    // High-priority risks
    if (slug === "risk" && obj.riskScore >= 70 && obj.status !== "archived") {
      findings.push({
        id: `high-risk-${obj.id}`,
        severity: obj.riskScore >= 85 ? "critical" : "high",
        category: "Supply Chain Risk",
        title: `High Risk: ${obj.name}`,
        description: `Risk score ${obj.riskScore}/100 — ${obj.description ?? "No description"}`,
        objectId: obj.id,
        objectName: obj.name,
        typeKey: slug,
      });
    }

    // Delayed orders
    if (slug === "sales_order" && obj.status === "delayed") {
      findings.push({
        id: `delayed-order-${obj.id}`,
        severity: "high",
        category: "Delayed Orders",
        title: `Sales Order Delayed: ${obj.name}`,
        description: `${obj.name} is delayed`,
        objectId: obj.id,
        objectName: obj.name,
        typeKey: slug,
      });
    }

    // Unresolved incidents
    if (slug === "incident" && obj.status !== "complete" && obj.status !== "archived") {
      findings.push({
        id: `open-incident-${obj.id}`,
        severity: "medium",
        category: "Open Incidents",
        title: `Open Incident: ${obj.name}`,
        description: `Incident is open and unresolved — status: ${obj.status}`,
        objectId: obj.id,
        objectName: obj.name,
        typeKey: slug,
      });
    }

    // Objects with unknown status
    if (obj.status === "unknown") {
      findings.push({
        id: `unknown-status-${obj.id}`,
        severity: "low",
        category: "Data Quality",
        title: `Unknown Status: ${obj.name}`,
        description: `${obj.name} has unknown status — verify current state`,
        objectId: obj.id,
        objectName: obj.name,
        typeKey: slug,
      });
    }

    // Objects with no links
    const linkedIds = getLinkedIds(obj.id);
    if (linkedIds.length === 0 && obj.lifecycleState === "active") {
      findings.push({
        id: `isolated-${obj.id}`,
        severity: "low",
        category: "Missing Dependencies",
        title: `Isolated Object: ${obj.name}`,
        description: `${obj.name} has no relationships — verify it is correctly linked`,
        objectId: obj.id,
        objectName: obj.name,
        typeKey: slug,
      });
    }
  }

  return findings.sort((a, b) => {
    const order = { critical: 0, high: 1, medium: 2, low: 3 };
    return order[a.severity] - order[b.severity];
  });
}

export async function getRiskImpact(objectId: number) {
  const allLinks = await db.select().from(schema.linksTable);
  const typeMap = await getObjectTypeMap();

  const visited = new Set<number>();
  const queue = [objectId];
  const impactedIds: number[] = [];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);

    const neighbors = allLinks
      .filter((l) => l.fromObjectId === current || l.toObjectId === current)
      .map((l) => (l.fromObjectId === current ? l.toObjectId : l.fromObjectId))
      .filter((id) => !visited.has(id));

    for (const n of neighbors) {
      impactedIds.push(n);
      queue.push(n);
    }
  }

  const impactedRows = impactedIds.length > 0
    ? await db.select().from(schema.objectsTable).where(inArray(schema.objectsTable.id, impactedIds))
    : [];

  const impactedObjects = await enrichObjects(impactedRows, typeMap);
  const root = await db.select().from(schema.objectsTable).where(eq(schema.objectsTable.id, objectId));
  const [rootEnriched] = await enrichObjects(root, typeMap);

  return {
    rootObject: rootEnriched ?? null,
    impactedObjects,
    impactDepth: impactedIds.length,
    criticalImpacts: impactedObjects.filter((o) => o.status === "critical" || o.status === "down" || o.status === "blocked"),
  };
}
