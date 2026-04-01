import { ProjectRole } from '../models/project-member.model';
import { ProjectPermission } from '../models/project-member-permission.model';
import { ProjectStatus } from '../models/project.model';

// Project DTOs
export interface CreateProjectDto {
  name: string;
  description?: string;
  status?: ProjectStatus; // will default to ACTIVE if omitted
}

export interface CreateGitlabProjectDto {
  name: string;
  description?: string;
  status?: ProjectStatus;
  visibility?: "private" | "internal" | "public";
  initialize_with_readme?: boolean;
}

export interface ProjectTokenOptionsDto {
  scopes?: string[];
  access_level?: number;
  expires_days?: number | null;
}

export type RotateProjectAccessTokenDto = ProjectTokenOptionsDto;

export interface ProjectAccessTokenInfoDto {
  has_token: boolean;
  access_token: string | null;
  token_expires_at: Date | null;
  repo_id: string | null;
}

export interface GitlabRepositorySummaryDto {
  id: number;
  name: string;
  path_with_namespace: string;
  web_url: string;
  visibility?: string;
  default_branch?: string | null;
}

export interface LinkGitlabRepositoryDto {
  repo_id: string;
}

export interface UpdateProjectDto {
  name?: string;
  description?: string;
  status?: ProjectStatus;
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
