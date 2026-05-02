import { Router, type IRouter } from "express";
import healthRouter from "./health";
import objectTypesRouter from "./objectTypes";
import linkTypesRouter from "./linkTypes";
import objectsRouter from "./objects";
import linksRouter from "./links";
import auditRouter, { workflowRouter, actionTypesRouter } from "./actions";
import dashboardRouter from "./dashboard";
import graphRouter from "./graph";
import risksRouter from "./risks";
import importRouter from "./importData";
import ontologyRouter from "./ontology";
import savedViewsRouter from "./savedViews";
import briefingRouter from "./briefing";
import intelligenceRouter from "./intelligence";
import explorerRouter from "./explorer";
import governanceRouter from "./governance";
import workflowsRouter, { taskRouter } from "./workflows";

const router: IRouter = Router();

// Health
router.use("/healthz", healthRouter);

// Core ontology types (DB-backed)
router.use("/object-types",  objectTypesRouter);
router.use("/link-types",    linkTypesRouter);

// Objects and Links
router.use("/objects",  objectsRouter);
router.use("/links",    linksRouter);

// Audit + Workflow
router.use("/audit-events",     auditRouter);
router.use("/actions",          auditRouter);    // backward compat alias
router.use("/action-types",     actionTypesRouter);
router.use("/workflow-actions", workflowRouter);

// Dashboard
router.use("/dashboard", dashboardRouter);

// Graph
router.use("/graph",    graphRouter);

// Risk intelligence
router.use("/risks", risksRouter);
router.use("/risk",  risksRouter);   // alias: /api/risk/findings, /api/risk/impact/:id

// Ontology entity detail
router.use("/ontology", ontologyRouter);

// Import
router.use("/import", importRouter);

// Saved views
router.use("/saved-views", savedViewsRouter);

// Executive Briefing
router.use("/briefing", briefingRouter);

// Ontology Intelligence Lab
router.use("/intelligence", intelligenceRouter);

// Object Explorer
router.use("/explorer", explorerRouter);

// Governance Center
router.use("/governance", governanceRouter);

// Workflow Studio
router.use("/workflows", workflowsRouter);
router.use("/workflow-tasks", taskRouter);

export default router;
