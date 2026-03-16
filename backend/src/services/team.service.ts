import { AppDataSource } from '../config/database';
import { Team } from '../models/team.model';
import { TeamMember, TeamMemberStatus } from '../models/team-member.model';
import { TeamMemberPermission, TeamPermission } from '../models/team-member-permission.model';
import { ProjectMember } from '../models/project-member.model';
import { 
  CreateTeamDto, 
  UpdateTeamDto, 
  AddTeamMemberDto, 
  AddTeamMemberPermissionDto,
  RemoveTeamMemberPermissionDto
} from '../dtos/team.dto';

export class TeamService {
  private teamRepository = AppDataSource.getRepository(Team);
  private teamMemberRepository = AppDataSource.getRepository(TeamMember);
  private teamMemberPermissionRepository = AppDataSource.getRepository(TeamMemberPermission);
  private projectMemberRepository = AppDataSource.getRepository(ProjectMember);

  // ==================== TEAMS ====================
  
  async createTeam(projectId: number, data: CreateTeamDto): Promise<Team> {
    const team = this.teamRepository.create({
      project_id: projectId,
      name: data.name,
    });
    return await this.teamRepository.save(team);
  }

  async updateTeam(teamId: number, data: UpdateTeamDto, projectId: number): Promise<Team> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    if (data.name) {
      team.name = data.name;
    }

    return await this.teamRepository.save(team);
  }

  async deleteTeam(teamId: number, projectId: number): Promise<void> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 1. Xóa tất cả team_member_permissions trước
    const teamMembers = await this.teamMemberRepository.find({
      where: { team_id: teamId }
    });
    
    for (const member of teamMembers) {
      await this.teamMemberPermissionRepository.delete({
        team_member_id: member.id
      });
    }

    // 2. Xóa tất cả team_members
    await this.teamMemberRepository.delete({ team_id: teamId });

    // 3. Cuối cùng mới xóa team
    await this.teamRepository.remove(team);
  }

  async getTeamsByProject(projectId: number): Promise<Team[]> {
    return await this.teamRepository.find({
      where: { project_id: projectId },
      order: { created_at: 'DESC' }
    });
  }

  async getTeamById(teamId: number): Promise<Team | null> {
    return await this.teamRepository.findOne({ where: { id: teamId } });
  }

  // ==================== TEAM MEMBERS ====================

  async addTeamMember(projectId: number, teamId: number, data: AddTeamMemberDto): Promise<TeamMember> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Kiểm tra user có thuộc project không
    const projectMember = await this.projectMemberRepository.findOne({
      where: {
        projectId: projectId,
        userId: data.user_id,
      },
    });

    if (!projectMember) {
      throw new Error('User must be a project member before joining team');
    }

    // 4. Kiểm tra user đã có trong team với status Active chưa
    const activeExistingMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: data.user_id,
        status: TeamMemberStatus.ACTIVE,
      },
    });

    if (activeExistingMember) {
      throw new Error('User is already an active member of this team');
    }

    // 5. Note: UNIQUE constraint đã bị remove, có thể có nhiều records cho cùng (team_id, user_id)
    // Tạo team member mới mỗi lần user join
    const teamMember = this.teamMemberRepository.create({
      team_id: teamId,
      user_id: data.user_id,
      status: TeamMemberStatus.ACTIVE,
    });

    return await this.teamMemberRepository.save(teamMember);
  }

  async removeTeamMember(projectId: number, teamId: number, userId: number): Promise<TeamMember> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Tìm team member active
    const teamMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: userId,
        status: TeamMemberStatus.ACTIVE,
      },
    });

    if (!teamMember) {
      throw new Error('Active team member not found');
    }

    teamMember.status = TeamMemberStatus.REMOVED;
    teamMember.left_at = new Date();
    return await this.teamMemberRepository.save(teamMember);
  }

  async getTeamMembers(projectId: number, teamId: number): Promise<TeamMember[]> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Lấy danh sách members active
    return await this.teamMemberRepository.find({
      where: {
        team_id: teamId,
        status: TeamMemberStatus.ACTIVE,
      },
      order: { joined_at: 'ASC' },
    });
  }

  async getTeamMemberById(teamMemberId: number): Promise<TeamMember | null> {
    return await this.teamMemberRepository.findOne({
      where: { id: teamMemberId, status: TeamMemberStatus.ACTIVE },
    });
  }

  // ==================== TEAM MEMBER PERMISSIONS ====================

  async addPermission(projectId: number, teamId: number, data: AddTeamMemberPermissionDto): Promise<TeamMemberPermission> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Tìm team member active
    const teamMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: data.user_id,
        status: TeamMemberStatus.ACTIVE,
      },
    });

    if (!teamMember) {
      throw new Error('Active team member not found');
    }

    // 4. Kiểm tra permission đã tồn tại chưa
    const existingPermission = await this.teamMemberPermissionRepository.findOne({
      where: {
        team_member_id: teamMember.id,
        permission: data.permission,
      },
    });

    if (existingPermission) {
      throw new Error('Permission already exists');
    }

    // 5. Tạo permission mới
    const permission = this.teamMemberPermissionRepository.create({
      team_member_id: teamMember.id,
      permission: data.permission,
    });

    return await this.teamMemberPermissionRepository.save(permission);
  }

  async removePermission(projectId: number, teamId: number, data: RemoveTeamMemberPermissionDto): Promise<void> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Tìm team member active
    const teamMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: data.user_id,
        status: TeamMemberStatus.ACTIVE,
      },
    });

    if (!teamMember) {
      throw new Error('Active team member not found');
    }

    // 4. Tìm và xóa permission
    const permission = await this.teamMemberPermissionRepository.findOne({
      where: {
        team_member_id: teamMember.id,
        permission: data.permission,
      },
    });

    if (!permission) {
      throw new Error('Permission not found');
    }

    await this.teamMemberPermissionRepository.remove(permission);
  }

  async getPermissions(projectId: number, teamId: number): Promise<any[]> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Lấy tất cả team members active và permissions của họ
    const teamMembers = await this.teamMemberRepository.find({
      where: {
        team_id: teamId,
        status: TeamMemberStatus.ACTIVE,
      },
    });

    const result = [];
    for (const member of teamMembers) {
      const permissions = await this.teamMemberPermissionRepository.find({
        where: {
          team_member_id: member.id,
        },
      });

      result.push({
        team_member_id: member.id,
        user_id: member.user_id,
        permissions: permissions.map(p => p.permission),
      });
    }

    return result;
  }
}
