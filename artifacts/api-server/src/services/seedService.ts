/**
 * seedService — Apex Metal Works demo scenario.
 *
 * Story: An industrial sheet-metal fabricator makes ducting and dust-collection
 * components. Today, Laser Cutter 1 went down unexpectedly, blocking the
 * critical production order PO-2001 that fulfills an urgent customer order
 * (SO-1001). A decision to route through the backup cutting process is pending
 * human approval. Meanwhile a supplier dependency gap and a quality warning on
 * the weld cell add further pressure.
 *
 * Ten demo highlights:
 *  1. Operational state — dashboard shows 1 machine DOWN, 1 order BLOCKED
 *  2. Ontology graph  — Laser → Cutting WC → PO-2001 → SO-1001 → Customer
 *  3. Entity detail   — Laser Cutter 1 (down, links, risks, audit trail)
 *  4. Risk finding    — "Laser downtime threatens urgent customer order"
 *  5. Impact path     — machine → work center → order → sales order → customer
 *  6. Proposed action — route PO-2001 via backup press (pending_review)
 *  7. Approved action — block PO-2001 (completed with audit)
 *  8. Audit trail     — machine marked down, order blocked, risk escalated
 *  9. Executive briefing — auto-generated narrative
 * 10. Intelligence lab — dry-run prompt preview for Laser Cutter 1
 */
import { sql, eq } from "drizzle-orm";
import { db, schema } from "./db";
import { writeAuditEvent } from "./auditService";

