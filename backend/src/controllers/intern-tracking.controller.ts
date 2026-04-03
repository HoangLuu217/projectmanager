import { Response } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { internTrackingService } from '../services/intern-tracking.service';

class InternTrackingController {
  private parseDate(value?: string, boundary: 'start' | 'end' = 'start'): Date | undefined {
    if (!value) {
      return undefined;
    }

    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) {
      return undefined;
    }

    if (boundary === 'start') {
      parsed.setHours(0, 0, 0, 0);
    } else {
      parsed.setHours(23, 59, 59, 999);
    }

    return parsed;
  }

  private parseTrendBy(value?: string): 'week' | 'month' {
    return value === 'month' ? 'month' : 'week';
  }

  async getTeamInternPerformance(req: AuthenticatedRequest, res: Response): Promise<Response> {
    try {
      const teamId = parseInt(req.params.id as string, 10);
      if (Number.isNaN(teamId)) {
        return res.status(400).json({ message: 'Invalid team id' });
      }

      await internTrackingService.ensureOwnerAccess(teamId, req.user.sub);

      const from = this.parseDate(req.query.from as string | undefined, 'start');
      const to = this.parseDate(req.query.to as string | undefined, 'end');

      if ((req.query.from && !from) || (req.query.to && !to)) {
        return res.status(400).json({ message: 'Invalid from/to date format' });
      }

      if (from && to && from.getTime() > to.getTime()) {
        return res.status(400).json({ message: 'from must be less than or equal to to' });
      }

      const trendBy = this.parseTrendBy(req.query.trendBy as string | undefined);

      const report = await internTrackingService.getTeamInternPerformance(teamId, {
        from,
        to,
        trendBy,
      });

      return res.status(200).json(report);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        return res.status(404).json({ message: error.message });
      }

      if (error.message === 'Forbidden') {
        return res.status(403).json({ message: 'Only project owner or mentor can view intern tracking' });
      }

      console.error('Get team intern performance error:', error);
      return res.status(500).json({ message: 'Failed to get team intern performance' });
    }
  }

  async getInternReportByTeam(req: AuthenticatedRequest, res: Response): Promise<Response> {
    try {
      const teamId = parseInt(req.params.id as string, 10);
      const userId = parseInt(req.params.userId as string, 10);

      if (Number.isNaN(teamId)) {
        return res.status(400).json({ message: 'Invalid team id' });
      }

      if (Number.isNaN(userId)) {
        return res.status(400).json({ message: 'Invalid user id' });
      }

      await internTrackingService.ensureOwnerAccess(teamId, req.user.sub);

      const from = this.parseDate(req.query.from as string | undefined, 'start');
      const to = this.parseDate(req.query.to as string | undefined, 'end');

      if ((req.query.from && !from) || (req.query.to && !to)) {
        return res.status(400).json({ message: 'Invalid from/to date format' });
      }

      if (from && to && from.getTime() > to.getTime()) {
        return res.status(400).json({ message: 'from must be less than or equal to to' });
      }

      const trendBy = this.parseTrendBy(req.query.trendBy as string | undefined);

      const report = await internTrackingService.getInternReportByTeam(teamId, userId, {
        from,
        to,
        trendBy,
      });

      return res.status(200).json(report);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        return res.status(404).json({ message: error.message });
      }

      if (error.message === 'Forbidden') {
        return res.status(403).json({ message: 'Only project owner or mentor can view intern tracking' });
      }

      if (error.message === 'Intern not found in this team') {
        return res.status(404).json({ message: error.message });
      }

      console.error('Get intern report by team error:', error);
      return res.status(500).json({ message: 'Failed to get intern report' });
    }
  }
}

export const internTrackingController = new InternTrackingController();
