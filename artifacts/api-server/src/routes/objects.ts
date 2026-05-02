import { Router } from "express";
import { eq, ilike, sql, and, type SQL } from "drizzle-orm";
import { db, objectsTable, actionsTable } from "@workspace/db";
import { z } from "zod";

const router = Router();

const listQuerySchema = z.object({
  type: z.string().optional(),
  status: z.string().optional(),
  search: z.string().optional(),
  limit: z.coerce.number().min(1).max(500).default(100),
  offset: z.coerce.number().min(0).default(0),
});

const createBodySchema = z.object({
  typeKey: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  status: z.enum(["active", "inactive", "warning", "critical", "archived"]).default("active"),
  owner: z.string().optional(),
  tags: z.array(z.string()).default([]),
  properties: z.record(z.string(), z.unknown()).default({}),
});

const updateBodySchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  status: z.enum(["active", "inactive", "warning", "critical", "archived"]).optional(),
  owner: z.string().optional(),
  tags: z.array(z.string()).optional(),
  properties: z.record(z.string(), z.unknown()).optional(),
});

router.get("/objects", async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query parameters" });
    return;
  }
  const { type, status, search, limit, offset } = parsed.data;

  const conditions: SQL[] = [];
  if (type) conditions.push(eq(objectsTable.typeKey, type));
  if (status) conditions.push(eq(objectsTable.status, status));
  if (search) {
    conditions.push(ilike(objectsTable.name, `%${search}%`));
  }

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const [objects, countResult] = await Promise.all([
    db.select().from(objectsTable).where(where).limit(limit).offset(offset).orderBy(objectsTable.createdAt),
    db.select({ count: sql<number>`count(*)::int` }).from(objectsTable).where(where),
  ]);

  res.json({
    objects,
    total: countResult[0]?.count ?? 0,
    limit,
    offset,
  });
});

router.post("/objects", async (req, res) => {
  const parsed = createBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const [obj] = await db
    .insert(objectsTable)
    .values({
      typeKey: parsed.data.typeKey,
      name: parsed.data.name,
      description: parsed.data.description ?? null,
      status: parsed.data.status,
      owner: parsed.data.owner ?? null,
      tags: parsed.data.tags,
      properties: parsed.data.properties,
    })
    .returning();

  await db.insert(actionsTable).values({
    actionType: "create",
    objectId: obj.id,
    objectName: obj.name,
    objectType: obj.typeKey,
    description: `Created ${obj.typeKey} "${obj.name}"`,
    actor: "user",
  });

  res.status(201).json(obj);
});

router.get("/objects/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const [obj] = await db.select().from(objectsTable).where(eq(objectsTable.id, id));
  if (!obj) {
    res.status(404).json({ error: "Object not found" });
    return;
  }

  const { linksTable } = await import("@workspace/db");

  const [outboundLinks, inboundLinks, recentActions] = await Promise.all([
    db.select().from(linksTable).where(eq(linksTable.fromObjectId, id)),
    db.select().from(linksTable).where(eq(linksTable.toObjectId, id)),
    db.select().from(actionsTable).where(eq(actionsTable.objectId, id)).limit(10).orderBy(actionsTable.createdAt),
  ]);

  const relatedIds = [
    ...outboundLinks.map((l) => l.toObjectId),
    ...inboundLinks.map((l) => l.fromObjectId),
  ];

  const relatedObjects =
    relatedIds.length > 0
      ? await db.select().from(objectsTable).where(sql`${objectsTable.id} = ANY(${sql.raw(`ARRAY[${relatedIds.join(",")}]`)})`)
      : [];

  const objectMap = new Map(relatedObjects.map((o) => [o.id, o]));

  const outboundWithObjects = outboundLinks.map((l) => ({
    ...l,
    fromObject: obj,
    toObject: objectMap.get(l.toObjectId) ?? null,
  }));

  const inboundWithObjects = inboundLinks.map((l) => ({
    ...l,
    fromObject: objectMap.get(l.fromObjectId) ?? null,
    toObject: obj,
  }));

  res.json({
    ...obj,
    outboundLinks: outboundWithObjects,
    inboundLinks: inboundWithObjects,
    recentActions,
  });
});

router.put("/objects/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const parsed = updateBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const updateData: Record<string, unknown> = {
    updatedAt: new Date(),
  };
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
  if (parsed.data.description !== undefined) updateData.description = parsed.data.description;
  if (parsed.data.status !== undefined) updateData.status = parsed.data.status;
  if (parsed.data.owner !== undefined) updateData.owner = parsed.data.owner;
  if (parsed.data.tags !== undefined) updateData.tags = parsed.data.tags;
  if (parsed.data.properties !== undefined) updateData.properties = parsed.data.properties;

  const [updated] = await db
    .update(objectsTable)
    .set(updateData)
    .where(eq(objectsTable.id, id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Object not found" });
    return;
  }

  await db.insert(actionsTable).values({
    actionType: "update",
    objectId: updated.id,
    objectName: updated.name,
    objectType: updated.typeKey,
    description: `Updated ${updated.typeKey} "${updated.name}"`,
    actor: "user",
    metadata: parsed.data as Record<string, unknown>,
  });

  res.json(updated);
});

router.delete("/objects/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const [obj] = await db.select().from(objectsTable).where(eq(objectsTable.id, id));
  if (!obj) {
    res.status(404).json({ error: "Object not found" });
    return;
  }

  await db.delete(objectsTable).where(eq(objectsTable.id, id));

  await db.insert(actionsTable).values({
    actionType: "delete",
    objectId: null,
    objectName: obj.name,
    objectType: obj.typeKey,
    description: `Deleted ${obj.typeKey} "${obj.name}"`,
    actor: "user",
  });

  res.json({ success: true, message: `Deleted "${obj.name}"` });
});

export default router;
