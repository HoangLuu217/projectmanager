import { Router } from "express";
import { SprintController } from "../controllers/sprint.controller";
import {
  getSprintAnalyticsDashboard,
  getSprintBurndown,
  getSprintWorkload,
  getSprintStatusBreakdown,
  getSprintRisks,
  getSprintTimeline,
  getSprintCriticalPath,
  getSprintAtRiskTasks,
  getSprintTimelineStats,
} from "../controllers/adminSprintAnalytics.controller";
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

// Analytics routes - must be before :id routes
router.get("/:id/analytics/dashboard", authenticateAccessToken, (req, res) =>
  getSprintAnalyticsDashboard(req, res)
);

router.get("/:id/analytics/burndown", authenticateAccessToken, (req, res) =>
  getSprintBurndown(req, res)
);

router.get("/:id/analytics/workload", authenticateAccessToken, (req, res) =>
  getSprintWorkload(req, res)
);

router.get("/:id/analytics/status-breakdown", authenticateAccessToken, (req, res) =>
  getSprintStatusBreakdown(req, res)
);

router.get("/:id/analytics/risks", authenticateAccessToken, (req, res) =>
  getSprintRisks(req, res)
);

// Timeline routes
router.get("/:sprintId/timeline", authenticateAccessToken, (req, res) =>
  getSprintTimeline(req, res)
);

router.get("/:sprintId/timeline/critical-path", authenticateAccessToken, (req, res) =>
  getSprintCriticalPath(req, res)
);

router.get("/:sprintId/timeline/at-risk", authenticateAccessToken, (req, res) =>
  getSprintAtRiskTasks(req, res)
);

router.get("/:sprintId/timeline/stats", authenticateAccessToken, (req, res) =>
  getSprintTimelineStats(req, res)
);

router.get("/:id", authenticateAccessToken, (req, res) =>
  controller.getById(req as AuthenticatedRequest, res as Response)
);

router.delete("/:id", authenticateAccessToken, (req, res) =>
  controller.delete(req as AuthenticatedRequest, res as Response)
);

export default router;