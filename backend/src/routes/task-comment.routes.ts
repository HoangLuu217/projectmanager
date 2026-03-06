import { Router } from "express";
import { TaskCommentController } from "../controllers/task-comment.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";

const router = Router();
const controller = new TaskCommentController();

router.post(
  "/",
  authenticateAccessToken,
  controller.create.bind(controller)
);

router.get(
  "/task/:taskId",
  authenticateAccessToken,
  controller.getByTask.bind(controller)
);

router.delete(
  "/:id",
  authenticateAccessToken,
  controller.delete.bind(controller)
);

export default router;