import { AppDataSource } from '../config/database';
import { TaskHistory } from '../models/task-history.model';
import { ProjectActivity } from '../models/project-activity.model';
import { User, UserRole } from '../models/user.model';
import { UserProvider } from '../models/user-provider.model';
import { AuthProvider } from '../models/user-provider.model';
import { ProjectMember } from '../models/project-member.model';
import { ILike } from 'typeorm';
import { ProjectRole } from '../models/project-member.model';

class UserService {
  async getUserProfileForViewer(viewerUserId: number, targetUserId: number, activityLimit: number = 20) {
    const userRepo = AppDataSource.getRepository(User);
    const projectMemberRepo = AppDataSource.getRepository(ProjectMember);

    const [viewer, targetUser] = await Promise.all([
      userRepo.findOne({ where: { id: viewerUserId } }),
      userRepo.findOne({ where: { id: targetUserId }, relations: ['providers'] }),
    ]);

    if (!viewer) {
      throw new Error('VIEWER_NOT_FOUND');
    }

    if (!targetUser) {
      throw new Error('USER_NOT_FOUND');
    }

    let canView = viewerUserId === targetUserId || viewer.role === UserRole.ADMIN;

    if (!canView) {
      const sharedProjectCount = await projectMemberRepo
        .createQueryBuilder('viewer_member')
        .innerJoin(
          ProjectMember,
          'target_member',
          'target_member.projectId = viewer_member.projectId AND target_member.userId = :targetUserId',
          { targetUserId },
        )
        .where('viewer_member.userId = :viewerUserId', { viewerUserId })
        .getCount();

      canView = sharedProjectCount > 0;
    }

    if (!canView) {
      throw new Error('FORBIDDEN_PROFILE_ACCESS');
    }

    const [memberships, activities] = await Promise.all([
      projectMemberRepo.find({
        where: { userId: targetUserId },
        relations: ['project'],
        order: { joinedAt: 'DESC' },
      }),
      this.getUserActivities(targetUserId, activityLimit),
    ]);

    const gitlabProvider = (targetUser.providers || []).find(
      (provider) => provider.provider === AuthProvider.GITLAB,
    );

    return {
      user: {
        id: targetUser.id,
        email: targetUser.email,
        full_name: targetUser.full_name,
        avatar_url: targetUser.avatar_url,
        role: targetUser.role,
        is_active: targetUser.is_active,
        created_at: targetUser.created_at,
        gitlab_username: gitlabProvider?.provider_email ?? gitlabProvider?.provider_id ?? null,
      },
      joined_projects: memberships.map((membership) => ({
        id: membership.project?.id,
        name: membership.project?.name,
        description: membership.project?.description ?? null,
        status: membership.project?.status ?? null,
        memberRole: membership.role,
        joinedAt: membership.joinedAt,
        gitlabProjectId: membership.project?.gitlabProjectId ?? null,
        gitlabProjectUrl: membership.project?.gitlabProjectUrl ?? null,
      })),
      activities,
    };
  }

  async getUsersForAdmin(options?: { query?: string; limit?: number }) {
    const userRepo = AppDataSource.getRepository(User);
    const query = options?.query?.trim() ?? '';
    const rawLimit = options?.limit ?? 100;
    const limit = Math.min(Math.max(rawLimit, 1), 200);

    const where = query
      ? [
          { full_name: ILike(`%${query}%`) },
          { email: ILike(`%${query}%`) },
        ]
      : undefined;

    const users = await userRepo.find({
      where,
      order: { created_at: 'DESC' },
      take: limit,
      relations: ['projectMemberships', 'projectMemberships.project', 'providers'],
    });

    const roleOrder: ProjectRole[] = [
      ProjectRole.OWNER,
      ProjectRole.MENTOR,
      ProjectRole.DEVELOPER,
      ProjectRole.VIEWER,
    ];

    return users.map((user) => {
      const providerLoginDates = (user.providers || [])
        .filter((provider) => Boolean(
          provider.refresh_token
          || provider.access_token
          || provider.token_expires_at
          || provider.access_token_expires_at,
        ))
        .map((provider) => provider.updated_at)
        .filter((value): value is Date => value instanceof Date && !Number.isNaN(value.getTime()));

      const lastLoginAt = providerLoginDates.length > 0
        ? new Date(Math.max(...providerLoginDates.map((value) => value.getTime())))
        : null;

      const projectMemberships = (user.projectMemberships || [])
        .map((membership) => ({
          project_id: membership.projectId,
          project_name: membership.project?.name || `Project #${membership.projectId}`,
          role: membership.role,
        }))
        .sort((a, b) => a.project_name.localeCompare(b.project_name, 'en', { sensitivity: 'base' }));

      const projectRoles = Array.from(
        new Set(projectMemberships.map((membership) => membership.role)),
      ).sort((a, b) => roleOrder.indexOf(a as ProjectRole) - roleOrder.indexOf(b as ProjectRole));

      return {
        id: user.id,
        email: user.email,
        full_name: user.full_name,
        avatar_url: user.avatar_url,
        role: user.role,
        is_active: user.is_active,
        created_at: user.created_at,
        updated_at: user.updated_at,
        last_login_at: lastLoginAt,
        project_memberships: projectMemberships,
        project_roles: projectRoles,
        project_count: projectMemberships.length,
      };
    });
  }

