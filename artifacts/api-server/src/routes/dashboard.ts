import { Router } from "express";
import { sql } from "drizzle-orm";
import { db, objectsTable, linksTable, actionsTable } from "@workspace/db";
import { OBJECT_TYPES } from "./objectTypes";

const router = Router();

router.get("/dashboard/stats", async (req, res) => {
  const [
    totalObjectsResult,
    objectsByTypeResult,
    objectsByStatusResult,
    totalLinksResult,
    criticalResult,
    warningResult,
    recentActionsResult,
    topRisksResult,
  ] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(objectsTable),
    db
      .select({ typeKey: objectsTable.typeKey, count: sql<number>`count(*)::int` })
      .from(objectsTable)
      .groupBy(objectsTable.typeKey),
    db
      .select({ status: objectsTable.status, count: sql<number>`count(*)::int` })
      .from(objectsTable)
      .groupBy(objectsTable.status),
    db.select({ count: sql<number>`count(*)::int` }).from(linksTable),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(objectsTable)
      .where(sql`${objectsTable.status} = 'critical'`),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(objectsTable)
      .where(sql`${objectsTable.status} = 'warning'`),
    db
      .select({ count: sql<number>`count(*)::int` })
      .from(actionsTable)
      .where(sql`${actionsTable.createdAt} > NOW() - INTERVAL '24 hours'`),
    db
      .select()
      .from(objectsTable)
      .orderBy(sql`${objectsTable.riskScore} DESC`)
      .limit(5),
  ]);

  const typeMap = new Map(OBJECT_TYPES.map((t) => [t.key, t]));

  const objectsByType = objectsByTypeResult.map((row) => ({
    typeKey: row.typeKey,
    label: typeMap.get(row.typeKey)?.label ?? row.typeKey,
    count: row.count,
    color: typeMap.get(row.typeKey)?.color ?? "#6B7280",
  }));

  res.json({
    totalObjects: totalObjectsResult[0]?.count ?? 0,
    objectsByType,
    objectsByStatus: objectsByStatusResult,
    totalLinks: totalLinksResult[0]?.count ?? 0,
    criticalObjects: criticalResult[0]?.count ?? 0,
    warningObjects: warningResult[0]?.count ?? 0,
    recentActionsCount: recentActionsResult[0]?.count ?? 0,
    topRisks: topRisksResult,
  });
});

router.get("/dashboard/recent-activity", async (req, res) => {
  const limit = Math.min(parseInt(String(req.query.limit ?? "20"), 10) || 20, 100);
  const actions = await db
    .select()
    .from(actionsTable)
    .orderBy(sql`${actionsTable.createdAt} DESC`)
    .limit(limit);
  res.json(actions);
});

export default router;
