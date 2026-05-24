/**
 * Object Explorer API
 *
 * GET  /api/explorer/search        — advanced multi-filter object search
 * GET  /api/explorer/summary       — aggregate stats for a filtered result set
 * POST /api/explorer/compare       — side-by-side comparison of selected objects
 */
import { Router } from "express";
import {
  and, asc, desc, eq, gte, ilike, inArray, lte, or, sql, ne,
} from "drizzle-orm";
import { db, schema } from "../services/db";
import { enrichObjects } from "../services/objectService";
import { getObjectTypeMap } from "../services/objectTypeService";
import { getRiskFindings } from "../services/riskService";
import { getLinksForObject } from "../services/linkService";

const router = Router();

// ── Helpers ───────────────────────────────────────────────────────────────────

function parseList(val: unknown): string[] {
  if (!val) return [];
  if (typeof val === "string") return val.split(",").map((s) => s.trim()).filter(Boolean);
  if (Array.isArray(val)) return (val as string[]).map((s) => s.trim()).filter(Boolean);
  return [];
}

function parseBool(val: unknown): boolean | undefined {
  if (val === "true" || val === "1") return true;
  if (val === "false" || val === "0") return false;
  return undefined;
}

async function buildSearchConditions(q: Record<string, unknown>) {
  const types = parseList(q.types);
  const statuses = parseList(q.statuses);
  const priorities = parseList(q.priorities);
  const owners = parseList(q.owners);
  const locations = parseList(q.locations);
  const search = (q.search ?? q.q) as string | undefined;
  const minConf = q.minConfidence ? parseInt(q.minConfidence as string, 10) : undefined;
  const maxConf = q.maxConfidence ? parseInt(q.maxConfidence as string, 10) : undefined;
  const hasIncoming = parseBool(q.hasIncomingLinks);
  const hasOutgoing = parseBool(q.hasOutgoingLinks);
  const hasOpenRisks = parseBool(q.hasOpenRisks);
  const hasAuditEvents = parseBool(q.hasAuditEvents);
  const isMissingDeps = parseBool(q.isMissingDeps);

  const conditions = [];

  // Object type filter — resolve slugs to IDs
  if (types.length > 0) {
    const typeMap = await getObjectTypeMap();
    const ids: number[] = [];
    for (const [id, t] of typeMap) {
      if (types.includes(t.slug)) ids.push(id);
    }
    if (ids.length > 0) conditions.push(inArray(schema.objectsTable.objectTypeId, ids));
    else conditions.push(sql`false`); // no matching type
  }

  if (statuses.length > 0)   conditions.push(inArray(schema.objectsTable.status, statuses));
  if (priorities.length > 0) conditions.push(inArray(schema.objectsTable.priority, priorities));
  if (owners.length > 0)     conditions.push(inArray(schema.objectsTable.owner, owners));
  if (locations.length > 0)  conditions.push(inArray(schema.objectsTable.location, locations));

  if (minConf !== undefined && !isNaN(minConf)) conditions.push(gte(schema.objectsTable.confidenceScore, minConf));
  if (maxConf !== undefined && !isNaN(maxConf)) conditions.push(lte(schema.objectsTable.confidenceScore, maxConf));

  // Universal text search: name, description, externalId, owner, location, tags, properties
  if (search && search.trim()) {
    const term = `%${search.trim()}%`;
    conditions.push(
      or(
        ilike(schema.objectsTable.name, term),
        ilike(schema.objectsTable.description, term),
        ilike(schema.objectsTable.externalId, term),
        ilike(schema.objectsTable.owner, term),
        ilike(schema.objectsTable.location, term),
        sql`${schema.objectsTable.tagsJson}::text ilike ${term}`,
        sql`${schema.objectsTable.propertiesJson}::text ilike ${term}`,
      )
    );
  }

  // Link-direction filters — use EXISTS subqueries
  if (hasIncoming === true) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM links WHERE links.to_object_id = ${schema.objectsTable.id})`
    );
  } else if (hasIncoming === false) {
    conditions.push(
      sql`NOT EXISTS (SELECT 1 FROM links WHERE links.to_object_id = ${schema.objectsTable.id})`
    );
  }

  if (hasOutgoing === true) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM links WHERE links.from_object_id = ${schema.objectsTable.id})`
    );
  } else if (hasOutgoing === false) {
    conditions.push(
      sql`NOT EXISTS (SELECT 1 FROM links WHERE links.from_object_id = ${schema.objectsTable.id})`
    );
  }

  // Has open risks: linked risk objects with status != archived
  if (hasOpenRisks === true) {
    conditions.push(
      sql`EXISTS (
        SELECT 1 FROM links l
        JOIN objects r ON (r.id = l.to_object_id OR r.id = l.from_object_id)
        JOIN object_types ot ON ot.id = r.object_type_id
        WHERE (l.from_object_id = ${schema.objectsTable.id} OR l.to_object_id = ${schema.objectsTable.id})
          AND ot.slug = 'risk'
          AND r.status NOT IN ('archived', 'inactive')
          AND r.id != ${schema.objectsTable.id}
      )`
    );
  } else if (hasOpenRisks === false) {
    conditions.push(
      sql`NOT EXISTS (
        SELECT 1 FROM links l
        JOIN objects r ON (r.id = l.to_object_id OR r.id = l.from_object_id)
        JOIN object_types ot ON ot.id = r.object_type_id
        WHERE (l.from_object_id = ${schema.objectsTable.id} OR l.to_object_id = ${schema.objectsTable.id})
          AND ot.slug = 'risk'
          AND r.status NOT IN ('archived', 'inactive')
          AND r.id != ${schema.objectsTable.id}
      )`
    );
  }

  // Has audit events
  if (hasAuditEvents === true) {
    conditions.push(
      sql`EXISTS (SELECT 1 FROM audit_events ae WHERE ae.object_id = ${schema.objectsTable.id})`
    );
  } else if (hasAuditEvents === false) {
    conditions.push(
      sql`NOT EXISTS (SELECT 1 FROM audit_events ae WHERE ae.object_id = ${schema.objectsTable.id})`
    );
  }

  // Missing critical dependencies: linkCount = 0 (isolated node)
  if (isMissingDeps === true) {
    conditions.push(eq(schema.objectsTable.linkCount, 0));
  }

  return conditions;
}

