import { ProjectRole } from '../models/project-member.model';
import { ProjectPermission } from '../models/project-member-permission.model';
import { ProjectStatus, ProjectVisibility } from '../models/project.model';

// Project DTOs
export interface CreateProjectDto {
  name: string;
  description?: string;
  status?: ProjectStatus; // will default to ACTIVE if omitted
  visibility?: ProjectVisibility; // will default to INTERNAL if omitted
}

export interface CreateGitlabProjectDto {
  name: string;
  description?: string;
  status?: ProjectStatus;
  visibility?: "private" | "internal" | "public";
  initialize_with_readme?: boolean;
}

export interface UpdateProjectDto {
  name?: string;
  description?: string;
  status?: string;
  visibility?: ProjectVisibility;
}

// Project Member DTOs
export interface AddProjectMemberDto {
  user_id: number;
  role: ProjectRole;
}

export interface UpdateProjectMemberRoleDto {
  role: ProjectRole;
}

// Project Member Permission DTOs
export interface AddProjectMemberPermissionDto {
  user_id: number;
  permission: ProjectPermission;
}

export interface RemoveProjectMemberPermissionDto {
  user_id: number;
  permission: ProjectPermission;
}
