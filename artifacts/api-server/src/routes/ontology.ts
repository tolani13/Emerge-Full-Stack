/**
 * Ontology routes — entity detail and graph views.
 *
 * GET /api/ontology/entity/:id — full entity detail including links, available actions
 * GET /api/ontology/graph      — graph data (alias for /api/graph/data)
 */
import { Router } from "express";
import { eq, desc } from "drizzle-orm";
import { db, schema } from "../services/db";
import { getObjectById } from "../services/objectService";
import { getLinksForObject } from "../services/linkService";

const router = Router();

// GET /api/ontology/entity/:id
router.get("/entity/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const obj = await getObjectById(id);
  if (!obj) return res.status(404).json({ error: "Object not found" });

  const [links, recentAudit, actionTypes] = await Promise.all([
    getLinksForObject(id),
    db
      .select()
      .from(schema.auditEventsTable)
      .where(eq(schema.auditEventsTable.objectId, id))
      .orderBy(desc(schema.auditEventsTable.createdAt))
      .limit(20),
    db.select().from(schema.actionTypesTable).orderBy(schema.actionTypesTable.name),
  ]);

  const outboundLinks = links.filter((l) => l.fromObjectId === id);
  const inboundLinks  = links.filter((l) => l.toObjectId   === id);

  // Available actions: those that target this object type, or general actions
  const availableActions = actionTypes.filter(
    (at) => at.targetObjectTypeId === null || at.targetObjectTypeId === obj.objectTypeId
  );

  res.json({
    ...obj,
    outboundLinks,
    inboundLinks,
    linkedObjects: [...outboundLinks.map((l) => l.toObject), ...inboundLinks.map((l) => l.fromObject)].filter(Boolean),
    recentAuditEvents: recentAudit.map((r) => ({ ...r, actionType: r.eventType, description: r.summary })),
    availableActions,
  });
});

export default router;
