import { Router, type IRouter } from "express";
import healthRouter from "./health";
import businessBriefingRouter from "./businessBriefing";
import briefingChatRouter from "./briefingChat";

const router: IRouter = Router();

router.use(healthRouter);
router.use(businessBriefingRouter);
router.use(briefingChatRouter);

export default router;
