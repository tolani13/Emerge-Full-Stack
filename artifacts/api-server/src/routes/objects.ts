import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";
import { listObjects, getObjectById, enrichObjects } from "../services/objectService";
import { getObjectTypeSlugMap } from "../services/objectTypeService";
import { getLinksForObject } from "../services/linkService";
import { writeAuditEvent } from "../services/auditService";

const router = Router();

const CreateObjectBody = z.object({
  typeKey: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  status: z.string().optional().default("active"),
  lifecycleState: z.string().optional().default("active"),
  priority: z.string().optional(),
  owner: z.string().optional(),
  location: z.string().optional(),
  externalId: z.string().optional(),
  propertiesJson: z.record(z.unknown()).optional().default({}),
  tagsJson: z.array(z.string()).optional().default([]),
  riskScore: z.number().int().min(0).max(100).optional().default(0),
  confidenceScore: z.number().int().min(0).max(100).optional().default(100),
});

const UpdateObjectBody = CreateObjectBody.partial().omit({ typeKey: true });

// GET /api/objects
router.get("/", async (req, res) => {
  const { type, status, lifecycleState, priority, owner, tag, search } = req.query as Record<string, string>;
  const limit = Math.min(parseInt((req.query.limit as string) ?? "100", 10), 500);
  const offset = Math.max(parseInt((req.query.offset as string) ?? "0", 10), 0);
  const result = await listObjects({ type, status, lifecycleState, priority, owner, tag, search, limit, offset });
  res.json(result);
});

// GET /api/objects/:id
router.get("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const obj = await getObjectById(id);
  if (!obj) return res.status(404).json({ error: "Object not found" });

  const [links, recentAudit] = await Promise.all([
    getLinksForObject(id),
    db
      .select()
      .from(schema.auditEventsTable)
      .where(eq(schema.auditEventsTable.objectId, id))
      .orderBy(schema.auditEventsTable.createdAt)
      .limit(20),
  ]);

  const outboundLinks = links.filter((l) => l.fromObjectId === id);
  const inboundLinks  = links.filter((l) => l.toObjectId   === id);

  res.json({ ...obj, outboundLinks, inboundLinks, recentActions: recentAudit });
});

// POST /api/objects
router.post("/", async (req, res) => {
  const parsed = CreateObjectBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const slugMap = await getObjectTypeSlugMap();
  const objType = slugMap.get(parsed.data.typeKey);
  if (!objType) return res.status(400).json({ error: `Unknown object type: ${parsed.data.typeKey}` });

  const { typeKey, ...rest } = parsed.data;
  const [row] = await db
    .insert(schema.objectsTable)
    .values({ objectTypeId: objType.id, ...rest })
    .returning();

  await writeAuditEvent({
    eventType: "object.created",
    summary: `Created ${objType.name}: ${row.name}`,
    objectId: row.id,
    after: { id: row.id, name: row.name, typeKey },
  });

  const enriched = await enrichObjects([row]);
  res.status(201).json(enriched[0]);
});

// PATCH /api/objects/:id
router.patch("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const parsed = UpdateObjectBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await getObjectById(id);
  if (!existing) return res.status(404).json({ error: "Object not found" });

  const [updated] = await db
    .update(schema.objectsTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(schema.objectsTable.id, id))
    .returning();

  await writeAuditEvent({
    eventType: parsed.data.status && parsed.data.status !== existing.status
      ? "object.status_changed"
      : "object.updated",
    summary: `Updated ${existing.typeLabel}: ${existing.name}`,
    objectId: id,
    before: { status: existing.status, name: existing.name },
    after: { status: updated.status, name: updated.name },
  });

  const enriched = await enrichObjects([updated]);
  res.json(enriched[0]);
});

// DELETE /api/objects/:id
router.delete("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const existing = await getObjectById(id);
  if (!existing) return res.status(404).json({ error: "Object not found" });

  await db.delete(schema.objectsTable).where(eq(schema.objectsTable.id, id));

  await writeAuditEvent({
    eventType: "object.deleted",
    summary: `Deleted ${existing.typeLabel}: ${existing.name}`,
    before: { id, name: existing.name, typeKey: existing.typeKey },
  });

  res.json({ success: true, message: `Deleted ${existing.name}` });
});

export default router;