function buildOrderBy(sortBy: string, sortOrder: string) {
  const dir = sortOrder === "asc" ? asc : desc;
  switch (sortBy) {
    case "name":            return dir(schema.objectsTable.name);
    case "status":          return dir(schema.objectsTable.status);
    case "priority":        return dir(schema.objectsTable.priority);
    case "confidence":      return dir(schema.objectsTable.confidenceScore);
    case "linkCount":       return dir(schema.objectsTable.linkCount);
    case "createdAt":       return dir(schema.objectsTable.createdAt);
    case "updatedAt":       return dir(schema.objectsTable.updatedAt);
    default:                return dir(schema.objectsTable.riskScore);
  }
}

// ── GET /api/explorer/search ──────────────────────────────────────────────────

router.get("/search", async (req, res) => {
  const q = req.query as Record<string, unknown>;
  const limit = Math.min(parseInt((q.limit as string) ?? "100", 10), 500);
  const offset = Math.max(parseInt((q.offset as string) ?? "0", 10), 0);
  const sortBy = (q.sortBy as string) ?? "riskScore";
  const sortOrder = (q.sortOrder as string) ?? "desc";

  const conditions = await buildSearchConditions(q);
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, countRows] = await Promise.all([
    db
      .select()
      .from(schema.objectsTable)
      .where(where)
      .orderBy(buildOrderBy(sortBy, sortOrder))
      .limit(limit)
      .offset(offset),
    db
      .select({ count: sql<number>`cast(count(*) as int)` })
      .from(schema.objectsTable)
      .where(where),
  ]);

  const objects = await enrichObjects(rows);
  const total = countRows[0]?.count ?? 0;

  res.json({ objects, total, limit, offset, sortBy, sortOrder });
});

// ── GET /api/explorer/summary ─────────────────────────────────────────────────

router.get("/summary", async (req, res) => {
  const q = req.query as Record<string, unknown>;
  const conditions = await buildSearchConditions(q);
  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [rows, typeMap] = await Promise.all([
    db.select().from(schema.objectsTable).where(where),
    getObjectTypeMap(),
  ]);

  const enriched = await enrichObjects(rows, typeMap);
  const total = enriched.length;

  // By type
  const byTypeMap = new Map<string, { label: string; count: number; color: string }>();
  for (const o of enriched) {
    const key = o.typeKey;
    const existing = byTypeMap.get(key);
    if (existing) existing.count++;
    else byTypeMap.set(key, { label: o.typeLabel, count: 1, color: o.typeColor });
  }
  const byType = [...byTypeMap.entries()]
    .map(([typeKey, v]) => ({ typeKey, ...v }))
    .sort((a, b) => b.count - a.count);

  // By status
  const byStatusMap = new Map<string, number>();
  for (const o of enriched) byStatusMap.set(o.status, (byStatusMap.get(o.status) ?? 0) + 1);
  const byStatus = [...byStatusMap.entries()]
    .map(([status, count]) => ({ status, count }))
    .sort((a, b) => b.count - a.count);

  // By priority
  const byPriorityMap = new Map<string, number>();
  for (const o of enriched) {
    const p = o.priority ?? "none";
    byPriorityMap.set(p, (byPriorityMap.get(p) ?? 0) + 1);
  }
  const byPriority = [...byPriorityMap.entries()]
    .map(([priority, count]) => ({ priority, count }))
    .sort((a, b) => b.count - a.count);

  const highRisk = enriched.filter((o) => o.riskScore >= 70);
  const blockedDownDelayed = enriched.filter((o) =>
    ["blocked", "down", "delayed", "critical"].includes(o.status)
  );
  const lowConfidence = enriched.filter((o) => o.confidenceScore < 60);
  const isolated = enriched.filter((o) => o.linkCount === 0);

  res.json({
    total,
    byType,
    byStatus,
    byPriority,
    highRiskCount: highRisk.length,
    highRiskObjects: highRisk.slice(0, 5).map((o) => ({ id: o.id, name: o.name, riskScore: o.riskScore, typeKey: o.typeKey })),
    blockedDownDelayedCount: blockedDownDelayed.length,
    blockedDownDelayedObjects: blockedDownDelayed.slice(0, 5).map((o) => ({ id: o.id, name: o.name, status: o.status, typeKey: o.typeKey })),
    lowConfidenceCount: lowConfidence.length,
    isolatedCount: isolated.length,
  });
});

