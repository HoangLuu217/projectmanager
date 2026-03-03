import { Router } from "express";
import { TaskCommentController } from "../controllers/task-comment.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";

const router = Router();
const controller = new TaskCommentController();

router.post("/", authenticateAccessToken, controller.create);
router.get("/task/:taskId", authenticateAccessToken, controller.getByTask);
router.delete("/:id", authenticateAccessToken, controller.delete);

export default router;