import { Router } from "express";

const router = Router();

export const LINK_TYPES = [
  {
    key: "contains",
    label: "Contains",
    description: "Hierarchical containment (facility contains work centers)",
    fromTypes: ["facility"],
    toTypes: ["work_center", "machine"],
    directed: true,
  },
  {
    key: "houses",
    label: "Houses",
    description: "Work center houses a machine",
    fromTypes: ["work_center"],
    toTypes: ["machine"],
    directed: true,
  },
  {
    key: "executes",
    label: "Executes",
    description: "Machine executes a process",
    fromTypes: ["machine"],
    toTypes: ["process"],
    directed: true,
  },
  {
    key: "produces",
    label: "Produces",
    description: "Process produces a part or output",
    fromTypes: ["process"],
    toTypes: ["part", "material"],
    directed: true,
  },
  {
    key: "consumes",
    label: "Consumes",
    description: "Process consumes a material",
    fromTypes: ["process"],
    toTypes: ["material"],
    directed: true,
  },
  {
    key: "supplied_by",
    label: "Supplied By",
    description: "Material or part is supplied by a vendor",
    fromTypes: ["material", "part"],
    toTypes: ["supplier"],
    directed: true,
  },
  {
    key: "ordered_by",
    label: "Ordered By",
    description: "Order placed by a customer",
    fromTypes: ["order"],
    toTypes: ["customer"],
    directed: true,
  },
  {
    key: "orders",
    label: "Orders",
    description: "Order requests a specific part",
    fromTypes: ["order"],
    toTypes: ["part"],
    directed: true,
  },
  {
    key: "affects",
    label: "Affects",
    description: "Risk or incident affects an operational object",
    fromTypes: ["risk", "incident"],
    toTypes: ["facility", "work_center", "machine", "process", "supplier", "order"],
    directed: true,
  },
  {
    key: "mitigated_by",
    label: "Mitigated By",
    description: "Risk is mitigated by a decision or action",
    fromTypes: ["risk"],
    toTypes: ["decision", "document"],
    directed: true,
  },
  {
    key: "governed_by",
    label: "Governed By",
    description: "Object governed by a document or specification",
    fromTypes: ["process", "part", "machine"],
    toTypes: ["document"],
    directed: true,
  },
  {
    key: "depends_on",
    label: "Depends On",
    description: "Process or order depends on another process or material",
    fromTypes: ["process", "order", "part"],
    toTypes: ["process", "material", "part", "supplier"],
    directed: true,
  },
  {
    key: "triggered",
    label: "Triggered",
    description: "Incident triggered by a risk or process failure",
    fromTypes: ["incident"],
    toTypes: ["risk", "process", "machine"],
    directed: true,
  },
  {
    key: "investigated_by",
    label: "Investigated By",
    description: "Incident investigated and resulting in a decision",
    fromTypes: ["incident"],
    toTypes: ["decision"],
    directed: true,
  },
  {
    key: "relates_to",
    label: "Relates To",
    description: "Generic relationship between any two objects",
    fromTypes: [],
    toTypes: [],
    directed: false,
  },
];

router.get("/link-types", (req, res) => {
  res.json(LINK_TYPES);
});

export default router;
