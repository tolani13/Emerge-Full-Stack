import { Router } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { db, schema } from "../services/db";
import { getTopRisks } from "../services/riskService";
import { getObjectTypeMap } from "../services/objectTypeService";

const router = Router();

// GET /api/dashboard/stats  (legacy alias)
// GET /api/dashboard/summary
const summaryHandler = async (_req: any, res: any) => {
  const [allObjects, allLinks, recentAudit, pendingActions, typeMap] = await Promise.all([
    db.select().from(schema.objectsTable),
    db.select({ count: sql<number>`cast(count(*) as int)` }).from(schema.linksTable),
    db.select().from(schema.auditEventsTable).orderBy(desc(schema.auditEventsTable.createdAt)).limit(20),
    db.select({ count: sql<number>`cast(count(*) as int)` }).from(schema.workflowActionsTable)
      .where(eq(schema.workflowActionsTable.status, "pending_review")),
    getObjectTypeMap(),
  ]);

  const totalObjects   = allObjects.length;
  const totalLinks     = allLinks[0]?.count ?? 0;

  const criticalObjects = allObjects.filter((o) => o.status === "critical").length;
  const warningObjects  = allObjects.filter((o) => o.status === "warning").length;
  const blockedObjects  = allObjects.filter((o) => o.status === "blocked").length;
  const downObjects     = allObjects.filter((o) => o.status === "down").length;

  // Objects by type
  const typeCountMap = new Map<number, number>();
  for (const obj of allObjects) {
    typeCountMap.set(obj.objectTypeId, (typeCountMap.get(obj.objectTypeId) ?? 0) + 1);
  }
  const objectsByType = [...typeCountMap.entries()]
    .map(([typeId, count]) => {
      const ot = typeMap.get(typeId);
      return { typeKey: ot?.slug ?? "unknown", label: ot?.name ?? "Unknown", count, color: ot?.color ?? "#6B7280" };
    })
    .sort((a, b) => b.count - a.count);

  // Objects by status
  const statusCountMap = new Map<string, number>();
  for (const obj of allObjects) {
    statusCountMap.set(obj.status, (statusCountMap.get(obj.status) ?? 0) + 1);
  }
  const objectsByStatus = [...statusCountMap.entries()].map(([status, count]) => ({ status, count }));

  const topRisks = await getTopRisks(5);

  const enrichedAudit = recentAudit.map((r) => ({
    ...r,
    actionType: r.eventType,
    description: r.summary,
    metadata: r.afterJson ?? {},
  }));

  res.json({
    totalObjects,
    objectsByType,
    objectsByStatus,
    totalLinks,
    criticalObjects,
    warningObjects,
    blockedObjects,
    downObjects,
    recentActionsCount: recentAudit.length,
    topRisks,
    pendingWorkflowActions: pendingActions[0]?.count ?? 0,
  });
};

// GET /api/dashboard/recent-activity
router.get("/recent-activity", async (req, res) => {
  const limit = Math.min(parseInt((req.query.limit as string) ?? "20", 10), 100);
  const rows = await db
    .select()
    .from(schema.auditEventsTable)
    .orderBy(desc(schema.auditEventsTable.createdAt))
    .limit(limit);
  res.json(rows.map((r) => ({ ...r, actionType: r.eventType, description: r.summary, metadata: r.afterJson ?? {} })));
});

router.get("/stats",   summaryHandler);
router.get("/summary", summaryHandler);

export default router;
