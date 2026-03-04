import { Router } from "express";
import { SprintController } from "../controllers/sprint.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { requireProjectPermission } from "../middlewares/permission.middleware";

const router = Router();
const controller = new SprintController();

router.post(
  "/",
  authenticateAccessToken,
  requireProjectPermission("CREATE_SPRINT"),
  controller.create
);

router.get(
  "/project/:projectId",
  authenticateAccessToken,
  controller.getByProject
);

router.put(
  "/:id",
  authenticateAccessToken,
  requireProjectPermission("UPDATE_SPRINT"),
  controller.update
);

router.patch(
  "/:id/start",
  authenticateAccessToken,
  requireProjectPermission("UPDATE_SPRINT"),
  controller.start
);

router.patch(
  "/:id/complete",
  authenticateAccessToken,
  requireProjectPermission("UPDATE_SPRINT"),
  controller.complete
);

export default router;