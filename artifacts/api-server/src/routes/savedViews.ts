import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";

const router = Router();

const CreateSavedViewBody = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  viewType: z.string().min(1),
  configJson: z.record(z.unknown()).optional().default({}),
});

// GET /api/saved-views
router.get("/", async (_req, res) => {
  const rows = await db.select().from(schema.savedViewsTable).orderBy(schema.savedViewsTable.name);
  res.json(rows);
});

// POST /api/saved-views
router.post("/", async (req, res) => {
  const parsed = CreateSavedViewBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });
  const [created] = await db.insert(schema.savedViewsTable).values(parsed.data).returning();
  res.status(201).json(created);
});

// DELETE /api/saved-views/:id
router.delete("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
  const rows = await db.select().from(schema.savedViewsTable).where(eq(schema.savedViewsTable.id, id));
  if (!rows[0]) return res.status(404).json({ error: "Saved view not found" });
  await db.delete(schema.savedViewsTable).where(eq(schema.savedViewsTable.id, id));
  res.json({ success: true, message: "Saved view deleted" });
});

export default router;
