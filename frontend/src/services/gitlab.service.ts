import api from '../api/axiosInstance';

export type GitlabConfig = {
  id: number;
  project_id: number;
  gitlab_repo_url: string;
  repo_id: string;
  token_expires_at: string | null;
  last_synced_at: string | null;
  updated_at: string;
};

export type GitlabCommit = {
  id: number;
  gitlab_config_id: number;
  commit_hash: string;
  message: string;
  author_id: number | null;
  task_id: number | null;
  committed_at: string;
};

export type GitlabMergeRequest = {
  id: number;
  gitlab_config_id: number;
  title: string;
  status: 'OPEN' | 'MERGED' | 'CLOSED';
  author_id: number | null;
  task_id: number | null;
  created_at: string;
  merged_at: string | null;
  updated_at: string;
};

export type GitlabPipeline = {
  id: number;
  gitlab_config_id: number;
  status: 'SUCCESS' | 'FAILED' | 'RUNNING';
  coverage: number | null;
  duration_seconds: number | null;
  ran_at: string;
};

export type GitlabIssue = {
  id: number;
  gitlab_config_id: number;
  gitlab_issue_id: number;
  title: string;
  description: string | null;
  status: 'OPENED' | 'CLOSED' | 'REOPENED';
  priority: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  assignee_id: number | null;
  assignee?: { id: number; full_name: string } | null;
  author_id: number | null;
  task_id: number | null;
  labels: string[] | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  gitlab_web_url: string | null;
};

export type VulnerabilityStatus = 'OPEN' | 'IN_PROGRESS' | 'FIXED' | 'VERIFIED';
export type VulnerabilitySeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type Vulnerability = {
  id: number;
  title: string;
  short_title?: string;
  description: string | null;
  severity: VulnerabilitySeverity;
  status: VulnerabilityStatus;
  scanner?: string | null;
  issue_type?: string;
  risk_summary?: string;
  fix_hint?: string;
  detected_at: string;
};

type SyncResponse = {
  message: string;
  count?: number;
};

class GitlabService {
  async getConfig(projectId: number): Promise<GitlabConfig> {
    const response = await api.get<GitlabConfig>(`/gitlab/config/${projectId}`);
    return response.data;
  }

  async syncAll(projectId: number): Promise<SyncResponse> {
    const response = await api.post<SyncResponse>(`/gitlab/sync/${projectId}`);
    return response.data;
  }

  async syncVulnerabilities(projectId: number): Promise<SyncResponse> {
    const response = await api.post<SyncResponse>(`/gitlab/sync/${projectId}/vulnerabilities`);
    return response.data;
  }

  async getCommits(projectId: number): Promise<GitlabCommit[]> {
    const response = await api.get<GitlabCommit[]>(`/gitlab/${projectId}/commits`);
    return response.data;
  }

  async getMergeRequests(projectId: number): Promise<GitlabMergeRequest[]> {
    const response = await api.get<GitlabMergeRequest[]>(`/gitlab/${projectId}/merge-requests`);
    return response.data;
  }

  async getPipelines(projectId: number): Promise<GitlabPipeline[]> {
    const response = await api.get<GitlabPipeline[]>(`/gitlab/${projectId}/pipelines`);
    return response.data;
  }

  async syncIssues(projectId: number): Promise<SyncResponse> {
    const response = await api.post<SyncResponse>(`/gitlab/sync/${projectId}/issues`);
    return response.data;
  }

  async syncIssuesMock(projectId: number): Promise<SyncResponse> {
    const response = await api.post<SyncResponse>(`/gitlab/sync-issues-mock/${projectId}`);
    return response.data;
  }

  async getIssues(projectId: number): Promise<GitlabIssue[]> {
    const response = await api.get<GitlabIssue[]>(`/gitlab/${projectId}/issues`);
    return response.data;
  }

  async getIssue(projectId: number, issueId: number): Promise<GitlabIssue> {
    const response = await api.get<GitlabIssue>(`/gitlab/${projectId}/issues/${issueId}`);
    return response.data;
  }

  async createIssue(projectId: number, data: { 
    title: string
    description?: string
    labels?: string[]
    assignee_id?: number | null
    task_id?: number | null
    due_date?: string | null
  }): Promise<GitlabIssue> {
    const response = await api.post<GitlabIssue>(`/gitlab/${projectId}/issues`, data);
    return response.data;
  }

  async updateIssue(projectId: number, issueId: number, data: { title?: string; description?: string; labels?: string[] }): Promise<GitlabIssue> {
    const response = await api.put<GitlabIssue>(`/gitlab/${projectId}/issues/${issueId}`, data);
    return response.data;
  }

  async closeIssue(projectId: number, issueId: number): Promise<GitlabIssue> {
    const response = await api.post<GitlabIssue>(`/gitlab/${projectId}/issues/${issueId}/close`);
    return response.data;
  }

  async reopenIssue(projectId: number, issueId: number): Promise<GitlabIssue> {
    const response = await api.post<GitlabIssue>(`/gitlab/${projectId}/issues/${issueId}/reopen`);
    return response.data;
  }

  async deleteIssue(projectId: number, issueId: number): Promise<{ message: string }> {
    const response = await api.delete<{ message: string }>(`/gitlab/${projectId}/issues/${issueId}`);
    return response.data;
  }

  async getVulnerabilities(projectId: number): Promise<Vulnerability[]> {
    const response = await api.get<Vulnerability[]>(`/gitlab/${projectId}/vulnerabilities`);
    return response.data;
  }

  async updateVulnerabilityStatus(id: number, status: VulnerabilityStatus): Promise<Vulnerability> {
    const response = await api.patch<Vulnerability>(`/gitlab/vulnerabilities/${id}`, { status });
    return response.data;
  }
}

export const gitlabService = new GitlabService();
