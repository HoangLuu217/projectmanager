import { Request, Response } from "express";
import { ProjectService } from "../services/project.service";
import {
  CreateProjectDto,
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
      res.status(201).json(project);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async getAllProjects(req: Request, res: Response) {
    try {
      // userId is optional (undefined if not authenticated)
      const userId = req.user?.sub;
      const projects = await projectService.getAllProjects(userId);
      res.json(projects);
    } catch (err: any) {
      res.status(500).json({ error: err.message });
    }
  }

  async getProjectById(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const userId = req.user?.sub;
      const project = await projectService.getProjectById(projectId, userId);
      if (!project) {
        res.status(404).json({ error: "Project not found" });
        return;
      }
      res.json(project);
    } catch (err: any) {
      if (err.message === "You don't have permission to view this project") {
        res.status(403).json({ error: err.message });
        return;
      }
      res.status(500).json({ error: err.message });
    }
  }

  async updateProject(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.id as string);
      const data: UpdateProjectDto = req.body;
      const project = await projectService.updateProject(projectId, data);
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

      if (!data.user_id || !data.role) {
        res.status(400).json({ error: "user_id and role are required" });
        return;
      }

      const member = await projectService.addMember(projectId, data);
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

      if (!data.role) {
        res.status(400).json({ error: "role is required" });
        return;
      }

      const member = await projectService.updateMemberRole(projectId, userId, data);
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
      const member = await projectService.removeMember(projectId, userId);
      res.json(member);
    } catch (err: any) {
      if (err.message === "Project member not found") {
        res.status(404).json({ error: err.message });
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

      if (!data.user_id || !data.permission) {
        res.status(400).json({ error: "user_id and permission are required" });
        return;
      }

      const perm = await projectService.grantPermission(projectId, data);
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

      if (!data.user_id || !data.permission) {
        res.status(400).json({ error: "user_id and permission are required" });
        return;
      }

      await projectService.revokePermission(projectId, data);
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
}
