import { Router } from "express";
import { eq, and, type SQL } from "drizzle-orm";
import { db, actionsTable } from "@workspace/db";
import { z } from "zod";

const router = Router();

const listQuerySchema = z.object({
  objectId: z.coerce.number().optional(),
  actionType: z.string().optional(),
  limit: z.coerce.number().min(1).max(200).default(50),
  offset: z.coerce.number().min(0).default(0),
});

router.get("/actions", async (req, res) => {
  const parsed = listQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({ error: "Invalid query parameters" });
    return;
  }

  const { objectId, actionType, limit, offset } = parsed.data;
  const conditions: SQL[] = [];
  if (objectId !== undefined) conditions.push(eq(actionsTable.objectId, objectId));
  if (actionType) conditions.push(eq(actionsTable.actionType, actionType));

  const where = conditions.length > 0 ? and(...conditions) : undefined;

  const actions = await db
    .select()
    .from(actionsTable)
    .where(where)
    .limit(limit)
    .offset(offset)
    .orderBy(actionsTable.createdAt);

  res.json(actions);
});

export default router;
