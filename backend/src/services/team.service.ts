import { AppDataSource } from '../config/database';
import { Team } from '../models/team.model';
import { TeamMember, TeamMemberStatus } from '../models/team-member.model';
import { ProjectMember, ProjectRole } from '../models/project-member.model';
import { Project } from '../models/project.model';
import { User, UserRole } from '../models/user.model';
import { mailerTransporter } from '../config/mailer';
import { 
  CreateTeamDto, 
  UpdateTeamDto, 
  AddTeamMemberDto
} from '../dtos/team.dto';
import {
  emitProjectActivityChanged,
  emitTeamMemberUpdated,
  emitTeamUpdated,
} from '../socket/team-realtime.socket';
import { In, ILike } from 'typeorm';
import { ProjectActivityService } from './project-activity.service';
import { notificationService } from './notification.service';
import { NotificationType } from '../models/notification.model';

type AdminProjectMemberView = {
  id: number;
  projectId: number;
  userId: number;
  role: ProjectRole | 'admin';
  joinedAt: Date;
  user: User;
};

export class TeamService {
  private teamRepository = AppDataSource.getRepository(Team);
  private teamMemberRepository = AppDataSource.getRepository(TeamMember);
  private projectMemberRepository = AppDataSource.getRepository(ProjectMember);
  private projectRepository = AppDataSource.getRepository(Project);
  private userRepository = AppDataSource.getRepository(User);

  private async sendRemovedFromTeamEmail(input: {
    projectId: number;
    teamName: string;
    removedUserId: number;
    removedUserEmail?: string | null;
    removedUserName?: string | null;
    actorUserId: number;
  }): Promise<void> {
    const toEmail = input.removedUserEmail?.trim();
    if (!toEmail) {
      return;
    }

    if (!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS)) {
      return;
    }

