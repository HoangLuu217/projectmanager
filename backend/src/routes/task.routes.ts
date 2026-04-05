import { Router } from "express";
import { TaskController } from "../controllers/task.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { requireProjectPermission } from "../middlewares/permission.middleware";
import { ProjectPermission } from "../models/project-member-permission.model";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { Response } from "express";

const router = Router();
const controller = new TaskController();

// CREATE task - requires CREATE_TASK permission
router.post("/", authenticateAccessToken, requireProjectPermission(ProjectPermission.CREATE_TASK), (req, res) =>
  controller.create(req as AuthenticatedRequest, res as Response)
);

// SPECIFIC ROUTES (must come before /:id to avoid route conflicts)

// GET tasks by sprint - requires VIEW_TASK permission
router.get("/sprint/:sprintId", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  controller.getBySprint(req as AuthenticatedRequest, res as Response)
);

// GET tasks by project - requires VIEW_TASK permission
router.get("/project/:projectId", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  controller.getByProject(req as AuthenticatedRequest, res as Response)
);

// UPDATE task status - requires UPDATE_TASK permission
router.patch("/:id/status", authenticateAccessToken, requireProjectPermission(ProjectPermission.UPDATE_TASK), (req, res) =>
  controller.changeStatus(req as AuthenticatedRequest, res as Response)
);

// MOVE task to sprint - requires UPDATE_TASK permission
router.patch("/:id/move", authenticateAccessToken, requireProjectPermission(ProjectPermission.UPDATE_TASK), (req, res) =>
  controller.moveSprint(req as AuthenticatedRequest, res as Response)
);

// GET task history - requires VIEW_TASK permission
router.get("/:id/history", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  controller.getHistory(req, res)
);

// GENERIC ID ROUTES (must come last to avoid route conflicts)

// GET task by ID - requires VIEW_TASK permission
router.get("/:id", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  controller.getById(req as AuthenticatedRequest, res as Response)
);

// UPDATE task - requires UPDATE_TASK permission
router.put("/:id", authenticateAccessToken, requireProjectPermission(ProjectPermission.UPDATE_TASK), (req, res) =>
  controller.update(req as AuthenticatedRequest, res as Response)
);

// DELETE task - requires DELETE_TASK permission
router.delete("/:id", authenticateAccessToken, requireProjectPermission(ProjectPermission.DELETE_TASK), (req, res) =>
  controller.delete(req as AuthenticatedRequest, res as Response)
);

// SEARCH tasks
router.get("/search/list", authenticateAccessToken, (req, res) =>
  controller.searchTasks(req as AuthenticatedRequest, res as Response)
);

export default router;
