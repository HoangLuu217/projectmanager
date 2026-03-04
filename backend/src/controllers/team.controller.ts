import { Request, Response } from 'express';
import { TeamService } from '../services/team.service';
import { 
  CreateTeamDto, 
  UpdateTeamDto, 
  AddTeamMemberDto, 
  UpdateTeamMemberRoleDto,
  AddTeamMemberPermissionDto,
  RemoveTeamMemberPermissionDto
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
   * PUT /teams/:id
   * Cập nhật team
   * Optional: Truyền project_id trong body để verify
   */
  async updateTeam(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const data: UpdateTeamDto = req.body;
      const projectId = req.body.project_id ? parseInt(req.body.project_id) : undefined;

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
   * DELETE /teams/:id
   * Xóa team
   * Optional: Truyền project_id trong query để verify (?project_id=1)
   */
  async deleteTeam(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const projectId = req.query.project_id ? parseInt(req.query.project_id as string) : undefined;
      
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
   * POST /teams/:id/members
   * Thêm member vào team
   */
  async addTeamMember(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const data: AddTeamMemberDto = req.body;

      if (!data.user_id || !data.role) {
        res.status(400).json({ error: 'user_id and role are required' });
        return;
      }

      const teamMember = await teamService.addTeamMember(teamId, data);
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
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * PUT /teams/:id/members/:userId
   * Cập nhật role của member
   */
  async updateTeamMemberRole(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const userId = parseInt(req.params.userId as string);
      const data: UpdateTeamMemberRoleDto = req.body;

      if (!data.role) {
        res.status(400).json({ error: 'role is required' });
        return;
      }

      const teamMember = await teamService.updateTeamMemberRole(teamId, userId, data);
      res.json(teamMember);
    } catch (error: any) {
      if (error.message === 'Team member not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * DELETE /teams/:id/members/:userId
   * Remove member khỏi team (set left_at)
   */
  async removeTeamMember(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const userId = parseInt(req.params.userId as string);

      const teamMember = await teamService.removeTeamMember(teamId, userId);
      res.json(teamMember);
    } catch (error: any) {
      if (error.message === 'Team member not found') {
        res.status(404).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /teams/:id/members
   * Lấy danh sách members của team
   */
  async getTeamMembers(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const members = await teamService.getTeamMembers(teamId);
      res.json(members);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }

  // ==================== TEAM MEMBER PERMISSIONS ====================

  /**
   * POST /teams/:id/permissions
   * Thêm permission cho member
   */
  async addPermission(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const data: AddTeamMemberPermissionDto = req.body;

      if (!data.user_id || !data.permission) {
        res.status(400).json({ error: 'user_id and permission are required' });
        return;
      }

      const permission = await teamService.addPermission(teamId, data);
      res.status(201).json(permission);
    } catch (error: any) {
      if (error.message.includes('not found')) {
        res.status(404).json({ error: error.message });
        return;
      }
      if (error.message.includes('Only MENTOR') || error.message.includes('cannot have')) {
        res.status(403).json({ error: error.message });
        return;
      }
      if (error.message.includes('already exists')) {
        res.status(409).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * DELETE /teams/:id/permissions
   * Xóa permission của member
   */
  async removePermission(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const data: RemoveTeamMemberPermissionDto = req.body;

      if (!data.user_id || !data.permission) {
        res.status(400).json({ error: 'user_id and permission are required' });
        return;
      }

      await teamService.removePermission(teamId, data);
      res.status(204).send();
    } catch (error: any) {
      if (error.message.includes('not found')) {
        res.status(404).json({ error: error.message });
        return;
      }
      res.status(500).json({ error: error.message });
    }
  }

  /**
   * GET /teams/:id/permissions
   * Lấy danh sách permissions của team
   */
  async getPermissions(req: Request, res: Response): Promise<void> {
    try {
      const teamId = parseInt(req.params.id as string);
      const permissions = await teamService.getPermissions(teamId);
      res.json(permissions);
    } catch (error: any) {
      res.status(500).json({ error: error.message });
    }
  }
}
