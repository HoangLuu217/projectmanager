import { Request, Response } from "express";
import { ProjectService } from "../services/project.service";
import { ProjectActivityService } from "../services/project-activity.service";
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

      await ProjectActivityService.log({
        projectId,
        userId,
        type: "UPDATE_PROJECT",
        entityType: "PROJECT",
        entityId: projectId,
        description: JSON.stringify({
          changes: {
            gitlabProjectId: {
              from: before?.gitlabProjectId ?? null,
              to: updatedProject.gitlabProjectId ?? null,
            },
            gitlabProjectUrl: {
              from: before?.gitlabProjectUrl ?? null,
              to: updatedProject.gitlabProjectUrl ?? null,
            },
          },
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

  async getAllProjects(req: Request, res: Response) {
    try {
      const userId = req.user!.sub;
      const projects = await projectService.getAllProjects(userId);
      res.json(projects);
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
        const changes: Record<string, { from: unknown; to: unknown }> = {};
        for (const key of Object.keys(data ?? {})) {
          const from = (before as any)[key];
          const to = (project as any)[key];
          if (typeof to !== "undefined" && from !== to) {
            changes[key] = { from, to };
          }
        }

        await ProjectActivityService.log({
          projectId,
          userId,
          type: "UPDATE_PROJECT",
          entityType: "PROJECT",
          entityId: projectId,
          description: JSON.stringify({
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
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "ADD_MEMBER",
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        description: JSON.stringify({
          user_id: data.user_id,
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
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "UPDATE_MEMBER_ROLE",
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        description: JSON.stringify({
          user_id: userId,
          from: beforeMember?.role ?? null,
          to: data.role,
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
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "REMOVE_MEMBER",
        entityType: "PROJECT_MEMBER",
        entityId: member.id,
        description: JSON.stringify({
          user_id: userId,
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
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "GRANT_PERMISSION",
        entityType: "PROJECT_MEMBER_PERMISSION",
        entityId: perm.id,
        description: JSON.stringify({
          user_id: data.user_id,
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
      await ProjectActivityService.log({
        projectId,
        userId: actorUserId,
        type: "REVOKE_PERMISSION",
        entityType: "PROJECT_MEMBER_PERMISSION",
        entityId: removed.id,
        description: JSON.stringify({
          user_id: data.user_id,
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
}
