import { Router } from "express";
import { eq, sql } from "drizzle-orm";
import { db, objectsTable, linksTable } from "@workspace/db";
import { OBJECT_TYPES } from "./objectTypes";

const router = Router();

router.get("/graph/data", async (req, res) => {
  const typeFilter = req.query.type ? String(req.query.type) : undefined;
  const rootObjectId = req.query.rootObjectId ? parseInt(String(req.query.rootObjectId), 10) : undefined;
  const depth = Math.min(parseInt(String(req.query.depth ?? "2"), 10) || 2, 3);

  const typeMap = new Map(OBJECT_TYPES.map((t) => [t.key, t]));

  let objects: typeof objectsTable.$inferSelect[];
  let links: typeof linksTable.$inferSelect[];

  if (rootObjectId && !isNaN(rootObjectId)) {
    const visited = new Set<number>([rootObjectId]);
    const frontier = new Set<number>([rootObjectId]);

    for (let d = 0; d < depth; d++) {
      if (frontier.size === 0) break;
      const frontierArr = [...frontier];
      frontier.clear();

      const connectedLinks = await db
        .select()
        .from(linksTable)
        .where(
          sql`${linksTable.fromObjectId} = ANY(${sql.raw(`ARRAY[${frontierArr.join(",")}]`)}) OR ${linksTable.toObjectId} = ANY(${sql.raw(`ARRAY[${frontierArr.join(",")}]`)})`
        );

      for (const link of connectedLinks) {
        if (!visited.has(link.fromObjectId)) {
          visited.add(link.fromObjectId);
          frontier.add(link.fromObjectId);
        }
        if (!visited.has(link.toObjectId)) {
          visited.add(link.toObjectId);
          frontier.add(link.toObjectId);
        }
      }
    }

    const visitedArr = [...visited];
    objects = await db
      .select()
      .from(objectsTable)
      .where(sql`${objectsTable.id} = ANY(${sql.raw(`ARRAY[${visitedArr.join(",")}]`)})`);

    const objectIds = objects.map((o) => o.id);
    links = await db
      .select()
      .from(linksTable)
      .where(
        sql`${linksTable.fromObjectId} = ANY(${sql.raw(`ARRAY[${objectIds.join(",")}]`)}) AND ${linksTable.toObjectId} = ANY(${sql.raw(`ARRAY[${objectIds.join(",")}]`)})`
      );
  } else if (typeFilter) {
    objects = await db
      .select()
      .from(objectsTable)
      .where(eq(objectsTable.typeKey, typeFilter))
      .limit(100);

    const objectIds = objects.map((o) => o.id);
    if (objectIds.length === 0) {
      res.json({ nodes: [], edges: [] });
      return;
    }

    links = await db
      .select()
      .from(linksTable)
      .where(
        sql`${linksTable.fromObjectId} = ANY(${sql.raw(`ARRAY[${objectIds.join(",")}]`)}) OR ${linksTable.toObjectId} = ANY(${sql.raw(`ARRAY[${objectIds.join(",")}]`)})`
      );

    const linkedIds = new Set<number>([
      ...objectIds,
      ...links.map((l) => l.fromObjectId),
      ...links.map((l) => l.toObjectId),
    ]);

    const allIds = [...linkedIds];
    objects = await db
      .select()
      .from(objectsTable)
      .where(sql`${objectsTable.id} = ANY(${sql.raw(`ARRAY[${allIds.join(",")}]`)})`)
      .limit(150);
  } else {
    objects = await db.select().from(objectsTable).limit(100);
    const objectIds = objects.map((o) => o.id);
    if (objectIds.length === 0) {
      res.json({ nodes: [], edges: [] });
      return;
    }
    links = await db
      .select()
      .from(linksTable)
      .where(
        sql`${linksTable.fromObjectId} = ANY(${sql.raw(`ARRAY[${objectIds.join(",")}]`)}) AND ${linksTable.toObjectId} = ANY(${sql.raw(`ARRAY[${objectIds.join(",")}]`)})`
      );
  }

  const nodes = objects.map((obj) => ({
    id: `node-${obj.id}`,
    objectId: obj.id,
    label: obj.name,
    typeKey: obj.typeKey,
    status: obj.status,
    color: typeMap.get(obj.typeKey)?.color ?? "#6B7280",
    riskScore: obj.riskScore,
    linkCount: obj.linkCount,
  }));

  const objectIdSet = new Set(objects.map((o) => o.id));
  const edges = links
    .filter((l) => objectIdSet.has(l.fromObjectId) && objectIdSet.has(l.toObjectId))
    .map((link) => ({
      id: `edge-${link.id}`,
      source: `node-${link.fromObjectId}`,
      target: `node-${link.toObjectId}`,
      linkTypeKey: link.linkTypeKey,
      label: link.linkTypeKey.replace(/_/g, " "),
    }));

  res.json({ nodes, edges });
});

export default router;
