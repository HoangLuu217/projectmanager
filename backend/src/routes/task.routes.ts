import { Router } from "express";
import { TaskController } from "../controllers/task.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";

const router = Router();
const controller = new TaskController();

 router.post(
   "/",
   authenticateAccessToken,
   controller.create.bind(controller)
 );

 router.patch(
   "/:id/status",
   authenticateAccessToken,
   controller.changeStatus.bind(controller)
 );

 router.patch(
  "/:id/move",
   authenticateAccessToken,
   controller.moveSprint.bind(controller)
 );

export default router;