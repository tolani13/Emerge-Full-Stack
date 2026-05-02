import { Router } from "express";
import { z } from "zod";
import { db, schema } from "../services/db";
import { seedDatabase } from "../services/seedService";
import { getObjectTypeSlugMap } from "../services/objectTypeService";
import { getLinkTypeSlugMap } from "../services/linkTypeService";
import { writeAuditEvent } from "../services/auditService";
import { eq, desc } from "drizzle-orm";

const router = Router();

// ─── CSV parser (handles quoted fields + CRLF) ───────────────────────────────

function parseCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') { current += '"'; i++; }
      else inQuotes = !inQuotes;
    } else if (ch === "," && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseCsv(csvData: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines = csvData.trim().split(/\r?\n/).filter((l) => l.trim());
  if (lines.length < 2) return { headers: [], rows: [] };
  const headers = parseCsvLine(lines[0]).map((h) => h.toLowerCase().replace(/\s+/g, "_"));
  const rows = lines.slice(1).map((line) => {
    const values = parseCsvLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => { row[h] = values[i] ?? ""; });
    return row;
  });
  return { headers, rows };
}

const VALID_STATUSES = ["active", "inactive", "warning", "critical", "down", "blocked", "delayed", "archived"];
const VALID_PRIORITIES = ["low", "medium", "high", "critical"];
const VALID_LIFECYCLE = ["proposed", "approved", "active", "deprecated", "archived"];

// ─── Validate a single entity row ────────────────────────────────────────────

function validateEntityRow(
  rawRow: Record<string, string>,
  slugMap: Map<string, { id: number; name: string }>
) {
  const errors: string[] = [];
  const objectType = rawRow.object_type?.trim();
  const name = rawRow.name?.trim();

  if (!objectType) errors.push("object_type is required");
  else if (!slugMap.has(objectType))
    errors.push(`Unknown object_type: "${objectType}" — valid: ${[...slugMap.keys()].slice(0, 8).join(", ")}…`);
  if (!name) errors.push("name is required");

  const status = rawRow.status?.trim() || "active";
  if (rawRow.status?.trim() && !VALID_STATUSES.includes(status))
    errors.push(`Invalid status "${status}" — valid: ${VALID_STATUSES.join(", ")}`);

  const priority = rawRow.priority?.trim();
  if (priority && !VALID_PRIORITIES.includes(priority))
    errors.push(`Invalid priority "${priority}" — valid: ${VALID_PRIORITIES.join(", ")}`);

  const lifecycleState = rawRow.lifecycle_state?.trim() || "active";
  if (rawRow.lifecycle_state?.trim() && !VALID_LIFECYCLE.includes(lifecycleState))
    errors.push(`Invalid lifecycle_state "${lifecycleState}"`);

  const rawConf = rawRow.confidence_score?.trim();
  const confidenceScore = rawConf ? parseInt(rawConf, 10) : 100;
  if (rawConf && (isNaN(confidenceScore) || confidenceScore < 0 || confidenceScore > 100))
    errors.push("confidence_score must be 0–100");

  let propsJson: Record<string, unknown> = {};
  if (rawRow.properties_json?.trim()) {
    try { propsJson = JSON.parse(rawRow.properties_json); }
    catch { errors.push("properties_json is not valid JSON"); }
  }

  const tags = rawRow.tags?.trim()
    ? rawRow.tags.split("|").map((t) => t.trim()).filter(Boolean)
    : [];
  const objType = objectType ? slugMap.get(objectType) : null;

  return {
    errors,
    data: {
      objectTypeId: objType?.id,
      objectType,
      externalId: rawRow.external_id?.trim() || undefined,
      name,
      description: rawRow.description?.trim() || undefined,
      status,
      lifecycleState,
      priority: priority || undefined,
      owner: rawRow.owner?.trim() || undefined,
      location: rawRow.location?.trim() || undefined,
      sourceSystem: rawRow.source_system?.trim() || undefined,
      confidenceScore,
      tagsJson: tags,
      propertiesJson: propsJson,
    },
  };
}

// ─── Validate a single relationship row ──────────────────────────────────────

