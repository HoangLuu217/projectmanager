import { AppDataSource } from "../config/database";
import { Project, ProjectStatus } from "../models/project.model";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { ProjectActivity } from "../models/project-activity.model";
import { GitlabConfig } from "../models/gitlab-config.model";
import { AuthProvider, UserProvider } from "../models/user-provider.model";
import { User } from "../models/user.model";
import { gitlabService } from "./gitlab.service";
import {
  CreateProjectDto,
  CreateGitlabProjectDto,
  RotateProjectAccessTokenDto,
  UpdateProjectDto,
  AddProjectMemberDto,
  UpdateProjectMemberRoleDto,
  AddProjectMemberPermissionDto,
  RemoveProjectMemberPermissionDto,
} from "../dtos/project.dto";
import { In } from "typeorm";

export class ProjectService {
  private projectRepo = AppDataSource.getRepository(Project);
  private projectMemberRepo = AppDataSource.getRepository(ProjectMember);
  private projectMemberPermissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private projectActivityRepo = AppDataSource.getRepository(ProjectActivity);
  private gitlabConfigRepo = AppDataSource.getRepository(GitlabConfig);
  private userProviderRepo = AppDataSource.getRepository(UserProvider);
  private userRepo = AppDataSource.getRepository(User);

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
    const provider = await this.userProviderRepo.findOne({
      where: {
        user_id: userId,
        provider: AuthProvider.GITLAB,
      },
    });

    if (!provider?.access_token) {
      throw new Error("GitLab account is not connected or token is missing");
    }

    const gitlabProject = await gitlabService.createProject(provider.access_token, {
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
    const provider = await this.userProviderRepo.findOne({
      where: {
        user_id: userId,
        provider: AuthProvider.GITLAB,
      },
    });

    if (!provider?.access_token) {
      throw new Error("GitLab account is not connected or token is missing");
    }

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
      provider.access_token,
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

  async getAllProjects(userId?: number) {
    // If user is not logged in, return empty array (no public projects anymore)
    if (!userId) {
      return [];
    }

    // For logged-in users, show all projects where they are members
    const userMemberships = await this.projectMemberRepo.find({
      where: { userId },
      relations: ['project'],
    });

    return userMemberships.map(m => m.project);
  }

  async getProjectById(id: number, userId?: number) {
    const project = await this.projectRepo.findOneBy({ id });
    if (!project) return null;

    // If userId provided, check if they are a member
    if (userId) {
      const membership = await this.projectMemberRepo.findOne({
        where: { projectId: project.id, userId },
      });
      if (!membership) {
        throw new Error("You don't have permission to view this project");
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

    // Clean up dependent rows first to satisfy FK constraints.
    // Note: this will also remove any activities logged for this project.
    await this.projectActivityRepo.delete({ project_id: id });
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
    const member = await this.projectMemberRepo.findOne({
      where: { projectId: projectId, userId: userId },
    });
    if (!member) throw new Error("Project member not found");

    member.role = data.role;
    const updated = await this.projectMemberRepo.save(member);
    await this.assignDefaultPermissions(updated);
    return updated;
  }

  async removeMember(projectId: number, userId: number) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId: projectId, userId: userId },
    });
    if (!member) throw new Error("Project member not found");

    await this.projectMemberRepo.remove(member);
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
    const member = await this.projectMemberRepo.findOne({
      where: { projectId: projectId, userId: data.user_id },
    });
    if (!member) {
      throw new Error("Project member not found");
    }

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
    const member = await this.projectMemberRepo.findOne({
      where: { projectId: projectId, userId: data.user_id },
    });
    if (!member) {
      throw new Error("Project member not found");
    }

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
        ];
      case ProjectRole.DEVELOPER:
        return [
          ProjectPermission.VIEW_PROJECT,
          ProjectPermission.VIEW_MEMBERS,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.UPDATE_TASK,              
          ProjectPermission.VIEW_QUALITY_SCORE,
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

  // Sync permissions with current role - removes extra permissions and adds missing ones
  private async syncPermissionsWithRole(member: ProjectMember) {
    const desired = this.getDefaultPermissionsForRole(member.role);
    const existing = await this.projectMemberPermissionRepo.find({
      where: { project_member_id: member.id },
    });

    const existingSet = new Set(existing.map((p) => p.permission));
    const desiredSet = new Set(desired);

    // Find permissions to add (in desired but not in existing)
    const toAdd = desired.filter((p) => !existingSet.has(p));

    // Find permissions to remove (in existing but not in desired)
    const toRemove = existing.filter((p) => !desiredSet.has(p.permission));

    // Add missing permissions
    if (toAdd.length > 0) {
      const permissionsToAdd = toAdd.map((permission) =>
        this.projectMemberPermissionRepo.create({
          project_member_id: member.id,
          permission,
        }),
      );
      await this.projectMemberPermissionRepo.save(permissionsToAdd);
    }

    // Remove extra permissions
    if (toRemove.length > 0) {
      await this.projectMemberPermissionRepo.remove(toRemove);
    }
  }

  async getMyPermissions(projectId: number, userId: number) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });

    if (!member) {
      throw new Error("User is not a member of this project");
    }

    const perms = await this.projectMemberPermissionRepo.find({
      where: { project_member_id: member.id },
    });

    return perms.map((p) => p.permission);
  }
}