  async updateUserRoleForAdmin(userId: number, role: UserRole, actorUserId: number) {
    const userRepo = AppDataSource.getRepository(User);
    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }

    if (user.role === role) {
      return user;
    }

    // Prevent lockout by ensuring there is always at least one admin.
    if (user.role === UserRole.ADMIN && role !== UserRole.ADMIN) {
      const adminCount = await userRepo.count({ where: { role: UserRole.ADMIN } });
      if (adminCount <= 1) {
        throw new Error('LAST_ADMIN_ROLE_CHANGE_FORBIDDEN');
      }
      if (user.id === actorUserId) {
        throw new Error('SELF_ADMIN_ROLE_CHANGE_FORBIDDEN');
      }
    }

    user.role = role;
    return await userRepo.save(user);
  }

  async updateUserStatusForAdmin(userId: number, isActive: boolean, actorUserId: number) {
    const userRepo = AppDataSource.getRepository(User);
    const providerRepo = AppDataSource.getRepository(UserProvider);
    const user = await userRepo.findOne({ where: { id: userId } });

    if (!user) {
      throw new Error('USER_NOT_FOUND');
    }

    if (user.is_active === isActive) {
      return user;
    }

    // Prevent lockout by ensuring at least one active admin remains.
    if (user.role === UserRole.ADMIN && !isActive) {
      const activeAdminCount = await userRepo.count({ where: { role: UserRole.ADMIN, is_active: true } });
      if (activeAdminCount <= 1) {
        throw new Error('LAST_ACTIVE_ADMIN_STATUS_CHANGE_FORBIDDEN');
      }
      if (user.id === actorUserId) {
        throw new Error('SELF_DEACTIVATION_FORBIDDEN');
      }
    }

    user.is_active = isActive;
    const savedUser = await userRepo.save(user);

    if (!isActive) {
      await providerRepo.update(
        { user_id: userId },
        {
          refresh_token: null,
          token_expires_at: null,
          access_token: () => 'NULL',
          access_token_expires_at: () => 'NULL',
        },
      );
    }

    return savedUser;
  }

  async getUserActivities(userId: number, limit: number = 50) {
    const taskHistoryRepo = AppDataSource.getRepository(TaskHistory);
    const projectActivityRepo = AppDataSource.getRepository(ProjectActivity);

    // Lấy task history của user
    const taskHistories = await taskHistoryRepo.find({
      where: { changed_by: userId },
      relations: ['task', 'changedByUser'],
      order: { changed_at: 'DESC' },
      take: limit,
    });

    // Lấy project activities của user
    const projectActivities = await projectActivityRepo.find({
      where: { user_id: userId },
      relations: ['project', 'user'],
      order: { created_at: 'DESC' },
      take: limit,
    });

    // Merge và sort cả 2 loại activity
    const combined = [
      ...taskHistories.map(th => ({
        id: `th-${th.id}`,
        type: 'task_change',
        source: 'INTERNAL',
        description: `Changed ${th.field_name} from "${th.old_value}" to "${th.new_value}"`,
        project_id: th.task?.project_id ?? null,
        project_gitlab_url: null,
        entity_type: 'task',
        entity_id: th.task_id.toString(),
        entity_name: th.task?.title || 'Unknown Task',
        timestamp: th.changed_at,
        actor: {
          name: th.changedByUser?.full_name ?? null,
          username: th.changedByUser?.email?.split('@')[0] ?? null,
          avatar_url: th.changedByUser?.avatar_url ?? null,
        },
      })),
      ...projectActivities.map(pa => ({
        id: `pa-${pa.id}`,
        type: pa.type,
        source: pa.source,
        description: pa.description || '',
        project_id: pa.project_id,
        project_gitlab_url: pa.project?.gitlabProjectUrl ?? null,
        entity_type: pa.entity_type,
        entity_id: pa.entity_id,
        project_name: pa.project?.name || 'Unknown Project',
        timestamp: pa.created_at,
        actor: {
          name: pa.user?.full_name ?? null,
          username: pa.user?.email?.split('@')[0] ?? null,
          avatar_url: pa.user?.avatar_url ?? null,
        },
      })),
    ]
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);

    return combined;
  }
}

export const userService = new UserService();
