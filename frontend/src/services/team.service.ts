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
    avatar_url?: string;
  };
};

export type AdminProjectMember = {
  id: number;
  projectId: number;
  userId: number;
  role: string;
  joinedAt: string;
  user?: {
    id: number;
    full_name: string;
    email: string;
    avatar_url?: string;
  };
};

export type ProjectMemberPermissionView = {
  project_member_id: number;
  user_id: number;
  role: string;
  permissions: string[];
};

export type TrendBy = 'week' | 'month';

export type InternTrackingSummary = {
  update_count: number;
  status_change_count: number;
  done_transition_count: number;
  assigned_task_count: number;
  done_task_count: number;
  in_progress_task_count: number;
  delayed_task_count: number;
  on_time_completion_rate_percent: number;
  avg_completion_time_hours: number;
  active_interns: number;
};

export type InternTrackingRow = {
  user_id: number;
  intern: {
    id: number;
    full_name: string;
    email: string;
  };
  metrics: {
    update_count: number;
    status_change_count: number;
    done_transition_count: number;
    assigned_task_count: number;
    done_task_count: number;
    in_progress_task_count: number;
    delayed_task_count: number;
    stuck_task_count: number;
    status_backtrack_count: number;
    no_update_days: number;
    on_time_completion_rate_percent: number;
    avg_completion_time_hours: number;
    status_change_frequency_per_day: number;
    contribution_rate_percent: number;
    last_activity_at: string | null;
  };
  activity_timeline: Array<{
    task_id: number;
    task_title: string;
    field_name: string;
    old_value: string | null;
    new_value: string | null;
    changed_at: string;
  }>;
  alerts: string[];
};

export type InternTrackingTrendPoint = {
  period_start: string;
  updates: number;
  status_changes: number;
  done_transitions: number;
  unique_contributors: number;
};

export type TeamInternPerformance = {
  team_id: number;
  project_id: number;
  period: {
    from: string;
    to: string;
    trend_by: TrendBy;
  };
  summary: InternTrackingSummary;
  mentors: Array<{
    id: number;
    full_name: string;
    email: string;
    role: string;
  }>;
  member_movements: Array<{
    user_id: number;
    full_name: string;
    email: string;
    action: 'JOIN' | 'LEAVE';
    occurred_at: string;
  }>;
  leaderboard: InternTrackingRow[];
  trend: InternTrackingTrendPoint[];
  team_alerts: string[];
};

export type InternTrackingQuery = {
  from?: string;
  to?: string;
  trendBy?: TrendBy;
};

class TeamService {
  async getAdminProjectMembers(projectId: number): Promise<AdminProjectMember[]> {
    const response = await api.get<AdminProjectMember[]>(`/admin/projects/${projectId}/members`);
    return response.data;
  }

  async getAdminTeamsByProject(projectId: number): Promise<Team[]> {
    const response = await api.get<Team[]>(`/admin/projects/${projectId}/teams`);
    return response.data;
  }

  async createAdminTeam(projectId: number, name: string): Promise<Team> {
    const response = await api.post<Team>(`/admin/projects/${projectId}/teams`, { name });
    return response.data;
  }

  async updateAdminTeam(projectId: number, teamId: number, name: string): Promise<Team> {
    const response = await api.put<Team>(`/admin/projects/${projectId}/teams/${teamId}`, { name });
    return response.data;
  }

  async deleteAdminTeam(projectId: number, teamId: number): Promise<void> {
    await api.delete(`/admin/projects/${projectId}/teams/${teamId}`);
  }

  async getAdminTeamMembers(projectId: number, teamId: number): Promise<TeamMember[]> {
    const response = await api.get<TeamMember[]>(`/admin/projects/${projectId}/teams/${teamId}/members`);
    return response.data;
  }

  async addAdminTeamMember(projectId: number, teamId: number, userId: number): Promise<TeamMember> {
    const response = await api.post<TeamMember>(`/admin/projects/${projectId}/teams/${teamId}/members`, {
      user_id: userId,
    });
    return response.data;
  }

  async removeAdminTeamMember(projectId: number, teamId: number, userId: number): Promise<void> {
    await api.delete(`/admin/projects/${projectId}/teams/${teamId}/members/${userId}`);
  }

  async createTeam(projectId: number, name: string, mentorUserId?: number): Promise<Team> {
    const response = await api.post<Team>(`/projects/${projectId}/teams`, {
      name,
      mentor_user_id: mentorUserId,
    });
    return response.data;
  }

  async updateTeam(projectId: number, teamId: number, name: string): Promise<Team> {
    const response = await api.put<Team>(`/projects/${projectId}/teams/${teamId}`, { name });
    return response.data;
  }

  async updateTeam(projectId: number, teamId: number, name: string): Promise<Team> {
    const response = await api.put<Team>(`/projects/${projectId}/teams/${teamId}`, { name });
    return response.data;
  }

  async getTeamsByProject(projectId: number): Promise<Team[]> {
    const response = await api.get<Team[]>(`/projects/${projectId}/teams`);
    return response.data;
  }

  async getTeamMembers(projectId: number, teamId: number): Promise<TeamMember[]> {
    const response = await api.get<TeamMember[]>(`/projects/${projectId}/teams/${teamId}/members`);
    return response.data;
  }

  async getOccupiedMemberUserIds(projectId: number, teamId: number): Promise<number[]> {
    const response = await api.get<{ userIds: number[] }>(`/projects/${projectId}/teams/${teamId}/occupied-member-ids`);
    return response.data.userIds || [];
  }

  async deleteTeam(projectId: number, teamId: number): Promise<void> {
    await api.delete(`/projects/${projectId}/teams/${teamId}`);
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

  async leaveTeam(projectId: number, teamId: number, successorUserId?: number): Promise<void> {
    await api.delete(`/projects/${projectId}/teams/${teamId}/leave`, {
      params: successorUserId ? { successorUserId } : undefined,
    });
  }

  async getProjectPermissions(projectId: number): Promise<ProjectMemberPermissionView[]> {
    const response = await api.get<ProjectMemberPermissionView[]>(`/projects/${projectId}/permissions`);
    return response.data;
  }

  async getTeamInternPerformance(teamId: number, query: InternTrackingQuery = {}): Promise<TeamInternPerformance> {
    const params = new URLSearchParams();

    if (query.from) {
      params.set('from', query.from);
    }

    if (query.to) {
      params.set('to', query.to);
    }

    if (query.trendBy) {
      params.set('trendBy', query.trendBy);
    }

    const queryString = params.toString();
    const endpoint = queryString
      ? `/teams/${teamId}/intern-performance?${queryString}`
      : `/teams/${teamId}/intern-performance`;

    const response = await api.get<TeamInternPerformance>(endpoint);
    return response.data;
  }

  async getTeamInternReport(teamId: number, userId: number, query: InternTrackingQuery = {}): Promise<InternTrackingRow> {
    const params = new URLSearchParams();

    if (query.from) {
      params.set('from', query.from);
    }

    if (query.to) {
      params.set('to', query.to);
    }

    if (query.trendBy) {
      params.set('trendBy', query.trendBy);
    }

    const queryString = params.toString();
    const endpoint = queryString
      ? `/teams/${teamId}/intern-performance/${userId}?${queryString}`
      : `/teams/${teamId}/intern-performance/${userId}`;

    const response = await api.get<InternTrackingRow>(endpoint);
    return response.data;
  }
}

export const teamService = new TeamService();
