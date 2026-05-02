import { Router } from "express";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "../services/db";
import { listLinks, getLinkById, enrichLinks } from "../services/linkService";
import { getLinkTypeSlugMap } from "../services/linkTypeService";
import { updateLinkCount } from "../services/objectService";
import { writeAuditEvent } from "../services/auditService";

const router = Router();

const CreateLinkBody = z.object({
  linkTypeKey: z.string().min(1),
  fromObjectId: z.number().int().positive(),
  toObjectId: z.number().int().positive(),
  description: z.string().optional(),
  strength: z.number().int().min(0).max(100).optional().default(100),
  confidenceScore: z.number().int().min(0).max(100).optional().default(100),
  propertiesJson: z.record(z.unknown()).optional().default({}),
});

const PatchLinkBody = z.object({
  description: z.string().optional(),
  strength: z.number().int().min(0).max(100).optional(),
  confidenceScore: z.number().int().min(0).max(100).optional(),
  propertiesJson: z.record(z.unknown()).optional(),
});

// GET /api/links
router.get("/", async (req, res) => {
  const fromObjectId = req.query.fromObjectId ? parseInt(req.query.fromObjectId as string, 10) : undefined;
  const toObjectId   = req.query.toObjectId   ? parseInt(req.query.toObjectId   as string, 10) : undefined;
  const linkTypeId   = req.query.linkTypeId   ? parseInt(req.query.linkTypeId   as string, 10) : undefined;
  const links = await listLinks({ fromObjectId, toObjectId, linkTypeId });
  res.json(links);
});

// GET /api/links/:id
router.get("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });
  const link = await getLinkById(id);
  if (!link) return res.status(404).json({ error: "Link not found" });
  res.json(link);
});

// POST /api/links
router.post("/", async (req, res) => {
  const parsed = CreateLinkBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const slugMap = await getLinkTypeSlugMap();
  const linkType = slugMap.get(parsed.data.linkTypeKey);
  if (!linkType) return res.status(400).json({ error: `Unknown link type: ${parsed.data.linkTypeKey}` });

  const { linkTypeKey, ...rest } = parsed.data;
  const [row] = await db
    .insert(schema.linksTable)
    .values({ linkTypeId: linkType.id, ...rest })
    .returning();

  await Promise.all([
    updateLinkCount(row.fromObjectId),
    updateLinkCount(row.toObjectId),
    writeAuditEvent({
      eventType: "link.created",
      summary: `Created ${linkType.name} link: obj ${row.fromObjectId} → obj ${row.toObjectId}`,
      linkId: row.id,
    }),
  ]);

  const enriched = await enrichLinks([row]);
  res.status(201).json(enriched[0]);
});

// PATCH /api/links/:id
router.patch("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const parsed = PatchLinkBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const existing = await getLinkById(id);
  if (!existing) return res.status(404).json({ error: "Link not found" });

  const [updated] = await db
    .update(schema.linksTable)
    .set({ ...parsed.data, updatedAt: new Date() })
    .where(eq(schema.linksTable.id, id))
    .returning();

  const enriched = await enrichLinks([updated]);
  res.json(enriched[0]);
});

// DELETE /api/links/:id
router.delete("/:id", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid ID" });

  const existing = await getLinkById(id);
  if (!existing) return res.status(404).json({ error: "Link not found" });

  await db.delete(schema.linksTable).where(eq(schema.linksTable.id, id));

  await Promise.all([
    updateLinkCount(existing.fromObjectId),
    updateLinkCount(existing.toObjectId),
    writeAuditEvent({
      eventType: "link.deleted",
      summary: `Removed ${existing.linkTypeLabel} link: obj ${existing.fromObjectId} → obj ${existing.toObjectId}`,
    }),
  ]);

  res.json({ success: true, message: "Link deleted" });
});

export default router;
