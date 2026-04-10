import { Request, Response } from "express";
import {
  AdminSprintAnalyticsService,
  AdminSprintTimelineService,
} from "../services/adminSprintAnalytics.service";

const analyticsService = new AdminSprintAnalyticsService();
const timelineService = new AdminSprintTimelineService();

// ============================================
// ANALYTICS CONTROLLERS
// ============================================

/**
 * GET /sprints/:id/analytics/dashboard
 * Get complete sprint dashboard summary
 */
export const getSprintAnalyticsDashboard = async (
  req: Request,
  res: Response
) => {
  try {
    const sprintId = parseInt(req.params.id as string, 10);
    const data =
      await analyticsService.getSprintDashboardSummary(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /sprints/:id/analytics/burndown
 * Get burndown chart data
 */
export const getSprintBurndown = async (req: Request, res: Response) => {
  try {
    const sprintId = parseInt(req.params.id as string, 10);
    const data = await analyticsService.calculateBurndownData(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /sprints/:id/analytics/workload
 * Get team workload distribution
 */
export const getSprintWorkload = async (req: Request, res: Response) => {
  try {
    const sprintId = parseInt(req.params.id as string, 10);
    const data = await analyticsService.calculateTeamWorkload(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /sprints/:id/analytics/status-breakdown
 * Get task status overview
 */
export const getSprintStatusBreakdown = async (
  req: Request,
  res: Response
) => {
  try {
    const sprintId = parseInt(req.params.id as string, 10);
    const data = await analyticsService.calculateTaskStatusBreakdown(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /sprints/:id/analytics/risks
 * Get risk factors for sprint
 */
export const getSprintRisks = async (req: Request, res: Response) => {
  try {
    const sprintId = parseInt(req.params.id as string, 10);
    const data = await analyticsService.calculateRiskFactors(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /projects/:projectId/analytics/velocity
 * Get sprint velocity history for a project
 */
export const getProjectVelocity = async (req: Request, res: Response) => {
  try {
    const projectId = parseInt(req.params.projectId as string, 10);
    const lastNSprints = req.query.lastN ? parseInt(req.query.lastN as string, 10) : 5;
    const data = await analyticsService.calculateSprintVelocity(
      projectId,
      lastNSprints
    );
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

// ============================================
// TIMELINE CONTROLLERS
// ============================================

/**
 * GET /sprints/:sprintId/timeline
 * Get sprint timeline with all tasks
 */
export const getSprintTimeline = async (req: Request, res: Response) => {
  try {
    const sprintId = parseInt(req.params.sprintId as string, 10);
    const data = await timelineService.getSprintTimeline(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /tasks/:taskId/timeline/history
 * Get task timeline history
 */
export const getTaskTimelineHistory = async (req: Request, res: Response) => {
  try {
    const taskId = parseInt(req.params.taskId as string, 10);
    const data = await timelineService.getTaskTimelineHistory(taskId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /sprints/:sprintId/timeline/critical-path
 * Get critical path tasks for sprint
 */
export const getSprintCriticalPath = async (req: Request, res: Response) => {
  try {
    const sprintId = parseInt(req.params.sprintId as string, 10);
    const data = await timelineService.calculateCriticalPath(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /sprints/:sprintId/timeline/at-risk
 * Get tasks at risk of missing deadline
 */
export const getSprintAtRiskTasks = async (req: Request, res: Response) => {
  try {
    const sprintId = parseInt(req.params.sprintId as string, 10);
    const data = await timelineService.getAtRiskTasks(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};

/**
 * GET /sprints/:sprintId/timeline/stats
 * Get timeline statistics
 */
export const getSprintTimelineStats = async (req: Request, res: Response) => {
  try {
    const sprintId = parseInt(req.params.sprintId as string, 10);
    const data = await timelineService.getTimelineStats(sprintId);
    res.json(data);
  } catch (error: any) {
    res.status(400).json({ message: error.message });
  }
};
