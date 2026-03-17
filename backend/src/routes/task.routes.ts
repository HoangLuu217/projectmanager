import express from "express";
import { TaskController } from "../controllers/task.controller";

const router = express.Router();
const controller = new TaskController();

router.post("/", controller.create.bind(controller));

router.patch("/:id/status", controller.changeStatus.bind(controller));

router.patch("/:id/move", controller.moveSprint.bind(controller));

export default router;