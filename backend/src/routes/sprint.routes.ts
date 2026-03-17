import express from "express";
import { SprintController } from "../controllers/sprint.controller";

const router = express.Router();
const controller = new SprintController();

router.post("/", controller.create);

router.get("/project/:projectId", controller.getByProject);

router.put("/:id", controller.update);

router.patch("/:id/start", controller.start);

router.patch("/:id/complete", controller.complete);

export default router;