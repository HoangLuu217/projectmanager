import { type Response } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { internTrackingService } from '../services/intern-tracking.service';

class InternTrackingController {
  async getInternReport(req: AuthenticatedRequest, res: Response): Promise<Response> {
    try {
      const userId = parseInt(req.params.id as string);
      const projectId = req.query.projectId ? parseInt(req.query.projectId as string) : undefined;

      if (Number.isNaN(userId)) {
        return res.status(400).json({ message: 'Invalid user id' });
      }

      if (typeof projectId !== 'undefined' && Number.isNaN(projectId)) {
        return res.status(400).json({ message: 'Invalid projectId' });
      }

      const report = await internTrackingService.getInternReport(userId, projectId);
      return res.status(200).json(report);
    } catch (error: any) {
      if (error.message === 'User not found') {
        return res.status(404).json({ message: error.message });
      }

      console.error('Get intern report error:', error);
      return res.status(500).json({ message: 'Failed to get intern report' });
    }
  }

  async streamInternReport(req: AuthenticatedRequest, res: Response): Promise<Response | void> {
    const userId = parseInt(req.params.id as string);
    const projectId = req.query.projectId ? parseInt(req.query.projectId as string) : undefined;
    const intervalMsRaw = parseInt(req.query.intervalMs as string);
    const intervalMs = Number.isNaN(intervalMsRaw)
      ? 5000
      : Math.min(Math.max(intervalMsRaw, 1000), 60000);

    if (Number.isNaN(userId)) {
      return res.status(400).json({ message: 'Invalid user id' });
    }

    if (typeof projectId !== 'undefined' && Number.isNaN(projectId)) {
      return res.status(400).json({ message: 'Invalid projectId' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendReport = async () => {
      try {
        const report = await internTrackingService.getInternReport(userId, projectId);
        res.write(`data: ${JSON.stringify(report)}\n\n`);
      } catch (error: any) {
        res.write(`event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`);
      }
    };

    await sendReport();

    const timer = setInterval(() => {
      void sendReport();
    }, intervalMs);

    req.on('close', () => {
      clearInterval(timer);
      res.end();
    });
  }

  async getTeamInternPerformance(req: AuthenticatedRequest, res: Response): Promise<Response> {
    try {
      const teamId = parseInt(req.params.id as string);

      if (Number.isNaN(teamId)) {
        return res.status(400).json({ message: 'Invalid team id' });
      }

      const report = await internTrackingService.getTeamInternPerformance(teamId);
      return res.status(200).json(report);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        return res.status(404).json({ message: error.message });
      }

      console.error('Get team intern performance error:', error);
      return res.status(500).json({ message: 'Failed to get team intern performance' });
    }
  }

  async streamTeamInternPerformance(req: AuthenticatedRequest, res: Response): Promise<Response | void> {
    const teamId = parseInt(req.params.id as string);
    const intervalMsRaw = parseInt(req.query.intervalMs as string);
    const intervalMs = Number.isNaN(intervalMsRaw)
      ? 5000
      : Math.min(Math.max(intervalMsRaw, 1000), 60000);

    if (Number.isNaN(teamId)) {
      return res.status(400).json({ message: 'Invalid team id' });
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    const sendReport = async () => {
      try {
        const report = await internTrackingService.getTeamInternPerformance(teamId);
        res.write(`data: ${JSON.stringify(report)}\n\n`);
      } catch (error: any) {
        res.write(`event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`);
      }
    };

    await sendReport();

    const timer = setInterval(() => {
      void sendReport();
    }, intervalMs);

    req.on('close', () => {
      clearInterval(timer);
      res.end();
    });
  }
}

export const internTrackingController = new InternTrackingController();
