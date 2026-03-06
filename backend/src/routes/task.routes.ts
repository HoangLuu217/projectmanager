import { Router } from "express";
import { TaskController } from "../controllers/task.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { requireProjectPermission } from "../middlewares/permission.middleware";

const router = Router();
const controller = new TaskController();

router.post(
  "/",
  authenticateAccessToken,
  requireProjectPermission("CREATE_TASK"),
  controller.create.bind(controller)
);

router.patch(
  "/:id/status",
  authenticateAccessToken,
  requireProjectPermission("UPDATE_TASK"),
  controller.changeStatus.bind(controller)
);

router.patch(
  "/:id/move",
  authenticateAccessToken,
  requireProjectPermission("UPDATE_TASK"),
  controller.moveSprint.bind(controller)
);

export default router;