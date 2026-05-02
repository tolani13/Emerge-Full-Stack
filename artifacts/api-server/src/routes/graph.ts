import { Router } from "express";
import { eq } from "drizzle-orm";
import { db, schema } from "../services/db";
import { getObjectTypeMap } from "../services/objectTypeService";
import { getLinkTypeMap } from "../services/linkTypeService";

const router = Router();

// GET /api/graph/data   (legacy)
// GET /api/ontology/graph
const graphHandler = async (req: any, res: any) => {
  const typeFilter    = req.query.type        as string | undefined;
  const statusFilter  = req.query.status      as string | undefined;
  const riskOnly      = req.query.risk_only === "true";
  const rootObjectId  = req.query.rootObjectId ? parseInt(req.query.rootObjectId as string, 10) : undefined;
  const depth         = Math.min(parseInt((req.query.depth as string) ?? "2", 10), 4);

  const [typeMap, ltMap] = await Promise.all([getObjectTypeMap(), getLinkTypeMap()]);

  // Resolve type filter to ID
  let filterTypeId: number | undefined;
  if (typeFilter) {
    for (const [id, t] of typeMap) {
      if (t.slug === typeFilter) { filterTypeId = id; break; }
    }
  }

  let allObjects = await db.select().from(schema.objectsTable);
  let allLinks   = await db.select().from(schema.linksTable);

  // Apply filters
  if (filterTypeId !== undefined) {
    allObjects = allObjects.filter((o) => o.objectTypeId === filterTypeId);
    const objectIds = new Set(allObjects.map((o) => o.id));
    allLinks = allLinks.filter((l) => objectIds.has(l.fromObjectId) && objectIds.has(l.toObjectId));
  }
  if (statusFilter) {
    allObjects = allObjects.filter((o) => o.status === statusFilter);
    const objectIds = new Set(allObjects.map((o) => o.id));
    allLinks = allLinks.filter((l) => objectIds.has(l.fromObjectId) && objectIds.has(l.toObjectId));
  }
  if (riskOnly) {
    allObjects = allObjects.filter((o) => o.riskScore > 0 || o.status === "critical" || o.status === "blocked" || o.status === "down");
    const objectIds = new Set(allObjects.map((o) => o.id));
    allLinks = allLinks.filter((l) => objectIds.has(l.fromObjectId) && objectIds.has(l.toObjectId));
  }

  // BFS depth limit from root
  if (rootObjectId !== undefined) {
    const visited = new Set<number>();
    const queue: { id: number; d: number }[] = [{ id: rootObjectId, d: 0 }];
    while (queue.length > 0) {
      const { id, d } = queue.shift()!;
      if (visited.has(id) || d > depth) continue;
      visited.add(id);
      for (const lnk of allLinks) {
        if (lnk.fromObjectId === id && !visited.has(lnk.toObjectId)) queue.push({ id: lnk.toObjectId, d: d + 1 });
        if (lnk.toObjectId === id && !visited.has(lnk.fromObjectId)) queue.push({ id: lnk.fromObjectId, d: d + 1 });
      }
    }
    allObjects = allObjects.filter((o) => visited.has(o.id));
    allLinks   = allLinks.filter((l) => visited.has(l.fromObjectId) && visited.has(l.toObjectId));
  }

  const nodes = allObjects.map((obj) => {
    const ot = typeMap.get(obj.objectTypeId);
    return {
      id: `obj-${obj.id}`,
      objectId: obj.id,
      label: obj.name,
      typeKey: ot?.slug ?? "unknown",
      status: obj.status,
      color: ot?.color ?? "#6B7280",
      riskScore: obj.riskScore,
      linkCount: obj.linkCount,
    };
  });

  const edges = allLinks.map((lnk) => {
    const lt = ltMap.get(lnk.linkTypeId);
    return {
      id: `lnk-${lnk.id}`,
      source: `obj-${lnk.fromObjectId}`,
      target: `obj-${lnk.toObjectId}`,
      linkTypeKey: lt?.slug ?? "unknown",
      label: lt?.name ?? "Link",
    };
  });

  res.json({ nodes, edges });
};

router.get("/data",  graphHandler);
router.get("/graph", graphHandler);

export default router;