function validateRelationshipRow(
  rawRow: Record<string, string>,
  ltSlugMap: Map<string, { id: number; name: string }>,
  objExtIdMap: Map<string, number>
) {
  const errors: string[] = [];
  const fromExtId = rawRow.from_external_id?.trim();
  const toExtId = rawRow.to_external_id?.trim();
  const relType = rawRow.relationship_type?.trim();

  if (!fromExtId) errors.push("from_external_id is required");
  else if (!objExtIdMap.has(fromExtId))
    errors.push(`No object found with external_id "${fromExtId}"`);

  if (!toExtId) errors.push("to_external_id is required");
  else if (!objExtIdMap.has(toExtId))
    errors.push(`No object found with external_id "${toExtId}"`);

  if (!relType) errors.push("relationship_type is required");
  else if (!ltSlugMap.has(relType))
    errors.push(`Unknown relationship_type "${relType}"`);

  const rawConf = rawRow.confidence_score?.trim();
  const confidenceScore = rawConf ? parseInt(rawConf, 10) : 100;
  if (rawConf && (isNaN(confidenceScore) || confidenceScore < 0 || confidenceScore > 100))
    errors.push("confidence_score must be 0–100");

  const rawStr = rawRow.strength?.trim();
  const strength = rawStr ? parseInt(rawStr, 10) : 100;
  if (rawStr && (isNaN(strength) || strength < 0 || strength > 100))
    errors.push("strength must be 0–100");

  let propsJson: Record<string, unknown> = {};
  if (rawRow.properties_json?.trim()) {
    try { propsJson = JSON.parse(rawRow.properties_json); }
    catch { errors.push("properties_json is not valid JSON"); }
  }

  const lt = relType ? ltSlugMap.get(relType) : null;

  return {
    errors,
    data: {
      fromObjectId: fromExtId ? objExtIdMap.get(fromExtId) : undefined,
      toObjectId: toExtId ? objExtIdMap.get(toExtId) : undefined,
      linkTypeId: lt?.id,
      linkTypeKey: relType,
      description: rawRow.description?.trim() || undefined,
      strength,
      confidenceScore,
      sourceSystem: rawRow.source_system?.trim() || undefined,
      propertiesJson: propsJson,
    },
  };
}

// ─── POST /import/entities ────────────────────────────────────────────────────

