import { Router } from "express";
import { TaskCommentController } from "../controllers/task-comment.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { Response } from "express";

const router = Router();
const controller = new TaskCommentController();

router.post("/", authenticateAccessToken, (req, res) =>
  controller.create(req as AuthenticatedRequest, res as Response)
);

router.get("/task/:taskId", authenticateAccessToken, (req, res) =>
  controller.getByTask(req as AuthenticatedRequest, res as Response)
);

router.delete("/:id", authenticateAccessToken, (req, res) =>
  controller.delete(req as AuthenticatedRequest, res as Response)
);

router.put("/:id", authenticateAccessToken, (req, res) =>
  controller.update(req as AuthenticatedRequest, res as Response)
);

export default router;