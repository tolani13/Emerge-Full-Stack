import { Router } from "express";
import { eq, and, type SQL } from "drizzle-orm";
import { db, linksTable, objectsTable, actionsTable } from "@workspace/db";
import { z } from "zod";

const router = Router();

const listQuerySchema = z.object({
  fromObjectId: z.coerce.number().optional(),
  toObjectId: z.coerce.number().optional(),
  linkType: z.string().optional(),
});

const createBodySchema = z.object({
  linkTypeKey: z.string().min(1),
  fromObjectId: z.number(),
  toObjectId: z.number(),
  properties: z.record(z.string(), z.unknown()).default({}),
});

router.get("/links", async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query parameters" });
    return;
  }
  const { fromObjectId, toObjectId, linkType } = parsed.data;

  const conditions: SQL[] = [];
  if (fromObjectId !== undefined) conditions.push(eq(linksTable.fromObjectId, fromObjectId));
  if (toObjectId !== undefined) conditions.push(eq(linksTable.toObjectId, toObjectId));
  if (linkType) conditions.push(eq(linksTable.linkTypeKey, linkType));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const links = await db.select().from(linksTable).where(where).orderBy(linksTable.createdAt);

  const objectIds = new Set([
    ...links.map((l) => l.fromObjectId),
    ...links.map((l) => l.toObjectId),
  ]);

  if (objectIds.size === 0) {
    res.json([]);
    return;
  }

  const idsArray = [...objectIds];
  const { sql } = await import("drizzle-orm");
  const objects = await db
    .select()
    .from(objectsTable)
    .where(sql`${objectsTable.id} = ANY(${sql.raw(`ARRAY[${idsArray.join(",")}]`)})`);

  const objectMap = new Map(objects.map((o) => [o.id, o]));

  const linksWithObjects = links.map((l) => ({
    ...l,
    fromObject: objectMap.get(l.fromObjectId) ?? null,
    toObject: objectMap.get(l.toObjectId) ?? null,
  }));

  res.json(linksWithObjects);
});

router.post("/links", async (req, res) => {
  const parsed = createBodySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid request body" });
    return;
  }

  const { linkTypeKey, fromObjectId, toObjectId, properties } = parsed.data;

  const [fromObj, toObj] = await Promise.all([
    db.select().from(objectsTable).where(eq(objectsTable.id, fromObjectId)).then((r) => r[0]),
    db.select().from(objectsTable).where(eq(objectsTable.id, toObjectId)).then((r) => r[0]),
  ]);

  if (!fromObj) {
    res.status(400).json({ error: `Source object ${fromObjectId} not found` });
    return;
  }
  if (!toObj) {
    res.status(400).json({ error: `Target object ${toObjectId} not found` });
    return;
  }

  const [link] = await db
    .insert(linksTable)
    .values({ linkTypeKey, fromObjectId, toObjectId, properties })
    .returning();

  const { sql } = await import("drizzle-orm");

  await Promise.all([
    db.update(objectsTable)
      .set({ linkCount: sql`${objectsTable.linkCount} + 1`, updatedAt: new Date() })
      .where(eq(objectsTable.id, fromObjectId)),
    db.update(objectsTable)
      .set({ linkCount: sql`${objectsTable.linkCount} + 1`, updatedAt: new Date() })
      .where(eq(objectsTable.id, toObjectId)),
    db.insert(actionsTable).values({
      actionType: "link",
      objectId: fromObjectId,
      objectName: fromObj.name,
      objectType: fromObj.typeKey,
      description: `Linked "${fromObj.name}" → "${toObj.name}" (${linkTypeKey})`,
      actor: "user",
      metadata: { linkId: link.id, linkTypeKey, toObjectId, toObjectName: toObj.name },
    }),
  ]);

  res.status(201).json({ ...link, fromObject: fromObj, toObject: toObj });
});

router.delete("/links/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) {
    res.status(400).json({ error: "Invalid ID" });
    return;
  }

  const [link] = await db.select().from(linksTable).where(eq(linksTable.id, id));
  if (!link) {
    res.status(404).json({ error: "Link not found" });
    return;
  }

  const [fromObj, toObj] = await Promise.all([
    db.select().from(objectsTable).where(eq(objectsTable.id, link.fromObjectId)).then((r) => r[0]),
    db.select().from(objectsTable).where(eq(objectsTable.id, link.toObjectId)).then((r) => r[0]),
  ]);

  await db.delete(linksTable).where(eq(linksTable.id, id));

  const { sql } = await import("drizzle-orm");

  await Promise.all([
    db.update(objectsTable)
      .set({ linkCount: sql`GREATEST(${objectsTable.linkCount} - 1, 0)`, updatedAt: new Date() })
      .where(eq(objectsTable.id, link.fromObjectId)),
    db.update(objectsTable)
      .set({ linkCount: sql`GREATEST(${objectsTable.linkCount} - 1, 0)`, updatedAt: new Date() })
      .where(eq(objectsTable.id, link.toObjectId)),
    db.insert(actionsTable).values({
      actionType: "unlink",
      objectId: link.fromObjectId,
      objectName: fromObj?.name ?? "Unknown",
      objectType: fromObj?.typeKey ?? "unknown",
      description: `Unlinked "${fromObj?.name}" → "${toObj?.name}" (${link.linkTypeKey})`,
      actor: "user",
    }),
  ]);

  res.json({ success: true, message: "Link deleted" });
});

export default router;
