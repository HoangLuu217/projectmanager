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
  task?: { id: number; title: string } | null;
  labels: string[] | null;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  closed_at: string | null;
  gitlab_web_url: string | null;
};

export type GitlabChangedFile = {
  old_path: string;
  new_path: string;
  a_mode?: string | null;
  b_mode?: string | null;
  new_file?: boolean;
  renamed_file?: boolean;
  deleted_file?: boolean;
  diff?: string;
  too_large?: boolean;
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

export type GitlabProjectWebhook = {
  id: number;
  url: string;
  push_events: boolean;
  merge_requests_events: boolean;
  pipeline_events: boolean;
  enable_ssl_verification: boolean;
  created_at?: string;
  [key: string]: unknown;
};

export type ProjectWebhookInfo = {
  project_id: number;
  repo_id: string;
  expected_webhook_url: string;
  saved_webhook_id: number | null;
  saved_webhook_url: string | null;
  matched_webhook: GitlabProjectWebhook | null;
  webhooks: GitlabProjectWebhook[];
};

export type CreateWebhookResponse = {
  created: boolean;
  project_id: number;
  repo_id: string;
  webhook: GitlabProjectWebhook;
};

export type CreateWebhookPayload = {
  name?: string;
  triggers?: Record<string, boolean>;
};

export type UpdateWebhookPayload = CreateWebhookPayload;
export type TestWebhookResponse = {
  tested: boolean;
  webhook_id: number;
  trigger: string;
  result: unknown;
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

  async updateIssue(projectId: number, issueId: number, data: { title?: string; description?: string; labels?: string[]; assignee_id?: number | null }): Promise<GitlabIssue> {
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

  async getChangedFiles(projectId: number, options: { mrIid?: string; commitSha?: string }): Promise<GitlabChangedFile[]> {
    const params = new URLSearchParams();

    if (options.mrIid) {
      params.set('mr_iid', options.mrIid);
    }

    if (options.commitSha) {
      params.set('commit_sha', options.commitSha);
    }

    const query = params.toString();
    const endpoint = query
      ? `/gitlab/${projectId}/changed-files?${query}`
      : `/gitlab/${projectId}/changed-files`;

    const response = await api.get<GitlabChangedFile[]>(endpoint);
    return response.data;
  }

  async getVulnerabilities(projectId: number): Promise<Vulnerability[]> {
    const response = await api.get<Vulnerability[]>(`/gitlab/${projectId}/vulnerabilities`);
    return response.data;
  }

  async getProjectWebhooks(projectId: number): Promise<ProjectWebhookInfo> {
    const response = await api.get<ProjectWebhookInfo>(`/gitlab/webhook/${projectId}`);
    return response.data;
  }

  async createProjectWebhook(projectId: number, payload: CreateWebhookPayload = {}): Promise<CreateWebhookResponse> {
    const response = await api.post<CreateWebhookResponse>(`/gitlab/webhook/${projectId}/create`, payload);
    return response.data;
  }

  async updateProjectWebhook(projectId: number, hookId: number, payload: UpdateWebhookPayload = {}): Promise<GitlabProjectWebhook> {
    const response = await api.put<GitlabProjectWebhook>(`/gitlab/webhook/${projectId}/${hookId}`, payload);
    return response.data;
  }

  async deleteProjectWebhook(projectId: number, hookId: number): Promise<{ deleted: boolean; webhook_id: number }> {
    const response = await api.delete<{ deleted: boolean; webhook_id: number }>(`/gitlab/webhook/${projectId}/${hookId}`);
    return response.data;
  }

  async testProjectWebhook(projectId: number, hookId: number, trigger = 'push_events'): Promise<TestWebhookResponse> {
    const response = await api.post<TestWebhookResponse>(`/gitlab/webhook/${projectId}/${hookId}/test`, { trigger });
    return response.data;
  }

  async updateVulnerabilityStatus(id: number, status: VulnerabilityStatus): Promise<Vulnerability> {
    const response = await api.patch<Vulnerability>(`/gitlab/vulnerabilities/${id}`, { status });
    return response.data;
  }
}

export const gitlabService = new GitlabService();
