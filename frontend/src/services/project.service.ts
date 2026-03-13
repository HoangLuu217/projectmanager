import api from '../api/axiosInstance';
import type { ProjectRole } from '../types/project';

export enum ProjectVisibility {
  PUBLIC = 'PUBLIC',
  INTERNAL = 'INTERNAL',
  PRIVATE = 'PRIVATE'
}

export type Project = {
  id: number;
  name: string;
  description?: string | null;
  created_by: number;
  gitlabProjectId?: string | null;
  visibility: ProjectVisibility;
};

export type ProjectMember = {
  id: number;
  projectId: number;
  userId: number;
  role: ProjectRole;
  joinedAt: string;
};

class ProjectService {
  async getProjects(): Promise<Project[]> {
    const response = await api.get<Project[]>('/projects');
    return response.data;
  }

  async getProjectMembers(projectId: number): Promise<ProjectMember[]> {
    const response = await api.get<ProjectMember[]>(`/projects/${projectId}/members`);
    return response.data;
  }

  async requestJoin(projectId: number, requestedRole: ProjectRole, message?: string) {
    const response = await api.post(`/projects/${projectId}/join-request`, {
      requested_role: requestedRole,
      message: message ?? null,
    });
    return response.data;
  }
}

export const projectService = new ProjectService();