router.post("/entities", async (req, res) => {
  const body = z.object({
    csvData: z.string().min(1),
    preview: z.boolean().optional().default(true),
  }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.flatten() });

  const { csvData, preview } = body.data;
  const { rows } = parseCsv(csvData);
  if (rows.length === 0)
    return res.status(400).json({ error: "CSV must have a header row and at least one data row" });

  const slugMap = await getObjectTypeSlugMap();

  const previewRows: {
    rowNumber: number; status: string; summary: string;
    errors: string[]; data: Record<string, unknown>;
  }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const { errors, data } = validateEntityRow(rows[i], slugMap);
    previewRows.push({
      rowNumber: i + 2,
      status: errors.length === 0 ? "valid" : "invalid",
      summary: data.name ? `${data.objectType ?? "?"} / ${data.name}` : `Row ${i + 2}`,
      errors,
      data: data as Record<string, unknown>,
    });
  }

  const validCount = previewRows.filter((r) => r.status === "valid").length;
  const invalidCount = previewRows.filter((r) => r.status === "invalid").length;

  if (preview) {
    return res.json({
      preview: true,
      totalRows: rows.length,
      validCount,
      invalidCount,
      rows: previewRows,
      message: `Preview: ${validCount} valid, ${invalidCount} with errors`,
    });
  }

  // ── Commit ───────────────────────────────────────────────────────────────────
  const [importRecord] = await db.insert(schema.importsTable).values({
    importType: "entity_csv",
    filename: "entities_import.csv",
    status: "processing",
    rowsReceived: rows.length,
  }).returning();

  let created = 0;

  for (const row of previewRows) {
    if (row.status === "invalid") {
      await db.insert(schema.importRowsTable).values({
        importId: importRecord.id, rowNumber: row.rowNumber, status: "invalid",
        rawJson: row.data, errorMessage: row.errors.join("; "),
      });
      continue;
    }

    const d = row.data as {
      objectTypeId: number; externalId?: string; name: string; description?: string;
      status: string; lifecycleState: string; priority?: string; owner?: string;
      location?: string; sourceSystem?: string; confidenceScore: number;
      tagsJson: string[]; propertiesJson: Record<string, unknown>; objectType: string;
    };

    try {
      const [obj] = await db.insert(schema.objectsTable).values({
        objectTypeId: d.objectTypeId,
        externalId: d.externalId ?? null,
        name: d.name,
        description: d.description ?? null,
        status: d.status,
        lifecycleState: d.lifecycleState,
        priority: d.priority ?? null,
        owner: d.owner ?? null,
        location: d.location ?? null,
        sourceSystem: d.sourceSystem ?? null,
        confidenceScore: d.confidenceScore,
        tagsJson: d.tagsJson,
        propertiesJson: d.propertiesJson,
      }).returning();

      await db.insert(schema.importRowsTable).values({
        importId: importRecord.id, rowNumber: row.rowNumber, status: "valid",
        rawJson: row.data,
        normalizedJson: { id: obj.id, name: obj.name, objectType: d.objectType },
      });
      created++;

      await writeAuditEvent({
        eventType: "object.created",
        summary: `CSV import: ${obj.name} (${d.objectType}) created`,
        objectId: obj.id,
        after: { name: obj.name, objectType: d.objectType, importId: importRecord.id },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      await db.insert(schema.importRowsTable).values({
        importId: importRecord.id, rowNumber: row.rowNumber, status: "invalid",
        rawJson: row.data, errorMessage: `DB: ${msg}`,
      });
      row.status = "invalid";
      row.errors.push(`DB: ${msg}`);
    }
  }

  const finalInvalid = previewRows.filter((r) => r.status === "invalid").length;
  await db.update(schema.importsTable).set({
    status: finalInvalid === 0 ? "completed" : created > 0 ? "partial" : "failed",
    rowsValid: created, rowsInvalid: finalInvalid, completedAt: new Date(),
  }).where(eq(schema.importsTable.id, importRecord.id));

  await writeAuditEvent({
    eventType: "import.completed",
    summary: `Entity CSV import: ${created} objects created, ${finalInvalid} errors`,
    after: { importId: importRecord.id, created, errors: finalInvalid },
  });

  return res.json({
    preview: false, totalRows: rows.length, validCount: created, invalidCount: finalInvalid,
    rows: previewRows, importId: importRecord.id,
    message: `Imported ${created} entities${finalInvalid > 0 ? `, ${finalInvalid} failed` : ""}`,
  });
});

// ─── POST /import/relationships ────────────────────────────────────────────────

