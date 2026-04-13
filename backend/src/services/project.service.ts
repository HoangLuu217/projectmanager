import { AppDataSource } from "../config/database";
import { Project, ProjectStatus } from "../models/project.model";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { ProjectActivity } from "../models/project-activity.model";
import { GitlabConfig } from "../models/gitlab-config.model";
import { AuthProvider, UserProvider } from "../models/user-provider.model";
import { User, UserRole } from "../models/user.model";
import { Sprint } from "../models/sprint.model";
import { Task } from "../models/task.model";
import { TaskComment } from "../models/task-comment.model";
import { TaskHistory } from "../models/task-history.model";
import { QualityScore } from "../models/quality-score.model";
import { ProjectFavorite } from "../models/project-favorite.model";
import { Team } from "../models/team.model";
import { TeamMember, TeamMemberStatus } from "../models/team-member.model";
import { gitlabService } from "./gitlab.service";
import {
  CreateProjectDto,
  CreateGitlabProjectDto,
  GitlabRepositorySummaryDto,
  LinkGitlabRepositoryDto,
  ProjectAccessTokenInfoDto,
  RotateProjectAccessTokenDto,
  UpdateProjectDto,
  AddProjectMemberDto,
  UpdateProjectMemberRoleDto,
  AddProjectMemberPermissionDto,
  RemoveProjectMemberPermissionDto,
} from "../dtos/project.dto";
import { In, ILike } from "typeorm";

