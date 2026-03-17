import express from "express";
import { TaskCommentController } from "../controllers/task-comment.controller";

const router = express.Router();
const controller = new TaskCommentController();

router.post("/", controller.create.bind(controller));

router.get("/task/:taskId", controller.getByTask.bind(controller));

router.delete("/:id", controller.delete.bind(controller));

export default router;