// ── POST /api/explorer/compare ────────────────────────────────────────────────

router.post("/compare", async (req, res) => {
  const { objectIds } = req.body as { objectIds: number[] };
  if (!Array.isArray(objectIds) || objectIds.length < 2 || objectIds.length > 8) {
    return res.status(400).json({ error: "Provide 2–8 object IDs to compare" });
  }

  const rows = await db
    .select()
    .from(schema.objectsTable)
    .where(inArray(schema.objectsTable.id, objectIds));

  const enriched = await enrichObjects(rows);

  const allFindings = await getRiskFindings();

  const compared = await Promise.all(
    enriched.map(async (obj) => {
      const links = await getLinksForObject(obj.id);
      const inbound = links.filter((l) => l.toObjectId === obj.id);
      const outbound = links.filter((l) => l.fromObjectId === obj.id);

      const linkedRisks = allFindings.filter(
        (f) => f.objectId === obj.id || f.affectedObjectIds.includes(obj.id)
      );

      const auditRows = await db
        .select()
        .from(schema.auditEventsTable)
        .where(eq(schema.auditEventsTable.objectId, obj.id))
        .orderBy(desc(schema.auditEventsTable.createdAt))
        .limit(3);

      return {
        id: obj.id,
        name: obj.name,
        typeKey: obj.typeKey,
        typeLabel: obj.typeLabel,
        typeColor: obj.typeColor,
        status: obj.status,
        lifecycleState: obj.lifecycleState,
        priority: obj.priority,
        owner: obj.owner,
        location: obj.location,
        externalId: obj.externalId,
        riskScore: obj.riskScore,
        confidenceScore: obj.confidenceScore,
        linkCount: obj.linkCount,
        inboundCount: inbound.length,
        outboundCount: outbound.length,
        openRiskCount: linkedRisks.length,
        recentAuditCount: auditRows.length,
        recentAuditEvents: auditRows.map((a) => ({
          summary: a.summary,
          eventType: a.eventType,
          createdAt: a.createdAt,
        })),
        tags: obj.tagsJson ?? [],
        description: obj.description,
      };
    })
  );

  res.json({ compared, generatedAt: new Date().toISOString() });
});

// ── GET /api/explorer/filter-options ─────────────────────────────────────────

router.get("/filter-options", async (_req, res) => {
  const [typeMap, ownerRows, locationRows] = await Promise.all([
    getObjectTypeMap(),
    db
      .select({ owner: schema.objectsTable.owner })
      .from(schema.objectsTable)
      .where(sql`${schema.objectsTable.owner} IS NOT NULL`)
      .groupBy(schema.objectsTable.owner)
      .orderBy(asc(schema.objectsTable.owner)),
    db
      .select({ location: schema.objectsTable.location })
      .from(schema.objectsTable)
      .where(sql`${schema.objectsTable.location} IS NOT NULL`)
      .groupBy(schema.objectsTable.location)
      .orderBy(asc(schema.objectsTable.location)),
  ]);

  const objectTypes = [...typeMap.values()].map((t) => ({
    slug: t.slug,
    name: t.name,
    color: t.color,
    icon: t.icon,
  }));

  res.json({
    objectTypes,
    statuses: ["active", "warning", "critical", "down", "blocked", "delayed", "pending", "inactive", "archived"],
    priorities: ["critical", "high", "medium", "low"],
    owners: ownerRows.map((r) => r.owner).filter(Boolean),
    locations: locationRows.map((r) => r.location).filter(Boolean),
  });
});

export default router;
