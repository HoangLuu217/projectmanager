import { Request, Response } from 'express';
import { TeamService } from '../services/team.service';
import { internTrackingService } from '../services/intern-tracking.service';
import { 
  CreateTeamDto, 
  UpdateTeamDto, 
  AddTeamMemberDto
} from '../dtos/team.dto';

const teamService = new TeamService();

export class TeamController {
  // ==================== TEAMS ====================

  /**
   * POST /projects/:id/teams
   * Tạo team mới
   */
  async createTeam(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.id as string);
      const data: CreateTeamDto = req.body;

      if (!data.name) {
        res.status(400).json({ error: 'Team name is required' });
        return;
      }

      const team = await teamService.createTeam(projectId, data);
      res.status(201).json(team);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * PUT /projects/:projectId/teams/:id
   * Cập nhật team (bắt buộc phải chỉ định project)
   */
  async updateTeam(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const projectId = parseInt(req.params.projectId as string);
      const data: UpdateTeamDto = req.body;

      const team = await teamService.updateTeam(teamId, data, projectId);
      res.json(team);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * DELETE /projects/:projectId/teams/:id
   * Xóa team (bắt buộc phải chỉ định project)
   */
  async deleteTeam(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const projectId = parseInt(req.params.projectId as string);
      
      await teamService.deleteTeam(teamId, projectId);
      res.status(204).send();
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /projects/:id/teams
   * Lấy danh sách teams của project
   */
  async getTeamsByProject(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.id as string);
      const teams = await teamService.getTeamsByProject(projectId);
      res.json(teams);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // ==================== TEAM MEMBERS ====================

  /**
   * POST /projects/:projectId/teams/:teamId/members
   * Thêm member vào team
   */
  async addTeamMember(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const data: AddTeamMemberDto = req.body;

      if (!data.user_id) {
        res.status(400).json({ error: 'user_id is required' });
        return;
      }

      const teamMember = await teamService.addTeamMember(projectId, teamId, data);
      res.status(201).json(teamMember);
    } catch (error: any) {
      if (error.message.includes('not found') || error.message.includes('must be')) {
        res.status(400).json({ error: error.message });
        return;
      }
      if (error.message.includes('already a member')) {
        res.status(409).json({ error: error.message });
        return;
      }
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * DELETE /projects/:projectId/teams/:teamId/members/:userId
   * Remove member khỏi team (set status to Removed)
   */
  async removeTeamMember(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const userId = parseInt(req.params.userId as string);

      const teamMember = await teamService.removeTeamMember(projectId, teamId, userId);
      res.json(teamMember);
    } catch (error: any) {
      if (error.message === 'Team member not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /projects/:projectId/teams/:teamId/members
   * Lấy danh sách members của team
   */
  async getTeamMembers(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const members = await teamService.getTeamMembers(projectId, teamId);
      res.json(members);
    } catch (error: any) {
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  async getInternPerformance(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);

      if (Number.isNaN(teamId)) {
        res.status(400).json({ error: 'Invalid team id' });
        return;
      }

      const report = await internTrackingService.getTeamInternPerformance(teamId);
      res.json(report);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }

      res.status(500).json({ error: error.message });
    }
  }

  async streamInternPerformance(req: Request, res: Response): Promise<void> {
    const teamId = parseInt(req.params.id as string);

    if (Number.isNaN(teamId)) {
      res.status(400).json({ error: 'Invalid team id' });
      return;
    }

    const intervalMsRaw = parseInt(req.query.intervalMs as string);
    const intervalMs = Number.isNaN(intervalMsRaw)
      ? 5000
      : Math.min(Math.max(intervalMsRaw, 1000), 60000);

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
