import { Router } from "express";
import {
  createTask,
  changeTaskStatus,
  moveTaskToSprint,
  getTaskHistory,
  getTaskById,
  updateTask,
  deleteTask,
  getTasksBySprint,
  getTasksByProject,
  searchTasks,
  createTaskComment,
  getTaskComments,
  deleteTaskComment,
  updateTaskComment,
} from "../controllers/adminTask.controller";
import { getTaskTimelineHistory } from "../controllers/adminSprintAnalytics.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { requireProjectPermission } from "../middlewares/permission.middleware";
import { ProjectPermission } from "../models/project-member-permission.model";

const router = Router();

// CREATE task - requires CREATE_TASK permission
router.post("/", authenticateAccessToken, requireProjectPermission(ProjectPermission.CREATE_TASK), (req, res) =>
  createTask(req as any, res)
);

// SPECIFIC ROUTES (must come before /:id to avoid route conflicts)

// GET tasks by sprint - requires VIEW_TASK permission
router.get("/sprint/:sprintId", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  getTasksBySprint(req as any, res)
);

// GET tasks by project - requires VIEW_TASK permission
router.get("/project/:projectId", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  getTasksByProject(req as any, res)
);

// UPDATE task status - requires UPDATE_TASK permission
router.patch("/:id/status", authenticateAccessToken, requireProjectPermission(ProjectPermission.UPDATE_TASK), (req, res) =>
  changeTaskStatus(req as any, res)
);

// MOVE task to sprint - requires UPDATE_TASK permission
router.patch("/:id/move", authenticateAccessToken, requireProjectPermission(ProjectPermission.UPDATE_TASK), (req, res) =>
  moveTaskToSprint(req as any, res)
);

// GET task history - requires VIEW_TASK permission
router.get("/:id/history", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  getTaskHistory(req, res)
);

// GET task timeline history - requires VIEW_TASK permission
router.get("/:taskId/timeline/history", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  getTaskTimelineHistory(req, res)
);

// GENERIC ID ROUTES (must come last to avoid route conflicts)

// GET task by ID - requires VIEW_TASK permission
router.get("/:id", authenticateAccessToken, requireProjectPermission(ProjectPermission.VIEW_TASK), (req, res) =>
  getTaskById(req as any, res)
);

// UPDATE task - requires UPDATE_TASK permission
router.put("/:id", authenticateAccessToken, requireProjectPermission(ProjectPermission.UPDATE_TASK), (req, res) =>
  updateTask(req as any, res)
);

// DELETE task - requires DELETE_TASK permission
router.delete("/:id", authenticateAccessToken, requireProjectPermission(ProjectPermission.DELETE_TASK), (req, res) =>
  deleteTask(req as any, res)
);

// SEARCH tasks
router.get("/search/list", authenticateAccessToken, (req, res) =>
  searchTasks(req as any, res)
);

export default router;