router.post("/relationships", async (req, res) => {
  const body = z.object({
    csvData: z.string().min(1),
    preview: z.boolean().optional().default(true),
  }).safeParse(req.body);
  if (!body.success) return res.status(400).json({ error: body.error.flatten() });

  const { csvData, preview } = body.data;
  const { rows } = parseCsv(csvData);
  if (rows.length === 0)
    return res.status(400).json({ error: "CSV must have a header row and at least one data row" });

  const [ltSlugMap, allObjects] = await Promise.all([
    getLinkTypeSlugMap(),
    db.select({
      id: schema.objectsTable.id,
      externalId: schema.objectsTable.externalId,
      name: schema.objectsTable.name,
    }).from(schema.objectsTable),
  ]);

  const objExtIdMap = new Map<string, number>();
  for (const obj of allObjects) {
    if (obj.externalId) objExtIdMap.set(obj.externalId, obj.id);
  }

  const previewRows: {
    rowNumber: number; status: string; summary: string;
    errors: string[]; data: Record<string, unknown>;
  }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const { errors, data } = validateRelationshipRow(rows[i], ltSlugMap, objExtIdMap);
    previewRows.push({
      rowNumber: i + 2,
      status: errors.length === 0 ? "valid" : "invalid",
      summary: `${rows[i].from_external_id ?? "?"} → [${rows[i].relationship_type ?? "?"}] → ${rows[i].to_external_id ?? "?"}`,
      errors,
      data: data as Record<string, unknown>,
    });
  }

  const validCount = previewRows.filter((r) => r.status === "valid").length;
  const invalidCount = previewRows.filter((r) => r.status === "invalid").length;

  if (preview) {
    return res.json({
      preview: true, totalRows: rows.length, validCount, invalidCount,
      rows: previewRows,
      message: `Preview: ${validCount} valid, ${invalidCount} with errors`,
    });
  }

  // ── Commit ───────────────────────────────────────────────────────────────────
  const [importRecord] = await db.insert(schema.importsTable).values({
    importType: "relationship_csv",
    filename: "relationships_import.csv",
    status: "processing",
    rowsReceived: rows.length,
  }).returning();

  let created = 0;

  for (const row of previewRows) {
    if (row.status === "invalid") {
      await db.insert(schema.importRowsTable).values({
        importId: importRecord.id, rowNumber: row.rowNumber, status: "invalid",
        rawJson: row.data, errorMessage: row.errors.join("; "),
      });
      continue;
    }

    const d = row.data as {
      fromObjectId: number; toObjectId: number; linkTypeId: number; linkTypeKey: string;
      description?: string; strength: number; confidenceScore: number;
      sourceSystem?: string; propertiesJson: Record<string, unknown>;
    };

    try {
      const [link] = await db.insert(schema.linksTable).values({
        linkTypeId: d.linkTypeId,
        fromObjectId: d.fromObjectId,
        toObjectId: d.toObjectId,
        description: d.description ?? null,
        strength: d.strength,
        confidenceScore: d.confidenceScore,
        sourceSystem: d.sourceSystem ?? null,
        propertiesJson: d.propertiesJson,
      }).returning();

      await db.insert(schema.importRowsTable).values({
        importId: importRecord.id, rowNumber: row.rowNumber, status: "valid",
        rawJson: row.data,
        normalizedJson: { id: link.id, linkTypeKey: d.linkTypeKey, fromObjectId: d.fromObjectId, toObjectId: d.toObjectId },
      });
      created++;

      await writeAuditEvent({
        eventType: "link.created",
        summary: `CSV import: relationship [${d.linkTypeKey}] created`,
        linkId: link.id,
        after: { linkTypeKey: d.linkTypeKey, importId: importRecord.id },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      await db.insert(schema.importRowsTable).values({
        importId: importRecord.id, rowNumber: row.rowNumber, status: "invalid",
        rawJson: row.data, errorMessage: `DB: ${msg}`,
      });
      row.status = "invalid";
      row.errors.push(`DB: ${msg}`);
    }
  }

  const finalInvalid = previewRows.filter((r) => r.status === "invalid").length;
  await db.update(schema.importsTable).set({
    status: finalInvalid === 0 ? "completed" : created > 0 ? "partial" : "failed",
    rowsValid: created, rowsInvalid: finalInvalid, completedAt: new Date(),
  }).where(eq(schema.importsTable.id, importRecord.id));

  await writeAuditEvent({
    eventType: "import.completed",
    summary: `Relationship CSV import: ${created} links created, ${finalInvalid} errors`,
    after: { importId: importRecord.id, created, errors: finalInvalid },
  });

  return res.json({
    preview: false, totalRows: rows.length, validCount: created, invalidCount: finalInvalid,
    rows: previewRows, importId: importRecord.id,
    message: `Imported ${created} relationships${finalInvalid > 0 ? `, ${finalInvalid} failed` : ""}`,
  });
});

// ─── Legacy CSV import (backward compat) ──────────────────────────────────────

const CsvImportBody = z.object({
  typeKey: z.string().min(1).optional(),
  objectTypeKey: z.string().min(1).optional(),
  csvData: z.string().min(1),
  fieldMapping: z.record(z.string()).optional().default({}),
});

router.post("/csv", async (req, res) => {
  const parsed = CsvImportBody.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.flatten() });

  const typeKey = parsed.data.typeKey ?? parsed.data.objectTypeKey ?? "";
  if (!typeKey) return res.status(400).json({ error: "typeKey or objectTypeKey is required" });

  const slugMap = await getObjectTypeSlugMap();
  const objType = slugMap.get(typeKey);
  if (!objType) return res.status(400).json({ error: `Unknown object type: ${typeKey}` });

  const [importRecord] = await db.insert(schema.importsTable).values({
    importType: "csv", filename: `${typeKey}_import.csv`, status: "processing",
  }).returning();

  const lines = parsed.data.csvData.trim().split("\n");
  if (lines.length < 2) {
    await db.update(schema.importsTable).set({ status: "failed", rowsReceived: 0, completedAt: new Date() }).where(eq(schema.importsTable.id, importRecord.id));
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

    try {
      const [row] = await db.insert(schema.objectsTable).values({
        objectTypeId: objType.id, name,
        description: rawRow[mapping.description ?? "description"] ?? undefined,
        status: (rawRow[mapping.status ?? "status"] as string) || "active",
        lifecycleState: "active", propertiesJson: {},
      }).returning();
      await db.insert(schema.importRowsTable).values({ importId: importRecord.id, rowNumber: rowNum, status: "valid", rawJson: rawRow, normalizedJson: { id: row.id, name } });
      created++;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      errors.push(`Row ${rowNum}: ${msg}`);
      await db.insert(schema.importRowsTable).values({ importId: importRecord.id, rowNumber: rowNum, status: "invalid", rawJson: rawRow, errorMessage: msg });
    }
  }

  await db.update(schema.importsTable).set({
    status: errors.length === 0 ? "completed" : "partial",
    rowsReceived: dataLines.length, rowsValid: created, rowsInvalid: errors.length, completedAt: new Date(),
  }).where(eq(schema.importsTable.id, importRecord.id));

  await writeAuditEvent({ eventType: "import.completed", summary: `CSV import: ${created} ${objType.name} objects created, ${errors.length} errors`, after: { created, errors: errors.length, typeKey } });

  return res.json({ success: errors.length === 0, created, errors, message: `Imported ${created} objects`, importId: importRecord.id });
});

