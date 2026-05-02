import { Router } from "express";
import { z } from "zod";
import { db, schema } from "../services/db";
import { seedDatabase } from "../services/seedService";
import { getObjectTypeSlugMap } from "../services/objectTypeService";
import { writeAuditEvent } from "../services/auditService";
import { eq, sql } from "drizzle-orm";

const router = Router();

const CsvImportBody = z.object({
  typeKey: z.string().min(1),
  csvData: z.string().min(1),
  fieldMapping: z.record(z.string()).optional().default({}),
});

// POST /api/import/csv
router.post("/csv", async (req, res) => {
  const parsed = CsvImportBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const slugMap = await getObjectTypeSlugMap();
  const objType = slugMap.get(parsed.data.typeKey);
  if (!objType) return res.status(400).json({ error: `Unknown object type: ${parsed.data.typeKey}` });

  // Create import record
  const [importRecord] = await db
    .insert(schema.importsTable)
    .values({ importType: "csv", filename: `${parsed.data.typeKey}_import.csv`, status: "processing" })
    .returning();

  const lines  = parsed.data.csvData.trim().split("\n");
  if (lines.length < 2) {
    await db.update(schema.importsTable)
      .set({ status: "failed", rowsReceived: 0, completedAt: new Date() })
      .where(eq(schema.importsTable.id, importRecord.id));
    return res.status(400).json({ success: false, created: 0, errors: ["CSV must have a header row and at least one data row"], message: "Import failed", importId: importRecord.id });
  }

  const headers = lines[0].split(",").map((h) => h.trim().replace(/^"|"$/g, ""));
  const dataLines = lines.slice(1);

  const mapping = parsed.data.fieldMapping;
  const errors: string[] = [];
  let created = 0;

  for (let i = 0; i < dataLines.length; i++) {
    const rowNum = i + 2;
    const values = dataLines[i].split(",").map((v) => v.trim().replace(/^"|"$/g, ""));
    const rawRow: Record<string, string> = {};
    headers.forEach((h, idx) => { rawRow[h] = values[idx] ?? ""; });

    const name = rawRow[mapping.name ?? "name"] ?? rawRow["name"] ?? "";
    if (!name) {
      errors.push(`Row ${rowNum}: missing name`);
      await db.insert(schema.importRowsTable).values({ importId: importRecord.id, rowNumber: rowNum, status: "invalid", rawJson: rawRow, errorMessage: "Missing name" });
      continue;
    }

    const props: Record<string, unknown> = {};
    for (const [csvField, objField] of Object.entries(mapping)) {
      if (csvField !== "name" && rawRow[csvField] !== undefined) {
        props[objField] = rawRow[csvField];
      }
    }

    try {
      const [row] = await db.insert(schema.objectsTable).values({
        objectTypeId: objType.id,
        name,
        description: rawRow[mapping.description ?? "description"] ?? undefined,
        status: (rawRow[mapping.status ?? "status"] as string) || "active",
        lifecycleState: "active",
        propertiesJson: props,
      }).returning();

      await db.insert(schema.importRowsTable).values({
        importId: importRecord.id, rowNumber: rowNum, status: "valid",
        rawJson: rawRow, normalizedJson: { id: row.id, name, ...props },
      });
      created++;
    } catch (err: any) {
      errors.push(`Row ${rowNum}: ${err.message}`);
      await db.insert(schema.importRowsTable).values({
        importId: importRecord.id, rowNumber: rowNum, status: "invalid",
        rawJson: rawRow, errorMessage: err.message,
      });
    }
  }

  await db.update(schema.importsTable).set({
    status: errors.length === 0 ? "completed" : "partial",
    rowsReceived: dataLines.length,
    rowsValid: created,
    rowsInvalid: errors.length,
    completedAt: new Date(),
  }).where(eq(schema.importsTable.id, importRecord.id));

  await writeAuditEvent({
    eventType: "import.completed",
    summary: `CSV import: ${created} ${objType.name} objects created, ${errors.length} errors`,
    after: { created, errors: errors.length, typeKey: parsed.data.typeKey },
  });

  res.json({ success: errors.length === 0, created, errors, message: `Imported ${created} objects`, importId: importRecord.id });
});

// POST /api/import/seed
router.post("/seed", async (_req, res) => {
  const counts = await seedDatabase();
  res.json({
    success: true,
    created: counts.objects,
    errors: [],
    message: `Seeded ${counts.objects} objects and ${counts.links} relationships across ${counts.objectTypes} object types and ${counts.linkTypes} link types`,
  });
});

// GET /api/import/history
router.get("/history", async (_req, res) => {
  const rows = await db.select().from(schema.importsTable).orderBy(schema.importsTable.createdAt).limit(50);
  res.json(rows);
});

export default router;
