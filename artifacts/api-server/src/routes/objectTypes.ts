import { Router } from "express";

const router = Router();

export const OBJECT_TYPES = [
  {
    key: "facility",
    label: "Facility",
    description: "Manufacturing plant or warehouse location",
    color: "#3B82F6",
    icon: "building",
    propertySchema: {
      address: { type: "string", label: "Address" },
      capacity: { type: "number", label: "Capacity (units/day)" },
      certifications: { type: "string", label: "Certifications" },
    },
  },
  {
    key: "work_center",
    label: "Work Center",
    description: "Operational area within a facility (machining, assembly, quality)",
    color: "#8B5CF6",
    icon: "layout-grid",
    propertySchema: {
      department: { type: "string", label: "Department" },
      shiftPattern: { type: "string", label: "Shift Pattern" },
      utilizationRate: { type: "number", label: "Utilization Rate (%)" },
    },
  },
  {
    key: "machine",
    label: "Machine",
    description: "Physical equipment or production asset",
    color: "#F59E0B",
    icon: "cpu",
    propertySchema: {
      serialNumber: { type: "string", label: "Serial Number" },
      manufacturer: { type: "string", label: "Manufacturer" },
      purchaseYear: { type: "number", label: "Purchase Year" },
      maintenanceCycle: { type: "string", label: "Maintenance Cycle" },
      oee: { type: "number", label: "OEE (%)" },
    },
  },
  {
    key: "process",
    label: "Process",
    description: "Manufacturing process or operation step",
    color: "#10B981",
    icon: "git-branch",
    propertySchema: {
      cycleTime: { type: "number", label: "Cycle Time (min)" },
      yield: { type: "number", label: "Yield (%)" },
      standardCost: { type: "number", label: "Standard Cost ($)" },
    },
  },
  {
    key: "material",
    label: "Material",
    description: "Raw material or input component",
    color: "#6366F1",
    icon: "layers",
    propertySchema: {
      materialClass: { type: "string", label: "Material Class" },
      unit: { type: "string", label: "Unit of Measure" },
      leadTime: { type: "number", label: "Lead Time (days)" },
      stockOnHand: { type: "number", label: "Stock on Hand" },
    },
  },
  {
    key: "part",
    label: "Part",
    description: "Manufactured or purchased part/assembly",
    color: "#EC4899",
    icon: "package",
    propertySchema: {
      partNumber: { type: "string", label: "Part Number" },
      revision: { type: "string", label: "Revision" },
      makeOrBuy: { type: "string", label: "Make/Buy" },
      unitCost: { type: "number", label: "Unit Cost ($)" },
    },
  },
  {
    key: "supplier",
    label: "Supplier",
    description: "External vendor or material supplier",
    color: "#14B8A6",
    icon: "truck",
    propertySchema: {
      country: { type: "string", label: "Country" },
      tier: { type: "string", label: "Tier (1/2/3)" },
      qualityRating: { type: "number", label: "Quality Rating (0-100)" },
      onTimeDelivery: { type: "number", label: "On-Time Delivery (%)" },
    },
  },
  {
    key: "customer",
    label: "Customer",
    description: "End customer or downstream buyer",
    color: "#F97316",
    icon: "user-check",
    propertySchema: {
      industry: { type: "string", label: "Industry" },
      country: { type: "string", label: "Country" },
      annualRevenue: { type: "number", label: "Annual Revenue ($M)" },
      contractTier: { type: "string", label: "Contract Tier" },
    },
  },
  {
    key: "order",
    label: "Order",
    description: "Production or purchase order",
    color: "#84CC16",
    icon: "clipboard-list",
    propertySchema: {
      orderNumber: { type: "string", label: "Order Number" },
      quantity: { type: "number", label: "Quantity" },
      dueDate: { type: "string", label: "Due Date" },
      priority: { type: "string", label: "Priority" },
    },
  },
  {
    key: "risk",
    label: "Risk",
    description: "Operational, supply chain, or quality risk",
    color: "#EF4444",
    icon: "alert-triangle",
    propertySchema: {
      likelihood: { type: "number", label: "Likelihood (1-5)" },
      impact: { type: "number", label: "Impact (1-5)" },
      category: { type: "string", label: "Category" },
      mitigation: { type: "string", label: "Mitigation Plan" },
    },
  },
  {
    key: "incident",
    label: "Incident",
    description: "Quality escape, safety event, or production disruption",
    color: "#DC2626",
    icon: "alert-octagon",
    propertySchema: {
      incidentDate: { type: "string", label: "Incident Date" },
      severity: { type: "string", label: "Severity" },
      rootCause: { type: "string", label: "Root Cause" },
      correctiveAction: { type: "string", label: "Corrective Action" },
    },
  },
  {
    key: "document",
    label: "Document",
    description: "Specification, procedure, drawing, or report",
    color: "#94A3B8",
    icon: "file-text",
    propertySchema: {
      documentType: { type: "string", label: "Document Type" },
      version: { type: "string", label: "Version" },
      approvalStatus: { type: "string", label: "Approval Status" },
    },
  },
  {
    key: "decision",
    label: "Decision",
    description: "Recorded operational decision with rationale and accountability",
    color: "#A78BFA",
    icon: "check-square",
    propertySchema: {
      decisionDate: { type: "string", label: "Decision Date" },
      rationale: { type: "string", label: "Rationale" },
      alternatives: { type: "string", label: "Alternatives Considered" },
      outcome: { type: "string", label: "Expected Outcome" },
    },
  },
];

router.get("/object-types", (req, res) => {
  res.json(OBJECT_TYPES);
});

export default router;
