import { Response } from "express";
import { AuthenticatedRequest } from "../middlewares/auth.middleware";
import { AnalyticsService } from "../services/analytics.service";

const service = new AnalyticsService();

export class AnalyticsController {
  /**
   * GET /sprints/:id/analytics/burndown
   */
  async getBurndownData(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const sprintId = parseInt(id as string, 10);

      if (isNaN(sprintId)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.calculateBurndownData(sprintId);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /sprints/:id/analytics/workload
   */
  async getTeamWorkload(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const sprintId = parseInt(id as string, 10);

      if (isNaN(sprintId)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.calculateTeamWorkload(sprintId);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /sprints/:id/analytics/status-breakdown
   */
  async getTaskStatusBreakdown(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const sprintId = parseInt(id as string, 10);

      if (isNaN(sprintId)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.calculateTaskStatusBreakdown(sprintId);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /projects/:projectId/analytics/velocity
   */
  async getSprintVelocity(req: AuthenticatedRequest, res: Response) {
    try {
      const { projectId } = req.params;
      const { n } = req.query;
      const projectIdNum = parseInt(projectId as string, 10);
      const lastNSprints = n ? parseInt(n as string, 10) : 5;

      if (isNaN(projectIdNum)) {
        res.status(400).json({ error: "Invalid project ID" });
        return;
      }

      const data = await service.calculateSprintVelocity(
        projectIdNum,
        lastNSprints
      );
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /sprints/:id/analytics/risks
   */
  async getRiskFactors(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const sprintId = parseInt(id as string, 10);

      if (isNaN(sprintId)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.calculateRiskFactors(sprintId);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }

  /**
   * GET /sprints/:id/analytics/dashboard
   * Returns complete dashboard summary
   */
  async getDashboardSummary(req: AuthenticatedRequest, res: Response) {
    try {
      const { id } = req.params;
      const sprintId = parseInt(id as string, 10);

      if (isNaN(sprintId)) {
        res.status(400).json({ error: "Invalid sprint ID" });
        return;
      }

      const data = await service.getSprintDashboardSummary(sprintId);
      res.status(200).json(data);
    } catch (error) {
      res.status(500).json({ error: String(error) });
    }
  }
}