export class ProjectService {
  private projectRepo = AppDataSource.getRepository(Project);
  private projectMemberRepo = AppDataSource.getRepository(ProjectMember);
  private projectMemberPermissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private projectActivityRepo = AppDataSource.getRepository(ProjectActivity);
  private gitlabConfigRepo = AppDataSource.getRepository(GitlabConfig);
  private userProviderRepo = AppDataSource.getRepository(UserProvider);
  private userRepo = AppDataSource.getRepository(User);
  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);
  private taskCommentRepo = AppDataSource.getRepository(TaskComment);
  private taskHistoryRepo = AppDataSource.getRepository(TaskHistory);
  private qualityScoreRepo = AppDataSource.getRepository(QualityScore);
  private projectFavoriteRepo = AppDataSource.getRepository(ProjectFavorite);
  private teamRepo = AppDataSource.getRepository(Team);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);

  // ------------------- PROJECTS -------------------

  async createProject(userId: number, data: CreateProjectDto) {
    const project = this.projectRepo.create({
      ...data,
      created_by: userId,
    });

    const savedProject = await this.projectRepo.save(project);

    // Khi tạo project, tự động thêm creator làm member với quyền OWNER
    const ownerMember = await this.projectMemberRepo.save(
      this.projectMemberRepo.create({
        projectId: savedProject.id,
        userId,
        role: ProjectRole.OWNER,
      }),
    );

    await this.assignDefaultPermissions(ownerMember);

    return savedProject;
  }

  async createGitlabProject(userId: number, data: CreateGitlabProjectDto) {
    const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);

    const gitlabProject = await gitlabService.createProject(gitlabAccessToken, {
      name: data.name,
      description: data.description,
      visibility: data.visibility,
      initialize_with_readme: data.initialize_with_readme,
    });

    const localProject = await this.createProject(userId, {
      name: data.name,
      description: data.description,
      status: data.status,
    });

    localProject.gitlabProjectId = String(gitlabProject.id);
    localProject.gitlabProjectUrl = gitlabProject.web_url;
    await this.projectRepo.save(localProject);

    return localProject;
  }

  async rotateGitlabProjectAccessToken(
    userId: number,
    projectId: number,
    options?: RotateProjectAccessTokenDto,
  ) {
    const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);

    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error("Project not found");
    }

    const repoId = project.gitlabProjectId;
    if (!repoId) {
      throw new Error("GitLab project is not linked for this project");
    }

    const repoIdNumber = Number(repoId);
    if (!Number.isFinite(repoIdNumber)) {
      throw new Error("GitLab repo_id is invalid");
    }

    const token = await gitlabService.createProjectAccessToken(
      gitlabAccessToken,
      repoIdNumber,
      options,
    );

    let config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });
    if (!config) {
      config = this.gitlabConfigRepo.create({
        project_id: projectId,
        gitlab_repo_url: project.gitlabProjectUrl ?? `${process.env.GITLAB_BASE_URL ?? 'https://gitlab.com'}/${repoId}`,
        access_token: token.token,
        token_expires_at: token.expiresAt,
        repo_id: repoId,
      });
    } else {
      config.gitlab_repo_url = project.gitlabProjectUrl ?? config.gitlab_repo_url;
      config.access_token = token.token;
      config.token_expires_at = token.expiresAt;
      config.repo_id = repoId;
    }

    await this.gitlabConfigRepo.save(config);

    return {
      project_id: projectId,
      repo_id: repoId,
      token_expires_at: config.token_expires_at,
      message: 'Project Access Token created successfully',
    };
  }

  async getGitlabProjectAccessToken(projectId: number): Promise<ProjectAccessTokenInfoDto> {
    await this.ensureProjectExists(projectId);

    const config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });
    if (!config?.access_token) {
      return {
        has_token: false,
        access_token: null,
        token_expires_at: null,
        repo_id: config?.repo_id ?? null,
      };
    }

    return {
      has_token: true,
      access_token: config.access_token,
      token_expires_at: config.token_expires_at,
      repo_id: config.repo_id,
    };
  }

  async listGitlabRepositories(userId: number, projectId: number): Promise<GitlabRepositorySummaryDto[]> {
    await this.ensureProjectExists(projectId);

    const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);
    return gitlabService.listUserProjects(gitlabAccessToken);
  }

  async linkGitlabRepository(userId: number, projectId: number, data: LinkGitlabRepositoryDto) {
    const project = await this.ensureProjectExists(projectId);
    const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);

    const repoId = Number(data.repo_id);
    if (!Number.isFinite(repoId)) {
      throw new Error("GitLab repo_id is invalid");
    }

    const gitlabProject = await gitlabService.getProjectById(gitlabAccessToken, repoId);

    project.gitlabProjectId = String(gitlabProject.id);
    project.gitlabProjectUrl = gitlabProject.web_url;
    const savedProject = await this.projectRepo.save(project);

    let config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });
    if (!config) {
      config = this.gitlabConfigRepo.create({
        project_id: projectId,
        gitlab_repo_url: gitlabProject.web_url,
        repo_id: String(gitlabProject.id),
        // Fallback to OAuth token until a dedicated project access token is generated.
        access_token: gitlabAccessToken,
        token_expires_at: null,
      });
    } else {
      config.gitlab_repo_url = gitlabProject.web_url;
      config.repo_id = String(gitlabProject.id);
      if (!config.access_token) {
        config.access_token = gitlabAccessToken;
      }
    }

    await this.gitlabConfigRepo.save(config);

    return savedProject;
  }

  async getLinkedGitlabRepository(projectId: number) {
    const project = await this.ensureProjectExists(projectId);
    const config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });

    if (!config?.repo_id) {
      return null;
    }

    try {
      const repository = await gitlabService.getProjectById(config.access_token, Number(config.repo_id));
      return repository;
    } catch (error) {
      return {
        id: Number(config.repo_id),
        name: project.name,
        path_with_namespace: project.gitlabProjectUrl ?? config.gitlab_repo_url,
        web_url: project.gitlabProjectUrl ?? config.gitlab_repo_url,
        visibility: null,
        default_branch: null,
      };
    }
  }

  async getAllProjects(userId?: number, userRole?: string) {
    // If user is not logged in, return empty array (no public projects anymore)
    if (!userId) {
      return [];
    }

    // Check if user is admin: first check token role (fast), then verify with database (accurate)
    let isAdmin = String(userRole || "").toLowerCase() === "admin";
    
    if (isAdmin) {
      // Verify admin status with database to ensure consistency
      const user = await this.userRepo.findOneBy({ id: userId });
      isAdmin = user?.role === UserRole.ADMIN;
    }

    // If admin, return all projects with GitLab visibility info
    if (isAdmin) {
      const allProjects = await this.projectRepo.find();
      let visibilityByRepoId = new Map<string, string>();
      try {
        const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);
        const gitlabProjects = await gitlabService.listUserProjects(gitlabAccessToken);
        visibilityByRepoId = new Map(
          gitlabProjects.map((repo) => [String(repo.id), String(repo.visibility ?? '').toLowerCase()]),
        );
      } catch {
        // Keep project listing resilient if GitLab visibility cannot be fetched.
      }

      return allProjects.map((project) => ({
        ...project,
        memberRole: "admin" as const,
        gitlabVisibility: project.gitlabProjectId
          ? visibilityByRepoId.get(String(project.gitlabProjectId)) ?? null
          : null,
      }));
    }

    // For non-admin users, show all projects where they are members
    const userMemberships = await this.projectMemberRepo.find({
      where: { userId },
      relations: ['project'],
    });

    let visibilityByRepoId = new Map<string, string>();
    try {
      const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);
      const gitlabProjects = await gitlabService.listUserProjects(gitlabAccessToken);
      visibilityByRepoId = new Map(
        gitlabProjects.map((repo) => [String(repo.id), String(repo.visibility ?? '').toLowerCase()]),
      );
    } catch {
      // Keep project listing resilient if GitLab visibility cannot be fetched.
    }

    return userMemberships.map((membership) => ({
      ...membership.project,
      memberRole: membership.role,
      gitlabVisibility: membership.project.gitlabProjectId
        ? visibilityByRepoId.get(String(membership.project.gitlabProjectId)) ?? null
        : null,
    }));
  }

  async getAdminProjects() {
    const projects = await this.projectRepo.find({
      relations: ['members', 'creator'],
      order: { updatedAt: 'DESC' },
    });

    return projects.map((project) => {
      const members = project.members || [];
      const ownerCount = members.filter((member) => member.role === ProjectRole.OWNER).length;

      return {
        id: project.id,
        name: project.name,
        description: project.description ?? null,
        status: project.status,
        created_by: project.created_by,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        gitlabProjectId: project.gitlabProjectId ?? null,
        gitlabProjectUrl: project.gitlabProjectUrl ?? null,
        memberCount: members.length,
        ownerCount,
        creator: project.creator
          ? {
              id: project.creator.id,
              email: project.creator.email,
              full_name: project.creator.full_name,
            }
          : null,
      };
    });
  }

  async getFavoriteProjects(userId: number) {
    const favorites = await this.projectFavoriteRepo.find({
      where: { user_id: userId },
      relations: ['project'],
      order: { created_at: 'DESC' },
    });

    return favorites.map((favorite) => favorite.project);
  }

  async addFavoriteProject(userId: number, projectId: number) {
    await this.ensureProjectMembership(projectId, userId);

    const existing = await this.projectFavoriteRepo.findOne({
      where: {
        user_id: userId,
        project_id: projectId,
      },
    });

    if (!existing) {
      const favorite = this.projectFavoriteRepo.create({
        user_id: userId,
        project_id: projectId,
      });
      await this.projectFavoriteRepo.save(favorite);
    }

    return this.getFavoriteProjects(userId);
  }

  async removeFavoriteProject(userId: number, projectId: number) {
    await this.projectFavoriteRepo.delete({
      user_id: userId,
      project_id: projectId,
    });

    return this.getFavoriteProjects(userId);
  }

  async getProjectById(id: number, userId?: number) {
    const project = await this.projectRepo.findOneBy({ id });
    if (!project) return null;

    // If userId provided, check permissions
    if (userId) {
      // Check if user is admin
      const user = await this.userRepo.findOneBy({ id: userId });
      const isAdmin = user?.role === UserRole.ADMIN;

      // If not admin, check if they are a member
      if (!isAdmin) {
        const membership = await this.projectMemberRepo.findOne({
          where: { projectId: project.id, userId },
        });
        if (!membership) {
          throw new Error("You don't have permission to view this project");
        }
      }
    }

    return project;
  }

  async updateProject(id: number, data: UpdateProjectDto) {
    const project = await this.projectRepo.findOneBy({ id });
    if (!project) throw new Error("Project not found");

    Object.assign(project, data);
    return this.projectRepo.save(project);
  }

  async deleteProject(id: number) {
    const project = await this.projectRepo.findOneBy({ id });
    if (!project) throw new Error("Project not found");

    // Xóa theo thứ tự để thoả mãn FK constraints
    // 1. Lấy tất cả task của project
    const tasks = await this.taskRepo.find({ where: { project_id: id } });
    const taskIds = tasks.map((t) => t.id);

    if (taskIds.length > 0) {
      // 2. Xóa TaskComment (phụ thuộc Task)
      await this.taskCommentRepo.delete({ task_id: In(taskIds) });

      // 3. Xóa TaskHistory (phụ thuộc Task)
      await this.taskHistoryRepo.delete({ task_id: In(taskIds) });
    }

    // 4. Xóa Task (phụ thuộc Sprint/Project)
    await this.taskRepo.delete({ project_id: id });

    // 5. Xóa Sprint (phụ thuộc Project)
    await this.sprintRepo.delete({ project_id: id });

    // 6. Xóa QualityScore (phụ thuộc Project)
    await this.qualityScoreRepo.delete({ project_id: id });

    // 7. Lấy tất cả members của project
    const members = await this.projectMemberRepo.find({ where: { projectId: id } });
    const memberIds = members.map((m) => m.id);

    if (memberIds.length > 0) {
      // 8. Xóa ProjectMemberPermission (phụ thuộc ProjectMember)
      await this.projectMemberPermissionRepo.delete({ project_member_id: In(memberIds) });
    }

    // 9. Xóa ProjectMember (phụ thuộc Project)
    await this.projectMemberRepo.delete({ projectId: id });

    // 10. Xóa ProjectActivity (phụ thuộc Project)
    await this.projectActivityRepo.delete({ project_id: id });

    // 11. Xóa GitlabConfig (phụ thuộc Project)
    await this.gitlabConfigRepo.delete({ project_id: id });

    // 12. Xóa Project record
    await this.projectRepo.remove(project);
  }

  // ------------------- MEMBERS -------------------

  async addMember(projectId: number, data: AddProjectMemberDto) {
    // ensure project exists
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) throw new Error("Project not found");

    // ensure user exists
    const user = await this.userRepo.findOneBy({ id: data.user_id });
    if (!user) throw new Error("User not found");

    // check already member
    const existing = await this.projectMemberRepo.findOne({
      where: { projectId: projectId, userId: data.user_id },
    });
    if (existing) {
      throw new Error("User is already a member of this project");
    }

    const member = this.projectMemberRepo.create({
      projectId: projectId,
      userId: data.user_id,
      role: data.role,
    });

    const savedMember = await this.projectMemberRepo.save(member);
    await this.assignDefaultPermissions(savedMember);
    return savedMember;
  }

  async updateMemberRole(projectId: number, userId: number, data: UpdateProjectMemberRoleDto) {
    const member = await this.findProjectMemberOrThrow(projectId, userId);

    member.role = data.role;
    const updated = await this.projectMemberRepo.save(member);
    await this.assignDefaultPermissions(updated);
    return updated;
  }

  async removeMember(projectId: number, userId: number) {
    const member = await this.findProjectMemberOrThrow(projectId, userId);
    if (member.role === ProjectRole.OWNER) {
      throw new Error("Project owner cannot be removed");
    }

    await this.removeMemberEntity(member);
    return member;
  }

  async leaveProject(projectId: number, userId: number, nextOwnerUserId?: number) {
    const member = await this.findProjectMemberOrThrow(projectId, userId);

    if (member.role === ProjectRole.OWNER) {
      const parsedNextOwnerUserId = Number(nextOwnerUserId);
      if (Number.isFinite(parsedNextOwnerUserId) && parsedNextOwnerUserId > 0) {
        if (parsedNextOwnerUserId === userId) {
          throw new Error("Next owner must be another project member");
        }

        const nextOwnerMember = await this.findProjectMemberOrThrow(projectId, parsedNextOwnerUserId);
        if (nextOwnerMember.role !== ProjectRole.OWNER) {
          nextOwnerMember.role = ProjectRole.OWNER;
          const savedNextOwner = await this.projectMemberRepo.save(nextOwnerMember);
          await this.assignDefaultPermissions(savedNextOwner);
        }
      } else {
        const ownerCount = await this.projectMemberRepo.count({
          where: { projectId, role: ProjectRole.OWNER },
        });

        if (ownerCount <= 1) {
          throw new Error("Project owner cannot leave project without transferring ownership");
        }
      }
    }

    await this.removeMemberEntity(member);
    return member;
  }

  async getMembers(projectId: number) {
    return this.projectMemberRepo.find({ 
      where: { projectId: projectId },
      relations: ['user']
    });
  }

  // ------------------- PERMISSIONS -------------------

  async grantPermission(projectId: number, data: AddProjectMemberPermissionDto) {
    const member = await this.findProjectMemberOrThrow(projectId, data.user_id);

    const existing = await this.projectMemberPermissionRepo.findOne({
      where: { project_member_id: member.id, permission: data.permission },
    });
    if (existing) {
      throw new Error("Permission already exists");
    }

    const perm = this.projectMemberPermissionRepo.create({
      project_member_id: member.id,
      permission: data.permission,
    });

    return this.projectMemberPermissionRepo.save(perm);
  }

  async revokePermission(projectId: number, data: RemoveProjectMemberPermissionDto) {
    const member = await this.findProjectMemberOrThrow(projectId, data.user_id);

    const perm = await this.projectMemberPermissionRepo.findOne({
      where: { project_member_id: member.id, permission: data.permission },
    });
    if (!perm) {
      throw new Error("Permission not found");
    }

    await this.projectMemberPermissionRepo.remove(perm);
    return perm;
  }

  async listPermissions(projectId: number) {
    const members = await this.projectMemberRepo.find({ where: { projectId: projectId } });
    const result: any[] = [];
    for (const m of members) {
      const perms = await this.projectMemberPermissionRepo.find({
        where: { project_member_id: m.id },
      });
      result.push({
        project_member_id: m.id,
        user_id: m.userId,
        role: m.role,
        permissions: perms.map((p) => p.permission),
      });
    }
    return result;
  }


  async getMyPermissions(projectId: number, userId: number) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });
    if (!member) {
      throw new Error("You are not a member of this project");
    }

    const perms = await this.projectMemberPermissionRepo.find({
      where: { project_member_id: member.id },
    });
    return perms.map((p) => p.permission);
  }

  async searchProjects(userId: number, query: string, limit: number = 10) {
    const sanitizedQuery = String(query || '').trim();
    if (sanitizedQuery.length < 2) {
      return [];
    }

    // Get projects user is member of
    const userMemberships = await this.projectMemberRepo.find({
      where: { userId },
      relations: ['project'],
    });

    const userProjectIds = userMemberships.map((m) => m.project.id);

    if (userProjectIds.length === 0) {
      return [];
    }

    // Search within those projects
    const projects = await this.projectRepo.find({
      where: [
        {
          id: In(userProjectIds),
          name: ILike(`%${sanitizedQuery}%`),
        },
        {
          id: In(userProjectIds),
          description: ILike(`%${sanitizedQuery}%`),
        },
      ],
      take: limit,
    });

    return projects.map((project) => ({
      id: project.id,
      name: project.name,
      description: project.description,
      type: 'project' as const,
    }));
  }

  private async findProjectMemberOrThrow(projectId: number, userId: number): Promise<ProjectMember> {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });
    if (!member) {
      throw new Error("Project member not found");
    }
    return member;
  }

  private async removeUserFromAllProjectTeams(projectId: number, userId: number) {
    const projectTeams = await this.teamRepo.find({
      where: { project_id: projectId },
      select: ['id'],
    });

    const teamIds = projectTeams.map((team) => team.id);
    if (teamIds.length === 0) {
      return;
    }

    await this.teamMemberRepo
      .createQueryBuilder()
      .update(TeamMember)
      .set({
        status: TeamMemberStatus.REMOVED,
        left_at: new Date(),
      })
      .where('user_id = :userId', { userId })
      .andWhere('status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
      .andWhere('team_id IN (:...teamIds)', { teamIds })
      .execute();
  }

  private async removeMemberEntity(member: ProjectMember) {
    await this.removeUserFromAllProjectTeams(member.projectId, member.userId);
    await this.projectMemberPermissionRepo.delete({ project_member_id: member.id });
    await this.projectFavoriteRepo.delete({
      user_id: member.userId,
      project_id: member.projectId,
    });
    await this.projectMemberRepo.remove(member);
  }

  private getDefaultPermissionsForRole(role: ProjectRole): ProjectPermission[] {
    switch (role) {
      case ProjectRole.OWNER:
        return [
          ProjectPermission.VIEW_PROJECT,  
          ProjectPermission.VIEW_MEMBERS,
          ProjectPermission.MANAGE_PERMISSIONS,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.CREATE_TASK,
          ProjectPermission.UPDATE_TASK,
          ProjectPermission.DELETE_TASK,
          ProjectPermission.CREATE_SPRINT,
          ProjectPermission.UPDATE_SPRINT,
          ProjectPermission.DELETE_SPRINT,
          ProjectPermission.REVIEW_MR,
          ProjectPermission.MERGE_MR,
          ProjectPermission.VIEW_QUALITY_SCORE,
          ProjectPermission.VIEW_SECURITY,
          ProjectPermission.DELETE_PROJECT,
        ];
      case ProjectRole.MENTOR:
        return [
          ProjectPermission.VIEW_PROJECT,
          ProjectPermission.VIEW_MEMBERS,
          ProjectPermission.CREATE_TASK,
          ProjectPermission.UPDATE_TASK,
          ProjectPermission.DELETE_TASK,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.REVIEW_MR,
          ProjectPermission.MERGE_MR,
          ProjectPermission.VIEW_QUALITY_SCORE,
          ProjectPermission.VIEW_SECURITY,
          ProjectPermission.CREATE_SPRINT,
          ProjectPermission.UPDATE_SPRINT,
          ProjectPermission.DELETE_SPRINT,
        ];
      case ProjectRole.DEVELOPER:
        return [
          ProjectPermission.VIEW_PROJECT,
          ProjectPermission.VIEW_MEMBERS,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.UPDATE_TASK,              
          ProjectPermission.VIEW_QUALITY_SCORE,
          ProjectPermission.VIEW_SECURITY,
        ];
      case ProjectRole.VIEWER:
        return [
          ProjectPermission.VIEW_PROJECT,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.VIEW_QUALITY_SCORE,
        ];
      default:
        return [ProjectPermission.VIEW_PROJECT];
    }
  }

  private async assignDefaultPermissions(member: ProjectMember) {
    const desired = this.getDefaultPermissionsForRole(member.role);
    const existing = await this.projectMemberPermissionRepo.find({
      where: { project_member_id: member.id },
    });

    const existingSet = new Set(existing.map((p) => p.permission));
    const missing = desired.filter((p) => !existingSet.has(p));

    if (missing.length === 0) return;

    const toSave = missing.map((permission) =>
      this.projectMemberPermissionRepo.create({
        project_member_id: member.id,
        permission,
      }),
    );

    await this.projectMemberPermissionRepo.save(toSave);
  }

  private async ensureProjectExists(projectId: number) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error("Project not found");
    }
    return project;
  }

  private async ensureProjectMembership(projectId: number, userId: number) {
    await this.ensureProjectExists(projectId);
    const membership = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });
    if (!membership) {
      throw new Error("You are not a member of this project");
    }
  }

  private async getGitlabAccessTokenForUser(userId: number): Promise<string> {
    const provider = await this.userProviderRepo.findOne({
      where: {
        user_id: userId,
        provider: AuthProvider.GITLAB,
      },
    });

    if (!provider?.access_token) {
      throw new Error("GitLab account is not connected or token is missing");
    }

    return provider.access_token;
  }
}
