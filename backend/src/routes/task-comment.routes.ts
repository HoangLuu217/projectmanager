import { Router } from "express";
import {
  createTaskComment,
  getTaskComments,
  deleteTaskComment,
  updateTaskComment,
} from "../controllers/adminTask.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";

const router = Router();

router.post("/", authenticateAccessToken, (req, res) =>
  createTaskComment(req as any, res)
);

router.get("/task/:taskId", authenticateAccessToken, (req, res) =>
  getTaskComments(req as any, res)
);

router.delete("/:id", authenticateAccessToken, (req, res) =>
  deleteTaskComment(req as any, res)
);

router.put("/:id", authenticateAccessToken, (req, res) =>
  updateTaskComment(req as any, res)
);

export default router;