import { Router } from "express";
import { sql, desc } from "drizzle-orm";
import { db, objectsTable, linksTable } from "@workspace/db";
import { OBJECT_TYPES } from "./objectTypes";

const router = Router();

router.get("/risks/summary", async (req, res) => {
  const typeMap = new Map(OBJECT_TYPES.map((t) => [t.key, t]));

  const [allObjects, riskByTypeResult] = await Promise.all([
    db.select().from(objectsTable).orderBy(desc(objectsTable.riskScore)),
    db
      .select({
        typeKey: objectsTable.typeKey,
        avgRiskScore: sql<number>`avg(${objectsTable.riskScore})::int`,
        count: sql<number>`count(*)::int`,
      })
      .from(objectsTable)
      .groupBy(objectsTable.typeKey),
  ]);

  const highRiskCount = allObjects.filter((o) => o.riskScore >= 70).length;
  const mediumRiskCount = allObjects.filter((o) => o.riskScore >= 40 && o.riskScore < 70).length;
  const lowRiskCount = allObjects.filter((o) => o.riskScore < 40).length;

  const criticalObjects = allObjects
    .filter((o) => o.status === "critical" || o.riskScore >= 70)
    .slice(0, 20);

  const riskByType = riskByTypeResult.map((row) => ({
    typeKey: row.typeKey,
    label: typeMap.get(row.typeKey)?.label ?? row.typeKey,
    avgRiskScore: row.avgRiskScore,
    count: row.count,
  }));

  const allLinks = await db.select().from(linksTable);
  const linkedFromIds = new Set(allLinks.map((l) => l.fromObjectId));
  const linkedToIds = new Set(allLinks.map((l) => l.toObjectId));

  const missingLinks: Array<{
    objectId: number;
    objectName: string;
    typeKey: string;
    issue: string;
  }> = [];

  for (const obj of allObjects) {
    const hasOutbound = linkedFromIds.has(obj.id);
    const hasInbound = linkedToIds.has(obj.id);

    if (!hasOutbound && !hasInbound) {
      missingLinks.push({
        objectId: obj.id,
        objectName: obj.name,
        typeKey: obj.typeKey,
        issue: "Isolated object — no relationships defined",
      });
    } else if (obj.typeKey === "risk" && !hasOutbound) {
      missingLinks.push({
        objectId: obj.id,
        objectName: obj.name,
        typeKey: obj.typeKey,
        issue: "Risk has no affected objects linked",
      });
    } else if (obj.typeKey === "machine" && !hasOutbound) {
      missingLinks.push({
        objectId: obj.id,
        objectName: obj.name,
        typeKey: obj.typeKey,
        issue: "Machine has no associated processes",
      });
    } else if (obj.typeKey === "order" && !hasOutbound) {
      missingLinks.push({
        objectId: obj.id,
        objectName: obj.name,
        typeKey: obj.typeKey,
        issue: "Order has no associated parts or customers",
      });
    }
  }

  res.json({
    highRiskCount,
    mediumRiskCount,
    lowRiskCount,
    criticalObjects,
    riskByType,
    missingLinks: missingLinks.slice(0, 20),
  });
});

router.get("/risks/bottlenecks", async (req, res) => {
  const objects = await db.select().from(objectsTable);
  const allLinks = await db.select().from(linksTable);

  const inboundCounts = new Map<number, number>();
  const outboundCounts = new Map<number, number>();
  const affectedBy = new Map<number, number[]>();

  for (const link of allLinks) {
    outboundCounts.set(link.fromObjectId, (outboundCounts.get(link.fromObjectId) ?? 0) + 1);
    inboundCounts.set(link.toObjectId, (inboundCounts.get(link.toObjectId) ?? 0) + 1);

    const affected = affectedBy.get(link.toObjectId) ?? [];
    affected.push(link.fromObjectId);
    affectedBy.set(link.toObjectId, affected);
  }

  const scored = objects.map((obj) => {
    const inbound = inboundCounts.get(obj.id) ?? 0;
    const outbound = outboundCounts.get(obj.id) ?? 0;
    const total = inbound + outbound;
    const isHighLink = total >= 4;
    const isCritical = obj.status === "critical";
    const isWarning = obj.status === "warning";
    const isHighRisk = obj.riskScore >= 60;

    const reasons: string[] = [];
    if (isHighLink) reasons.push(`High connectivity (${total} links)`);
    if (isCritical) reasons.push("Critical status");
    if (isWarning) reasons.push("Warning status");
    if (isHighRisk) reasons.push(`Elevated risk score (${obj.riskScore})`);
    if (inbound >= 3) reasons.push(`${inbound} objects depend on this`);

    if (reasons.length === 0) return null;

    return {
      objectId: obj.id,
      objectName: obj.name,
      typeKey: obj.typeKey,
      status: obj.status,
      linkCount: total,
      riskScore: obj.riskScore,
      reason: reasons.join("; "),
      impactedObjectIds: affectedBy.get(obj.id) ?? [],
    };
  });

  const bottlenecks = scored
    .filter(Boolean)
    .sort((a, b) => {
      const scoreA = (a!.riskScore / 100) * 0.4 + (a!.linkCount / 10) * 0.4 + (a!.status === "critical" ? 1 : 0) * 0.2;
      const scoreB = (b!.riskScore / 100) * 0.4 + (b!.linkCount / 10) * 0.4 + (b!.status === "critical" ? 1 : 0) * 0.2;
      return scoreB - scoreA;
    })
    .slice(0, 15);

  res.json(bottlenecks);
});

export default router;
