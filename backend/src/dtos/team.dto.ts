import { TeamMemberRole } from '../models/team-member.model';
import { TeamPermission } from '../models/team-member-permission.model';

// Team DTOs
export interface CreateTeamDto {
  name: string;
}

export interface UpdateTeamDto {
  name?: string;
  project_id?: number; // Để verify team thuộc đúng project
}

// Team Member DTOs
export interface AddTeamMemberDto {
  user_id: number;
  role: TeamMemberRole;
}

export interface UpdateTeamMemberRoleDto {
  role: TeamMemberRole;
}

// Team Member Permission DTOs
export interface AddTeamMemberPermissionDto {
  user_id: number;
  permission: TeamPermission;
}

export interface RemoveTeamMemberPermissionDto {
  user_id: number;
  permission: TeamPermission;
}
