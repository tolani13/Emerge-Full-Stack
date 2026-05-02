import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";
import { getAllLinkTypes, getLinkTypeById } from "../services/linkTypeService";
import { getObjectTypeMap } from "../services/objectTypeService";

const router = Router();

const CreateLinkTypeBody = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).regex(/^[a-z0-9_]+$/),
  description: z.string().optional(),
  fromObjectTypeId: z.number().int().optional(),
  toObjectTypeId: z.number().int().optional(),
  cardinality: z.string().optional().default("many_to_many"),
  isDirectional: z.boolean().optional().default(true),
});

const PatchLinkTypeBody = CreateLinkTypeBody.partial().omit({ slug: true });

function enrichLinkType(
  lt: typeof schema.linkTypesTable.$inferSelect,
  typeMap: Map<number, typeof schema.objectTypesTable.$inferSelect>
) {
  return {
    ...lt,
    fromObjectTypeSlug: lt.fromObjectTypeId ? typeMap.get(lt.fromObjectTypeId)?.slug ?? null : null,
    toObjectTypeSlug: lt.toObjectTypeId ? typeMap.get(lt.toObjectTypeId)?.slug ?? null : null,
  };
}

router.get("/", async (req, res) => {
  const [types, typeMap] = await Promise.all([getAllLinkTypes(), getObjectTypeMap()]);
  res.json(types.map((lt) => enrichLinkType(lt, typeMap)));
});

router.get("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
  const lt = await getLinkTypeById(id);
  if (!lt) return res.status(404).json({ error: "Link type not found" });
  const typeMap = await getObjectTypeMap();
  res.json(enrichLinkType(lt, typeMap));
});

router.post("/", async (req, res) => {
  const parsed = CreateLinkTypeBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const [created] = await db.insert(schema.linkTypesTable).values(parsed.data).returning();
  res.status(201).json(created);
});

router.patch("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
  const parsed = PatchLinkTypeBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const existing = await getLinkTypeById(id);
  if (!existing) return res.status(404).json({ error: "Link type not found" });
  const [updated] = await db
    .update(schema.linkTypesTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(schema.linkTypesTable.id, id))
    .returning();
  res.json(updated);
});

router.delete("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
  const existing = await getLinkTypeById(id);
  if (!existing) return res.status(404).json({ error: "Link type not found" });
  await db.delete(schema.linkTypesTable).where(eq(schema.linkTypesTable.id, id));
  res.json({ success: true, message: "Link type deleted" });
});

export default router;
