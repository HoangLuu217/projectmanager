import api from '../api/axiosInstance';
import type { ProjectRole } from '../types/project';

export type Project = {
  id: number;
  name: string;
  description?: string | null;
  created_by: number;
  gitlabProjectId?: string | null;
  gitlabProjectUrl?: string | null;
  status?: string;
};

export type ProjectStatus = 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';
export type GitlabVisibility = 'private' | 'internal' | 'public';

export type CreateProjectPayload = {
  name: string;
  description?: string;
  status?: ProjectStatus;
};

export type CreateGitlabProjectPayload = CreateProjectPayload & {
  visibility?: GitlabVisibility;
  initialize_with_readme?: boolean;
};

export type RotateProjectAccessTokenPayload = {
  scopes?: string[];
  access_level?: number;
  expires_days?: number | null;
};

export type RotateProjectAccessTokenResponse = {
  token: string;
  expiresAt: string | null;
};

export type ProjectMember = {
  id: number;
  projectId: number;
  userId: number;
  role: ProjectRole;
  joinedAt: string;
};

class ProjectService {
  async createProject(payload: CreateProjectPayload): Promise<Project> {
    const response = await api.post<Project>('/projects', payload);
    return response.data;
  }

  async createGitlabProject(payload: CreateGitlabProjectPayload): Promise<Project> {
    const response = await api.post<Project>('/projects/gitlab', payload);
    return response.data;
  }

  async getProjects(): Promise<Project[]> {
    const response = await api.get<Project[]>('/projects');
    return response.data;
  }

  async getProjectById(projectId: number): Promise<Project> {
    const response = await api.get<Project>(`/projects/${projectId}`);
    return response.data;
  }

  async getProjectMembers(projectId: number): Promise<ProjectMember[]> {
    const response = await api.get<ProjectMember[]>(`/projects/${projectId}/members`);
    return response.data;
  }

  async getMyPermissions(projectId: number): Promise<string[]> {
    const response = await api.get<string[]>(`/projects/${projectId}/my-permissions`);
    return response.data;
  }

  async rotateGitlabAccessToken(projectId: number, payload: RotateProjectAccessTokenPayload = {}): Promise<RotateProjectAccessTokenResponse> {
    const response = await api.post<RotateProjectAccessTokenResponse>(`/projects/${projectId}/gitlab/access-token`, payload);
    return response.data;
  }
}

export const projectService = new ProjectService();
