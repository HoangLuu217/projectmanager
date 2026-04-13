import { Request, Response } from "express";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { AdminTaskService, AdminTaskCommentService, AdminTaskHistoryService } from "../services/adminTask.service";

const taskService = new AdminTaskService();
const commentService = new AdminTaskCommentService();
const historyService = new AdminTaskHistoryService();

// ============================================
// TASK CONTROLLERS
// ============================================

/**
 * POST /tasks
 * Create a new task
 */
export const createTask = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const task = await taskService.create(req.user.sub, req.body);
    res.json(task);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * PATCH /tasks/:id/status
 * Change task status
 */
export const changeTaskStatus = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const task = await taskService.changeStatus(
      Number(req.params.id),
      req.body.status,
      req.user.sub
    );
    res.json(task);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * PATCH /tasks/:id/move
 * Move task to different sprint
 */
export const moveTaskToSprint = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const task = await taskService.moveToSprint(
      Number(req.params.id),
      req.body.sprint_id ?? null,
      req.user.sub
    );
    res.json(task);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * GET /tasks/:id/history
 * Get task change history
 */
export const getTaskHistory = async (req: Request, res: Response) => {
  try {
    const taskId = Number(req.params.id);

    if (isNaN(taskId)) {
      res.status(400).json({ message: "Invalid task ID" });
      return;
    }

    const history = await historyService.getTaskHistory(taskId);
    res.json(history);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * GET /tasks/:id
 * Get task by ID
 */
export const getTaskById = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const task = await taskService.getById(Number(req.params.id), req.user.sub);
    res.json(task);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * PUT /tasks/:id
 * Update task
 */
export const updateTask = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const task = await taskService.update(
      Number(req.params.id),
      req.body,
      req.user.sub
    );
    res.json(task);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * DELETE /tasks/:id
 * Delete task
 */
export const deleteTask = async (req: AuthenticatedRequest, res: Response) => {
  try {
    await taskService.delete(Number(req.params.id), req.user.sub);
    res.json({ message: "Task deleted" });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * GET /tasks/sprint/:sprintId
 * Get all tasks in a sprint
 */
export const getTasksBySprint = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const sprintId = Number(req.params.sprintId);
    if (isNaN(sprintId)) {
      return res.status(400).json({ message: "Invalid sprint ID" });
    }

    const tasks = await taskService.getBySprint(sprintId, req.user.sub);
    res.json(tasks);
  } catch (err: any) {
    console.error("Error getting tasks by sprint:", err);
    res.status(500).json({ message: err.message || "Failed to load tasks" });
  }
};

/**
 * GET /tasks/project/:projectId
 * Get all tasks in a project
 */
export const getTasksByProject = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const projectId = Number(req.params.projectId);
    if (isNaN(projectId)) {
      return res.status(400).json({ message: "Invalid project ID" });
    }

    const tasks = await taskService.getByProject(projectId, req.user.sub);
    res.json(tasks);
  } catch (err: any) {
    console.error("Error getting tasks by project:", err);
    res.status(500).json({ message: err.message || "Failed to load tasks" });
  }
};

/**
 * GET /tasks/search
 * Search tasks
 */
export const searchTasks = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const query = String(req.query.query || '').trim();

    if (query.length < 2) {
      return res.json([]);
    }

    const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 10, 1), 20);
    const tasks = await taskService.searchTasks(req.user.sub, query, limit);
    res.json(tasks);
  } catch (err: any) {
    res.status(500).json({ message: err.message });
  }
};

// ============================================
// TASK COMMENT CONTROLLERS
// ============================================

/**
 * POST /comments
 * Create a new comment on a task
 */
export const createTaskComment = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const comment = await commentService.create(req.user.sub, req.body);
    res.json(comment);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * GET /tasks/:taskId/comments
 * Get all comments for a task
 */
export const getTaskComments = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const comments = await commentService.getTaskComments(
      Number(req.params.taskId),
      req.user.sub
    );
    res.json(comments);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * DELETE /comments/:id
 * Delete a comment
 */
export const deleteTaskComment = async (req: AuthenticatedRequest, res: Response) => {
  try {
    await commentService.delete(Number(req.params.id), req.user.sub);
    res.json({ message: "Deleted" });
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};

/**
 * PUT /comments/:id
 * Update a comment
 */
export const updateTaskComment = async (req: AuthenticatedRequest, res: Response) => {
  try {
    const comment = await commentService.update(
      Number(req.params.id),
      req.body.content,
      req.user.sub
    );
    res.json(comment);
  } catch (err: any) {
    res.status(400).json({ message: err.message });
  }
};
