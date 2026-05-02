import { Router, type IRouter } from "express";
import healthRouter from "./health";
import objectTypesRouter from "./objectTypes";
import linkTypesRouter from "./linkTypes";
import objectsRouter from "./objects";
import linksRouter from "./links";
import actionsRouter from "./actions";
import dashboardRouter from "./dashboard";
import graphRouter from "./graph";
import risksRouter from "./risks";
import importRouter from "./importData";

const router: IRouter = Router();

router.use(healthRouter);
router.use(objectTypesRouter);
router.use(linkTypesRouter);
router.use(objectsRouter);
router.use(linksRouter);
router.use(actionsRouter);
router.use(dashboardRouter);
router.use(graphRouter);
router.use(risksRouter);
router.use(importRouter);

export default router;
