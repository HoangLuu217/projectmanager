import { Router } from "express";
import { TaskController } from "../controllers/task.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { Response } from "express";

const router = Router();
const controller = new TaskController();

router.post("/", authenticateAccessToken, (req, res) =>
controller.create(req as AuthenticatedRequest, res as Response)
);

router.patch("/:id/status", authenticateAccessToken, (req, res) =>
controller.changeStatus(req as AuthenticatedRequest, res as Response)
);

router.patch("/:id/move", authenticateAccessToken, (req, res) =>
controller.moveSprint(req as AuthenticatedRequest, res as Response)
);

router.get("/:id", authenticateAccessToken, (req, res) =>
controller.getById(req as AuthenticatedRequest, res as Response)
);

router.put("/:id", authenticateAccessToken, (req, res) =>
controller.update(req as AuthenticatedRequest, res as Response)
);

router.delete("/:id", authenticateAccessToken, (req, res) =>
controller.delete(req as AuthenticatedRequest, res as Response)
);

router.get("/sprint/:sprintId", authenticateAccessToken, (req, res) =>
controller.getBySprint(req as AuthenticatedRequest, res as Response)
);

router.get("/:id/history", authenticateAccessToken, (req,res)=>
controller.getHistory(req,res)
);

export default router;
