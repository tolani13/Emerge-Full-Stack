import { Router } from "express";
import { db, objectsTable, linksTable, actionsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";

const router = Router();

router.post("/import/csv", async (req, res) => {
  const { typeKey, csvData, fieldMapping } = req.body;

  if (!typeKey || !csvData) {
    res.status(400).json({ success: false, created: 0, errors: ["typeKey and csvData are required"], message: "Invalid request" });
    return;
  }

  const lines = csvData.trim().split("\n");
  if (lines.length < 2) {
    res.status(400).json({ success: false, created: 0, errors: ["CSV must have a header row and at least one data row"], message: "Invalid CSV" });
    return;
  }

  const headers = lines[0].split(",").map((h: string) => h.trim().replace(/"/g, ""));
  const errors: string[] = [];
  let created = 0;

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    const values = line.split(",").map((v: string) => v.trim().replace(/"/g, ""));
    const row: Record<string, string> = {};
    headers.forEach((h: string, idx: number) => {
      row[h] = values[idx] ?? "";
    });

    const mapping = fieldMapping ?? {};
    const name = row[mapping.name ?? "name"] ?? row["name"] ?? row[headers[0]];

    if (!name) {
      errors.push(`Row ${i}: missing name`);
      continue;
    }

    const properties: Record<string, unknown> = {};
    for (const [csvCol, objField] of Object.entries(mapping as Record<string, string>)) {
      if (objField !== "name" && objField !== "description" && objField !== "status" && row[csvCol] !== undefined) {
        properties[objField] = row[csvCol];
      }
    }

    for (const header of headers) {
      if (!Object.values(mapping as Record<string, string>).includes(header) && header !== "name") {
        properties[header] = row[header];
      }
    }

    try {
      await db.insert(objectsTable).values({
        typeKey,
        name,
        description: row[mapping.description ?? "description"] ?? null,
        status: "active",
        tags: [],
        properties,
      });
      created++;
    } catch (err) {
      errors.push(`Row ${i}: insert failed`);
    }
  }

  await db.insert(actionsTable).values({
    actionType: "import",
    description: `Imported ${created} ${typeKey} objects from CSV`,
    actor: "user",
    metadata: { typeKey, created, errors: errors.length },
  });

  res.json({
    success: errors.length === 0,
    created,
    errors,
    message: `Successfully imported ${created} objects${errors.length > 0 ? ` with ${errors.length} errors` : ""}`,
  });
});

router.post("/import/seed", async (req, res) => {
  try {
    await db.delete(actionsTable);
    await db.delete(linksTable);
    await db.delete(objectsTable);

    const facilities = await db.insert(objectsTable).values([
      {
        typeKey: "facility",
        name: "Detroit Assembly Plant",
        description: "Primary automotive assembly facility in Southeast Michigan",
        status: "active",
        owner: "James Kowalski",
        tags: ["tier-1", "iso-9001", "automotive"],
        properties: { address: "1500 Industrial Blvd, Detroit, MI", capacity: 2400, certifications: "ISO 9001:2015, IATF 16949" },
        riskScore: 22,
      },
      {
        typeKey: "facility",
        name: "Monterrey Stamping Facility",
        description: "Metal stamping and forming operations in Mexico",
        status: "warning",
        owner: "Carlos Mendez",
        tags: ["tier-2", "stamping", "nearshore"],
        properties: { address: "Parque Industrial Monterrey, NL", capacity: 1800, certifications: "ISO 9001:2015" },
        riskScore: 58,
      },
    ]).returning();

    const workCenters = await db.insert(objectsTable).values([
      {
        typeKey: "work_center",
        name: "Powertrain Assembly",
        description: "Engine and transmission assembly cell — Line A",
        status: "active",
        owner: "Rebecca Torres",
        tags: ["assembly", "critical-path"],
        properties: { department: "Assembly", shiftPattern: "3-shift", utilizationRate: 87 },
        riskScore: 35,
      },
      {
        typeKey: "work_center",
        name: "Body Weld",
        description: "Robotic body-in-white welding station",
        status: "critical",
        owner: "Dave Chung",
        tags: ["welding", "robotic", "bottleneck"],
        properties: { department: "Fabrication", shiftPattern: "2-shift", utilizationRate: 96 },
        riskScore: 75,
      },
      {
        typeKey: "work_center",
        name: "Quality Inspection",
        description: "End-of-line coordinate measuring and visual inspection",
        status: "active",
        owner: "Priya Nair",
        tags: ["quality", "cmm"],
        properties: { department: "Quality", shiftPattern: "1-shift", utilizationRate: 62 },
        riskScore: 18,
      },
    ]).returning();

    const machines = await db.insert(objectsTable).values([
      {
        typeKey: "machine",
        name: "FANUC R-2000iB Welding Robot",
        description: "6-axis robotic arm for spot and MIG welding operations",
        status: "critical",
        owner: "Dave Chung",
        tags: ["robot", "welding", "fanuc"],
        properties: { serialNumber: "R2000-0421-A", manufacturer: "FANUC", purchaseYear: 2018, maintenanceCycle: "90 days", oee: 71 },
        riskScore: 80,
      },
      {
        typeKey: "machine",
        name: "Komatsu 400T Press",
        description: "400-ton hydraulic stamping press for body panels",
        status: "warning",
        owner: "Carlos Mendez",
        tags: ["press", "stamping", "komatsu"],
        properties: { serialNumber: "KPS400-2019-03", manufacturer: "Komatsu", purchaseYear: 2019, maintenanceCycle: "60 days", oee: 78 },
        riskScore: 62,
      },
      {
        typeKey: "machine",
        name: "Zeiss Contura CMM",
        description: "Coordinate measuring machine for dimensional inspection",
        status: "active",
        owner: "Priya Nair",
        tags: ["cmm", "inspection", "zeiss"],
        properties: { serialNumber: "CONT-CMM-2021-07", manufacturer: "Zeiss", purchaseYear: 2021, maintenanceCycle: "180 days", oee: 94 },
        riskScore: 12,
      },
    ]).returning();

    const processes = await db.insert(objectsTable).values([
      {
        typeKey: "process",
        name: "Engine Block Machining",
        description: "CNC machining of aluminum engine block castings",
        status: "active",
        owner: "Rebecca Torres",
        tags: ["machining", "cnc", "aluminum"],
        properties: { cycleTime: 42, yield: 98.2, standardCost: 145 },
        riskScore: 28,
      },
      {
        typeKey: "process",
        name: "Body Panel Stamping",
        description: "Progressive die stamping of door and hood panels",
        status: "warning",
        owner: "Carlos Mendez",
        tags: ["stamping", "press", "high-volume"],
        properties: { cycleTime: 12, yield: 94.5, standardCost: 38 },
        riskScore: 61,
      },
      {
        typeKey: "process",
        name: "Spot Weld Assembly",
        description: "Robotic spot welding of body structure sub-assemblies",
        status: "critical",
        owner: "Dave Chung",
        tags: ["welding", "robotic", "body"],
        properties: { cycleTime: 28, yield: 96.8, standardCost: 72 },
        riskScore: 78,
      },
    ]).returning();

    const materials = await db.insert(objectsTable).values([
      {
        typeKey: "material",
        name: "AHSS 780 Steel Coil",
        description: "Advanced high-strength steel coil for structural panels",
        status: "warning",
        owner: "Supply Chain",
        tags: ["steel", "ahss", "structural"],
        properties: { materialClass: "High-Strength Steel", unit: "kg", leadTime: 21, stockOnHand: 14200 },
        riskScore: 55,
      },
      {
        typeKey: "material",
        name: "A380 Aluminum Alloy",
        description: "Die-cast aluminum alloy for engine housings and brackets",
        status: "active",
        owner: "Supply Chain",
        tags: ["aluminum", "die-cast", "casting"],
        properties: { materialClass: "Aluminum Alloy", unit: "kg", leadTime: 14, stockOnHand: 8600 },
        riskScore: 30,
      },
    ]).returning();

    const parts = await db.insert(objectsTable).values([
      {
        typeKey: "part",
        name: "Door Inner Panel LH",
        description: "Left-hand door inner panel stamped assembly",
        status: "active",
        owner: "Engineering",
        tags: ["door", "panel", "stamped"],
        properties: { partNumber: "DIP-LH-2024-001", revision: "C", makeOrBuy: "Make", unitCost: 84 },
        riskScore: 40,
      },
      {
        typeKey: "part",
        name: "Engine Mount Bracket",
        description: "Cast aluminum engine mount bracket — front sub-frame",
        status: "active",
        owner: "Engineering",
        tags: ["engine", "mount", "cast"],
        properties: { partNumber: "EMB-FSF-2022-007", revision: "B", makeOrBuy: "Make", unitCost: 112 },
        riskScore: 25,
      },
    ]).returning();

    const suppliers = await db.insert(objectsTable).values([
      {
        typeKey: "supplier",
        name: "ArcelorMittal NA",
        description: "Primary steel supplier for AHSS and structural grades",
        status: "warning",
        owner: "Procurement",
        tags: ["steel", "tier-1", "critical"],
        properties: { country: "USA/Canada", tier: "1", qualityRating: 82, onTimeDelivery: 78 },
        riskScore: 65,
      },
      {
        typeKey: "supplier",
        name: "Nemak Monterrey",
        description: "Aluminum casting supplier for engine and powertrain components",
        status: "active",
        owner: "Procurement",
        tags: ["aluminum", "casting", "tier-1"],
        properties: { country: "Mexico", tier: "1", qualityRating: 94, onTimeDelivery: 97 },
        riskScore: 20,
      },
    ]).returning();

    const customers = await db.insert(objectsTable).values([
      {
        typeKey: "customer",
        name: "Ford Motor Company",
        description: "Primary OEM customer — F-Series and Explorer programs",
        status: "active",
        owner: "Sales",
        tags: ["oem", "tier-0", "ford"],
        properties: { industry: "Automotive OEM", country: "USA", annualRevenue: 185000, contractTier: "Platinum" },
        riskScore: 15,
      },
    ]).returning();

    const orders = await db.insert(objectsTable).values([
      {
        typeKey: "order",
        name: "WO-2024-1847 Body Panels",
        description: "Weekly production order for F-150 door panel assemblies",
        status: "active",
        owner: "Production Planning",
        tags: ["weekly", "f-150", "panels"],
        properties: { orderNumber: "WO-2024-1847", quantity: 840, dueDate: "2024-12-15", priority: "High" },
        riskScore: 44,
      },
      {
        typeKey: "order",
        name: "PO-2024-0392 AHSS Steel",
        description: "Steel coil replenishment order — 60-day supply",
        status: "warning",
        owner: "Procurement",
        tags: ["purchase", "steel", "replenishment"],
        properties: { orderNumber: "PO-2024-0392", quantity: 48000, dueDate: "2024-12-08", priority: "Critical" },
        riskScore: 70,
      },
    ]).returning();

    const risks = await db.insert(objectsTable).values([
      {
        typeKey: "risk",
        name: "Single-Source Steel Supply Risk",
        description: "Over-reliance on ArcelorMittal for AHSS grades — no qualified backup supplier",
        status: "critical",
        owner: "Supply Chain Risk",
        tags: ["supply-chain", "single-source", "critical"],
        properties: { likelihood: 4, impact: 5, category: "Supply Chain", mitigation: "Dual-source qualification underway with Nucor" },
        riskScore: 88,
      },
      {
        typeKey: "risk",
        name: "Welding Robot Downtime Risk",
        description: "FANUC robot aging fleet — MTBF declining, spare parts lead times increasing",
        status: "critical",
        owner: "Maintenance",
        tags: ["equipment", "downtime", "maintenance"],
        properties: { likelihood: 4, impact: 4, category: "Equipment", mitigation: "Predictive maintenance program, spare parts stockpile" },
        riskScore: 82,
      },
      {
        typeKey: "risk",
        name: "Monterrey Labor Action Risk",
        description: "Union negotiations at Monterrey stamping facility — potential work stoppage Q1",
        status: "warning",
        owner: "HR/Operations",
        tags: ["labor", "mexico", "disruption"],
        properties: { likelihood: 3, impact: 4, category: "Labor", mitigation: "Contingency capacity identified at Detroit facility" },
        riskScore: 60,
      },
    ]).returning();

    const incidents = await db.insert(objectsTable).values([
      {
        typeKey: "incident",
        name: "INC-2024-0081 Panel Dimensional Escape",
        description: "LH door inner panel dimensional non-conformance escaped to assembly — 42 suspect parts",
        status: "warning",
        owner: "Quality Engineering",
        tags: ["quality", "dimensional", "escape"],
        properties: {
          incidentDate: "2024-11-28",
          severity: "Major",
          rootCause: "CMM probe calibration drift — 11-day window",
          correctiveAction: "Daily calibration checks implemented, suspect parts quarantined",
        },
        riskScore: 55,
      },
    ]).returning();

    const decisions = await db.insert(objectsTable).values([
      {
        typeKey: "decision",
        name: "DEC-2024-047 Dual-Source Steel Qualification",
        description: "Approved Nucor Steel as secondary AHSS supplier — 6-month qualification program",
        status: "active",
        owner: "James Kowalski",
        tags: ["procurement", "supply-chain", "approved"],
        properties: {
          decisionDate: "2024-11-15",
          rationale: "Single-source risk unacceptable for critical AHSS material after supply disruption in Q3",
          alternatives: "Increased safety stock (rejected — cost), spot market (rejected — quality risk)",
          outcome: "Reduce single-source exposure by Q2 2025",
        },
        riskScore: 10,
      },
    ]).returning();

    const allInserted = [
      ...facilities, ...workCenters, ...machines, ...processes,
      ...materials, ...parts, ...suppliers, ...customers,
      ...orders, ...risks, ...incidents, ...decisions,
    ];

    const byName = new Map(allInserted.map((o) => [o.name, o]));

    const linkDefs = [
      { from: "Detroit Assembly Plant", to: "Powertrain Assembly", type: "contains" },
      { from: "Detroit Assembly Plant", to: "Body Weld", type: "contains" },
      { from: "Detroit Assembly Plant", to: "Quality Inspection", type: "contains" },
      { from: "Monterrey Stamping Facility", to: "Komatsu 400T Press", type: "contains" },
      { from: "Body Weld", to: "FANUC R-2000iB Welding Robot", type: "houses" },
      { from: "Quality Inspection", to: "Zeiss Contura CMM", type: "houses" },
      { from: "FANUC R-2000iB Welding Robot", to: "Spot Weld Assembly", type: "executes" },
      { from: "Komatsu 400T Press", to: "Body Panel Stamping", type: "executes" },
      { from: "Body Panel Stamping", to: "Door Inner Panel LH", type: "produces" },
      { from: "Engine Block Machining", to: "Engine Mount Bracket", type: "produces" },
      { from: "Body Panel Stamping", to: "AHSS 780 Steel Coil", type: "consumes" },
      { from: "Engine Block Machining", to: "A380 Aluminum Alloy", type: "consumes" },
      { from: "AHSS 780 Steel Coil", to: "ArcelorMittal NA", type: "supplied_by" },
      { from: "A380 Aluminum Alloy", to: "Nemak Monterrey", type: "supplied_by" },
      { from: "Door Inner Panel LH", to: "ArcelorMittal NA", type: "supplied_by" },
      { from: "WO-2024-1847 Body Panels", to: "Ford Motor Company", type: "ordered_by" },
      { from: "WO-2024-1847 Body Panels", to: "Door Inner Panel LH", type: "orders" },
      { from: "PO-2024-0392 AHSS Steel", to: "ArcelorMittal NA", type: "ordered_by" },
      { from: "Single-Source Steel Supply Risk", to: "ArcelorMittal NA", type: "affects" },
      { from: "Single-Source Steel Supply Risk", to: "AHSS 780 Steel Coil", type: "affects" },
      { from: "Single-Source Steel Supply Risk", to: "PO-2024-0392 AHSS Steel", type: "affects" },
      { from: "Welding Robot Downtime Risk", to: "FANUC R-2000iB Welding Robot", type: "affects" },
      { from: "Welding Robot Downtime Risk", to: "Body Weld", type: "affects" },
      { from: "Monterrey Labor Action Risk", to: "Monterrey Stamping Facility", type: "affects" },
      { from: "Single-Source Steel Supply Risk", to: "DEC-2024-047 Dual-Source Steel Qualification", type: "mitigated_by" },
      { from: "INC-2024-0081 Panel Dimensional Escape", to: "Spot Weld Assembly", type: "triggered" },
      { from: "INC-2024-0081 Panel Dimensional Escape", to: "DEC-2024-047 Dual-Source Steel Qualification", type: "investigated_by" },
      { from: "Spot Weld Assembly", to: "Body Panel Stamping", type: "depends_on" },
      { from: "WO-2024-1847 Body Panels", to: "Body Panel Stamping", type: "depends_on" },
    ];

    for (const def of linkDefs) {
      const from = byName.get(def.from);
      const to = byName.get(def.to);
      if (!from || !to) continue;
      await db.insert(linksTable).values({
        linkTypeKey: def.type,
        fromObjectId: from.id,
        toObjectId: to.id,
        properties: {},
      });
    }

    for (const obj of allInserted) {
      const outbound = linkDefs.filter((l) => l.from === obj.name).length;
      const inbound = linkDefs.filter((l) => l.to === obj.name).length;
      await db.update(objectsTable)
        .set({ linkCount: outbound + inbound })
        .where(eq(objectsTable.id, obj.id));
    }

    await db.insert(actionsTable).values([
      {
        actionType: "import",
        description: `Seeded platform with ${allInserted.length} demo manufacturing objects`,
        actor: "system",
        metadata: { objectCount: allInserted.length, linkCount: linkDefs.length },
      },
    ]);

    res.json({
      success: true,
      created: allInserted.length,
      errors: [],
      message: `Seeded ${allInserted.length} objects and ${linkDefs.length} relationships across a complete manufacturing ontology`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    res.status(500).json({ success: false, created: 0, errors: [message], message: "Seed failed" });
  }
});

export default router;
