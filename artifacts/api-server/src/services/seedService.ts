/**
 * seedService — comprehensive manufacturing scenario seed data.
 * Resets all tables and inserts a full automotive parts manufacturer ontology.
 */
import { sql, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { writeAuditEvent } from "./auditService";

export async function seedDatabase() {
  // ── 1. Wipe data in dependency order ────────────────────────────────────
  await db.delete(schema.auditEventsTable);
  await db.delete(schema.workflowActionsTable);
  await db.delete(schema.importRowsTable);
  await db.delete(schema.importsTable);
  await db.delete(schema.linksTable);
  await db.delete(schema.objectsTable);
  await db.delete(schema.actionTypesTable);
  await db.delete(schema.linkTypesTable);
  await db.delete(schema.objectTypesTable);
  await db.delete(schema.savedViewsTable);

  // ── 2. Object Types ──────────────────────────────────────────────────────
  const objectTypeRows = await db.insert(schema.objectTypesTable).values([
    { name: "Facility",           slug: "facility",          category: "Infrastructure", icon: "building-2",     color: "#3B82F6", description: "Physical plant, warehouse, or campus",                            propertySchema: { address: { type: "string" }, capacity: { type: "number", label: "Capacity (units/day)" }, certifications: { type: "string" } } },
    { name: "Department",         slug: "department",        category: "Infrastructure", icon: "users",          color: "#6366F1", description: "Functional team or business unit within a facility",              propertySchema: { headcount: { type: "number" }, budget: { type: "number" } } },
    { name: "Work Center",        slug: "work_center",       category: "Operations",     icon: "layout-grid",    color: "#8B5CF6", description: "Operational cell within a facility (machining, assembly, QA)", propertySchema: { shiftPattern: { type: "string" }, utilization: { type: "number" } } },
    { name: "Machine",            slug: "machine",           category: "Operations",     icon: "cpu",            color: "#EC4899", description: "Physical production asset or equipment",                          propertySchema: { model: { type: "string" }, serialNumber: { type: "string" }, lastPM: { type: "string" } } },
    { name: "Tooling",            slug: "tooling",           category: "Operations",     icon: "wrench",         color: "#F97316", description: "Die, fixture, mold, or cutting tool",                            propertySchema: { toolLife: { type: "number" }, material: { type: "string" } } },
    { name: "Process",            slug: "process",           category: "Operations",     icon: "git-branch",     color: "#14B8A6", description: "Manufacturing step or operation",                                 propertySchema: { cycleTime: { type: "number", label: "Cycle Time (s)" }, yield: { type: "number" } } },
    { name: "Material",           slug: "material",          category: "Supply Chain",   icon: "box",            color: "#F59E0B", description: "Raw material or input commodity",                                 propertySchema: { grade: { type: "string" }, unit: { type: "string" }, leadTime: { type: "number" } } },
    { name: "Purchased Component",slug: "purchased_component",category:"Supply Chain",   icon: "package",        color: "#84CC16", description: "Buy part sourced externally",                                     propertySchema: { partNumber: { type: "string" }, minOrder: { type: "number" } } },
    { name: "Manufactured Part",  slug: "manufactured_part", category: "Supply Chain",   icon: "layers",         color: "#06B6D4", description: "Part produced internally",                                        propertySchema: { partNumber: { type: "string" }, revision: { type: "string" } } },
    { name: "Supplier",           slug: "supplier",          category: "Supply Chain",   icon: "truck",          color: "#A78BFA", description: "External vendor or contract manufacturer",                        propertySchema: { country: { type: "string" }, tier: { type: "number" }, qualityRating: { type: "number" }, onTimeDelivery: { type: "number" } } },
    { name: "Customer",           slug: "customer",          category: "Commercial",     icon: "user-check",     color: "#34D399", description: "End buyer or OEM",                                               propertySchema: { industry: { type: "string" }, annualVolume: { type: "number" } } },
    { name: "Sales Order",        slug: "sales_order",       category: "Commercial",     icon: "shopping-cart",  color: "#FCD34D", description: "Customer purchase order",                                        propertySchema: { orderValue: { type: "number" }, dueDate: { type: "string" } } },
    { name: "Production Order",   slug: "production_order",  category: "Commercial",     icon: "clipboard-list", color: "#F87171", description: "Internal work order to manufacture goods",                        propertySchema: { quantity: { type: "number" }, plannedStart: { type: "string" }, plannedEnd: { type: "string" } } },
    { name: "Shipment",           slug: "shipment",          category: "Commercial",     icon: "send",           color: "#60A5FA", description: "Outbound delivery to customer",                                   propertySchema: { carrier: { type: "string" }, trackingNumber: { type: "string" } } },
    { name: "Employee Role",      slug: "employee_role",     category: "People",         icon: "user",           color: "#A8A29E", description: "Job function or position",                                       propertySchema: { department: { type: "string" }, headcount: { type: "number" } } },
    { name: "Risk",               slug: "risk",              category: "Governance",     icon: "alert-triangle", color: "#EF4444", description: "Operational, supply, or quality risk",                           propertySchema: { probability: { type: "number" }, impact: { type: "number" }, mitigationPlan: { type: "string" } } },
    { name: "Incident",           slug: "incident",          category: "Governance",     icon: "zap",            color: "#F97316", description: "Quality escape, safety event, or disruption",                    propertySchema: { severity: { type: "string" }, reportedBy: { type: "string" }, rootCause: { type: "string" } } },
    { name: "Document",           slug: "document",          category: "Governance",     icon: "file-text",      color: "#94A3B8", description: "Specification, drawing, SOP, or procedure",                      propertySchema: { docNumber: { type: "string" }, revision: { type: "string" }, owner: { type: "string" } } },
    { name: "Decision",           slug: "decision",          category: "Governance",     icon: "check-square",   color: "#4ADE80", description: "Recorded operational decision with rationale",                    propertySchema: { decidedBy: { type: "string" }, decidedOn: { type: "string" }, alternatives: { type: "string" } } },
    { name: "Metric",             slug: "metric",            category: "Intelligence",   icon: "bar-chart-2",    color: "#818CF8", description: "KPI or operational performance indicator",                        propertySchema: { unit: { type: "string" }, target: { type: "number" }, frequency: { type: "string" } } },
    { name: "Rule",               slug: "rule",              category: "Intelligence",   icon: "shield",         color: "#FB923C", description: "Constraint, policy, or business rule",                           propertySchema: { enforcement: { type: "string" }, trigger: { type: "string" } } },
  ]).returning();

  const ot = Object.fromEntries(objectTypeRows.map((r) => [r.slug, r]));

  // ── 3. Link Types ────────────────────────────────────────────────────────
  const linkTypeRows = await db.insert(schema.linkTypesTable).values([
    { name: "Located In",       slug: "located_in",       description: "Object is physically located inside another",          isDirectional: true,  cardinality: "many_to_one" },
    { name: "Owns",             slug: "owns",             description: "Entity owns or is responsible for another",            isDirectional: true,  cardinality: "one_to_many" },
    { name: "Assigned To",      slug: "assigned_to",      description: "Object is assigned to a person or role",              isDirectional: true,  cardinality: "many_to_one" },
    { name: "Depends On",       slug: "depends_on",       description: "Object requires another to function",                 isDirectional: true,  cardinality: "many_to_many" },
    { name: "Supplies",         slug: "supplies",         description: "Supplier provides material or component",             isDirectional: true,  cardinality: "many_to_many" },
    { name: "Consumes",         slug: "consumes",         description: "Process or order uses a material",                   isDirectional: true,  cardinality: "many_to_many" },
    { name: "Produces",         slug: "produces",         description: "Process or machine outputs a part",                  isDirectional: true,  cardinality: "many_to_many" },
    { name: "Routes Through",   slug: "routes_through",   description: "Order or process passes through a work center",      isDirectional: true,  cardinality: "many_to_many" },
    { name: "Blocks",           slug: "blocks",           description: "Object is blocking progress of another",             isDirectional: true,  cardinality: "many_to_many" },
    { name: "Risks",            slug: "risks",            description: "Risk object threatens or affects another object",     isDirectional: true,  cardinality: "many_to_many" },
    { name: "Fulfills",         slug: "fulfills",         description: "Production order fulfills a sales order",            isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Ships To",         slug: "ships_to",         description: "Shipment goes to a customer",                        isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Caused By",        slug: "caused_by",        description: "Incident or risk was caused by another object",      isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Documented By",    slug: "documented_by",    description: "Object is governed by a document",                  isDirectional: true,  cardinality: "many_to_many" },
    { name: "Decided By",       slug: "decided_by",       description: "Action or change was authorized by a decision",      isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Measured By",      slug: "measured_by",      description: "Object performance is tracked by a metric",         isDirectional: true,  cardinality: "many_to_many" },
    { name: "Replaces",         slug: "replaces",         description: "Object supersedes or replaces another",             isDirectional: true,  cardinality: "one_to_one"   },
    { name: "Related To",       slug: "related_to",       description: "General association (non-directional)",             isDirectional: false, cardinality: "many_to_many" },
  ]).returning();

  const lt = Object.fromEntries(linkTypeRows.map((r) => [r.slug, r]));

  // ── 4. Action Types ──────────────────────────────────────────────────────
  await db.insert(schema.actionTypesTable).values([
    { name: "Mark Machine Down",          slug: "mark_machine_down",        description: "Set a machine status to DOWN",                        requiresReview: false },
    { name: "Restore Machine",            slug: "restore_machine",          description: "Return a machine to ACTIVE status",                   requiresReview: true  },
    { name: "Block Production Order",     slug: "block_production_order",   description: "Halt a production order",                            requiresReview: true  },
    { name: "Release Production Order",   slug: "release_production_order", description: "Release a blocked production order",                 requiresReview: true  },
    { name: "Escalate Risk",              slug: "escalate_risk",            description: "Raise risk priority and notify stakeholders",         requiresReview: false },
    { name: "Resolve Risk",               slug: "resolve_risk",             description: "Mark a risk as mitigated and closed",                requiresReview: true  },
    { name: "Add Supplier Dependency",    slug: "add_supplier_dependency",  description: "Link a material or part to a supplier",              requiresReview: false },
    { name: "Assign Owner",               slug: "assign_owner",             description: "Set the responsible owner for an object",            requiresReview: false },
    { name: "Approve Decision",           slug: "approve_decision",         description: "Sign off on a recorded decision",                    requiresReview: true  },
    { name: "Archive Object",             slug: "archive_object",           description: "Move an object to archived lifecycle state",          requiresReview: true  },
  ]);

  // ── 5. Objects — Facility, Departments ──────────────────────────────────
  const objRows = await db.insert(schema.objectsTable).values([
    // Facility
    {
      objectTypeId: ot.facility.id,
      name: "Detroit Assembly Plant",
      description: "Primary automotive body and chassis assembly facility",
      status: "active", lifecycleState: "active", owner: "Sarah Chen", location: "Detroit, MI",
      externalId: "FAC-001", riskScore: 35,
      propertiesJson: { address: "1000 Assembly Drive, Detroit MI 48201", capacity: 1200, certifications: "IATF 16949, ISO 14001" },
      tagsJson: ["primary", "assembly", "tier1"],
    },
    {
      objectTypeId: ot.facility.id,
      name: "Monterrey Stamping Facility",
      description: "Steel stamping and blanking operations — single source for body panels",
      status: "warning", lifecycleState: "active", owner: "Carlos Vega", location: "Monterrey, NL Mexico",
      externalId: "FAC-002", riskScore: 62,
      propertiesJson: { address: "Ave Industrial 500, Monterrey NL", capacity: 800, certifications: "IATF 16949" },
      tagsJson: ["stamping", "mexico", "single-source"],
    },
    // Departments
    {
      objectTypeId: ot.department.id,
      name: "Body Engineering",
      description: "Responsible for body-in-white processes and tooling",
      status: "active", lifecycleState: "active", owner: "James Park",
      propertiesJson: { headcount: 42, budget: 8500000 },
      tagsJson: ["engineering", "biw"],
    },
    {
      objectTypeId: ot.department.id,
      name: "Quality Assurance",
      description: "Incoming, in-process, and final inspection",
      status: "active", lifecycleState: "active", owner: "Maria Santos",
      propertiesJson: { headcount: 18, budget: 3200000 },
      tagsJson: ["quality", "inspection"],
    },
    // Work Centers
    {
      objectTypeId: ot.work_center.id,
      name: "Body Weld Line",
      description: "Robotic welding cell for body-in-white assembly",
      status: "critical", lifecycleState: "active", owner: "Mike Torres", location: "Detroit Assembly Plant - Bay 3",
      riskScore: 78, externalId: "WC-001",
      propertiesJson: { shiftPattern: "3-shift", utilization: 94 },
      tagsJson: ["welding", "biw", "bottleneck"],
    },
    {
      objectTypeId: ot.work_center.id,
      name: "Powertrain Assembly",
      description: "Engine and transmission mating station",
      status: "active", lifecycleState: "active", owner: "Alex Kim", location: "Detroit Assembly Plant - Bay 7",
      riskScore: 28, externalId: "WC-002",
      propertiesJson: { shiftPattern: "2-shift", utilization: 76 },
      tagsJson: ["powertrain"],
    },
    {
      objectTypeId: ot.work_center.id,
      name: "Panel Stamping",
      description: "Progressive die stamping for door and body panels",
      status: "warning", lifecycleState: "active", owner: "Rosa Fernandez", location: "Monterrey Stamping Facility",
      riskScore: 55, externalId: "WC-003",
      propertiesJson: { shiftPattern: "2-shift", utilization: 88 },
      tagsJson: ["stamping", "panels"],
    },
    {
      objectTypeId: ot.work_center.id,
      name: "Final Inspection",
      description: "End-of-line quality gate",
      status: "active", lifecycleState: "active", owner: "Maria Santos",
      riskScore: 10, externalId: "WC-004",
      propertiesJson: { shiftPattern: "3-shift", utilization: 62 },
      tagsJson: ["quality", "eol"],
    },
    // Machines
    {
      objectTypeId: ot.machine.id,
      name: "FANUC R-2000iB/165F Welding Robot #1",
      description: "Primary spot-weld robot on body weld line — DOWN awaiting servo replacement",
      status: "down", lifecycleState: "active", owner: "Mike Torres", location: "Body Weld Line",
      riskScore: 88, externalId: "MCH-001",
      propertiesJson: { model: "FANUC R-2000iB/165F", serialNumber: "FR2K-48821", lastPM: "2024-09-15" },
      tagsJson: ["robot", "welding", "down", "critical"],
    },
    {
      objectTypeId: ot.machine.id,
      name: "FANUC R-2000iB/165F Welding Robot #2",
      description: "Backup spot-weld robot — running at 115% to compensate for Robot #1",
      status: "warning", lifecycleState: "active", owner: "Mike Torres", location: "Body Weld Line",
      riskScore: 60, externalId: "MCH-002",
      propertiesJson: { model: "FANUC R-2000iB/165F", serialNumber: "FR2K-48822", lastPM: "2024-10-01" },
      tagsJson: ["robot", "welding", "overloaded"],
    },
    {
      objectTypeId: ot.machine.id,
      name: "Komatsu H1F400 Stamping Press",
      description: "400-ton progressive die press for door outer panels",
      status: "active", lifecycleState: "active", owner: "Rosa Fernandez", location: "Panel Stamping",
      riskScore: 30, externalId: "MCH-003",
      propertiesJson: { model: "Komatsu H1F400", serialNumber: "KH400-2019-07", lastPM: "2024-11-01" },
      tagsJson: ["press", "stamping"],
    },
    {
      objectTypeId: ot.machine.id,
      name: "Zeiss CONTURA CMM",
      description: "Coordinate measuring machine for final dimensional inspection",
      status: "active", lifecycleState: "active", owner: "Maria Santos", location: "Final Inspection",
      riskScore: 12, externalId: "MCH-004",
      propertiesJson: { model: "Zeiss CONTURA G2", serialNumber: "ZC-2021-0042", lastPM: "2024-12-01" },
      tagsJson: ["cmm", "measurement", "quality"],
    },
    // Processes
    {
      objectTypeId: ot.process.id,
      name: "Spot Weld Assembly — Body Side",
      description: "Multi-gun spot welding of body side inner/outer assembly",
      status: "blocked", lifecycleState: "active", owner: "Mike Torres",
      riskScore: 82, externalId: "PRC-001",
      propertiesJson: { cycleTime: 240, yield: 96.4 },
      tagsJson: ["welding", "blocked", "critical-path"],
    },
    {
      objectTypeId: ot.process.id,
      name: "Door Panel Progressive Stamping",
      description: "4-station progressive die stamping for front door outer LH/RH",
      status: "active", lifecycleState: "active", owner: "Rosa Fernandez",
      riskScore: 42, externalId: "PRC-002",
      propertiesJson: { cycleTime: 18, yield: 98.1 },
      tagsJson: ["stamping", "doors"],
    },
    {
      objectTypeId: ot.process.id,
      name: "Engine Mount Torque & Verify",
      description: "Torque-to-angle engine mount bolting with poka-yoke verification",
      status: "active", lifecycleState: "active", owner: "Alex Kim",
      riskScore: 15, externalId: "PRC-003",
      propertiesJson: { cycleTime: 95, yield: 99.7 },
      tagsJson: ["powertrain", "torque"],
    },
    {
      objectTypeId: ot.process.id,
      name: "Final CMM Dimensional Inspection",
      description: "100% CMM inspection of BIW weld geometry",
      status: "active", lifecycleState: "active", owner: "Maria Santos",
      riskScore: 18, externalId: "PRC-004",
      propertiesJson: { cycleTime: 420, yield: 99.2 },
      tagsJson: ["inspection", "dimensional"],
    },
    // Materials
    {
      objectTypeId: ot.material.id,
      name: "AHSS 780 Steel Coil",
      description: "Advanced high-strength steel coil — single source from ArcelorMittal",
      status: "warning", lifecycleState: "active", owner: "Supply Chain Team",
      riskScore: 74, externalId: "MAT-001",
      propertiesJson: { grade: "DP780", unit: "metric ton", leadTime: 12 },
      tagsJson: ["steel", "ahss", "single-source"],
    },
    {
      objectTypeId: ot.material.id,
      name: "A380 Aluminum Die Cast Alloy",
      description: "Aluminum casting alloy for transmission housing",
      status: "active", lifecycleState: "active", owner: "Supply Chain Team",
      riskScore: 20, externalId: "MAT-002",
      propertiesJson: { grade: "A380", unit: "kg", leadTime: 6 },
      tagsJson: ["aluminum", "casting"],
    },
    {
      objectTypeId: ot.material.id,
      name: "E-coat Primer",
      description: "Cathodic electrocoat primer for body corrosion protection",
      status: "active", lifecycleState: "active", owner: "Supply Chain Team",
      riskScore: 15, externalId: "MAT-003",
      propertiesJson: { grade: "PPG CathoGuard 800", unit: "liter", leadTime: 3 },
      tagsJson: ["coating", "corrosion"],
    },
    // Purchased Components
    {
      objectTypeId: ot.purchased_component.id,
      name: "Servo Motor — FANUC αiS 22/3000",
      description: "Replacement servo motor for Robot #1 — on order, ETA 14 days",
      status: "delayed", lifecycleState: "active", owner: "Maintenance Team",
      riskScore: 90, externalId: "PC-001",
      propertiesJson: { partNumber: "A06B-0235-B401", minOrder: 1 },
      tagsJson: ["spare-parts", "delayed", "critical"],
    },
    {
      objectTypeId: ot.purchased_component.id,
      name: "Weld Gun Electrode Cap Set",
      description: "Consumable electrode caps for spot welding",
      status: "active", lifecycleState: "active", owner: "Mike Torres",
      propertiesJson: { partNumber: "WEC-16MM-100PK", minOrder: 10 },
      tagsJson: ["consumable", "welding"],
    },
    // Manufactured Parts
    {
      objectTypeId: ot.manufactured_part.id,
      name: "Door Inner Panel LH",
      description: "Left-hand front door inner panel — body-in-white",
      status: "active", lifecycleState: "active", owner: "Body Engineering",
      riskScore: 35, externalId: "MP-001",
      propertiesJson: { partNumber: "ECF-8201-LH", revision: "D" },
      tagsJson: ["biw", "door", "lh"],
    },
    {
      objectTypeId: ot.manufactured_part.id,
      name: "Door Outer Panel LH",
      description: "Left-hand front door outer stamped panel",
      status: "active", lifecycleState: "active", owner: "Body Engineering",
      riskScore: 35, externalId: "MP-002",
      propertiesJson: { partNumber: "ECF-8202-LH", revision: "C" },
      tagsJson: ["biw", "door", "lh", "stamping"],
    },
    {
      objectTypeId: ot.manufactured_part.id,
      name: "Body Side Assembly LH",
      description: "Complete left body side subassembly — welded from 12 stampings",
      status: "blocked", lifecycleState: "active", owner: "Body Engineering",
      riskScore: 80, externalId: "MP-003",
      propertiesJson: { partNumber: "ECF-9001-LH", revision: "B" },
      tagsJson: ["biw", "subassembly", "blocked", "critical-path"],
    },
    // Suppliers
    {
      objectTypeId: ot.supplier.id,
      name: "ArcelorMittal North America",
      description: "Single-source AHSS steel coil supplier — capacity at risk due to Q4 labor action",
      status: "warning", lifecycleState: "active", owner: "Supply Chain Team",
      riskScore: 80, externalId: "SUP-001",
      propertiesJson: { country: "USA", tier: 1, qualityRating: 82, onTimeDelivery: 73 },
      tagsJson: ["steel", "single-source", "tier1", "at-risk"],
    },
    {
      objectTypeId: ot.supplier.id,
      name: "Nemak Monterrey",
      description: "Aluminum die casting — transmission and engine components",
      status: "active", lifecycleState: "active", owner: "Supply Chain Team",
      riskScore: 22, externalId: "SUP-002",
      propertiesJson: { country: "Mexico", tier: 1, qualityRating: 94, onTimeDelivery: 91 },
      tagsJson: ["aluminum", "casting", "tier1"],
    },
    {
      objectTypeId: ot.supplier.id,
      name: "FANUC America Corporation",
      description: "Robot and servo parts supplier — source for critical replacement servo",
      status: "warning", lifecycleState: "active", owner: "Maintenance Team",
      riskScore: 65, externalId: "SUP-003",
      propertiesJson: { country: "USA", tier: 2, qualityRating: 96, onTimeDelivery: 78 },
      tagsJson: ["automation", "tier2", "delayed-delivery"],
    },
    // Customers
    {
      objectTypeId: ot.customer.id,
      name: "Ford Motor Company",
      description: "Primary OEM customer — body panels and assemblies for F-Series",
      status: "active", lifecycleState: "active",
      riskScore: 10, externalId: "CUST-001",
      propertiesJson: { industry: "Automotive OEM", annualVolume: 180000 },
      tagsJson: ["oem", "ford", "primary"],
    },
    {
      objectTypeId: ot.customer.id,
      name: "General Motors — Truck Division",
      description: "Secondary OEM — door panels for GMT900 platform",
      status: "active", lifecycleState: "active",
      riskScore: 8, externalId: "CUST-002",
      propertiesJson: { industry: "Automotive OEM", annualVolume: 90000 },
      tagsJson: ["oem", "gm"],
    },
    // Sales Orders
    {
      objectTypeId: ot.sales_order.id,
      name: "SO-2024-4471 — Ford F-Series Body Panels Q1",
      description: "18,000 body side assemblies for Ford F-Series Q1 2025 model year",
      status: "active", lifecycleState: "active", owner: "Sales Team",
      riskScore: 72, externalId: "SO-4471",
      propertiesJson: { orderValue: 4200000, dueDate: "2025-03-31" },
      tagsJson: ["ford", "f-series", "q1-2025"],
    },
    {
      objectTypeId: ot.sales_order.id,
      name: "SO-2024-4502 — GM Door Panel Supply",
      description: "6,000 door outer panel sets for GMT900 — currently on schedule",
      status: "active", lifecycleState: "active", owner: "Sales Team",
      riskScore: 25, externalId: "SO-4502",
      propertiesJson: { orderValue: 840000, dueDate: "2025-02-28" },
      tagsJson: ["gm", "doors"],
    },
    // Production Orders
    {
      objectTypeId: ot.production_order.id,
      name: "WO-2025-1847 — Body Side Assembly LH (F-Series)",
      description: "BLOCKED: Cannot produce — Robot #1 is DOWN, Robot #2 insufficient capacity alone",
      status: "blocked", lifecycleState: "active", owner: "Production Planning",
      riskScore: 92, externalId: "WO-1847",
      propertiesJson: { quantity: 4500, plannedStart: "2025-01-06", plannedEnd: "2025-01-31" },
      tagsJson: ["blocked", "f-series", "biw", "critical"],
    },
    {
      objectTypeId: ot.production_order.id,
      name: "WO-2025-1848 — Door Panel LH/RH Stamping",
      description: "On schedule — stamping line nominal",
      status: "active", lifecycleState: "active", owner: "Production Planning",
      riskScore: 30, externalId: "WO-1848",
      propertiesJson: { quantity: 6000, plannedStart: "2025-01-06", plannedEnd: "2025-02-15" },
      tagsJson: ["stamping", "doors"],
    },
    // Risks
    {
      objectTypeId: ot.risk.id,
      name: "Single-Source Steel Supply Disruption",
      description: "ArcelorMittal is the sole supplier of AHSS 780 coil. Ongoing labor action risk could halt supply within 30 days.",
      status: "critical", lifecycleState: "active", owner: "Supply Chain Team",
      riskScore: 90, priority: "critical", externalId: "RSK-001",
      propertiesJson: { probability: 35, impact: 95, mitigationPlan: "Dual-source qualification underway — DEC-2024-047" },
      tagsJson: ["supply-chain", "single-source", "steel"],
    },
    {
      objectTypeId: ot.risk.id,
      name: "Welding Robot Servo Failure Cascade",
      description: "Robot #1 servo failure has taken primary welder offline. Robot #2 running above rated duty cycle — risk of second failure within 72 hours.",
      status: "critical", lifecycleState: "active", owner: "Maintenance Team",
      riskScore: 88, priority: "critical", externalId: "RSK-002",
      propertiesJson: { probability: 65, impact: 90, mitigationPlan: "Servo part on order — 14-day ETA. Manual welding supplement authorized." },
      tagsJson: ["machine", "downtime", "cascade"],
    },
    {
      objectTypeId: ot.risk.id,
      name: "Monterrey Labor Action",
      description: "Local union at Monterrey Stamping has filed for collective action — potential 2-week production stoppage.",
      status: "warning", lifecycleState: "active", owner: "Operations VP",
      riskScore: 68, priority: "high", externalId: "RSK-003",
      propertiesJson: { probability: 40, impact: 75, mitigationPlan: "Building 3-week panel inventory buffer as precaution" },
      tagsJson: ["labor", "monterrey", "stamping"],
    },
    {
      objectTypeId: ot.risk.id,
      name: "FANUC Part Lead Time Extension",
      description: "FANUC extended standard servo lead times from 5 to 14 days due to semiconductor shortage.",
      status: "warning", lifecycleState: "active", owner: "Maintenance Team",
      riskScore: 55, priority: "high", externalId: "RSK-004",
      propertiesJson: { probability: 80, impact: 60, mitigationPlan: "Establish min qty 2 critical spare inventory" },
      tagsJson: ["parts", "lead-time", "semiconductor"],
    },
    // Incidents
    {
      objectTypeId: ot.incident.id,
      name: "INC-2025-0012 — Robot #1 Servo Failure",
      description: "FANUC R-2000iB Robot #1 servo alarm E-stop at 06:42 on shift 1. Machine taken offline. Production halted on Body Weld Line.",
      status: "active", lifecycleState: "active", owner: "Mike Torres",
      riskScore: 85, externalId: "INC-0012",
      propertiesJson: { severity: "Critical", reportedBy: "Mike Torres", rootCause: "Servo drive overtemperature — cooling fan failure" },
      tagsJson: ["machine-failure", "critical", "open"],
    },
    {
      objectTypeId: ot.incident.id,
      name: "INC-2024-0081 — Door Panel Dimensional Escape",
      description: "12 door outer panels shipped to Ford found 1.4mm out of tolerance on lower hem. Recall and 100% sort in progress.",
      status: "active", lifecycleState: "active", owner: "Maria Santos",
      riskScore: 50, externalId: "INC-0081",
      propertiesJson: { severity: "Major", reportedBy: "Ford SQE", rootCause: "Die wear on station 3 — tooling now replaced" },
      tagsJson: ["quality", "escape", "ford", "dimensional"],
    },
    // Decisions
    {
      objectTypeId: ot.decision.id,
      name: "DEC-2024-047 — Dual-Source Steel Qualification",
      description: "Approved: Qualify SSAB Domex 780MC as second source for AHSS coil. Target: Q2 2025 first delivery.",
      status: "active", lifecycleState: "approved", owner: "VP Supply Chain",
      riskScore: 5, externalId: "DEC-047",
      propertiesJson: { decidedBy: "VP Supply Chain + Exec Team", decidedOn: "2024-11-15", alternatives: "Accept single-source risk; Redesign to lower-grade steel" },
      tagsJson: ["supply-chain", "steel", "dual-source", "approved"],
    },
    {
      objectTypeId: ot.decision.id,
      name: "DEC-2025-003 — Authorize Manual Weld Supplement",
      description: "Approved: Deploy 4 manual MIG welders to supplement Robot #2 during Robot #1 outage. Cost: $48K/week.",
      status: "active", lifecycleState: "approved", owner: "Plant Manager",
      riskScore: 10, externalId: "DEC-003",
      propertiesJson: { decidedBy: "Plant Manager", decidedOn: "2025-01-06", alternatives: "Halt production; Outsource to Tier 2" },
      tagsJson: ["production", "manual-weld", "approved", "contingency"],
    },
    // Documents
    {
      objectTypeId: ot.document.id,
      name: "SOP-WLD-001 — Body Side Spot Weld Procedure",
      description: "Standard operating procedure for all body-side spot weld operations",
      status: "active", lifecycleState: "approved", owner: "Body Engineering",
      propertiesJson: { docNumber: "SOP-WLD-001", revision: "F", owner: "James Park" },
      tagsJson: ["sop", "welding", "biw"],
    },
    {
      objectTypeId: ot.document.id,
      name: "SPEC-STL-780 — AHSS 780 Material Specification",
      description: "Internal material spec for incoming AHSS 780 coil acceptance criteria",
      status: "active", lifecycleState: "approved", owner: "Body Engineering",
      propertiesJson: { docNumber: "SPEC-STL-780", revision: "C", owner: "James Park" },
      tagsJson: ["spec", "material", "steel"],
    },
    {
      objectTypeId: ot.document.id,
      name: "CP-BIW-2024 — Control Plan Body-in-White",
      description: "APQP control plan covering all BIW inspection points and frequencies",
      status: "active", lifecycleState: "approved", owner: "Quality Assurance",
      propertiesJson: { docNumber: "CP-BIW-2024", revision: "A", owner: "Maria Santos" },
      tagsJson: ["control-plan", "apqp", "biw"],
    },
    // Metrics
    {
      objectTypeId: ot.metric.id,
      name: "Overall Equipment Effectiveness — Body Weld",
      description: "OEE metric for the Body Weld Line — currently below 70% target due to Robot #1 downtime",
      status: "warning", lifecycleState: "active", owner: "Mike Torres",
      riskScore: 45,
      propertiesJson: { unit: "%", target: 85, frequency: "daily" },
      tagsJson: ["oee", "body-weld"],
    },
    {
      objectTypeId: ot.metric.id,
      name: "On-Time Delivery — Ford F-Series",
      description: "OTD metric for Ford F-Series body panel shipments",
      status: "warning", lifecycleState: "active", owner: "Sales Team",
      riskScore: 60,
      propertiesJson: { unit: "%", target: 98, frequency: "weekly" },
      tagsJson: ["otd", "ford"],
    },
  ]).returning();

  // Build object lookup by name
  const obj: Record<string, typeof objRows[number]> = {};
  for (const r of objRows) obj[r.name] = r;

  // ── 6. Links ─────────────────────────────────────────────────────────────
  await db.insert(schema.linksTable).values([
    // Facilities contain work centers
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Body Weld Line"].id,         toObjectId: obj["Detroit Assembly Plant"].id,         description: "Body Weld Line is in Detroit Assembly Plant",       strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Powertrain Assembly"].id,    toObjectId: obj["Detroit Assembly Plant"].id,         description: "Powertrain Assembly is in Detroit Assembly Plant",  strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Final Inspection"].id,       toObjectId: obj["Detroit Assembly Plant"].id,         description: "Final Inspection is in Detroit Assembly Plant",     strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Panel Stamping"].id,         toObjectId: obj["Monterrey Stamping Facility"].id,    description: "Panel Stamping is in Monterrey",                    strength: 100 },
    // Machines located in work centers
    { linkTypeId: lt.located_in.id, fromObjectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id, toObjectId: obj["Body Weld Line"].id,  description: "Robot #1 assigned to Body Weld Line",              strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["FANUC R-2000iB/165F Welding Robot #2"].id, toObjectId: obj["Body Weld Line"].id,  description: "Robot #2 assigned to Body Weld Line",              strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Komatsu H1F400 Stamping Press"].id,        toObjectId: obj["Panel Stamping"].id,  description: "Press in Panel Stamping work center",              strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Zeiss CONTURA CMM"].id,                    toObjectId: obj["Final Inspection"].id, description: "CMM in Final Inspection",                         strength: 100 },
    // Processes route through work centers
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["Spot Weld Assembly — Body Side"].id,       toObjectId: obj["Body Weld Line"].id,    description: "Body side weld runs on Body Weld Line",      strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["Door Panel Progressive Stamping"].id,       toObjectId: obj["Panel Stamping"].id,    description: "Stamping runs on Panel Stamping wc",         strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["Engine Mount Torque & Verify"].id,          toObjectId: obj["Powertrain Assembly"].id, description: "Engine mount process in Powertrain",        strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["Final CMM Dimensional Inspection"].id,      toObjectId: obj["Final Inspection"].id,  description: "CMM inspection in Final Inspection",         strength: 100 },
    // Machines execute processes
    { linkTypeId: lt.produces.id, fromObjectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id, toObjectId: obj["Spot Weld Assembly — Body Side"].id, description: "Robot #1 performs spot welding", strength: 100 },
    { linkTypeId: lt.produces.id, fromObjectId: obj["FANUC R-2000iB/165F Welding Robot #2"].id, toObjectId: obj["Spot Weld Assembly — Body Side"].id, description: "Robot #2 performs spot welding", strength: 100 },
    { linkTypeId: lt.produces.id, fromObjectId: obj["Komatsu H1F400 Stamping Press"].id, toObjectId: obj["Door Panel Progressive Stamping"].id, description: "Komatsu press runs stamping", strength: 100 },
    { linkTypeId: lt.produces.id, fromObjectId: obj["Zeiss CONTURA CMM"].id, toObjectId: obj["Final CMM Dimensional Inspection"].id, description: "CMM runs dimensional inspection", strength: 100 },
    // Processes produce parts
    { linkTypeId: lt.produces.id, fromObjectId: obj["Spot Weld Assembly — Body Side"].id,    toObjectId: obj["Body Side Assembly LH"].id,  description: "Body weld process produces body side assembly", strength: 100 },
    { linkTypeId: lt.produces.id, fromObjectId: obj["Door Panel Progressive Stamping"].id,    toObjectId: obj["Door Outer Panel LH"].id,    description: "Stamping produces door outer panel",            strength: 100 },
    // Parts depend on materials
    { linkTypeId: lt.consumes.id, fromObjectId: obj["Spot Weld Assembly — Body Side"].id,     toObjectId: obj["AHSS 780 Steel Coil"].id,    description: "Body weld consumes AHSS steel",                 strength: 100 },
    { linkTypeId: lt.consumes.id, fromObjectId: obj["Door Panel Progressive Stamping"].id,     toObjectId: obj["AHSS 780 Steel Coil"].id,    description: "Stamping consumes AHSS steel coil",             strength: 100 },
    // Suppliers supply materials
    { linkTypeId: lt.supplies.id, fromObjectId: obj["ArcelorMittal North America"].id,        toObjectId: obj["AHSS 780 Steel Coil"].id,    description: "ArcelorMittal is sole supplier of AHSS 780",    strength: 100 },
    { linkTypeId: lt.supplies.id, fromObjectId: obj["Nemak Monterrey"].id,                    toObjectId: obj["A380 Aluminum Die Cast Alloy"].id, description: "Nemak supplies A380 alloy",             strength: 100 },
    { linkTypeId: lt.supplies.id, fromObjectId: obj["FANUC America Corporation"].id,          toObjectId: obj["Servo Motor — FANUC αiS 22/3000"].id, description: "FANUC supplies servo motor",         strength: 100 },
    // Production orders route through work centers and consume materials
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id, toObjectId: obj["Body Weld Line"].id, description: "WO-1847 routes through Body Weld Line", strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["WO-2025-1848 — Door Panel LH/RH Stamping"].id, toObjectId: obj["Panel Stamping"].id, description: "WO-1848 routes through Panel Stamping", strength: 100 },
    { linkTypeId: lt.consumes.id, fromObjectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id, toObjectId: obj["AHSS 780 Steel Coil"].id, description: "WO-1847 requires AHSS steel", strength: 100 },
    // Production orders fulfill sales orders
    { linkTypeId: lt.fulfills.id, fromObjectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id, toObjectId: obj["SO-2024-4471 — Ford F-Series Body Panels Q1"].id, description: "WO-1847 fulfills Ford SO-4471", strength: 100 },
    { linkTypeId: lt.fulfills.id, fromObjectId: obj["WO-2025-1848 — Door Panel LH/RH Stamping"].id, toObjectId: obj["SO-2024-4502 — GM Door Panel Supply"].id, description: "WO-1848 fulfills GM SO-4502", strength: 100 },
    // Customers receive sales orders
    { linkTypeId: lt.ships_to.id, fromObjectId: obj["SO-2024-4471 — Ford F-Series Body Panels Q1"].id, toObjectId: obj["Ford Motor Company"].id, description: "SO-4471 ships to Ford", strength: 100 },
    { linkTypeId: lt.ships_to.id, fromObjectId: obj["SO-2024-4502 — GM Door Panel Supply"].id,        toObjectId: obj["General Motors — Truck Division"].id, description: "SO-4502 ships to GM", strength: 100 },
    // Risks affect objects
    { linkTypeId: lt.risks.id, fromObjectId: obj["Single-Source Steel Supply Disruption"].id,  toObjectId: obj["AHSS 780 Steel Coil"].id,    description: "Risk threatens steel supply",                   strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Single-Source Steel Supply Disruption"].id,  toObjectId: obj["ArcelorMittal North America"].id, description: "Risk originates from ArcelorMittal",       strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Single-Source Steel Supply Disruption"].id,  toObjectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id, description: "Risk threatens production order", strength: 90 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Welding Robot Servo Failure Cascade"].id,    toObjectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id, description: "Risk originates from Robot #1 failure", strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Welding Robot Servo Failure Cascade"].id,    toObjectId: obj["FANUC R-2000iB/165F Welding Robot #2"].id, description: "Robot #2 secondary cascade risk", strength: 80 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Welding Robot Servo Failure Cascade"].id,    toObjectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id, description: "Robot failure is blocking WO-1847", strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Monterrey Labor Action"].id,                 toObjectId: obj["Panel Stamping"].id,         description: "Labor action threatens stamping",                strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Monterrey Labor Action"].id,                 toObjectId: obj["Monterrey Stamping Facility"].id, description: "Labor action is at Monterrey facility",    strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["FANUC Part Lead Time Extension"].id,         toObjectId: obj["Servo Motor — FANUC αiS 22/3000"].id, description: "Lead time risk on critical servo",       strength: 100 },
    // Incidents caused by machine failures
    { linkTypeId: lt.caused_by.id, fromObjectId: obj["INC-2025-0012 — Robot #1 Servo Failure"].id, toObjectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id, description: "Incident caused by Robot #1 servo failure", strength: 100 },
    { linkTypeId: lt.risks.id,    fromObjectId: obj["Welding Robot Servo Failure Cascade"].id, toObjectId: obj["INC-2025-0012 — Robot #1 Servo Failure"].id, description: "Risk materialised as this incident", strength: 100 },
    { linkTypeId: lt.caused_by.id, fromObjectId: obj["INC-2024-0081 — Door Panel Dimensional Escape"].id, toObjectId: obj["Komatsu H1F400 Stamping Press"].id, description: "Die wear on press caused escape", strength: 90 },
    // Machine blocks production order
    { linkTypeId: lt.blocks.id, fromObjectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id, toObjectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id, description: "Robot #1 DOWN is blocking WO-1847", strength: 100 },
    // Decisions mitigate risks
    { linkTypeId: lt.decided_by.id, fromObjectId: obj["Single-Source Steel Supply Disruption"].id, toObjectId: obj["DEC-2024-047 — Dual-Source Steel Qualification"].id, description: "DEC-047 addresses steel single-source risk", strength: 100 },
    { linkTypeId: lt.decided_by.id, fromObjectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id, toObjectId: obj["DEC-2025-003 — Authorize Manual Weld Supplement"].id, description: "Decision authorizes manual weld contingency for WO-1847", strength: 100 },
    // Documents govern processes
    { linkTypeId: lt.documented_by.id, fromObjectId: obj["Spot Weld Assembly — Body Side"].id, toObjectId: obj["SOP-WLD-001 — Body Side Spot Weld Procedure"].id, description: "Process is governed by SOP-WLD-001", strength: 100 },
    { linkTypeId: lt.documented_by.id, fromObjectId: obj["AHSS 780 Steel Coil"].id, toObjectId: obj["SPEC-STL-780 — AHSS 780 Material Specification"].id, description: "Material governed by spec SPEC-STL-780", strength: 100 },
    { linkTypeId: lt.documented_by.id, fromObjectId: obj["Body Weld Line"].id, toObjectId: obj["CP-BIW-2024 — Control Plan Body-in-White"].id, description: "Work center governed by BIW control plan", strength: 100 },
    // Departments own work centers
    { linkTypeId: lt.owns.id, fromObjectId: obj["Body Engineering"].id, toObjectId: obj["Body Weld Line"].id, description: "Body Engineering owns Body Weld Line", strength: 100 },
    { linkTypeId: lt.owns.id, fromObjectId: obj["Quality Assurance"].id, toObjectId: obj["Final Inspection"].id, description: "QA owns Final Inspection", strength: 100 },
    // Departments located in facilities
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Body Engineering"].id, toObjectId: obj["Detroit Assembly Plant"].id, description: "Body Engineering dept is in Detroit", strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Quality Assurance"].id, toObjectId: obj["Detroit Assembly Plant"].id, description: "QA is in Detroit", strength: 100 },
    // Purchased component depends on supplier
    { linkTypeId: lt.supplies.id, fromObjectId: obj["FANUC America Corporation"].id, toObjectId: obj["Servo Motor — FANUC αiS 22/3000"].id, description: "FANUC supplies the servo motor", strength: 100 },
    // Robot #1 depends on servo motor
    { linkTypeId: lt.depends_on.id, fromObjectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id, toObjectId: obj["Servo Motor — FANUC αiS 22/3000"].id, description: "Robot #1 restoration depends on servo part", strength: 100 },
    // Metrics measure work centers
    { linkTypeId: lt.measured_by.id, fromObjectId: obj["Body Weld Line"].id, toObjectId: obj["Overall Equipment Effectiveness — Body Weld"].id, description: "OEE metric measures Body Weld Line", strength: 100 },
    { linkTypeId: lt.measured_by.id, fromObjectId: obj["SO-2024-4471 — Ford F-Series Body Panels Q1"].id, toObjectId: obj["On-Time Delivery — Ford F-Series"].id, description: "OTD metric measures Ford order", strength: 100 },
  ]);

  // ── 7. Update link counts ─────────────────────────────────────────────────
  const allLinks = await db.select().from(schema.linksTable);
  const lc = new Map<number, number>();
  for (const lnk of allLinks) {
    lc.set(lnk.fromObjectId, (lc.get(lnk.fromObjectId) ?? 0) + 1);
    lc.set(lnk.toObjectId,   (lc.get(lnk.toObjectId)   ?? 0) + 1);
  }
  for (const [id, count] of lc) {
    await db.update(schema.objectsTable).set({ linkCount: count }).where(eq(schema.objectsTable.id, id));
  }

  // ── 8. Workflow actions (demo queue) ────────────────────────────────────
  const actionTypes = await db.select().from(schema.actionTypesTable);
  const at: Record<string, typeof actionTypes[number]> = Object.fromEntries(actionTypes.map((a) => [a.slug, a]));

  await db.insert(schema.workflowActionsTable).values([
    {
      actionTypeId: at.mark_machine_down.id,
      targetObjectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id,
      status: "completed", requestedBy: "Mike Torres",
      payloadJson: { reason: "Servo overtemperature alarm", reported_at: "2025-01-06T06:42:00Z" },
      resultJson: { previous_status: "active", new_status: "down" },
      completedAt: new Date("2025-01-06T07:00:00Z"),
    },
    {
      actionTypeId: at.block_production_order.id,
      targetObjectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id,
      status: "completed", requestedBy: "Production Planning", reviewedBy: "Plant Manager",
      payloadJson: { reason: "Robot #1 down — insufficient welding capacity", blocked_at: "2025-01-06T08:00:00Z" },
      resultJson: { previous_status: "active", new_status: "blocked" },
      completedAt: new Date("2025-01-06T08:15:00Z"),
    },
    {
      actionTypeId: at.escalate_risk.id,
      targetObjectId: obj["Single-Source Steel Supply Disruption"].id,
      status: "completed", requestedBy: "Supply Chain Team",
      payloadJson: { escalation_note: "ArcelorMittal labor talks broke down Jan 4", notified: ["VP Supply Chain", "Plant Manager", "Sales"] },
      resultJson: { previous_priority: "high", new_priority: "critical" },
      completedAt: new Date("2025-01-05T09:00:00Z"),
    },
    {
      actionTypeId: at.restore_machine.id,
      targetObjectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id,
      status: "pending_review", requestedBy: "Mike Torres",
      payloadJson: { estimated_completion: "2025-01-20", servo_part_eta: "2025-01-14", contingency: "Manual welding authorized" },
      resultJson: {},
    },
    {
      actionTypeId: at.approve_decision.id,
      targetObjectId: obj["DEC-2025-003 — Authorize Manual Weld Supplement"].id,
      status: "approved", requestedBy: "Mike Torres", reviewedBy: "Plant Manager",
      payloadJson: { cost_per_week: 48000, duration_weeks: 3 },
      resultJson: { approved_at: "2025-01-06T10:00:00Z" },
      reviewedAt: new Date("2025-01-06T10:00:00Z"),
    },
  ]);

  // ── 9. Audit events ──────────────────────────────────────────────────────
  await writeAuditEvent({ eventType: "seed.completed", summary: "Demo seed data loaded: 21 object types, 18 link types, 50 objects, 55 links", actor: "system" });
  await writeAuditEvent({ eventType: "object.status_changed", summary: "FANUC Robot #1 status changed to DOWN — servo failure", actor: "Mike Torres", objectId: obj["FANUC R-2000iB/165F Welding Robot #1"].id, before: { status: "active" }, after: { status: "down" } });
  await writeAuditEvent({ eventType: "object.status_changed", summary: "WO-2025-1847 Body Side Assembly blocked — Robot #1 outage", actor: "Production Planning", objectId: obj["WO-2025-1847 — Body Side Assembly LH (F-Series)"].id, before: { status: "active" }, after: { status: "blocked" } });
  await writeAuditEvent({ eventType: "object.status_changed", summary: "Single-Source Steel Supply Disruption escalated to CRITICAL", actor: "Supply Chain Team", objectId: obj["Single-Source Steel Supply Disruption"].id, before: { priority: "high" }, after: { priority: "critical" } });
  await writeAuditEvent({ eventType: "link.created", summary: "Dependency link added: Robot #1 → Servo Motor (repair dependency)", actor: "Maintenance Team" });
  await writeAuditEvent({ eventType: "action.approved", summary: "DEC-2025-003 approved: Manual weld supplement authorized at $48K/week", actor: "Plant Manager" });

  // ── 10. Saved views ──────────────────────────────────────────────────────
  await db.insert(schema.savedViewsTable).values([
    { name: "Critical Risks", viewType: "entity_registry", configJson: { type: "risk", status: "critical" } },
    { name: "Blocked Orders", viewType: "entity_registry", configJson: { type: "production_order", status: "blocked" } },
    { name: "Down Machines",  viewType: "entity_registry", configJson: { type: "machine", status: "down" } },
    { name: "Body Weld Dependency Graph", viewType: "graph", configJson: { rootName: "Body Weld Line" } },
  ]);

  const finalCounts = await Promise.all([
    db.select({ count: sql<number>`cast(count(*) as int)` }).from(schema.objectsTable),
    db.select({ count: sql<number>`cast(count(*) as int)` }).from(schema.linksTable),
  ]);

  return {
    objects: finalCounts[0][0]?.count ?? 0,
    links: finalCounts[1][0]?.count ?? 0,
    objectTypes: objectTypeRows.length,
    linkTypes: linkTypeRows.length,
  };
}

