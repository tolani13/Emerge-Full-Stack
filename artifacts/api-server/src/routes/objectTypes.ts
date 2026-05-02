import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";
import { getAllObjectTypes, getObjectTypeById } from "../services/objectTypeService";

const router = Router();

const CreateObjectTypeBody = z.object({
  name: z.string().min(1),
  slug: z.string().min(1).regex(/^[a-z0-9_]+$/),
  description: z.string().optional(),
  category: z.string().optional(),
  icon: z.string().optional(),
  color: z.string().optional(),
  propertySchema: z.record(z.unknown()).optional(),
  isSystemType: z.boolean().optional().default(false),
});

const PatchObjectTypeBody = CreateObjectTypeBody.partial().omit({ slug: true });

// GET /api/object-types
router.get("/", async (req, res) => {
  const types = await getAllObjectTypes();
  res.json(types);
});

// GET /api/object-types/:id
router.get("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
  const type = await getObjectTypeById(id);
  if (!type) return res.status(404).json({ error: "Object type not found" });
  res.json(type);
});

// POST /api/object-types
router.post("/", async (req, res) => {
  const parsed = CreateObjectTypeBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const [created] = await db.insert(schema.objectTypesTable).values(parsed.data).returning();
  res.status(201).json(created);
});

// PATCH /api/object-types/:id
router.patch("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const parsed = PatchObjectTypeBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await getObjectTypeById(id);
  if (!existing) return res.status(404).json({ error: "Object type not found" });

  const [updated] = await db
    .update(schema.objectTypesTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(schema.objectTypesTable.id, id))
    .returning();
  res.json(updated);
});

// DELETE /api/object-types/:id
router.delete("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const existing = await getObjectTypeById(id);
  if (!existing) return res.status(404).json({ error: "Object type not found" });
  if (existing.isSystemType) return res.status(409).json({ error: "Cannot delete a system object type" });

  await db.delete(schema.objectTypesTable).where(eq(schema.objectTypesTable.id, id));
  res.json({ success: true, message: "Object type deleted" });
});

export default router;
