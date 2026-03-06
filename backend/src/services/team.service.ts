import { AppDataSource } from '../config/database';
import { Team } from '../models/team.model';
import { TeamMember, TeamMemberRole } from '../models/team-member.model';
import { TeamMemberPermission, TeamPermission } from '../models/team-member-permission.model';
import { ProjectMember } from '../models/project-member.model';
import { IsNull } from 'typeorm';
import { 
  CreateTeamDto, 
  UpdateTeamDto, 
  AddTeamMemberDto, 
  UpdateTeamMemberRoleDto,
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

  async updateTeam(teamId: number, data: UpdateTeamDto, projectId?: number): Promise<Team> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // Debug log
    console.log('🔍 Debug Info:');
    console.log('  Team ID:', teamId);
    console.log('  Team belongs to project_id:', team.project_id);
    console.log('  User provided project_id:', projectId);

    // Nếu truyền projectId, verify team thuộc đúng project
    if (projectId !== undefined && team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    if (data.name) {
      team.name = data.name;
    }

    return await this.teamRepository.save(team);
  }

  async deleteTeam(teamId: number, projectId?: number): Promise<void> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // Nếu truyền projectId, verify team thuộc đúng project
    if (projectId !== undefined && team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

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

  async addTeamMember(teamId: number, data: AddTeamMemberDto): Promise<TeamMember> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Kiểm tra user có thuộc project không
    const projectMember = await this.projectMemberRepository.findOne({
      where: {
        project_id: team.project_id,
        user_id: data.user_id,
      },
    });

    if (!projectMember) {
      throw new Error('User must be a project member before joining team');
    }

    // 3. Kiểm tra user đã có trong team chưa (unique constraint sẽ tự check, nhưng ta check trước để báo lỗi rõ ràng hơn)
    const existingMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: data.user_id,
        left_at: IsNull(), // Chỉ check những user đang active
      },
    });

    if (existingMember) {
      throw new Error('User is already a member of this team');
    }

    // 4. Tạo team member mới
    const teamMember = this.teamMemberRepository.create({
      team_id: teamId,
      user_id: data.user_id,
      role: data.role,
    });

    return await this.teamMemberRepository.save(teamMember);
  }

  async updateTeamMemberRole(teamId: number, userId: number, data: UpdateTeamMemberRoleDto): Promise<TeamMember> {
    const teamMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: userId,
        left_at: IsNull(),
      },
    });

    if (!teamMember) {
      throw new Error('Team member not found');
    }

    teamMember.role = data.role;
    return await this.teamMemberRepository.save(teamMember);
  }

  async removeTeamMember(teamId: number, userId: number): Promise<TeamMember> {
    const teamMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: userId,
        left_at: IsNull(),
      },
    });

    if (!teamMember) {
      throw new Error('Team member not found');
    }

    teamMember.left_at = new Date();
    return await this.teamMemberRepository.save(teamMember);
  }

  async getTeamMembers(teamId: number): Promise<TeamMember[]> {
    return await this.teamMemberRepository.find({
      where: {
        team_id: teamId,
        left_at: IsNull(), // Chỉ lấy những member đang active
      },
      order: { joined_at: 'ASC' },
    });
  }

  async getTeamMemberById(teamMemberId: number): Promise<TeamMember | null> {
    return await this.teamMemberRepository.findOne({
      where: { id: teamMemberId, left_at: IsNull() },
    });
  }

  // ==================== TEAM MEMBER PERMISSIONS ====================

  async addPermission(teamId: number, data: AddTeamMemberPermissionDto): Promise<TeamMemberPermission> {
    // 1. Tìm team member
    const teamMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: data.user_id,
        left_at: IsNull(),
      },
    });

    if (!teamMember) {
      throw new Error('Team member not found');
    }

    // 2. Chỉ MENTOR mới được cấp quyền
    if (teamMember.role !== TeamMemberRole.MENTOR) {
      throw new Error('Only MENTOR can be granted permissions');
    }

    // 3. Không cho MANAGE_INTERN permission cho MENTOR (rule)
    // Note: INTERN không thể có permission vì đã bị block ở bước 2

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

  async removePermission(teamId: number, data: RemoveTeamMemberPermissionDto): Promise<void> {
    // 1. Tìm team member
    const teamMember = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: data.user_id,
        left_at: IsNull(),
      },
    });

    if (!teamMember) {
      throw new Error('Team member not found');
    }

    // 2. Tìm và xóa permission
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

  async getPermissions(teamId: number): Promise<any[]> {
    // Lấy tất cả team members và permissions của họ
    const teamMembers = await this.teamMemberRepository.find({
      where: {
        team_id: teamId,
        left_at: IsNull(),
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
        role: member.role,
        permissions: permissions.map(p => p.permission),
      });
    }

    return result;
  }
}