export async function seedDatabase() {
  // ── 1. Wipe all data ──────────────────────────────────────────────────────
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

  // ── 2. Object Types ───────────────────────────────────────────────────────
  const objectTypeRows = await db.insert(schema.objectTypesTable).values([
    { name: "Facility",            slug: "facility",           category: "Infrastructure", icon: "building-2",     color: "#3B82F6", description: "Physical plant or warehouse",                                       propertySchema: { address: { type: "string" }, capacity: { type: "number", label: "Capacity (units/day)" }, certifications: { type: "string" } } },
    { name: "Department",          slug: "department",         category: "Infrastructure", icon: "users",          color: "#6366F1", description: "Functional team within a facility",                                  propertySchema: { headcount: { type: "number" }, budget: { type: "number" } } },
    { name: "Work Center",         slug: "work_center",        category: "Operations",     icon: "layout-grid",    color: "#8B5CF6", description: "Operational cell: machining, welding, assembly, etc.",              propertySchema: { shiftPattern: { type: "string" }, utilization: { type: "number" } } },
    { name: "Machine",             slug: "machine",            category: "Operations",     icon: "cpu",            color: "#EC4899", description: "Physical production asset or equipment",                            propertySchema: { model: { type: "string" }, serialNumber: { type: "string" }, lastPM: { type: "string" } } },
    { name: "Tooling",             slug: "tooling",            category: "Operations",     icon: "wrench",         color: "#F97316", description: "Die, fixture, mold, or cutting tool",                              propertySchema: { toolLife: { type: "number" }, material: { type: "string" } } },
    { name: "Process",             slug: "process",            category: "Operations",     icon: "git-branch",     color: "#14B8A6", description: "Manufacturing step or operation",                                   propertySchema: { cycleTime: { type: "number", label: "Cycle Time (s)" }, yield: { type: "number" } } },
    { name: "Material",            slug: "material",           category: "Supply Chain",   icon: "box",            color: "#F59E0B", description: "Raw material or input commodity",                                   propertySchema: { grade: { type: "string" }, unit: { type: "string" }, leadTime: { type: "number" } } },
    { name: "Purchased Component", slug: "purchased_component",category: "Supply Chain",   icon: "package",        color: "#84CC16", description: "Buy part sourced externally",                                       propertySchema: { partNumber: { type: "string" }, minOrder: { type: "number" } } },
    { name: "Manufactured Part",   slug: "manufactured_part",  category: "Supply Chain",   icon: "layers",         color: "#06B6D4", description: "Part produced internally",                                          propertySchema: { partNumber: { type: "string" }, revision: { type: "string" } } },
    { name: "Supplier",            slug: "supplier",           category: "Supply Chain",   icon: "truck",          color: "#A78BFA", description: "External vendor or contract manufacturer",                          propertySchema: { country: { type: "string" }, tier: { type: "number" }, qualityRating: { type: "number" }, onTimeDelivery: { type: "number" } } },
    { name: "Customer",            slug: "customer",           category: "Commercial",     icon: "user-check",     color: "#34D399", description: "End buyer or OEM",                                                  propertySchema: { industry: { type: "string" }, annualVolume: { type: "number" } } },
    { name: "Sales Order",         slug: "sales_order",        category: "Commercial",     icon: "shopping-cart",  color: "#FCD34D", description: "Customer purchase order",                                           propertySchema: { orderValue: { type: "number" }, dueDate: { type: "string" } } },
    { name: "Production Order",    slug: "production_order",   category: "Commercial",     icon: "clipboard-list", color: "#F87171", description: "Internal work order to manufacture goods",                          propertySchema: { quantity: { type: "number" }, plannedStart: { type: "string" }, plannedEnd: { type: "string" } } },
    { name: "Shipment",            slug: "shipment",           category: "Commercial",     icon: "send",           color: "#60A5FA", description: "Outbound delivery to customer",                                     propertySchema: { carrier: { type: "string" }, trackingNumber: { type: "string" } } },
    { name: "Employee Role",       slug: "employee_role",      category: "People",         icon: "user",           color: "#A8A29E", description: "Job function or position",                                          propertySchema: { department: { type: "string" }, headcount: { type: "number" } } },
    { name: "Risk",                slug: "risk",               category: "Governance",     icon: "alert-triangle", color: "#EF4444", description: "Operational, supply, or quality risk",                             propertySchema: { probability: { type: "number" }, impact: { type: "number" }, mitigationPlan: { type: "string" } } },
    { name: "Incident",            slug: "incident",           category: "Governance",     icon: "zap",            color: "#F97316", description: "Quality escape, safety event, or disruption",                      propertySchema: { severity: { type: "string" }, reportedBy: { type: "string" }, rootCause: { type: "string" } } },
    { name: "Document",            slug: "document",           category: "Governance",     icon: "file-text",      color: "#94A3B8", description: "Specification, drawing, SOP, or procedure",                        propertySchema: { docNumber: { type: "string" }, revision: { type: "string" }, owner: { type: "string" } } },
    { name: "Decision",            slug: "decision",           category: "Governance",     icon: "check-square",   color: "#4ADE80", description: "Recorded operational decision with rationale",                      propertySchema: { decidedBy: { type: "string" }, decidedOn: { type: "string" }, alternatives: { type: "string" } } },
    { name: "Metric",              slug: "metric",             category: "Intelligence",   icon: "bar-chart-2",    color: "#818CF8", description: "KPI or operational performance indicator",                          propertySchema: { unit: { type: "string" }, target: { type: "number" }, frequency: { type: "string" } } },
    { name: "Rule",                slug: "rule",               category: "Intelligence",   icon: "shield",         color: "#FB923C", description: "Constraint, policy, or business rule",                             propertySchema: { enforcement: { type: "string" }, trigger: { type: "string" } } },
  ]).returning();

  const ot = Object.fromEntries(objectTypeRows.map((r) => [r.slug, r]));

  // ── 3. Link Types ─────────────────────────────────────────────────────────
  const linkTypeRows = await db.insert(schema.linkTypesTable).values([
    { name: "Located In",     slug: "located_in",     description: "Object is physically located inside another",         isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Owns",           slug: "owns",           description: "Entity owns or is responsible for another",           isDirectional: true,  cardinality: "one_to_many"  },
    { name: "Assigned To",    slug: "assigned_to",    description: "Object is assigned to a person or role",             isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Depends On",     slug: "depends_on",     description: "Object requires another to function",               isDirectional: true,  cardinality: "many_to_many" },
    { name: "Supplies",       slug: "supplies",       description: "Supplier provides material or component",            isDirectional: true,  cardinality: "many_to_many" },
    { name: "Consumes",       slug: "consumes",       description: "Process or order uses a material",                  isDirectional: true,  cardinality: "many_to_many" },
    { name: "Produces",       slug: "produces",       description: "Process or machine outputs a part",                 isDirectional: true,  cardinality: "many_to_many" },
    { name: "Routes Through", slug: "routes_through", description: "Order or process passes through a work center",     isDirectional: true,  cardinality: "many_to_many" },
    { name: "Blocks",         slug: "blocks",         description: "Object is blocking progress of another",            isDirectional: true,  cardinality: "many_to_many" },
    { name: "Risks",          slug: "risks",          description: "Risk object threatens or affects another object",    isDirectional: true,  cardinality: "many_to_many" },
    { name: "Fulfills",       slug: "fulfills",       description: "Production order fulfills a sales order",           isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Ships To",       slug: "ships_to",       description: "Shipment or order goes to a customer",              isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Caused By",      slug: "caused_by",      description: "Incident or risk was caused by another object",     isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Documented By",  slug: "documented_by",  description: "Object is governed by a document",                 isDirectional: true,  cardinality: "many_to_many" },
    { name: "Decided By",     slug: "decided_by",     description: "Action or change was authorized by a decision",     isDirectional: true,  cardinality: "many_to_one"  },
    { name: "Measured By",    slug: "measured_by",    description: "Object performance is tracked by a metric",        isDirectional: true,  cardinality: "many_to_many" },
    { name: "Replaces",       slug: "replaces",       description: "Object supersedes or replaces another",            isDirectional: true,  cardinality: "one_to_one"   },
    { name: "Related To",     slug: "related_to",     description: "General association (non-directional)",            isDirectional: false, cardinality: "many_to_many" },
  ]).returning();

  const lt = Object.fromEntries(linkTypeRows.map((r) => [r.slug, r]));

  // ── 4. Action Types ───────────────────────────────────────────────────────
  await db.insert(schema.actionTypesTable).values([
    { name: "Mark Machine Down",        slug: "mark_machine_down",        description: "Set a machine status to DOWN",                     requiresReview: false },
    { name: "Restore Machine",          slug: "restore_machine",          description: "Return a machine to ACTIVE status",                requiresReview: true  },
    { name: "Block Production Order",   slug: "block_production_order",   description: "Halt a production order",                         requiresReview: true  },
    { name: "Release Production Order", slug: "release_production_order", description: "Release a blocked production order",              requiresReview: true  },
    { name: "Escalate Risk",            slug: "escalate_risk",            description: "Raise risk priority and notify stakeholders",      requiresReview: false },
    { name: "Resolve Risk",             slug: "resolve_risk",             description: "Mark a risk as mitigated and closed",             requiresReview: true  },
    { name: "Add Supplier Dependency",  slug: "add_supplier_dependency",  description: "Link a material or part to a supplier",           requiresReview: false },
    { name: "Assign Owner",             slug: "assign_owner",             description: "Set the responsible owner for an object",         requiresReview: false },
    { name: "Approve Decision",         slug: "approve_decision",         description: "Sign off on a recorded decision",                 requiresReview: true  },
    { name: "Archive Object",           slug: "archive_object",           description: "Move an object to archived lifecycle state",       requiresReview: true  },
  ]);

  // ── 5. Objects ────────────────────────────────────────────────────────────
  const objRows = await db.insert(schema.objectsTable).values([

    // ── Facility ────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.facility.id,
      name: "Main Manufacturing Plant",
      description: "Primary fabrication and assembly facility for industrial ducting and dust-collection components.",
      status: "active", lifecycleState: "active", owner: "General Manager", location: "Columbus, OH",
      externalId: "FAC-001", riskScore: 42,
      propertiesJson: { address: "4400 Industrial Pkwy, Columbus OH 43228", capacity: 600, certifications: "ISO 9001:2015, OSHA 1910" },
      tagsJson: ["primary", "fabrication", "assembly"],
    },

    // ── Departments ─────────────────────────────────────────────────────────
    {
      objectTypeId: ot.department.id,
      name: "Fabrication",
      description: "Laser cutting, press brake forming, and punching operations.",
      status: "critical", lifecycleState: "active", owner: "Dave Kowalski",
      propertiesJson: { headcount: 28, budget: 4200000 },
      tagsJson: ["cutting", "forming", "fabrication"],
    },
    {
      objectTypeId: ot.department.id,
      name: "Assembly",
      description: "Welding, fitting, and assembly of finished duct components.",
      status: "warning", lifecycleState: "active", owner: "Sandra Reyes",
      propertiesJson: { headcount: 22, budget: 3100000 },
      tagsJson: ["welding", "assembly"],
    },
    {
      objectTypeId: ot.department.id,
      name: "Shipping",
      description: "Packaging, labeling, and outbound logistics.",
      status: "active", lifecycleState: "active", owner: "Tom Nguyen",
      propertiesJson: { headcount: 8, budget: 950000 },
      tagsJson: ["shipping", "logistics"],
    },

    // ── Work Centers ────────────────────────────────────────────────────────
    {
      objectTypeId: ot.work_center.id,
      name: "Cutting Work Center",
      description: "Laser and plasma cutting cell. BOTTLENECK — Laser Cutter 1 is DOWN, reducing cutting capacity by 60%.",
      status: "critical", lifecycleState: "active", owner: "Dave Kowalski", location: "Fabrication Bay A",
      riskScore: 85, externalId: "WC-CUT",
      propertiesJson: { shiftPattern: "2-shift", utilization: 97 },
      tagsJson: ["cutting", "laser", "bottleneck", "critical"],
    },
    {
      objectTypeId: ot.work_center.id,
      name: "Forming Work Center",
      description: "Press brake and roll-forming operations for flanges and transitions.",
      status: "active", lifecycleState: "active", owner: "Dave Kowalski", location: "Fabrication Bay B",
      riskScore: 18, externalId: "WC-FRM",
      propertiesJson: { shiftPattern: "2-shift", utilization: 71 },
      tagsJson: ["forming", "press-brake"],
    },
    {
      objectTypeId: ot.work_center.id,
      name: "Welding Work Center",
      description: "MIG/TIG welding of duct assemblies. Weld Cell 3 flagged for quality deviation.",
      status: "warning", lifecycleState: "active", owner: "Sandra Reyes", location: "Assembly Bay C",
      riskScore: 52, externalId: "WC-WLD",
      propertiesJson: { shiftPattern: "2-shift", utilization: 83 },
      tagsJson: ["welding", "quality-warning"],
    },
    {
      objectTypeId: ot.work_center.id,
      name: "Assembly Work Center",
      description: "Final fitting, clamp installation, and sub-assembly.",
      status: "active", lifecycleState: "active", owner: "Sandra Reyes", location: "Assembly Bay D",
      riskScore: 22, externalId: "WC-ASM",
      propertiesJson: { shiftPattern: "2-shift", utilization: 68 },
      tagsJson: ["assembly", "clamps"],
    },
    {
      objectTypeId: ot.work_center.id,
      name: "Packaging Work Center",
      description: "Protective packaging, labeling, and palletizing for outbound shipment.",
      status: "active", lifecycleState: "active", owner: "Tom Nguyen", location: "Shipping Bay E",
      riskScore: 8, externalId: "WC-PKG",
      propertiesJson: { shiftPattern: "1-shift", utilization: 55 },
      tagsJson: ["packaging", "shipping"],
    },

    // ── Machines ─────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.machine.id,
      name: "Laser Cutter 1",
      description: "Trumpf TruLaser 5030 fiber laser — PRIMARY cutting machine. DOWN since 06:15 today due to drive fault on X-axis servo. Parts on order, ETA 8 days.",
      status: "down", lifecycleState: "active", owner: "Dave Kowalski", location: "Cutting Work Center",
      riskScore: 91, externalId: "MCH-LC1",
      propertiesJson: { model: "Trumpf TruLaser 5030", serialNumber: "TL5030-2021-0047", lastPM: "2025-09-15" },
      tagsJson: ["laser", "cutting", "down", "critical"],
    },
    {
      objectTypeId: ot.machine.id,
      name: "Press Brake 2",
      description: "Amada HFE 130 press brake. ACTIVE — running at 85% utilization. Could be re-tooled for basic cutting operations as backup routing.",
      status: "active", lifecycleState: "active", owner: "Dave Kowalski", location: "Forming Work Center",
      riskScore: 14, externalId: "MCH-PB2",
      propertiesJson: { model: "Amada HFE 130", serialNumber: "AHF130-2019-0312", lastPM: "2025-10-22" },
      tagsJson: ["press-brake", "forming"],
    },
    {
      objectTypeId: ot.machine.id,
      name: "Weld Cell 3",
      description: "Lincoln Electric AutoDrive MIG welding cell — WARNING. Porosity defects detected on last batch of Reducer Assemblies. QA hold in progress.",
      status: "warning", lifecycleState: "active", owner: "Sandra Reyes", location: "Welding Work Center",
      riskScore: 60, externalId: "MCH-WC3",
      propertiesJson: { model: "Lincoln Electric AutoDrive MIG", serialNumber: "LE-AD-2020-0088", lastPM: "2025-08-30" },
      tagsJson: ["welding", "quality-warning", "porosity"],
    },
    {
      objectTypeId: ot.machine.id,
      name: "Assembly Station 1",
      description: "Pneumatic clamp press and fitting station. Fully operational.",
      status: "active", lifecycleState: "active", owner: "Sandra Reyes", location: "Assembly Work Center",
      riskScore: 9, externalId: "MCH-AS1",
      propertiesJson: { model: "Custom Pneumatic Clamp Press", serialNumber: "AMW-CP-2018-004", lastPM: "2025-11-01" },
      tagsJson: ["assembly", "clamps"],
    },

    // ── Materials ────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.material.id,
      name: "Galvanized Sheet Metal",
      description: "G90 galvanized steel coil — primary material for standard duct bodies and branches.",
      status: "active", lifecycleState: "active", owner: "Procurement",
      riskScore: 30, externalId: "MAT-GS",
      propertiesJson: { grade: "G90 G-60", unit: "lbs", leadTime: 5 },
      tagsJson: ["steel", "galvanized", "primary"],
    },
    {
      objectTypeId: ot.material.id,
      name: "Stainless Steel Sheet",
      description: "304 stainless 16-gauge sheet — used for food-grade and high-temp applications.",
      status: "active", lifecycleState: "active", owner: "Procurement",
      riskScore: 12, externalId: "MAT-SS",
      propertiesJson: { grade: "304 2B", unit: "lbs", leadTime: 7 },
      tagsJson: ["stainless", "food-grade"],
    },
    {
      objectTypeId: ot.material.id,
      name: "Gasket Material",
      description: "EPDM rubber gasket roll for duct joint sealing.",
      status: "active", lifecycleState: "active", owner: "Procurement",
      riskScore: 8, externalId: "MAT-GSK",
      propertiesJson: { grade: "EPDM 60A", unit: "linear ft", leadTime: 3 },
      tagsJson: ["gasket", "sealing"],
    },

    // ── Purchased Components ──────────────────────────────────────────────────
    {
      objectTypeId: ot.purchased_component.id,
      name: "Quick Clamp Component",
      description: "Proprietary band clamp for tool-free duct coupling. SINGLE SOURCE — only Clamp Component Supplier is qualified. Lead time 14 days.",
      status: "warning", lifecycleState: "active", owner: "Procurement",
      riskScore: 68, externalId: "PC-QCC",
      propertiesJson: { partNumber: "QCC-4in-SS", minOrder: 50 },
      tagsJson: ["clamp", "single-source", "at-risk"],
    },

    // ── Manufactured Parts ────────────────────────────────────────────────────
    {
      objectTypeId: ot.manufactured_part.id,
      name: "Duct Branch Assembly",
      description: "Galvanized 4-way duct branch — BLOCKED, cannot produce while Laser Cutter 1 is down.",
      status: "blocked", lifecycleState: "active", owner: "Fabrication",
      riskScore: 88, externalId: "MP-DBA",
      propertiesJson: { partNumber: "DBA-4W-10R", revision: "C" },
      tagsJson: ["duct", "branch", "blocked", "critical"],
    },
    {
      objectTypeId: ot.manufactured_part.id,
      name: "Reducer Assembly",
      description: "Concentric reducer 10-to-8 inch — QA hold on last batch due to weld porosity.",
      status: "warning", lifecycleState: "active", owner: "Assembly",
      riskScore: 55, externalId: "MP-RA",
      propertiesJson: { partNumber: "RA-10x8-GS", revision: "B" },
      tagsJson: ["reducer", "quality-hold"],
    },
    {
      objectTypeId: ot.manufactured_part.id,
      name: "Clamp Kit",
      description: "Packaged clamp kit including Quick Clamp Components and gaskets — ships with duct orders.",
      status: "active", lifecycleState: "active", owner: "Assembly",
      riskScore: 40, externalId: "MP-CK",
      propertiesJson: { partNumber: "CK-4in-10pk", revision: "A" },
      tagsJson: ["clamp-kit", "packaging"],
    },
    {
      objectTypeId: ot.manufactured_part.id,
      name: "Welded Transition",
      description: "Square-to-round transition fitting — custom welded. NOTE: No material link recorded. Risk analysis may be incomplete for this part.",
      status: "active", lifecycleState: "active", owner: "Assembly",
      riskScore: 25, externalId: "MP-WT",
      propertiesJson: { partNumber: "WT-SQ12-RD10", revision: "A" },
      tagsJson: ["transition", "custom", "no-material-link"],
    },

    // ── Suppliers ─────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.supplier.id,
      name: "Primary Steel Supplier",
      description: "Main source for galvanized and stainless sheet metal. Qualified Tier 1, consistent on-time delivery.",
      status: "active", lifecycleState: "active", owner: "Procurement",
      riskScore: 18, externalId: "SUP-PSS",
      propertiesJson: { country: "USA", tier: 1, qualityRating: 94, onTimeDelivery: 96 },
      tagsJson: ["steel", "tier1", "qualified"],
    },
    {
      objectTypeId: ot.supplier.id,
      name: "Backup Steel Supplier",
      description: "Alternate sheet metal source — not yet fully qualified for Galvanized Sheet. Qualification in progress. No supply links currently active.",
      status: "active", lifecycleState: "active", owner: "Procurement",
      riskScore: 35, externalId: "SUP-BSS",
      propertiesJson: { country: "USA", tier: 2, qualityRating: 87, onTimeDelivery: 89 },
      tagsJson: ["steel", "tier2", "qualification-pending"],
    },
    {
      objectTypeId: ot.supplier.id,
      name: "Clamp Component Supplier",
      description: "SOLE SOURCE for Quick Clamp Component. No approved alternate. 14-day lead time creates supply vulnerability.",
      status: "warning", lifecycleState: "active", owner: "Procurement",
      riskScore: 72, externalId: "SUP-CCS",
      propertiesJson: { country: "USA", tier: 2, qualityRating: 91, onTimeDelivery: 88 },
      tagsJson: ["clamp", "single-source", "at-risk"],
    },

    // ── Customers ─────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.customer.id,
      name: "Industrial Dust Systems Co.",
      description: "Primary customer — bulk duct and branch assemblies for industrial dust collection systems. SO-1001 is URGENT, due in 6 days.",
      status: "active", lifecycleState: "active",
      riskScore: 10, externalId: "CUST-IDS",
      propertiesJson: { industry: "Industrial Equipment", annualVolume: 48000 },
      tagsJson: ["primary", "urgent", "duct"],
    },
    {
      objectTypeId: ot.customer.id,
      name: "Regional Distributor",
      description: "Mid-size distributor of HVAC and ventilation components — steady, predictable volume.",
      status: "active", lifecycleState: "active",
      riskScore: 5, externalId: "CUST-RD",
      propertiesJson: { industry: "HVAC Distribution", annualVolume: 22000 },
      tagsJson: ["distributor", "hvac"],
    },
    {
      objectTypeId: ot.customer.id,
      name: "Urgent Replacement Customer",
      description: "Spot buy — expedited order for replacement duct components after facility fire. PO-2003 serves this customer.",
      status: "active", lifecycleState: "active",
      riskScore: 8, externalId: "CUST-URC",
      propertiesJson: { industry: "Food Processing", annualVolume: 3000 },
      tagsJson: ["expedited", "replacement"],
    },

    // ── Sales Orders ──────────────────────────────────────────────────────────
    {
      objectTypeId: ot.sales_order.id,
      name: "SO-1001 — Industrial Dust Systems Co.",
      description: "URGENT: 120 Duct Branch Assemblies and 60 Reducer Assemblies. Due in 6 days. At risk — PO-2001 blocked by Laser Cutter 1 downtime.",
      status: "blocked", lifecycleState: "active", owner: "Sales",
      riskScore: 90, externalId: "SO-1001",
      propertiesJson: { orderValue: 87600, dueDate: "2026-01-08" },
      tagsJson: ["urgent", "at-risk", "blocked", "duct"],
    },
    {
      objectTypeId: ot.sales_order.id,
      name: "SO-1002 — Regional Distributor",
      description: "Standard order: 200 Clamp Kits and 80 Reducer Assemblies. On schedule, due in 18 days.",
      status: "active", lifecycleState: "active", owner: "Sales",
      riskScore: 22, externalId: "SO-1002",
      propertiesJson: { orderValue: 41200, dueDate: "2026-01-20" },
      tagsJson: ["standard", "clamps", "reducers"],
    },

    // ── Production Orders ─────────────────────────────────────────────────────
    {
      objectTypeId: ot.production_order.id,
      name: "PO-2001 — Duct Branch Assembly",
      description: "BLOCKED: 120 units of Duct Branch Assembly for SO-1001. Cannot start — requires Laser Cutter 1 which is DOWN. Backup routing decision pending.",
      status: "blocked", lifecycleState: "active", owner: "Production Planning",
      riskScore: 92, externalId: "PO-2001",
      propertiesJson: { quantity: 120, plannedStart: "2026-01-02", plannedEnd: "2026-01-06" },
      tagsJson: ["blocked", "urgent", "duct-branch", "critical"],
    },
    {
      objectTypeId: ot.production_order.id,
      name: "PO-2002 — Reducer Assembly",
      description: "60 units of Reducer Assembly for SO-1001. Forming complete. QA hold on weld batch — pending inspection clearance.",
      status: "warning", lifecycleState: "active", owner: "Production Planning",
      riskScore: 55, externalId: "PO-2002",
      propertiesJson: { quantity: 60, plannedStart: "2026-01-02", plannedEnd: "2026-01-05" },
      tagsJson: ["warning", "qa-hold", "reducer"],
    },
    {
      objectTypeId: ot.production_order.id,
      name: "PO-2003 — Clamp Kit (Expedited)",
      description: "200 Clamp Kits for Urgent Replacement Customer. Assembly running. Clamp component stock at 80 units — may need reorder mid-run.",
      status: "active", lifecycleState: "active", owner: "Production Planning",
      riskScore: 38, externalId: "PO-2003",
      propertiesJson: { quantity: 200, plannedStart: "2026-01-02", plannedEnd: "2026-01-07" },
      tagsJson: ["expedited", "clamp-kit"],
    },

    // ── Risks ─────────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.risk.id,
      name: "Laser Downtime Threatens Urgent Customer Order",
      description: "Laser Cutter 1 failure has blocked PO-2001 and SO-1001 (due in 6 days). Without backup routing or accelerated repair, customer delivery will be missed.",
      status: "critical", lifecycleState: "active", owner: "Dave Kowalski",
      riskScore: 92, priority: "critical", externalId: "RSK-001",
      propertiesJson: { probability: 85, impact: 95, mitigationPlan: "Approve backup routing through Press Brake 2 per DEC-001. Parts on order for repair." },
      tagsJson: ["laser", "downtime", "customer-impact", "critical"],
    },
    {
      objectTypeId: ot.risk.id,
      name: "Single Supplier for Clamp Components",
      description: "Clamp Component Supplier is the only qualified source for Quick Clamp Component. Any supply disruption or quality rejection would halt Clamp Kit production with no backup.",
      status: "warning", lifecycleState: "active", owner: "Procurement",
      riskScore: 72, priority: "high", externalId: "RSK-002",
      propertiesJson: { probability: 30, impact: 80, mitigationPlan: "Identify and qualify alternate clamp supplier. Target Q2. Add 30-day safety stock." },
      tagsJson: ["supply-chain", "single-source", "clamp"],
    },
    {
      objectTypeId: ot.risk.id,
      name: "Missing Material Link — Welded Transition",
      description: "The Welded Transition part has no material consumption or supplier links recorded in the ontology. Risk analysis for this part may be severely incomplete.",
      status: "warning", lifecycleState: "active", owner: "Engineering",
      riskScore: 48, priority: "medium", externalId: "RSK-003",
      propertiesJson: { probability: 100, impact: 40, mitigationPlan: "Engineering to review and add material links for Welded Transition within 5 business days." },
      tagsJson: ["data-quality", "missing-link", "welded-transition"],
    },
    {
      objectTypeId: ot.risk.id,
      name: "Weld Cell 3 Quality Warning",
      description: "Porosity defects detected on Reducer Assembly welds from Weld Cell 3. Root cause under investigation. QA hold issued on last batch.",
      status: "warning", lifecycleState: "active", owner: "Sandra Reyes",
      riskScore: 58, priority: "high", externalId: "RSK-004",
      propertiesJson: { probability: 60, impact: 65, mitigationPlan: "Wire feed tension inspection scheduled for today. All affected units quarantined for re-inspection." },
      tagsJson: ["quality", "welding", "porosity", "qa-hold"],
    },

    // ── Incidents ─────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.incident.id,
      name: "INC-001 — Laser Cutter 1 Unexpected Downtime",
      description: "Trumpf TruLaser 5030 (Laser Cutter 1) faulted at 06:15 with X-axis servo drive alarm code 3040. Machine taken offline by operator Dave K. Production supervisor notified at 06:30. Parts ordered; ETA 8 days.",
      status: "active", lifecycleState: "active", owner: "Dave Kowalski",
      riskScore: 85, externalId: "INC-001",
      propertiesJson: { severity: "Critical", reportedBy: "Dave Kowalski", rootCause: "X-axis servo drive overheat — suspected coolant flow restriction" },
      tagsJson: ["machine-failure", "laser", "open", "critical"],
    },

    // ── Decisions ─────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.decision.id,
      name: "DEC-001 — Approve Backup Cutting Route via Press Brake 2",
      description: "PROPOSED: Re-route PO-2001 Duct Branch Assembly cutting operations to Press Brake 2 with manual material handling. Estimated 40% slower cycle time but allows partial delivery of SO-1001. Requires tooling changeover (4 hours) and operator re-briefing.",
      status: "pending", lifecycleState: "proposed", owner: "Dave Kowalski",
      riskScore: 20, externalId: "DEC-001",
      propertiesJson: { decidedBy: "", decidedOn: "", alternatives: "1) Wait for Laser Cutter 1 repair (8 days — misses SO-1001). 2) Outsource cutting to local job shop (cost: $3,200, lead time 3 days)." },
      tagsJson: ["routing", "backup", "pending-approval"],
    },

    // ── Documents ─────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.document.id,
      name: "SOP-CUT-001 — Laser Cutter Operating Procedure",
      description: "Standard operating procedure for TruLaser 5030 setup, operation, and fault response.",
      status: "active", lifecycleState: "approved", owner: "Dave Kowalski",
      propertiesJson: { docNumber: "SOP-CUT-001", revision: "D", owner: "Dave Kowalski" },
      tagsJson: ["sop", "laser", "cutting"],
    },
    {
      objectTypeId: ot.document.id,
      name: "SPEC-MAT-001 — Galvanized Sheet Metal Specification",
      description: "Incoming inspection and acceptance criteria for G90 galvanized steel coil.",
      status: "active", lifecycleState: "approved", owner: "Engineering",
      propertiesJson: { docNumber: "SPEC-MAT-001", revision: "B", owner: "Engineering" },
      tagsJson: ["spec", "material", "steel"],
    },

    // ── Metrics ───────────────────────────────────────────────────────────────
    {
      objectTypeId: ot.metric.id,
      name: "OEE — Cutting Work Center",
      description: "Overall Equipment Effectiveness for Cutting Work Center — currently 41% due to Laser Cutter 1 downtime (target: 85%).",
      status: "critical", lifecycleState: "active", owner: "Dave Kowalski",
      riskScore: 72,
      propertiesJson: { unit: "%", target: 85, frequency: "daily" },
      tagsJson: ["oee", "cutting"],
    },
    {
      objectTypeId: ot.metric.id,
      name: "On-Time Delivery — SO-1001",
      description: "Delivery performance for SO-1001 (Industrial Dust Systems Co.). Currently RED — 6 days to due date, PO-2001 blocked.",
      status: "critical", lifecycleState: "active", owner: "Sales",
      riskScore: 88,
      propertiesJson: { unit: "%", target: 98, frequency: "per-order" },
      tagsJson: ["otd", "customer", "critical"],
    },

  ]).returning();

  // Build name → row lookup
  const obj: Record<string, typeof objRows[number]> = {};
  for (const r of objRows) obj[r.name] = r;

  // ── 6. Links ──────────────────────────────────────────────────────────────

  await db.insert(schema.linksTable).values([
    // ── Infrastructure ───────────────────────────────────────────────────────
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Fabrication"].id,          toObjectId: obj["Main Manufacturing Plant"].id, description: "Fabrication dept is in Main Plant",        strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Assembly"].id,             toObjectId: obj["Main Manufacturing Plant"].id, description: "Assembly dept is in Main Plant",           strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Shipping"].id,             toObjectId: obj["Main Manufacturing Plant"].id, description: "Shipping dept is in Main Plant",           strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Cutting Work Center"].id,  toObjectId: obj["Main Manufacturing Plant"].id, description: "Cutting WC in Main Plant",                strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Forming Work Center"].id,  toObjectId: obj["Main Manufacturing Plant"].id, description: "Forming WC in Main Plant",                strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Welding Work Center"].id,  toObjectId: obj["Main Manufacturing Plant"].id, description: "Welding WC in Main Plant",                strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Assembly Work Center"].id, toObjectId: obj["Main Manufacturing Plant"].id, description: "Assembly WC in Main Plant",               strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Packaging Work Center"].id,toObjectId: obj["Main Manufacturing Plant"].id, description: "Packaging WC in Main Plant",              strength: 100 },

    // ── Department ownership ──────────────────────────────────────────────────
    { linkTypeId: lt.owns.id, fromObjectId: obj["Fabrication"].id, toObjectId: obj["Cutting Work Center"].id,  description: "Fabrication owns Cutting WC",  strength: 100 },
    { linkTypeId: lt.owns.id, fromObjectId: obj["Fabrication"].id, toObjectId: obj["Forming Work Center"].id,  description: "Fabrication owns Forming WC",  strength: 100 },
    { linkTypeId: lt.owns.id, fromObjectId: obj["Assembly"].id,    toObjectId: obj["Welding Work Center"].id,  description: "Assembly owns Welding WC",     strength: 100 },
    { linkTypeId: lt.owns.id, fromObjectId: obj["Assembly"].id,    toObjectId: obj["Assembly Work Center"].id, description: "Assembly owns Assembly WC",    strength: 100 },
    { linkTypeId: lt.owns.id, fromObjectId: obj["Shipping"].id,    toObjectId: obj["Packaging Work Center"].id,description: "Shipping owns Packaging WC",   strength: 100 },

    // ── Machines in work centers ───────────────────────────────────────────────
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Laser Cutter 1"].id,     toObjectId: obj["Cutting Work Center"].id,  description: "Laser Cutter 1 in Cutting WC",   strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Press Brake 2"].id,      toObjectId: obj["Forming Work Center"].id,  description: "Press Brake 2 in Forming WC",    strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Weld Cell 3"].id,        toObjectId: obj["Welding Work Center"].id,  description: "Weld Cell 3 in Welding WC",      strength: 100 },
    { linkTypeId: lt.located_in.id, fromObjectId: obj["Assembly Station 1"].id, toObjectId: obj["Assembly Work Center"].id, description: "Assembly Station 1 in Assembly WC",strength: 100 },

    // ── Production orders route through work centers ───────────────────────────
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["PO-2001 — Duct Branch Assembly"].id,       toObjectId: obj["Cutting Work Center"].id,  description: "PO-2001 requires Cutting WC (blocked)",  strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["PO-2001 — Duct Branch Assembly"].id,       toObjectId: obj["Welding Work Center"].id,  description: "PO-2001 also routes through Welding WC", strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["PO-2002 — Reducer Assembly"].id,           toObjectId: obj["Forming Work Center"].id,  description: "PO-2002 routes through Forming WC",      strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["PO-2002 — Reducer Assembly"].id,           toObjectId: obj["Welding Work Center"].id,  description: "PO-2002 routes through Welding WC",      strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["PO-2003 — Clamp Kit (Expedited)"].id,      toObjectId: obj["Assembly Work Center"].id, description: "PO-2003 routes through Assembly WC",     strength: 100 },
    { linkTypeId: lt.routes_through.id, fromObjectId: obj["PO-2003 — Clamp Kit (Expedited)"].id,      toObjectId: obj["Packaging Work Center"].id,description: "PO-2003 routes through Packaging WC",    strength: 100 },

    // ── Production orders consume materials ────────────────────────────────────
    { linkTypeId: lt.consumes.id, fromObjectId: obj["PO-2001 — Duct Branch Assembly"].id,  toObjectId: obj["Galvanized Sheet Metal"].id, description: "PO-2001 consumes galvanized sheet",   strength: 100 },
    { linkTypeId: lt.consumes.id, fromObjectId: obj["PO-2002 — Reducer Assembly"].id,      toObjectId: obj["Galvanized Sheet Metal"].id, description: "PO-2002 consumes galvanized sheet",   strength: 100 },
    { linkTypeId: lt.consumes.id, fromObjectId: obj["PO-2003 — Clamp Kit (Expedited)"].id, toObjectId: obj["Quick Clamp Component"].id,  description: "PO-2003 consumes quick clamp",        strength: 100 },
    { linkTypeId: lt.consumes.id, fromObjectId: obj["PO-2003 — Clamp Kit (Expedited)"].id, toObjectId: obj["Gasket Material"].id,        description: "PO-2003 consumes gasket material",    strength: 100 },

    // ── Production orders produce parts ────────────────────────────────────────
    { linkTypeId: lt.produces.id, fromObjectId: obj["PO-2001 — Duct Branch Assembly"].id,  toObjectId: obj["Duct Branch Assembly"].id, description: "PO-2001 produces Duct Branch Assembly", strength: 100 },
    { linkTypeId: lt.produces.id, fromObjectId: obj["PO-2002 — Reducer Assembly"].id,      toObjectId: obj["Reducer Assembly"].id,     description: "PO-2002 produces Reducer Assembly",     strength: 100 },
    { linkTypeId: lt.produces.id, fromObjectId: obj["PO-2003 — Clamp Kit (Expedited)"].id, toObjectId: obj["Clamp Kit"].id,            description: "PO-2003 produces Clamp Kit",            strength: 100 },

    // ── Production orders fulfill sales orders ──────────────────────────────────
    { linkTypeId: lt.fulfills.id, fromObjectId: obj["PO-2001 — Duct Branch Assembly"].id,  toObjectId: obj["SO-1001 — Industrial Dust Systems Co."].id, description: "PO-2001 fulfills SO-1001",          strength: 100 },
    { linkTypeId: lt.fulfills.id, fromObjectId: obj["PO-2002 — Reducer Assembly"].id,      toObjectId: obj["SO-1001 — Industrial Dust Systems Co."].id, description: "PO-2002 also fulfills SO-1001",     strength: 100 },
    { linkTypeId: lt.fulfills.id, fromObjectId: obj["PO-2003 — Clamp Kit (Expedited)"].id, toObjectId: obj["SO-1002 — Regional Distributor"].id,        description: "PO-2003 fulfills SO-1002",          strength: 100 },

    // ── Sales orders ship to customers ──────────────────────────────────────────
    { linkTypeId: lt.ships_to.id, fromObjectId: obj["SO-1001 — Industrial Dust Systems Co."].id, toObjectId: obj["Industrial Dust Systems Co."].id,   description: "SO-1001 ships to Industrial Dust Systems Co.", strength: 100 },
    { linkTypeId: lt.ships_to.id, fromObjectId: obj["SO-1002 — Regional Distributor"].id,        toObjectId: obj["Regional Distributor"].id,           description: "SO-1002 ships to Regional Distributor",       strength: 100 },

    // ── Suppliers supply materials ───────────────────────────────────────────────
    { linkTypeId: lt.supplies.id, fromObjectId: obj["Primary Steel Supplier"].id,    toObjectId: obj["Galvanized Sheet Metal"].id,  description: "Primary Steel Supplier supplies galvanized sheet",   strength: 100 },
    { linkTypeId: lt.supplies.id, fromObjectId: obj["Primary Steel Supplier"].id,    toObjectId: obj["Stainless Steel Sheet"].id,   description: "Primary Steel Supplier supplies stainless sheet",    strength: 100 },
    { linkTypeId: lt.supplies.id, fromObjectId: obj["Clamp Component Supplier"].id,  toObjectId: obj["Quick Clamp Component"].id,   description: "Clamp Component Supplier — sole source for QCC",     strength: 100 },
    // NOTE: Backup Steel Supplier intentionally has NO supply links (demonstrates supplier gap)

    // ── Blocking relationships ──────────────────────────────────────────────────
    { linkTypeId: lt.blocks.id, fromObjectId: obj["Laser Cutter 1"].id,                       toObjectId: obj["PO-2001 — Duct Branch Assembly"].id,        description: "Laser Cutter 1 DOWN is blocking PO-2001",         strength: 100 },
    { linkTypeId: lt.blocks.id, fromObjectId: obj["PO-2001 — Duct Branch Assembly"].id,       toObjectId: obj["SO-1001 — Industrial Dust Systems Co."].id, description: "Blocked PO-2001 is blocking SO-1001 delivery",    strength: 100 },

    // ── Incident caused by machine ───────────────────────────────────────────────
    { linkTypeId: lt.caused_by.id, fromObjectId: obj["INC-001 — Laser Cutter 1 Unexpected Downtime"].id, toObjectId: obj["Laser Cutter 1"].id, description: "Incident caused by Laser Cutter 1 servo failure", strength: 100 },

    // ── Risks affect objects ─────────────────────────────────────────────────────
    { linkTypeId: lt.risks.id, fromObjectId: obj["Laser Downtime Threatens Urgent Customer Order"].id, toObjectId: obj["Laser Cutter 1"].id,                          description: "Risk originates from Laser Cutter 1 failure",      strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Laser Downtime Threatens Urgent Customer Order"].id, toObjectId: obj["PO-2001 — Duct Branch Assembly"].id,          description: "Risk is blocking PO-2001",                         strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Laser Downtime Threatens Urgent Customer Order"].id, toObjectId: obj["SO-1001 — Industrial Dust Systems Co."].id,  description: "Risk threatens SO-1001 delivery",                   strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Laser Downtime Threatens Urgent Customer Order"].id, toObjectId: obj["INC-001 — Laser Cutter 1 Unexpected Downtime"].id, description: "Risk materialised as this incident",          strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Single Supplier for Clamp Components"].id,          toObjectId: obj["Quick Clamp Component"].id,                   description: "Single-source risk on Quick Clamp Component",       strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Single Supplier for Clamp Components"].id,          toObjectId: obj["Clamp Component Supplier"].id,                description: "Risk originates from Clamp Component Supplier",     strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Single Supplier for Clamp Components"].id,          toObjectId: obj["PO-2003 — Clamp Kit (Expedited)"].id,         description: "Single-source risk threatens PO-2003",              strength: 80 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Weld Cell 3 Quality Warning"].id,                   toObjectId: obj["Weld Cell 3"].id,                             description: "Quality risk on Weld Cell 3",                      strength: 100 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Weld Cell 3 Quality Warning"].id,                   toObjectId: obj["PO-2002 — Reducer Assembly"].id,             description: "Quality risk threatening PO-2002 batch",           strength: 90 },
    { linkTypeId: lt.risks.id, fromObjectId: obj["Missing Material Link — Welded Transition"].id,     toObjectId: obj["Welded Transition"].id,                       description: "Data quality risk on Welded Transition",           strength: 100 },

    // ── Decision relates to production order ────────────────────────────────────
    { linkTypeId: lt.related_to.id, fromObjectId: obj["DEC-001 — Approve Backup Cutting Route via Press Brake 2"].id, toObjectId: obj["PO-2001 — Duct Branch Assembly"].id,    description: "Decision would unblock PO-2001",          strength: 100 },
    { linkTypeId: lt.related_to.id, fromObjectId: obj["DEC-001 — Approve Backup Cutting Route via Press Brake 2"].id, toObjectId: obj["SO-1001 — Industrial Dust Systems Co."].id, description: "Decision affects SO-1001 delivery",   strength: 100 },
    { linkTypeId: lt.related_to.id, fromObjectId: obj["DEC-001 — Approve Backup Cutting Route via Press Brake 2"].id, toObjectId: obj["Press Brake 2"].id,                     description: "Decision uses Press Brake 2 as backup",   strength: 100 },

    // ── Documents govern processes ────────────────────────────────────────────────
    { linkTypeId: lt.documented_by.id, fromObjectId: obj["Laser Cutter 1"].id,           toObjectId: obj["SOP-CUT-001 — Laser Cutter Operating Procedure"].id, description: "Laser Cutter 1 governed by SOP-CUT-001",     strength: 100 },
    { linkTypeId: lt.documented_by.id, fromObjectId: obj["Galvanized Sheet Metal"].id,   toObjectId: obj["SPEC-MAT-001 — Galvanized Sheet Metal Specification"].id, description: "Material governed by SPEC-MAT-001",      strength: 100 },

    // ── Metrics measure work centers ────────────────────────────────────────────
    { linkTypeId: lt.measured_by.id, fromObjectId: obj["Cutting Work Center"].id,            toObjectId: obj["OEE — Cutting Work Center"].id,    description: "OEE metric measures Cutting WC",     strength: 100 },
    { linkTypeId: lt.measured_by.id, fromObjectId: obj["SO-1001 — Industrial Dust Systems Co."].id, toObjectId: obj["On-Time Delivery — SO-1001"].id, description: "OTD metric measures SO-1001",    strength: 100 },
  ]);

  // ── 7. Update link counts ─────────────────────────────────────────────────
  const allLinks = await db.select().from(schema.linksTable);
  const lc = new Map<number, number>();
  for (const lnk of allLinks) {
    lc.set(lnk.fromObjectId, (lc.get(lnk.fromObjectId) ?? 0) + 1);
    if (lnk.toObjectId != null) lc.set(lnk.toObjectId, (lc.get(lnk.toObjectId) ?? 0) + 1);
  }
  for (const [id, count] of lc) {
    await db.update(schema.objectsTable).set({ linkCount: count }).where(eq(schema.objectsTable.id, id));
  }

  // ── 8. Workflow actions ───────────────────────────────────────────────────
  const actionTypes = await db.select().from(schema.actionTypesTable);
  const at: Record<string, typeof actionTypes[number]> = Object.fromEntries(actionTypes.map((a) => [a.slug, a]));

  await db.insert(schema.workflowActionsTable).values([
    // Completed: machine marked down (audit trail)
    {
      actionTypeId: at.mark_machine_down.id,
      targetObjectId: obj["Laser Cutter 1"].id,
      status: "completed", requestedBy: "Dave Kowalski",
      payloadJson: { reason: "X-axis servo drive fault — alarm code 3040", reported_at: "2026-01-02T06:15:00Z" },
      resultJson: { previous_status: "active", new_status: "down" },
      completedAt: new Date("2026-01-02T06:30:00Z"),
    },
    // Completed: order blocked (approved by supervisor)
    {
      actionTypeId: at.block_production_order.id,
      targetObjectId: obj["PO-2001 — Duct Branch Assembly"].id,
      status: "completed", requestedBy: "Production Planning", reviewedBy: "Dave Kowalski",
      payloadJson: { reason: "Laser Cutter 1 DOWN — required for this operation", blocked_at: "2026-01-02T07:00:00Z" },
      resultJson: { previous_status: "active", new_status: "blocked" },
      completedAt: new Date("2026-01-02T07:15:00Z"),
    },
    // Completed: risk escalated
    {
      actionTypeId: at.escalate_risk.id,
      targetObjectId: obj["Laser Downtime Threatens Urgent Customer Order"].id,
      status: "completed", requestedBy: "Dave Kowalski",
      payloadJson: { escalation_note: "SO-1001 due in 6 days. Laser repair ETA 8 days. Customer will miss delivery without backup routing.", notified: ["General Manager", "Sales", "Procurement"] },
      resultJson: { previous_priority: "high", new_priority: "critical" },
      completedAt: new Date("2026-01-02T08:00:00Z"),
    },
    // PENDING REVIEW: Approve DEC-001 (backup routing) — this is the live demo action
    {
      actionTypeId: at.approve_decision.id,
      targetObjectId: obj["DEC-001 — Approve Backup Cutting Route via Press Brake 2"].id,
      status: "pending_review", requestedBy: "Dave Kowalski",
      payloadJson: {
        decision_summary: "Re-route PO-2001 cutting to Press Brake 2. 4-hour changeover required. 40% slower cycle time. Estimated partial delivery by Jan 7.",
        alternatives_considered: "Wait for repair (8 days, misses deadline). Outsource ($3,200, 3 days).",
        recommended: true,
      },
      resultJson: {},
    },
    // PENDING REVIEW: Release PO-2001 once routing decision approved
    {
      actionTypeId: at.release_production_order.id,
      targetObjectId: obj["PO-2001 — Duct Branch Assembly"].id,
      status: "pending_review", requestedBy: "Production Planning",
      payloadJson: {
        release_condition: "Contingent on DEC-001 approval. Backup routing through Press Brake 2.",
        operator_briefed: false,
        tooling_changeover_hours: 4,
      },
      resultJson: {},
    },
  ]);

  // ── 9. Audit events ───────────────────────────────────────────────────────
  await writeAuditEvent({ eventType: "seed.completed", summary: "Demo seed loaded — Apex Metal Works: 1 machine DOWN, 1 order BLOCKED, 2 actions pending review", actor: "system" });
  await writeAuditEvent({ eventType: "object.status_changed", summary: "Laser Cutter 1 status changed to DOWN — X-axis servo fault at 06:15", actor: "Dave Kowalski", objectId: obj["Laser Cutter 1"].id, before: { status: "active" }, after: { status: "down" } });
  await writeAuditEvent({ eventType: "object.status_changed", summary: "PO-2001 Duct Branch Assembly blocked — Laser Cutter 1 required and unavailable", actor: "Production Planning", objectId: obj["PO-2001 — Duct Branch Assembly"].id, before: { status: "active" }, after: { status: "blocked" } });
  await writeAuditEvent({ eventType: "object.status_changed", summary: "SO-1001 Industrial Dust Systems Co. escalated to blocked — upstream PO-2001 cannot proceed", actor: "Sales", objectId: obj["SO-1001 — Industrial Dust Systems Co."].id, before: { status: "active" }, after: { status: "blocked" } });
  await writeAuditEvent({ eventType: "risk.escalated", summary: "Risk RSK-001 escalated to CRITICAL — customer delivery at risk in 6 days", actor: "Dave Kowalski", objectId: obj["Laser Downtime Threatens Urgent Customer Order"].id, before: { priority: "high" }, after: { priority: "critical" } });
  await writeAuditEvent({ eventType: "incident.created", summary: "INC-001 opened — Laser Cutter 1 unexpected downtime, production halted on Cutting WC", actor: "Dave Kowalski", objectId: obj["INC-001 — Laser Cutter 1 Unexpected Downtime"].id });
  await writeAuditEvent({ eventType: "action.submitted", summary: "DEC-001 submitted for approval — backup routing via Press Brake 2", actor: "Dave Kowalski", objectId: obj["DEC-001 — Approve Backup Cutting Route via Press Brake 2"].id });
  await writeAuditEvent({ eventType: "action.submitted", summary: "PO-2001 release submitted pending DEC-001 approval", actor: "Production Planning", objectId: obj["PO-2001 — Duct Branch Assembly"].id });

  // ── 10. Saved views ───────────────────────────────────────────────────────
  await db.insert(schema.savedViewsTable).values([
    { name: "Critical Risks",         viewType: "entity_registry", configJson: { type: "risk",              status: "critical" } },
    { name: "Blocked Orders",          viewType: "entity_registry", configJson: { type: "production_order",  status: "blocked"  } },
    { name: "Down Machines",           viewType: "entity_registry", configJson: { type: "machine",           status: "down"     } },
    { name: "Open Incidents",          viewType: "entity_registry", configJson: { type: "incident",          status: "active"   } },
    { name: "Pending Decisions",       viewType: "entity_registry", configJson: { type: "decision",          status: "pending"  } },
    { name: "Cutting WC Impact Graph", viewType: "graph",           configJson: { rootName: "Cutting Work Center" } },
  ]);

  const finalCounts = await Promise.all([
    db.select({ count: sql<number>`cast(count(*) as int)` }).from(schema.objectsTable),
    db.select({ count: sql<number>`cast(count(*) as int)` }).from(schema.linksTable),
  ]);

  return {
    objects:     finalCounts[0][0]?.count ?? 0,
    links:       finalCounts[1][0]?.count ?? 0,
    objectTypes: objectTypeRows.length,
    linkTypes:   linkTypeRows.length,
  };
}
