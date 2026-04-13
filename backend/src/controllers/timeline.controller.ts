import { Response } from "express";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { TimelineService } from "../services/timeline.service";

const service = new TimelineService();

export class TimelineController {
  /**
   * GET /sprints/:sprintId/timeline
   */
  async getSprintTimeline(req: AuthenticatedRequest, res: Response) {
    try {
      const { sprintId } = req.params;
      const sprintIdNum = parseInt(sprintId as string, 10);

      if (isNaN(sprintIdNum)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.getSprintTimeline(sprintIdNum);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /tasks/:taskId/timeline/history
   */
  async getTaskTimelineHistory(req: AuthenticatedRequest, res: Response) {
    try {
      const { taskId } = req.params;
      const taskIdNum = parseInt(taskId as string, 10);

      if (isNaN(taskIdNum)) {
        res.status(400).json({ error: "Invalid task ID" });
        return;
      }

      const data = await service.getTaskTimelineHistory(taskIdNum);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /sprints/:sprintId/timeline/critical-path
   */
  async getCriticalPath(req: AuthenticatedRequest, res: Response) {
    try {
      const { sprintId } = req.params;
      const sprintIdNum = parseInt(sprintId as string, 10);

      if (isNaN(sprintIdNum)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.calculateCriticalPath(sprintIdNum);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /sprints/:sprintId/timeline/at-risk
   */
  async getAtRiskTasks(req: AuthenticatedRequest, res: Response) {
    try {
      const { sprintId } = req.params;
      const sprintIdNum = parseInt(sprintId as string, 10);

      if (isNaN(sprintIdNum)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.getAtRiskTasks(sprintIdNum);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /sprints/:sprintId/timeline/stats
   */
  async getTimelineStats(req: AuthenticatedRequest, res: Response) {
    try {
      const { sprintId } = req.params;
      const sprintIdNum = parseInt(sprintId as string, 10);

      if (isNaN(sprintIdNum)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.getTimelineStats(sprintIdNum);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }
}
