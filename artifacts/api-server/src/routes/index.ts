import { Router, type IRouter } from "express";
import healthRouter from "./health";
import memcomicRouter from "./memcomic";

const router: IRouter = Router();

router.use(healthRouter);
router.use(memcomicRouter);

export default router;