// ─── POST /import/seed ────────────────────────────────────────────────────────

router.post("/seed", async (_req, res) => {
  const counts = await seedDatabase();

  // Record the seed as an import history entry
  try {
    const [seedImport] = await db.insert(schema.importsTable).values({
      importType: "seed",
      filename: "apex_automotive_demo_v1.json",
      status: "completed",
      rowsReceived: counts.objects + counts.links,
      rowsValid: counts.objects + counts.links,
      rowsInvalid: 0,
      completedAt: new Date(),
    }).returning();

    // Seed a handful of representative row records
    const sampleRows = [
      { n: "Detroit Assembly Plant", t: "facility", rn: 1 },
      { n: "Body Weld Line", t: "work_center", rn: 2 },
      { n: "FANUC R-2000iB/165F #1", t: "machine", rn: 3 },
      { n: "Welding Robot Servo Failure", t: "risk", rn: 4 },
      { n: "CP-BIW-2024 — Complete Body In White", t: "production_order", rn: 5 },
    ];
    await db.insert(schema.importRowsTable).values(sampleRows.map((s) => ({
      importId: seedImport.id, rowNumber: s.rn, status: "valid",
      rawJson: { name: s.n, object_type: s.t },
      normalizedJson: { name: s.n, objectType: s.t, created: true },
    })));
  } catch {
    // Don't fail seed if history write fails
  }

  res.json({
    success: true, created: counts.objects, errors: [],
    message: `Seeded ${counts.objects} objects and ${counts.links} relationships across ${counts.objectTypes} object types and ${counts.linkTypes} link types`,
  });
});

// ─── GET /import/history ──────────────────────────────────────────────────────

router.get("/history", async (_req, res) => {
  const rows = await db.select().from(schema.importsTable)
    .orderBy(desc(schema.importsTable.createdAt))
    .limit(50);
  res.json(rows);
});

// ─── GET /import/:id/rows ─────────────────────────────────────────────────────

router.get("/:id/rows", async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid import id" });
  const rows = await db.select().from(schema.importRowsTable)
    .where(eq(schema.importRowsTable.importId, id))
    .orderBy(schema.importRowsTable.rowNumber)
    .limit(500);
  res.json(rows);
});

export default router;
