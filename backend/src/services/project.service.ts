import { AppDataSource } from "../config/database";
import { Project, ProjectStatus } from "../models/project.model";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { ProjectActivity } from "../models/project-activity.model";
import { User } from "../models/user.model";
import {
  CreateProjectDto,
  UpdateProjectDto,
  AddProjectMemberDto,
  UpdateProjectMemberRoleDto,
  AddProjectMemberPermissionDto,
  RemoveProjectMemberPermissionDto,
} from "../dtos/project.dto";

export class ProjectService {
  private projectRepo = AppDataSource.getRepository(Project);
  private projectMemberRepo = AppDataSource.getRepository(ProjectMember);
  private projectMemberPermissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private projectActivityRepo = AppDataSource.getRepository(ProjectActivity);
  private userRepo = AppDataSource.getRepository(User);

  // ------------------- PROJECTS -------------------

  async createProject(userId: number, data: CreateProjectDto) {
    const project = this.projectRepo.create({
      ...data,
      created_by: userId,
    });

    const savedProject = await this.projectRepo.save(project);

    // Khi tạo project, tự động thêm creator làm member với quyền OWNER
    await this.projectMemberRepo.save(
      this.projectMemberRepo.create({
        projectId: savedProject.id,
        userId,
        role: ProjectRole.OWNER,
      }),
    );

    return savedProject;
  }

  async getAllProjects() {
    return this.projectRepo.find({ order: { createdAt: "DESC" } });
  }

  async getProjectById(id: number) {
    return this.projectRepo.findOneBy({ id });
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

    return this.projectMemberRepo.save(member);
  }

  async updateMemberRole(projectId: number, userId: number, data: UpdateProjectMemberRoleDto) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId: projectId, userId: userId },
    });
    if (!member) throw new Error("Project member not found");

    member.role = data.role;
    return this.projectMemberRepo.save(member);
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
    return this.projectMemberRepo.find({ where: { projectId: projectId } });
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
}
