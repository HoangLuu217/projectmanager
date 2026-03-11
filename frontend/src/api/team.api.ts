import { api } from './axiosInstance';

// Interfaces match backend entity field names
export interface Team {
  id: number;
  name: string;
  project_id: number;
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  id: number;
  team_id: number;
  user_id: number;
  status: string;
  joined_at?: string;
  user?: {
    user_id: number;
    email: string;
    full_name: string;
    avatar_url?: string;
    role: string;
  };
}

export interface CreateTeamDto {
  name: string;
}

export interface AddTeamMemberDto {
  user_id: number;
}

// ==================== TEAMS ====================

export const getTeams = async (projectId: number): Promise<Team[]> => {
  const response = await api.get(`/projects/${projectId}/teams`);
  return response.data;
};

export const createTeam = async (projectId: number, data: CreateTeamDto): Promise<Team> => {
  const response = await api.post(`/projects/${projectId}/teams`, data);
  return response.data;
};

export const deleteTeam = async (projectId: number, teamId: number): Promise<void> => {
  await api.delete(`/projects/${projectId}/teams/${teamId}`);
};

// ==================== TEAM MEMBERS ====================

export const getTeamMembers = async (projectId: number, teamId: number): Promise<TeamMember[]> => {
  const response = await api.get(`/projects/${projectId}/teams/${teamId}/members`);
  return response.data;
};

export const addTeamMember = async (projectId: number, teamId: number, data: AddTeamMemberDto): Promise<TeamMember> => {
  const response = await api.post(`/projects/${projectId}/teams/${teamId}/members`, data);
  return response.data;
};

export const removeTeamMember = async (projectId: number, teamId: number, userId: number): Promise<void> => {
  await api.delete(`/projects/${projectId}/teams/${teamId}/members/${userId}`);
};
