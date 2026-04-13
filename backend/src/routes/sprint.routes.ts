import { Router } from "express";
import { SprintController } from "../controllers/sprint.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { Response } from "express";

const router = Router();
const controller = new SprintController();

router.post("/", authenticateAccessToken, (req, res) =>
  controller.create(req as AuthenticatedRequest, res as Response)
);

router.get("/project/:projectId", authenticateAccessToken, (req, res) =>
  controller.getByProject(req as AuthenticatedRequest, res as Response)
);

router.get("/team/:teamId", authenticateAccessToken, (req, res) =>
  controller.getByTeam(req as AuthenticatedRequest, res as Response)
);

router.put("/:id", authenticateAccessToken, (req, res) =>
  controller.update(req as AuthenticatedRequest, res as Response)
);

router.patch("/:id/start", authenticateAccessToken, (req, res) =>
  controller.start(req as AuthenticatedRequest, res as Response)
);

router.patch("/:id/complete", authenticateAccessToken, (req, res) =>
  controller.complete(req as AuthenticatedRequest, res as Response)
);

router.get("/:id", authenticateAccessToken, (req, res) =>
  controller.getById(req as AuthenticatedRequest, res as Response)
);

router.delete("/:id", authenticateAccessToken, (req, res) =>
  controller.delete(req as AuthenticatedRequest, res as Response)
);

export default router;