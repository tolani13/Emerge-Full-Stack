import { Router } from "express";
import { getRiskSummary, getBottlenecks, getRiskFindings, getRiskImpact } from "../services/riskService";

const router = Router();

// GET /api/risks/summary
// GET /api/risk/findings  (alias)
router.get("/summary",  async (_req, res) => res.json(await getRiskSummary()));
router.get("/findings", async (_req, res) => res.json(await getRiskFindings()));
router.get("/bottlenecks", async (_req, res) => res.json(await getBottlenecks()));

// GET /api/risks/impact/:objectId
// GET /api/risk/impact/:objectId  (alias)
router.get("/impact/:objectId", async (req, res) => {
  const objectId = parseInt(req.params.objectId, 10);
  if (isNaN(objectId)) return res.status(400).json({ error: "Invalid objectId" });
  const impact = await getRiskImpact(objectId);
  if (!impact.rootObject) return res.status(404).json({ error: "Object not found" });
  res.json(impact);
});

export default router;
