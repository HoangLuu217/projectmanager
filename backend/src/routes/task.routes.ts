import { Router } from "express";
import { TaskController } from "../controllers/task.controller";

const router = Router();
const controller = new TaskController();

router.post("/", controller.create.bind(controller));

router.patch("/:id", controller.update.bind(controller));

router.patch("/:id/status", controller.changeStatus.bind(controller));

router.patch("/:id/move", controller.moveSprint.bind(controller));

router.get("/:id/history", controller.getHistory.bind(controller));

export default router;