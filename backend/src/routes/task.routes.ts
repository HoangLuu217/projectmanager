import { Router } from "express";
import { TaskController } from "../controllers/task.controller";

const router = Router();
const controller = new TaskController();

router.post("/", controller.create);
router.patch("/:id/status", controller.changeStatus);
router.patch("/:id/move", controller.moveSprint);

export default router;