    try {
      const [project, actorUser] = await Promise.all([
        this.projectRepository.findOne({ where: { id: input.projectId } }),
        this.userRepository.findOne({ where: { id: input.actorUserId } }),
      ]);

      const appName = process.env.APP_NAME || 'Project Management Platform';
      const projectName = project?.name || `Project #${input.projectId}`;
      const actorName = actorUser?.full_name || actorUser?.email || `User #${input.actorUserId}`;
      const removedName = input.removedUserName || toEmail;
      const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@example.com';
      const subject = `[${appName}] Team Membership Updated`;
      const text = [
        `Hello ${removedName},`,
        '',
        `You have been removed from team "${input.teamName}" in project "${projectName}".`,
        `Action by: ${actorName}.`,
        '',
        `If you think this was a mistake, please contact your project owner/mentor.`,
        '',
        `- ${appName}`,
      ].join('\n');

      const html = `
        <div style="font-family: 'Segoe UI', Arial, sans-serif; background:#f3f4f6; padding:24px;">
          <div style="max-width:640px; margin:0 auto; background:#ffffff; border:1px solid #e5e7eb; border-radius:12px; overflow:hidden;">
            <div style="padding:16px 20px; background:linear-gradient(135deg,#0f172a,#1f2937); color:#ffffff;">
              <div style="font-size:12px; opacity:0.85; text-transform:uppercase; letter-spacing:0.08em;">${appName}</div>
              <h2 style="margin:8px 0 0 0; font-size:20px;">Team Membership Updated</h2>
            </div>
            <div style="padding:20px; color:#111827; font-size:14px; line-height:1.6;">
              <p style="margin:0 0 12px 0;">Hello <strong>${removedName}</strong>,</p>
              <p style="margin:0 0 8px 0;">You have been removed from team <strong>${input.teamName}</strong>.</p>
              <p style="margin:0 0 8px 0;">Project: <strong>${projectName}</strong></p>
              <p style="margin:0 0 16px 0;">Action by: <strong>${actorName}</strong></p>
              <p style="margin:0; color:#6b7280;">If you think this was a mistake, please contact your project owner/mentor.</p>
            </div>
          </div>
        </div>
      `;

      await mailerTransporter.sendMail({
        from,
        to: toEmail,
        subject,
        text,
        html,
      });
    } catch (error) {
      console.error('[team] Failed to send removed-from-team email', error);
    }
  }

  private async createRemovedFromTeamNotification(input: {
    removedUserId: number;
    actorUserId: number;
    teamName: string;
    projectId: number;
  }): Promise<void> {
    if (input.actorUserId === input.removedUserId) {
      return;
    }

    const actorUser = await this.userRepository.findOne({ where: { id: input.actorUserId } });
    const actorName = actorUser?.full_name || actorUser?.email || `User #${input.actorUserId}`;

    await notificationService.createNotification({
      userId: input.removedUserId,
      type: NotificationType.JOIN_REQUEST_REJECTED,
      title: `Removed from team: ${input.teamName}`,
      content: `You were removed from team "${input.teamName}" by ${actorName}.`,
      refId: `team-remove:${input.projectId}:${input.removedUserId}`,
      refTable: null,
    });
  }

  private async createAddedToTeamNotification(input: {
    addedUserId: number;
    actorUserId: number;
    teamName: string;
    projectId: number;
  }): Promise<void> {
    if (input.actorUserId === input.addedUserId) {
      return;
    }

    try {
      const actorUser = await this.userRepository.findOne({ where: { id: input.actorUserId } });
      const actorName = actorUser?.full_name || actorUser?.email || `User #${input.actorUserId}`;

      await notificationService.createNotification({
        userId: input.addedUserId,
        type: NotificationType.JOIN_REQUEST_APPROVED,
        title: `Added to team: ${input.teamName}`,
        content: `You were added to team "${input.teamName}" by ${actorName}.`,
        refId: `team-add:${input.projectId}:${input.addedUserId}`,
        refTable: null,
      });
    } catch (error) {
      console.error('[team] Failed to create added-to-team notification', error);
    }
  }

  private async ensureProjectExists(projectId: number): Promise<void> {
    const project = await this.projectRepository.findOne({ where: { id: projectId } });
    if (!project) {
      throw new Error('Project not found');
    }
  }

  private async ensureTeamHasNoActiveOwnerOrMentor(teamId: number): Promise<void> {
    const activeManagerCount = await this.teamMemberRepository
      .createQueryBuilder('tm')
      .innerJoin(Team, 't', 't.id = tm.team_id')
      .innerJoin(
        ProjectMember,
        'pm',
        'pm.projectId = t.project_id AND pm.userId = tm.user_id',
      )
      .where('tm.team_id = :teamId', { teamId })
      .andWhere('tm.status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
      .andWhere('pm.role IN (:...managerRoles)', {
        managerRoles: [ProjectRole.OWNER, ProjectRole.MENTOR],
      })
      .getCount();

    if (activeManagerCount > 0) {
      throw new Error('Cannot delete team with active owner or mentor');
    }
  }

  private async ensureProjectManager(projectId: number, actorUserId: number, message: string): Promise<void> {
    const actorMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: actorUserId,
      },
    });

    const canManage =
      actorMembership &&
      (actorMembership.role === ProjectRole.OWNER || actorMembership.role === ProjectRole.MENTOR);

    if (!canManage) {
      throw new Error(message);
    }
  }

  private async isProjectManager(projectId: number, actorUserId: number): Promise<boolean> {
    const actorMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: actorUserId,
      },
    });

    return Boolean(
      actorMembership &&
      (actorMembership.role === ProjectRole.OWNER || actorMembership.role === ProjectRole.MENTOR),
    );
  }

  private async countActiveMentorsInTeam(projectId: number, teamId: number): Promise<number> {
    return await this.teamMemberRepository
      .createQueryBuilder('team_member')
      .innerJoin(
        ProjectMember,
        'project_member',
        'project_member.projectId = :projectId AND project_member.userId = team_member.user_id',
        { projectId },
      )
      .where('team_member.team_id = :teamId', { teamId })
      .andWhere('team_member.status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
      .andWhere('project_member.role = :mentorRole', { mentorRole: ProjectRole.MENTOR })
      .getCount();
  }

  // ==================== TEAMS ====================
  
  async createTeam(projectId: number, data: CreateTeamDto, actorUserId: number): Promise<Team> {
    await this.ensureProjectManager(projectId, actorUserId, 'Only project owner or mentor can create teams');

    const actorProjectMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: actorUserId,
      },
    });

    if (actorProjectMembership?.role === ProjectRole.MENTOR) {
      const actorActiveTeamMembership = await this.teamMemberRepository
        .createQueryBuilder('tm')
        .innerJoin(Team, 't', 't.id = tm.team_id')
        .where('tm.user_id = :userId', { userId: actorUserId })
        .andWhere('tm.status = :status', { status: TeamMemberStatus.ACTIVE })
        .andWhere('t.project_id = :projectId', { projectId })
        .getOne();

      if (actorActiveTeamMembership) {
        throw new Error('Mentor must leave current team before creating a new team');
      }
    }

    const team = this.teamRepository.create({
      project_id: projectId,
      name: data.name,
    });
    const created = await this.teamRepository.save(team);

    if (actorProjectMembership?.role === ProjectRole.OWNER) {
      if (!data.mentor_user_id) {
        throw new Error('Owner must select a mentor when creating team');
      }

      const mentorProjectMembership = await this.projectMemberRepository.findOne({
        where: {
          projectId,
          userId: data.mentor_user_id,
        },
      });

      if (!mentorProjectMembership || mentorProjectMembership.role !== ProjectRole.MENTOR) {
        throw new Error('Selected user must be a mentor in this project');
      }

      const mentorActiveMembershipInProject = await this.teamMemberRepository
        .createQueryBuilder('team_member')
        .innerJoin(Team, 'team', 'team.id = team_member.team_id')
        .where('team_member.user_id = :userId', { userId: data.mentor_user_id })
        .andWhere('team_member.status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
        .andWhere('team.project_id = :projectId', { projectId })
        .getOne();

      if (mentorActiveMembershipInProject) {
        throw new Error('Selected mentor is already an active member of another team in this project');
      }

      const ownerTeamMember = this.teamMemberRepository.create({
        team_id: created.id,
        user_id: actorUserId,
        status: TeamMemberStatus.ACTIVE,
      });
      await this.teamMemberRepository.save(ownerTeamMember);

      const mentorTeamMember = this.teamMemberRepository.create({
        team_id: created.id,
        user_id: data.mentor_user_id,
        status: TeamMemberStatus.ACTIVE,
      });
      await this.teamMemberRepository.save(mentorTeamMember);

      emitTeamMemberUpdated({
        type: 'added',
        team_id: created.id,
        project_id: created.project_id,
        source: 'team-member',
        occurred_at: new Date().toISOString(),
        data: {
          user_id: actorUserId,
          reason: 'owner-created-team-self-join',
        },
      });

      emitTeamMemberUpdated({
        type: 'added',
        team_id: created.id,
        project_id: created.project_id,
        source: 'team-member',
        occurred_at: new Date().toISOString(),
        data: {
          user_id: data.mentor_user_id,
          reason: 'owner-selected-mentor-on-team-create',
        },
      });
    }

    if (actorProjectMembership?.role === ProjectRole.MENTOR) {
      const mentorTeamMember = this.teamMemberRepository.create({
        team_id: created.id,
        user_id: actorUserId,
        status: TeamMemberStatus.ACTIVE,
      });
      await this.teamMemberRepository.save(mentorTeamMember);

      const ownerProjectMembers = await this.projectMemberRepository.find({
        where: {
          projectId,
          role: ProjectRole.OWNER,
        },
      });

      const ownersToAutoAdd = ownerProjectMembers
        .filter((projectMember) => projectMember.userId !== actorUserId)
        .map((projectMember) =>
          this.teamMemberRepository.create({
            team_id: created.id,
            user_id: projectMember.userId,
            status: TeamMemberStatus.ACTIVE,
          }),
        );

      if (ownersToAutoAdd.length > 0) {
        await this.teamMemberRepository.save(ownersToAutoAdd);
      }

      emitTeamMemberUpdated({
        type: 'added',
        team_id: created.id,
        project_id: created.project_id,
        source: 'team-member',
        occurred_at: new Date().toISOString(),
        data: {
          user_id: actorUserId,
          reason: 'mentor-created-team',
        },
      });

      for (const ownerMember of ownersToAutoAdd) {
        emitTeamMemberUpdated({
          type: 'added',
          team_id: created.id,
          project_id: created.project_id,
          source: 'team-member',
          occurred_at: new Date().toISOString(),
          data: {
            user_id: ownerMember.user_id,
            reason: 'owner-auto-added-on-mentor-team-create',
          },
        });
      }
    }

    emitTeamUpdated({
      type: 'created',
      team_id: created.id,
      project_id: created.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        name: created.name,
      },
    });

    return created;
  }

  async updateTeam(teamId: number, data: UpdateTeamDto, projectId: number, actorUserId: number): Promise<Team> {
    await this.ensureProjectManager(projectId, actorUserId, 'Only project owner or mentor can update teams');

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

    const updated = await this.teamRepository.save(team);

    emitTeamUpdated({
      type: 'updated',
      team_id: updated.id,
      project_id: updated.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        name: updated.name,
      },
    });

    return updated;
  }

  async deleteTeam(teamId: number, projectId: number, actorUserId: number): Promise<void> {
    await this.ensureProjectManager(projectId, actorUserId, 'Only project owner or mentor can delete teams');

    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    await this.ensureTeamHasNoActiveOwnerOrMentor(teamId);

    // 1. Xóa tất cả team_members
    await this.teamMemberRepository.delete({ team_id: teamId });

    // 2. Xóa team
    await this.teamRepository.remove(team);

    emitTeamUpdated({
      type: 'deleted',
      team_id: teamId,
      project_id: team.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        name: team.name,
      },
    });
  }

  async getTeamsByProject(projectId: number, requesterUserId: number): Promise<Team[]> {
    const requesterMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: requesterUserId,
      },
    });

    if (requesterMembership?.role === ProjectRole.OWNER) {
      return await this.teamRepository.find({
        where: { project_id: projectId },
        order: { created_at: 'DESC' },
      });
    }

    return await this.teamRepository
      .createQueryBuilder('team')
      .innerJoin(
        TeamMember,
        'team_member',
        'team_member.team_id = team.id AND team_member.user_id = :requesterUserId AND team_member.status = :activeStatus',
        {
          requesterUserId,
          activeStatus: TeamMemberStatus.ACTIVE,
        },
      )
      .where('team.project_id = :projectId', { projectId })
      .orderBy('team.created_at', 'DESC')
      .getMany();
  }

  async getTeamById(teamId: number): Promise<Team | null> {
    return await this.teamRepository.findOne({ where: { id: teamId } });
  }

  async getAdminProjectMembers(projectId: number): Promise<AdminProjectMemberView[]> {
    await this.ensureProjectExists(projectId);

    const projectMembers = await this.projectMemberRepository.find({
      where: { projectId },
      relations: ['user'],
      order: {
        joinedAt: 'ASC',
      },
    });

    const existingUserIds = new Set(projectMembers.map((member) => member.userId));

    const adminUsers = await this.userRepository.find({
      where: {
        role: UserRole.ADMIN,
        is_active: true,
      },
      order: {
        full_name: 'ASC',
      },
    });

    const adminsOutsideProject = adminUsers
      .filter((user) => !existingUserIds.has(user.id))
      .map((user) => ({
        id: -user.id,
        projectId,
        userId: user.id,
        role: 'admin' as const,
        joinedAt: user.created_at,
        user,
      }));

    return [...projectMembers, ...adminsOutsideProject];
  }

  async getAdminTeamsByProject(projectId: number): Promise<Team[]> {
    await this.ensureProjectExists(projectId);

    return await this.teamRepository.find({
      where: { project_id: projectId },
      order: { created_at: 'DESC' },
    });
  }

  async createTeamAsAdmin(projectId: number, data: CreateTeamDto, actorUserId: number): Promise<Team> {
    await this.ensureProjectExists(projectId);

    const team = this.teamRepository.create({
      project_id: projectId,
      name: data.name,
    });
    const created = await this.teamRepository.save(team);

    emitTeamUpdated({
      type: 'created',
      team_id: created.id,
      project_id: created.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        name: created.name,
      },
    });

    await ProjectActivityService.log({
      projectId: created.project_id,
      userId: actorUserId,
      type: 'UPDATE_PROJECT',
      entityType: 'TEAM',
      entityId: String(created.id),
      description: JSON.stringify({
        team_id: created.id,
        team_name: created.name,
        source: 'admin',
      }),
    });

    return created;
  }

  async updateTeamAsAdmin(teamId: number, data: UpdateTeamDto, projectId: number, actorUserId: number): Promise<Team> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    if (data.name) {
      team.name = data.name;
    }

    const updated = await this.teamRepository.save(team);

    emitTeamUpdated({
      type: 'updated',
      team_id: updated.id,
      project_id: updated.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        name: updated.name,
      },
    });

    await ProjectActivityService.log({
      projectId: updated.project_id,
      userId: actorUserId,
      type: 'UPDATE_PROJECT',
      entityType: 'TEAM',
      entityId: String(updated.id),
      description: JSON.stringify({
        team_id: updated.id,
        team_name: updated.name,
        source: 'admin',
      }),
    });

    return updated;
  }

  async deleteTeamAsAdmin(teamId: number, projectId: number, actorUserId: number): Promise<void> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    await this.ensureTeamHasNoActiveOwnerOrMentor(teamId);

    await this.teamMemberRepository.delete({ team_id: teamId });
    await this.teamRepository.remove(team);

    emitTeamUpdated({
      type: 'deleted',
      team_id: teamId,
      project_id: team.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        name: team.name,
      },
    });

    await ProjectActivityService.log({
      projectId: team.project_id,
      userId: actorUserId,
      type: 'UPDATE_PROJECT',
      entityType: 'TEAM',
      entityId: String(teamId),
      description: JSON.stringify({
        team_id: teamId,
        team_name: team.name,
        source: 'admin',
      }),
    });
  }

  async getTeamMembersAsAdmin(projectId: number, teamId: number): Promise<TeamMember[]> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    return await this.teamMemberRepository.find({
      where: {
        team_id: teamId,
        status: TeamMemberStatus.ACTIVE,
      },
      relations: ['user'],
      order: { joined_at: 'ASC' },
    });
  }

  async addTeamMemberAsAdmin(projectId: number, teamId: number, data: AddTeamMemberDto, actorUserId: number): Promise<TeamMember> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    const targetUser = await this.userRepository.findOne({
      where: { id: data.user_id },
    });

    if (!targetUser) {
      throw new Error('User not found');
    }

    let projectMember = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: data.user_id,
      },
    });

    if (!projectMember && targetUser.role === UserRole.ADMIN) {
      projectMember = this.projectMemberRepository.create({
        projectId,
        userId: data.user_id,
        role: ProjectRole.VIEWER,
      });
      await this.projectMemberRepository.save(projectMember);
    }

    if (!projectMember) {
      throw new Error('User must be a project member before joining team');
    }

    const activeMentorCountInTeam = await this.countActiveMentorsInTeam(projectId, teamId);
    if (activeMentorCountInTeam === 0 && projectMember.role !== ProjectRole.MENTOR) {
      throw new Error('This team has no mentor. Please assign a mentor first.');
    }

    // Owner co the tham gia nhieu team; role con lai chi active trong 1 team/project.
    if (projectMember.role !== ProjectRole.OWNER) {
      const activeMembershipInProject = await this.teamMemberRepository
        .createQueryBuilder('team_member')
        .innerJoin(Team, 'team', 'team.id = team_member.team_id')
        .where('team_member.user_id = :userId', { userId: data.user_id })
        .andWhere('team_member.status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
        .andWhere('team.project_id = :projectId', { projectId })
        .getOne();

      if (activeMembershipInProject && activeMembershipInProject.team_id !== teamId) {
        throw new Error('User is already an active member of another team in this project');
      }
    }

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

    const teamMember = this.teamMemberRepository.create({
      team_id: teamId,
      user_id: data.user_id,
      status: TeamMemberStatus.ACTIVE,
    });

    const created = await this.teamMemberRepository.save(teamMember);

    emitProjectActivityChanged({
      type: 'changed',
      team_id: team.id,
      project_id: team.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        reason: 'team-member-added',
        team_member_id: created.id,
        user_id: data.user_id,
      },
    });

    emitTeamMemberUpdated({
      type: 'added',
      team_id: teamId,
      project_id: team.project_id,
      source: 'team-member',
      occurred_at: new Date().toISOString(),
      data: {
        user_id: data.user_id,
      },
    });

    await ProjectActivityService.log({
      projectId: team.project_id,
      userId: actorUserId,
      type: 'ADD_TEAM_MEMBER',
      entityType: 'TEAM_MEMBER',
      entityId: String(created.id),
      description: JSON.stringify({
        user_id: data.user_id,
        team_id: team.id,
        team_name: team.name,
        source: 'admin',
      }),
    });

    await this.createAddedToTeamNotification({
      addedUserId: data.user_id,
      actorUserId,
      teamName: team.name,
      projectId: team.project_id,
    });

    return created;
  }

  async removeTeamMemberAsAdmin(projectId: number, teamId: number, userId: number, actorUserId: number): Promise<TeamMember> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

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

    const targetProjectMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId,
      },
    });
    const isRemovingMentor = targetProjectMembership?.role === ProjectRole.MENTOR;

    teamMember.status = TeamMemberStatus.REMOVED;
    teamMember.left_at = new Date();
    const updated = await this.teamMemberRepository.save(teamMember);

    const removedUser = await this.userRepository.findOne({ where: { id: userId } });

    emitProjectActivityChanged({
      type: 'changed',
      team_id: team.id,
      project_id: team.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        reason: 'team-member-removed',
        team_member_id: updated.id,
        user_id: userId,
      },
    });

    emitTeamMemberUpdated({
      type: 'removed',
      team_id: teamId,
      project_id: team.project_id,
      source: 'team-member',
      occurred_at: new Date().toISOString(),
      data: {
        user_id: userId,
      },
    });

    const adminRemoveSideEffects: Promise<unknown>[] = [
      ProjectActivityService.log({
        projectId: team.project_id,
        userId: actorUserId,
        type: 'REMOVE_TEAM_MEMBER',
        entityType: 'TEAM_MEMBER',
        entityId: String(updated.id),
        description: JSON.stringify({
          user_id: userId,
          team_id: team.id,
          team_name: team.name,
          source: 'admin',
          team_status_after: isRemovingMentor ? 'NO_MENTOR_CHECK_PENDING' : undefined,
        }),
      }),
      this.createRemovedFromTeamNotification({
        removedUserId: userId,
        actorUserId,
        teamName: team.name,
        projectId: team.project_id,
      }),
    ];

    if (actorUserId !== userId) {
      adminRemoveSideEffects.push(
        this.sendRemovedFromTeamEmail({
          projectId: team.project_id,
          teamName: team.name,
          removedUserId: userId,
          removedUserEmail: removedUser?.email,
          removedUserName: removedUser?.full_name,
          actorUserId,
        }),
      );
    }

    void Promise.allSettled(adminRemoveSideEffects).then((results) => {
      const failedCount = results.filter((item) => item.status === 'rejected').length;
      if (failedCount > 0) {
        console.warn(`[team] ${failedCount} async side-effect(s) failed after removeTeamMemberAsAdmin`);
      }
    });

    if (isRemovingMentor) {
      const activeMentorCountAfterRemove = await this.countActiveMentorsInTeam(projectId, teamId);

      if (activeMentorCountAfterRemove === 0) {
        emitTeamUpdated({
          type: 'updated',
          team_id: teamId,
          project_id: team.project_id,
          source: 'team',
          occurred_at: new Date().toISOString(),
          data: {
            name: team.name,
            status: 'NO_MENTOR',
            reason: 'admin-force-remove-last-mentor',
          },
        });

        void ProjectActivityService.log({
          projectId: team.project_id,
          userId: actorUserId,
          type: 'UPDATE_PROJECT',
          entityType: 'TEAM',
          entityId: String(team.id),
          description: JSON.stringify({
            team_id: team.id,
            team_name: team.name,
            status: 'NO_MENTOR',
            reason: 'admin-force-remove-last-mentor',
            source: 'admin',
          }),
        });
      }
    }

    return updated;
  }

  // ==================== TEAM MEMBERS ====================

  async addTeamMember(projectId: number, teamId: number, data: AddTeamMemberDto, actorUserId: number): Promise<TeamMember> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Kiểm tra người thao tác phải là owner/mentor của project
    const actorMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: actorUserId,
      },
    });

    const canManage =
      actorMembership &&
      (actorMembership.role === ProjectRole.OWNER || actorMembership.role === ProjectRole.MENTOR);

    if (!canManage) {
      throw new Error('Only project owner or mentor can add team members');
    }

    // 3.1 Mentor chi duoc them member trong chinh team mentor dang active.
    // Owner co the them member vao moi team trong project.
    if (actorMembership.role === ProjectRole.MENTOR) {
      const actorActiveTeamMemberships = await this.teamMemberRepository
        .createQueryBuilder('tm')
        .innerJoin(Team, 't', 't.id = tm.team_id')
        .where('tm.user_id = :userId', { userId: actorUserId })
        .andWhere('tm.status = :status', { status: TeamMemberStatus.ACTIVE })
        .andWhere('t.project_id = :projectId', { projectId })
        .getMany();

      const actorActiveTeamIds = new Set(actorActiveTeamMemberships.map((membership) => membership.team_id));

      if (actorActiveTeamIds.size === 0) {
        if (data.user_id !== actorUserId) {
          throw new Error('Mentor must join a team before managing other members');
        }
      } else if (!actorActiveTeamIds.has(teamId)) {
        throw new Error('Mentor can only manage members in their own team');
      }
    }

    // 4. Kiểm tra user có thuộc project không
    const projectMember = await this.projectMemberRepository.findOne({
      where: {
        projectId: projectId,
        userId: data.user_id,
      },
    });

    if (!projectMember) {
      throw new Error('User must be a project member before joining team');
    }

    const activeMentorCountInTeam = await this.countActiveMentorsInTeam(projectId, teamId);
    if (activeMentorCountInTeam === 0 && projectMember.role !== ProjectRole.MENTOR) {
      throw new Error('This team has no mentor. Please assign a mentor first.');
    }

    // 5.1 Kiểm tra user đã active ở team khác trong CUNG project chưa
    // Rule: Owner co the active o nhieu team trong cung project.
    // Mentor/Developer/Viewer chi active trong 1 team/project.
    if (projectMember.role !== ProjectRole.OWNER) {
      const activeMembershipInProject = await this.teamMemberRepository
        .createQueryBuilder('team_member')
        .innerJoin(Team, 'team', 'team.id = team_member.team_id')
        .where('team_member.user_id = :userId', { userId: data.user_id })
        .andWhere('team_member.status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
        .andWhere('team.project_id = :projectId', { projectId })
        .getOne();

      if (activeMembershipInProject && activeMembershipInProject.team_id !== teamId) {
        throw new Error('User is already an active member of another team in this project');
      }
    }

    // 5. Kiểm tra user đã có trong team với status Active chưa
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

    // 6. Note: UNIQUE constraint đã bị remove, có thể có nhiều records cho cùng (team_id, user_id)
    // Tạo team member mới mỗi lần user join
    const teamMember = this.teamMemberRepository.create({
      team_id: teamId,
      user_id: data.user_id,
      status: TeamMemberStatus.ACTIVE,
    });

    const created = await this.teamMemberRepository.save(teamMember);

    const targetMember = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: data.user_id,
      },
      relations: ['user'],
    });
    const targetName = targetMember?.user?.full_name || null;
    const targetEmail = targetMember?.user?.email || null;
    await ProjectActivityService.log({
      projectId: team.project_id,
      userId: actorUserId,
      type: 'ADD_TEAM_MEMBER',
      entityType: 'TEAM_MEMBER',
      entityId: String(created.id),
      description: JSON.stringify({
        user_id: data.user_id,
        team_id: team.id,
        team_name: team.name,
        target_user: {
          id: data.user_id,
          name: targetName,
          email: targetEmail,
        },
      }),
    });

    await this.createAddedToTeamNotification({
      addedUserId: data.user_id,
      actorUserId,
      teamName: team.name,
      projectId: team.project_id,
    });

    emitProjectActivityChanged({
      type: 'changed',
      team_id: team.id,
      project_id: team.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        reason: 'team-member-added',
        team_member_id: created.id,
        user_id: data.user_id,
      },
    });

    emitTeamMemberUpdated({
      type: 'added',
      team_id: teamId,
      project_id: team.project_id,
      source: 'team-member',
      occurred_at: new Date().toISOString(),
      data: {
        user_id: data.user_id,
      },
    });

    return created;
  }

  async removeTeamMember(projectId: number, teamId: number, userId: number, actorUserId: number): Promise<TeamMember> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Kiểm tra người thao tác phải là owner/mentor của project
    const actorMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: actorUserId,
      },
    });

    const canManage =
      actorMembership &&
      (actorMembership.role === ProjectRole.OWNER || actorMembership.role === ProjectRole.MENTOR);

    if (!canManage) {
      throw new Error('Only project owner or mentor can remove team members');
    }

    // 4. Mentor bắt buộc phải là thành viên active trong chính team này.
    // Owner có thể xóa member dù không tham gia team.
    if (actorMembership.role === ProjectRole.MENTOR) {
      const actorTeamMembership = await this.teamMemberRepository.findOne({
        where: {
          team_id: teamId,
          user_id: actorUserId,
          status: TeamMemberStatus.ACTIVE,
        },
      });

      if (!actorTeamMembership) {
        throw new Error('Only active team members can remove members from this team');
      }
    }

    // 5. Không cho tự xóa chính mình
    if (actorUserId === userId) {
      throw new Error('You cannot remove yourself from team');
    }

    // 6. Tìm team member active cần bị remove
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

    // 7. Áp dụng hierarchy role khi remove
    const targetMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId,
      },
    });

    if (!targetMembership) {
      throw new Error('Target user is not a project member');
    }

    if (actorMembership.role === ProjectRole.MENTOR) {
      if (targetMembership.role === ProjectRole.MENTOR || targetMembership.role === ProjectRole.OWNER) {
        throw new Error('Mentor cannot remove mentor or owner');
      }
    }

    if (actorMembership.role === ProjectRole.OWNER && targetMembership.role === ProjectRole.OWNER) {
      throw new Error('Owner cannot remove owner');
    }

    // 8. Owner cannot remove the last mentor in a team
    if (targetMembership.role === ProjectRole.MENTOR) {
      const activeMentorCountInTeam = await this.teamMemberRepository
        .createQueryBuilder('team_member')
        .innerJoin(
          ProjectMember,
          'project_member',
          'project_member.projectId = :projectId AND project_member.userId = team_member.user_id',
          { projectId },
        )
        .where('team_member.team_id = :teamId', { teamId })
        .andWhere('team_member.status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
        .andWhere('project_member.role = :mentorRole', { mentorRole: ProjectRole.MENTOR })
        .getCount();

      if (activeMentorCountInTeam <= 1) {
        throw new Error('Cannot remove the last mentor from this team');
      }
    }

    teamMember.status = TeamMemberStatus.REMOVED;
    teamMember.left_at = new Date();
    const updated = await this.teamMemberRepository.save(teamMember);

    const targetMember = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId,
      },
      relations: ['user'],
    });
    const targetName = targetMember?.user?.full_name || null;
    const targetEmail = targetMember?.user?.email || null;
    const removeSideEffects: Promise<unknown>[] = [
      ProjectActivityService.log({
        projectId: team.project_id,
        userId: actorUserId,
        type: 'REMOVE_TEAM_MEMBER',
        entityType: 'TEAM_MEMBER',
        entityId: String(updated.id),
        description: JSON.stringify({
          user_id: userId,
          team_id: team.id,
          team_name: team.name,
          target_user: {
            id: userId,
            name: targetName,
            email: targetEmail,
          },
          previous_status: TeamMemberStatus.ACTIVE,
          next_status: TeamMemberStatus.REMOVED,
        }),
      }),
      this.createRemovedFromTeamNotification({
        removedUserId: userId,
        actorUserId,
        teamName: team.name,
        projectId: team.project_id,
      }),
    ];

    if (actorUserId !== userId) {
      removeSideEffects.push(
        this.sendRemovedFromTeamEmail({
          projectId: team.project_id,
          teamName: team.name,
          removedUserId: userId,
          removedUserEmail: targetEmail,
          removedUserName: targetName,
          actorUserId,
        }),
      );
    }

    void Promise.allSettled(removeSideEffects).then((results) => {
      const failedCount = results.filter((item) => item.status === 'rejected').length;
      if (failedCount > 0) {
        console.warn(`[team] ${failedCount} async side-effect(s) failed after removeTeamMember`);
      }
    });

    emitProjectActivityChanged({
      type: 'changed',
      team_id: team.id,
      project_id: team.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        reason: 'team-member-removed',
        team_member_id: updated.id,
        user_id: userId,
      },
    });

    emitTeamMemberUpdated({
      type: 'removed',
      team_id: teamId,
      project_id: team.project_id,
      source: 'team-member',
      occurred_at: new Date().toISOString(),
      data: {
        user_id: userId,
      },
    });

    return updated;
  }

  async getTeamMembers(projectId: number, teamId: number, requesterUserId: number): Promise<TeamMember[]> {
    // 1. Kiểm tra team có tồn tại không
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    // 2. Verify team thuộc đúng project
    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    // 3. Check if requester is admin - admins can access any team
    const requester = await this.userRepository.findOne({ where: { id: requesterUserId } });
    if (requester?.role === UserRole.ADMIN) {
      // Admin users can access team members without team membership
      return await this.teamMemberRepository.find({
        where: {
          team_id: teamId,
          status: TeamMemberStatus.ACTIVE,
        },
        relations: ['user'],
        order: { joined_at: 'ASC' },
      });
    }

    const canManage = await this.isProjectManager(projectId, requesterUserId);

    // 4. Owner/Mentor xem được tất cả, còn lại phải là active member trong team
    if (!canManage) {
      const requesterMembership = await this.teamMemberRepository.findOne({
        where: {
          team_id: teamId,
          user_id: requesterUserId,
          status: TeamMemberStatus.ACTIVE,
        },
      });

      if (!requesterMembership) {
        throw new Error('Forbidden: team members only');
      }
    }

    // 5. Lấy danh sách members active + thông tin user
    return await this.teamMemberRepository.find({
      where: {
        team_id: teamId,
        status: TeamMemberStatus.ACTIVE,
      },
      relations: ['user'],
      order: { joined_at: 'ASC' },
    });
  }

  async getOccupiedMemberUserIds(projectId: number, teamId: number, requesterUserId: number): Promise<number[]> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    const requesterProjectMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: requesterUserId,
      },
    });

    const canManage =
      requesterProjectMembership &&
      (requesterProjectMembership.role === ProjectRole.OWNER || requesterProjectMembership.role === ProjectRole.MENTOR);

    if (!canManage) {
      throw new Error('Only project owner or mentor can view occupied team members');
    }

    if (requesterProjectMembership.role === ProjectRole.MENTOR) {
      const requesterTeamMembership = await this.teamMemberRepository.findOne({
        where: {
          team_id: teamId,
          user_id: requesterUserId,
          status: TeamMemberStatus.ACTIVE,
        },
      });

      if (!requesterTeamMembership) {
        throw new Error('Mentor can only manage members in their own team');
      }
    }

    const occupiedRows = await this.teamMemberRepository
      .createQueryBuilder('team_member')
      .select('DISTINCT team_member.user_id', 'user_id')
      .innerJoin(Team, 'team', 'team.id = team_member.team_id')
      .innerJoin(
        ProjectMember,
        'project_member',
        'project_member.projectId = :projectId AND project_member.userId = team_member.user_id',
        { projectId },
      )
      .where('team.project_id = :projectId', { projectId })
      .andWhere('team_member.team_id <> :teamId', { teamId })
      .andWhere('team_member.status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
      .andWhere('project_member.role <> :ownerRole', { ownerRole: ProjectRole.OWNER })
      .getRawMany<{ user_id: string | number }>();

    return occupiedRows
      .map((row) => Number(row.user_id))
      .filter((userId) => Number.isInteger(userId) && userId > 0);
  }

  async leaveTeam(projectId: number, teamId: number, actorUserId: number, successorUserId?: number): Promise<TeamMember> {
    const team = await this.teamRepository.findOne({ where: { id: teamId } });
    if (!team) {
      throw new Error('Team not found');
    }

    if (team.project_id !== projectId) {
      throw new Error('Team does not belong to this project');
    }

    const actorMembership = await this.teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: actorUserId,
        status: TeamMemberStatus.ACTIVE,
      },
    });

    if (!actorMembership) {
      throw new Error('Active team member not found');
    }

    const actorProjectMembership = await this.projectMemberRepository.findOne({
      where: {
        projectId,
        userId: actorUserId,
      },
    });

    if (actorProjectMembership?.role === ProjectRole.MENTOR) {
      const activeMentorCountInTeam = await this.teamMemberRepository
        .createQueryBuilder('team_member')
        .innerJoin(
          ProjectMember,
          'project_member',
          'project_member.projectId = :projectId AND project_member.userId = team_member.user_id',
          { projectId },
        )
        .where('team_member.team_id = :teamId', { teamId })
        .andWhere('team_member.status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
        .andWhere('project_member.role = :mentorRole', { mentorRole: ProjectRole.MENTOR })
        .getCount();

      if (activeMentorCountInTeam <= 1) {
        if (!successorUserId) {
          throw new Error('Please select a successor mentor before leaving team');
        }

        if (successorUserId === actorUserId) {
          throw new Error('Successor mentor must be a different user');
        }

        const successorTeamMembership = await this.teamMemberRepository.findOne({
          where: {
            team_id: teamId,
            user_id: successorUserId,
            status: TeamMemberStatus.ACTIVE,
          },
        });

        if (!successorTeamMembership) {
          throw new Error('Successor mentor must be an active member of this team');
        }

        const successorProjectMembership = await this.projectMemberRepository.findOne({
          where: {
            projectId,
            userId: successorUserId,
          },
        });

        if (!successorProjectMembership) {
          throw new Error('Successor mentor must be a project member');
        }

        if (successorProjectMembership.role === ProjectRole.OWNER) {
          throw new Error('Owner cannot be assigned as successor mentor');
        }

        if (successorProjectMembership.role !== ProjectRole.MENTOR) {
          successorProjectMembership.role = ProjectRole.MENTOR;
          await this.projectMemberRepository.save(successorProjectMembership);
        }

        await ProjectActivityService.log({
          projectId: team.project_id,
          userId: actorUserId,
          type: 'UPDATE_PROJECT',
          entityType: 'TEAM_MEMBER',
          entityId: String(successorUserId),
          description: JSON.stringify({
            team_id: team.id,
            team_name: team.name,
            action: 'mentor-transfer-before-leave',
            from_user_id: actorUserId,
            to_user_id: successorUserId,
          }),
        });

        if (actorProjectMembership.role === ProjectRole.MENTOR) {
          actorProjectMembership.role = ProjectRole.DEVELOPER;
          await this.projectMemberRepository.save(actorProjectMembership);

          await ProjectActivityService.log({
            projectId: team.project_id,
            userId: actorUserId,
            type: 'UPDATE_PROJECT',
            entityType: 'TEAM_MEMBER',
            entityId: String(actorUserId),
            description: JSON.stringify({
              team_id: team.id,
              team_name: team.name,
              action: 'mentor-demoted-after-handover',
              from_role: ProjectRole.MENTOR,
              to_role: ProjectRole.DEVELOPER,
            }),
          });
        }
      }
    }

    actorMembership.status = TeamMemberStatus.REMOVED;
    actorMembership.left_at = new Date();
    const updated = await this.teamMemberRepository.save(actorMembership);

    emitProjectActivityChanged({
      type: 'changed',
      team_id: team.id,
      project_id: team.project_id,
      source: 'team',
      occurred_at: new Date().toISOString(),
      data: {
        reason: 'team-member-left',
        team_member_id: updated.id,
        user_id: actorUserId,
      },
    });

    emitTeamMemberUpdated({
      type: 'removed',
      team_id: teamId,
      project_id: team.project_id,
      source: 'team-member',
      occurred_at: new Date().toISOString(),
      data: {
        user_id: actorUserId,
        reason: 'self-leave',
      },
    });

    return updated;
  }

  async getTeamMemberById(teamMemberId: number): Promise<TeamMember | null> {
    return await this.teamMemberRepository.findOne({
      where: { id: teamMemberId, status: TeamMemberStatus.ACTIVE },
    });
  }

  async searchTeams(userId: number, query: string, limit: number = 10) {
    const sanitizedQuery = String(query || '').trim();
    if (sanitizedQuery.length < 2) {
      return [];
    }

    // Get projects user is member of
    const userMemberships = await this.projectMemberRepository.find({
      where: { userId },
    });

    const userProjectIds = userMemberships.map((m) => m.projectId);

    if (userProjectIds.length === 0) {
      return [];
    }

    // Search teams in those projects
    const teams = await this.teamRepository.find({
      where: {
        project_id: In(userProjectIds),
        name: ILike(`%${sanitizedQuery}%`),
      },
      take: limit,
    });

    return teams.map((team) => ({
      id: team.id,
      name: team.name,
      project_id: team.project_id,
      type: 'team' as const,
    }));
  }
}
