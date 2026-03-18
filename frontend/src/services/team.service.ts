import api from '../api/axiosInstance';

export type Team = {
  id: number;
  project_id: number;
  name: string;
  created_at: string;
  updated_at: string;
};

export type TeamMember = {
  id: number;
  team_id: number;
  user_id: number;
  status: string;
  joined_at: string;
  left_at: string | null;
  user?: {
    id: number;
    full_name: string;
    email: string;
  };
};

export type ProjectMemberPermissionView = {
  project_member_id: number;
  user_id: number;
  role: string;
  permissions: string[];
};

export type InternReport = {
  user_id: number;
  intern: {
    id: number;
    full_name: string;
    email: string;
  };
  metrics: {
    completed_tasks: number;
    commits: number;
    mr_reviews: number;
    build_fail_rate: number;
  };
  weekly_quality_scores: Array<{
    project_id: number;
    week_start_date: string;
    total_score: number;
    coverage_score: number;
    build_pass_rate: number;
    avg_mr_review_time_hours: number;
  }>;
};

export type TeamInternPerformance = {
  team_id: number;
  project_id: number;
  intern_count: number;
  interns: InternReport[];
};

class TeamService {
  async getTeamsByProject(projectId: number): Promise<Team[]> {
    const response = await api.get<Team[]>(`/projects/${projectId}/teams`);
    return response.data;
  }

  async getTeamMembers(projectId: number, teamId: number): Promise<TeamMember[]> {
    const response = await api.get<TeamMember[]>(`/projects/${projectId}/teams/${teamId}/members`);
    return response.data;
  }

  async addTeamMember(projectId: number, teamId: number, userId: number): Promise<TeamMember> {
    const response = await api.post<TeamMember>(`/projects/${projectId}/teams/${teamId}/members`, {
      user_id: userId,
    });
    return response.data;
  }

  async removeTeamMember(projectId: number, teamId: number, userId: number): Promise<void> {
    await api.delete(`/projects/${projectId}/teams/${teamId}/members/${userId}`);
  }

  async getProjectPermissions(projectId: number): Promise<ProjectMemberPermissionView[]> {
    const response = await api.get<ProjectMemberPermissionView[]>(`/projects/${projectId}/permissions`);
    return response.data;
  }

  async getTeamInternPerformance(teamId: number): Promise<TeamInternPerformance> {
    const response = await api.get<TeamInternPerformance>(`/teams/${teamId}/intern-performance`);
    return response.data;
  }

  async getUserInternReport(userId: number, projectId?: number): Promise<InternReport> {
    const query = typeof projectId === 'number' ? `?projectId=${projectId}` : '';
    const response = await api.get<InternReport>(`/users/${userId}/intern-report${query}`);
    return response.data;
  }
}

export const teamService = new TeamService();
