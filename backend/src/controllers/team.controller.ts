import { Request, Response } from 'express';
import { TeamService } from '../services/team.service';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { 
  CreateTeamDto, 
  UpdateTeamDto, 
  AddTeamMemberDto
} from '../dtos/team.dto';

const teamService = new TeamService();

export class TeamController {
  // ==================== ADMIN TEAM MANAGEMENT ====================

  async getAdminProjectMembers(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const members = await teamService.getAdminProjectMembers(projectId);
      res.json(members);
    } catch (error: any) {
      if (error.message === 'Project not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  async getAdminTeamsByProject(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teams = await teamService.getAdminTeamsByProject(projectId);
      res.json(teams);
    } catch (error: any) {
      if (error.message === 'Project not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  async createAdminTeam(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const actorUserId = (req as AuthenticatedRequest).user.sub;
      const data: CreateTeamDto = req.body;

      if (!data.name) {
        res.status(400).json({ error: 'Team name is required' });
        return;
      }

      const team = await teamService.createTeamAsAdmin(projectId, data, actorUserId);
      res.status(201).json(team);
    } catch (error: any) {
      if (error.message === 'Project not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  async updateAdminTeam(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const actorUserId = (req as AuthenticatedRequest).user.sub;
      const data: UpdateTeamDto = req.body;

      const team = await teamService.updateTeamAsAdmin(teamId, data, projectId, actorUserId);
      res.json(team);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (
        error.message === 'Cannot delete team with active members' ||
        error.message === 'Cannot delete team with active owner or mentor'
      ) {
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

  async deleteAdminTeam(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const actorUserId = (req as AuthenticatedRequest).user.sub;

      await teamService.deleteTeamAsAdmin(teamId, projectId, actorUserId);
      res.status(204).send();
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (
        error.message === 'Cannot delete team with active members' ||
        error.message === 'Cannot delete team with active owner or mentor'
      ) {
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

  async getAdminTeamMembers(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const members = await teamService.getTeamMembersAsAdmin(projectId, teamId);
      res.json(members);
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

  async addAdminTeamMember(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const actorUserId = (req as AuthenticatedRequest).user.sub;
      const data: AddTeamMemberDto = req.body;

      if (!data.user_id) {
        res.status(400).json({ error: 'user_id is required' });
        return;
      }

      const teamMember = await teamService.addTeamMemberAsAdmin(projectId, teamId, data, actorUserId);
      res.status(201).json(teamMember);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message === 'User not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (
        error.message.includes('must be') ||
        error.message.includes('already a member') ||
        error.message.includes('no mentor')
      ) {
        res.status(400).json({ error: error.message });
        return;
      }
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  async removeAdminTeamMember(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const userId = parseInt(req.params.userId as string);
      const actorUserId = (req as AuthenticatedRequest).user.sub;

      const teamMember = await teamService.removeTeamMemberAsAdmin(projectId, teamId, userId, actorUserId);
      res.json(teamMember);
    } catch (error: any) {
      if (error.message === 'Team not found' || error.message === 'Active team member not found') {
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

  // ==================== TEAMS ====================

  /**
   * POST /projects/:id/teams
   * Tạo team mới
   */
  async createTeam(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.id as string);
      const data: CreateTeamDto = req.body;
      const actorUserId = (req as AuthenticatedRequest).user.sub;

      if (!data.name) {
        res.status(400).json({ error: 'Team name is required' });
        return;
      }

      const team = await teamService.createTeam(projectId, data, actorUserId);
      res.status(201).json(team);
    } catch (error: any) {
      if (
        error.message === 'Only project owner can create teams' ||
        error.message === 'Only project owner or mentor can create teams'
      ) {
        res.status(403).json({ error: error.message });
        return;
      }
      if (error.message === 'Mentor must leave current team before creating a new team') {
        res.status(409).json({ error: error.message });
        return;
      }
      if (
        error.message === 'Owner must select a mentor when creating team' ||
        error.message === 'Selected user must be a mentor in this project'
      ) {
        res.status(400).json({ error: error.message });
        return;
      }
      if (error.message === 'Selected mentor is already an active member of another team in this project') {
        res.status(409).json({ error: error.message });
        return;
      }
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
      const actorUserId = (req as AuthenticatedRequest).user.sub;

      const team = await teamService.updateTeam(teamId, data, projectId, actorUserId);
      res.json(team);
    } catch (error: any) {
      if (
        error.message === 'Only project owner can update teams' ||
        error.message === 'Only project owner or mentor can update teams'
      ) {
        res.status(403).json({ error: error.message });
        return;
      }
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
      const actorUserId = (req as AuthenticatedRequest).user.sub;
      
      await teamService.deleteTeam(teamId, projectId, actorUserId);
      res.status(204).send();
    } catch (error: any) {
      if (
        error.message === 'Only project owner can delete teams' ||
        error.message === 'Only project owner or mentor can delete teams'
      ) {
        res.status(403).json({ error: error.message });
        return;
      }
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
      const actorUserId = (req as AuthenticatedRequest).user.sub;
      const teams = await teamService.getTeamsByProject(projectId, actorUserId);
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
      const actorUserId = (req as AuthenticatedRequest).user.sub;

      if (!data.user_id) {
        res.status(400).json({ error: 'user_id is required' });
        return;
      }

      const teamMember = await teamService.addTeamMember(projectId, teamId, data, actorUserId);
      res.status(201).json(teamMember);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message.includes('must be') || error.message.includes('no mentor')) {
        res.status(400).json({ error: error.message });
        return;
      }
      if (error.message.includes('already a member')) {
        res.status(409).json({ error: error.message });
        return;
      }
      if (
        error.message === 'Only project owner can add team members' ||
        error.message === 'Only project owner or mentor can add team members' ||
        error.message === 'Only active team members can add members to this team' ||
        error.message === 'Mentor can only manage members in their own team' ||
        error.message === 'Mentor must join a team before managing other members'
      ) {
        res.status(403).json({ error: error.message });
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
      const actorUserId = (req as AuthenticatedRequest).user.sub;

      const teamMember = await teamService.removeTeamMember(projectId, teamId, userId, actorUserId);
      res.json(teamMember);
    } catch (error: any) {
      if (
        error.message === 'Only project owner can remove team members' ||
        error.message === 'Only project owner or mentor can remove team members' ||
        error.message === 'Only active team members can remove members from this team' ||
        error.message === 'Mentor cannot remove mentor or owner' ||
        error.message === 'Owner cannot remove owner' ||
        error.message === 'Cannot remove the last mentor from this team'
      ) {
        res.status(403).json({ error: error.message });
        return;
      }
      if (error.message === 'You cannot remove yourself from team') {
        res.status(400).json({ error: error.message });
        return;
      }
      if (error.message === 'Team member not found' || error.message === 'Active team member not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message === 'Target user is not a project member') {
        res.status(400).json({ error: error.message });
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
      const actorUserId = (req as AuthenticatedRequest).user.sub;
      const members = await teamService.getTeamMembers(projectId, teamId, actorUserId);
      res.json(members);
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      if (error.message === 'Forbidden: team members only') {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  async getOccupiedMemberUserIds(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const actorUserId = (req as AuthenticatedRequest).user.sub;

      const occupiedUserIds = await teamService.getOccupiedMemberUserIds(projectId, teamId, actorUserId);
      res.json({ userIds: occupiedUserIds });
    } catch (error: any) {
      if (error.message === 'Team not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      if (
        error.message === 'Only project owner or mentor can view occupied team members' ||
        error.message === 'Mentor can only manage members in their own team'
      ) {
        res.status(403).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  async searchTeams(req: any, res: any) {
    try {
      const userId = req.user?.sub;
      if (!userId) {
        res.status(401).json({ error: 'Not authenticated' });
        return;
      }

      const query = String(req.query.query || '').trim();

      if (query.length < 2) {
        return res.json([]);
      }

      const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 10, 1), 20);
      const teams = await teamService.searchTeams(userId, query, limit);
      res.json(teams);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * DELETE /projects/:projectId/teams/:teamId/leave
   * Current user leaves team
   */
  async leaveTeam(req: Request, res: Response): Promise<void> {
    try {
      const projectId = parseInt(req.params.projectId as string);
      const teamId = parseInt(req.params.teamId as string);
      const actorUserId = (req as AuthenticatedRequest).user.sub;
      const rawSuccessorUserId = req.query.successorUserId;
      const parsedSuccessorUserId =
        typeof rawSuccessorUserId === 'string' && rawSuccessorUserId.trim() !== ''
          ? parseInt(rawSuccessorUserId, 10)
          : undefined;
      const successorUserId = Number.isNaN(parsedSuccessorUserId as number) ? undefined : parsedSuccessorUserId;

      const teamMember = await teamService.leaveTeam(projectId, teamId, actorUserId, successorUserId);
      res.json(teamMember);
    } catch (error: any) {
      if (
        error.message === 'Team member not found' ||
        error.message === 'Active team member not found'
      ) {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message === 'Team does not belong to this project') {
        res.status(403).json({ error: error.message });
        return;
      }
      if (error.message === 'Forbidden: team members only') {
        res.status(403).json({ error: error.message });
        return;
      }
      if (error.message === 'Cannot leave team as the last mentor') {
        res.status(403).json({ error: error.message });
        return;
      }
      if (
        error.message === 'Please select a successor mentor before leaving team' ||
        error.message === 'Successor mentor must be a different user' ||
        error.message === 'Successor mentor must be an active member of this team' ||
        error.message === 'Successor mentor must be a project member' ||
        error.message === 'Owner cannot be assigned as successor mentor'
      ) {
        res.status(400).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }
}
