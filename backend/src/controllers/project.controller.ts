import { Request, Response } from "express";
import { AppDataSource } from "../config/database";
import { ProjectService } from "../services/project.service";
import { ProjectActivityService } from "../services/project-activity.service";
import { User } from "../models/user.model";
import {
  CreateProjectDto,
  CreateGitlabProjectDto,
  LinkGitlabRepositoryDto,
  RotateProjectAccessTokenDto,
  UpdateProjectDto,
  AddProjectMemberDto,
  UpdateProjectMemberRoleDto,
  AddProjectMemberPermissionDto,
  RemoveProjectMemberPermissionDto,
} from "../dtos/project.dto";

const projectService = new ProjectService();

export class ProjectController {
  private userRepo = AppDataSource.getRepository(User);

  private async getUserSummary(userId: number) {
    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) {
      return { id: userId, name: null, email: null };
    }
    return {
      id: user.id,
      name: user.full_name ?? null,
      email: user.email ?? null,
    };
  }

  private buildProjectChanges(before: any, after: any, data: Record<string, unknown>) {
    const fieldLabels: Record<string, string> = {
      name: "Project name",
      description: "Description",
      status: "Status",
      gitlabProjectId: "GitLab project ID",
      gitlabProjectUrl: "GitLab project URL",
    };
    const toPreview = (value: unknown) => {
      if (value === null || typeof value === "undefined") return null;
      if (typeof value === "string") {
        const normalized = value.trim();
        if (normalized.length <= 80) return normalized;
        return `${normalized.slice(0, 77)}...`;
      }
      if (typeof value === "number" || typeof value === "boolean") return String(value);
      return JSON.stringify(value);
    };

    const changes: Array<{
      field: string;
      label: string;
      from: unknown;
      to: unknown;
      from_preview: string | null;
      to_preview: string | null;
    }> = [];

    for (const key of Object.keys(data ?? {})) {
      const from = before?.[key];
      const to = after?.[key];
      if (typeof to !== "undefined" && from !== to) {
        changes.push({
          field: key,
          label: fieldLabels[key] ?? key,
          from,
          to,
          from_preview: toPreview(from),
          to_preview: toPreview(to),
        });
      }
    }
    return changes;
  }

  // ===== projects =====

  async createProject(req: Request, res: Response) {
    try {
      const data: CreateProjectDto = req.body;
      const userId = req.user!.sub;

      if (!data.name) {
        res.status(400).json({ error: "Project name is required" });
        return;
      }

      const project = await projectService.createProject(userId, data);
      await ProjectActivityService.log({
        projectId: project.id,
        userId,
        type: "CREATE_PROJECT",
        entityType: "PROJECT",
        entityId: project.id,
        description: "Created project",
      });
      res.status(201).json(project);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async createGitlabProject(req: Request, res: Response) {
    try {
      const data: CreateGitlabProjectDto = req.body;
      const userId = req.user!.sub;

      if (!data.name) {
        res.status(400).json({ error: "Project name is required" });
        return;
      }

      const project = await projectService.createGitlabProject(userId, data);
      await ProjectActivityService.log({
        projectId: project.id,
        userId,
        type: "CREATE_PROJECT",
        entityType: "PROJECT",
        entityId: project.id,
        description: "Created project",
      });
      res.status(201).json(project);
    } catch (err: any) {
      if (err.message.includes("GitLab account is not connected")) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err.message.includes("GitLab API error")) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async rotateGitlabProjectAccessToken(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string, 10);
      const userId = req.user!.sub;
      const payload: RotateProjectAccessTokenDto = req.body ?? {};

      if (!Number.isFinite(projectId)) {
        res.status(400).json({ error: "Invalid project id" });
        return;
      }

      const result = await projectService.rotateGitlabProjectAccessToken(userId, projectId, payload);
      res.status(200).json(result);
    } catch (err: any) {
      if (err.message.includes("GitLab account is not connected")) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err.message.includes("Project not found") || err.message.includes("not linked")) {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err.message.includes("GitLab API error") || err.message.includes("invalid")) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async getGitlabProjectAccessToken(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string, 10);

      if (!Number.isFinite(projectId)) {
        res.status(400).json({ error: "Invalid project id" });
        return;
      }

      const result = await projectService.getGitlabProjectAccessToken(projectId);
      res.status(200).json(result);
    } catch (err: any) {
      if (err.message.includes("Project not found")) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async listGitlabRepositories(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string, 10);
      const userId = req.user!.sub;

      if (!Number.isFinite(projectId)) {
        res.status(400).json({ error: "Invalid project id" });
        return;
      }

      const repositories = await projectService.listGitlabRepositories(userId, projectId);
      res.status(200).json(repositories);
    } catch (err: any) {
      if (err.message.includes("GitLab account is not connected")) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err.message.includes("Project not found")) {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err.message.includes("GitLab API error")) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async linkGitlabRepository(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string, 10);
      const userId = req.user!.sub;
      const payload: LinkGitlabRepositoryDto = req.body ?? {};

      if (!Number.isFinite(projectId)) {
        res.status(400).json({ error: "Invalid project id" });
        return;
      }

      if (!payload.repo_id) {
        res.status(400).json({ error: "repo_id is required" });
        return;
      }

      const before = await projectService.getProjectById(projectId);
      const updatedProject = await projectService.linkGitlabRepository(userId, projectId, payload);

      const linkChanges = this.buildProjectChanges(before, updatedProject, {
        gitlabProjectId: true,
        gitlabProjectUrl: true,
      });

      await ProjectActivityService.log({
        projectId,
        userId,
        type: "UPDATE_PROJECT",
        entityType: "PROJECT",
        entityId: projectId,
        description: JSON.stringify({
          summary: {
            total_changes: linkChanges.length,
            fields: linkChanges.map((item) => item.field),
          },
          changes: linkChanges,
        }),
      });

      res.status(200).json(updatedProject);
    } catch (err: any) {
      if (err.message.includes("GitLab account is not connected")) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err.message.includes("Project not found")) {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err.message.includes("GitLab API error") || err.message.includes("invalid")) {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async getLinkedGitlabRepository(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string, 10);

      if (!Number.isFinite(projectId)) {
        res.status(400).json({ error: "Invalid project id" });
        return;
      }

      const repository = await projectService.getLinkedGitlabRepository(projectId);
      if (!repository) {
        res.status(404).json({ error: "Project is not linked to GitLab" });
        return;
      }

      res.status(200).json(repository);
    } catch (err: any) {
      if (err.message.includes("Project not found")) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async getProjectMetrics(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string, 10);
      const targetUserId = req.query.userId ? parseInt(String(req.query.userId), 10) : undefined;

      if (!Number.isFinite(projectId)) {
        res.status(400).json({ error: "Invalid project id" });
        return;
      }
      if (req.query.userId && !Number.isFinite(targetUserId)) {
        res.status(400).json({ error: "Invalid userId" });
        return;
      }

      const metrics = await projectService.getProjectMetrics(projectId, targetUserId);
      res.status(200).json(metrics);
    } catch (err: any) {
      if (err.message.includes("Project not found")) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async getAllProjects(req: Request, res: Response) {
    try {
      const userId = req.user!.sub;
      const userRole = req.user?.role;
      const projects = await projectService.getAllProjects(userId, userRole);
      res.json(projects);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async getFavoriteProjects(req: Request, res: Response) {
    try {
      const userId = req.user!.sub;
      const favorites = await projectService.getFavoriteProjects(userId);
      res.json(favorites);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async getAdminProjects(req: Request, res: Response) {
    try {
      const projects = await projectService.getAdminProjects();
      res.json(projects);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async addFavoriteProject(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string, 10);
      const userId = req.user!.sub;

      if (!Number.isFinite(projectId)) {
        res.status(400).json({ error: "Invalid project id" });
        return;
      }

      const favorites = await projectService.addFavoriteProject(userId, projectId);
      res.status(200).json(favorites);
    } catch (err: any) {
      if (err.message === "Project not found") {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err.message === "You are not a member of this project") {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async removeFavoriteProject(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string, 10);
      const userId = req.user!.sub;

      if (!Number.isFinite(projectId)) {
        res.status(400).json({ error: "Invalid project id" });
        return;
      }

      const favorites = await projectService.removeFavoriteProject(userId, projectId);
      res.status(200).json(favorites);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async getProjectById(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const project = await projectService.getProjectById(projectId);
      if (!project) {
        res.status(404).json({ error: "Project not found" });
        return;
      }
      res.json(project);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async updateProject(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const data: UpdateProjectDto = req.body;
      const userId = req.user!.sub;

      const before = await projectService.getProjectById(projectId);
      const project = await projectService.updateProject(projectId, data);

      if (before) {
        const changes = this.buildProjectChanges(before, project, data as Record<string, unknown>);

        await ProjectActivityService.log({
          projectId,
          userId,
          type: "UPDATE_PROJECT",
          entityType: "PROJECT",
          entityId: projectId,
          description: JSON.stringify({
            summary: {
              total_changes: changes.length,
              fields: changes.map((item) => item.field),
            },
            changes,
          }),
        });
      }
      res.json(project);
    } catch (err: any) {
      if (err.message === "Project not found") {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async deleteProject(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      await projectService.deleteProject(projectId);
      res.status(204).send();
    } catch (err: any) {
      if (err.message === "Project not found") {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async leaveProject(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const actorUserId = req.user!.sub;
      const nextOwnerFromQuery = Number(req.query.nextOwnerUserId);
      const member = await projectService.leaveProject(
        projectId,
        actorUserId,
        Number.isFinite(nextOwnerFromQuery) ? nextOwnerFromQuery : undefined,
      );
      const actorUser = await this.getUserSummary(actorUserId);

      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "REMOVE_MEMBER",
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        description: JSON.stringify({
          target_user: actorUser,
          role: member.role,
          reason: "self-leave",
        }),
      });

      res.json(member);
    } catch (err: any) {
      if (err.message === "Project member not found") {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err.message === "Project owner cannot leave project") {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err.message === "Project owner cannot leave project without transferring ownership") {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err.message === "Next owner must be another project member") {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  // ===== members =====

  async addMember(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const data: AddProjectMemberDto = req.body;
      const actorUserId = req.user!.sub;

      if (!data.user_id || !data.role) {
        res.status(400).json({ error: "user_id and role are required" });
        return;
      }

      const member = await projectService.addMember(projectId, data);
      const addedUser = await this.getUserSummary(data.user_id);
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "ADD_MEMBER",
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        description: JSON.stringify({
          target_user: addedUser,
          role: data.role,
        }),
      });
      res.status(201).json(member);
    } catch (err: any) {
      if (err.message.includes("not found")) {
        res.status(400).json({ error: err.message });
        return;
      }
      if (err.message.includes("already a member")) {
        res.status(409).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async updateMemberRole(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const userId = parseInt(req.params.userId as string);
      const data: UpdateProjectMemberRoleDto = req.body;
      const actorUserId = req.user!.sub;

      if (!data.role) {
        res.status(400).json({ error: "role is required" });
        return;
      }

      const before = await projectService.getMembers(projectId);
      const beforeMember = before.find((m) => m.userId === userId);

      const member = await projectService.updateMemberRole(projectId, userId, data);
      const targetUser = await this.getUserSummary(userId);
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "UPDATE_MEMBER_ROLE",
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        description: JSON.stringify({
          target_user: targetUser,
          role_change: {
            from: beforeMember?.role ?? null,
            to: data.role,
          },
        }),
      });
      res.json(member);
    } catch (err: any) {
      if (err.message === "Project member not found") {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async removeMember(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const userId = parseInt(req.params.userId as string);
      const actorUserId = req.user!.sub;
      const member = await projectService.removeMember(projectId, userId);
      const removedUser = await this.getUserSummary(userId);
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "REMOVE_MEMBER",
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        description: JSON.stringify({
          target_user: removedUser,
          role: member.role,
        }),
      });
      res.json(member);
    } catch (err: any) {
      if (err.message === "Project member not found") {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err.message === "Project owner cannot be removed") {
        res.status(400).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async getMembers(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const members = await projectService.getMembers(projectId);
      res.json(members);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  // ===== permissions =====

  async grantPermission(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const data: AddProjectMemberPermissionDto = req.body;
      const actorUserId = req.user!.sub;

      if (!data.user_id || !data.permission) {
        res.status(400).json({ error: "user_id and permission are required" });
        return;
      }

      const perm = await projectService.grantPermission(projectId, data);
      const targetUser = await this.getUserSummary(data.user_id);
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "GRANT_PERMISSION",
        entityType: "PROJECT_MEMBER_PERMISSION",
        entityId: perm.id,
        description: JSON.stringify({
          target_user: targetUser,
          permission: data.permission,
        }),
      });
      res.status(201).json(perm);
    } catch (err: any) {
      if (err.message.includes("not found")) {
        res.status(404).json({ error: err.message });
        return;
      }
      if (err.message.includes("already exists")) {
        res.status(409).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async revokePermission(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const data: RemoveProjectMemberPermissionDto = req.body;
      const actorUserId = req.user!.sub;

      if (!data.user_id || !data.permission) {
        res.status(400).json({ error: "user_id and permission are required" });
        return;
      }

      const removed = await projectService.revokePermission(projectId, data);
      const targetUser = await this.getUserSummary(data.user_id);
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "REVOKE_PERMISSION",
        entityType: "PROJECT_MEMBER_PERMISSION",
        entityId: removed.id,
        description: JSON.stringify({
          target_user: targetUser,
          permission: data.permission,
        }),
      });
      res.status(204).send();
    } catch (err: any) {
      if (err.message.includes("not found")) {
        res.status(404).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async getPermissions(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const perms = await projectService.listPermissions(projectId);
      res.json(perms);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async getMyPermissions(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const userId = req.user?.sub;

      if (!userId) {
        res.status(401).json({ error: "Not authenticated" });
        return;
      }

      const perms = await projectService.getMyPermissions(projectId, userId);
      res.json(perms);
    } catch (err: any) {
      res.status(403).json({ error: err.message });
    }
  }

  // ===== activities =====

  async getActivities(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const activities = await ProjectActivityService.getUnifiedByProject(projectId);
      res.json(activities);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  // ===== search =====

  async searchProjects(req: Request, res: Response) {
    try {
      const userId = req.user!.sub;
      const query = String(req.query.query || '').trim();
      
      if (query.length < 2) {
        return res.json([]);
      }

      const limit = Math.min(Math.max(parseInt(req.query.limit as string) || 10, 1), 20);
      const projects = await projectService.searchProjects(userId, query, limit);
      res.json(projects);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }
}
