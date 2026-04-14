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
  short_hash?: string | null;
  title?: string | null;
  author_name?: string | null;
  author_email?: string | null;
  web_url?: string | null;
  message: string;
  author_id: number | null;
  task_id: number | null;
  committed_at: string;
  author?: {
    id: number;
    full_name: string;
    email?: string | null;
    avatar_url?: string | null;
  } | null;
};

export type GitlabCommitDetail = {
  id: string;
  short_id: string;
  title: string;
  message: string;
  author_name: string;
  author_email: string;
  committed_date: string;
  created_at: string;
  web_url: string;
  stats: { additions: number; deletions: number; total: number } | null;
  parent_ids: string[];
  merge_requests: Array<{ id: number; iid: number; title: string; state: string; web_url: string }>;
  pipelines: Array<{ id: number; status: string; ref?: string | null; web_url?: string | null; updated_at?: string | null }>;
  diff: Array<{
    old_path: string;
    new_path: string;
    new_file: boolean;
    rename_file: boolean;
    deleted_file: boolean;
    diff: string;
  }>;
};

export type GitlabMergeRequest = {
  id: number;
  gitlab_config_id: number;
  gitlab_mr_iid: number | null;
  title: string;
  status: 'OPEN' | 'MERGED' | 'CLOSED';
  author_id: number | null;
  author_name?: string | null;
  author_username?: string | null;
  author_avatar_url?: string | null;
  comment_count?: number;
  pipeline_status?: 'SUCCESS' | 'FAILED' | 'RUNNING' | null;
  task_id: number | null;
  created_at: string;
  merged_at: string | null;
  updated_at: string;
  author?: {
    id: number;
    full_name: string;
    email?: string | null;
    avatar_url?: string | null;
  } | null;
};

export type GitlabPipeline = {
  id: number;
  gitlab_config_id: number;
  gitlab_pipeline_id?: string | null;
  ref?: string | null;
  sha?: string | null;
  web_url?: string | null;
  status: 'SUCCESS' | 'FAILED' | 'RUNNING';
  coverage: number | null;
  duration_seconds: number | null;
  ran_at: string;
};

export type GitlabPipelineJob = {
  id: number;
  name: string;
  stage: string;
  status: string;
  duration: number | null;
  started_at: string | null;
  finished_at: string | null;
  web_url: string | null;
  allow_failure: boolean;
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

export type GitlabMergeRequestComment = {
  id: number;
  body: string;
  system?: boolean;
  created_at: string;
  author?: {
    name?: string;
    username?: string;
  };
};

export type GitlabMergeRequestSummary = {
  id: number;
  iid: number;
  title: string;
  description: string;
  state: 'OPENED' | 'MERGED' | 'CLOSED' | string;
  source_branch: string | null;
  target_branch: string | null;
  sha: string | null;
  web_url: string | null;
  updated_at: string | null;
  commits_count: number;
  pipelines_count: number;
  changes_count: number;
  force_remove_source_branch?: boolean;
  squash?: boolean;
  has_conflicts?: boolean;
};

export type UpdateMergeRequestPayload = {
  title?: string;
  description?: string;
  remove_source_branch?: boolean;
  squash?: boolean;
};

export type VulnerabilityStatus = 'OPEN' | 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'FIXED' | 'VERIFIED';
export type VulnerabilitySeverity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';

export type Vulnerability = {
  id: number;
  title: string;
  short_title?: string;
  description: string | null;
  severity: VulnerabilitySeverity;
  status: VulnerabilityStatus;
  assigned_to?: number | null;
  due_date?: string | null;
  scanner?: string | null;
  issue_type?: string;
  risk_summary?: string;
  fix_hint?: string;
  detected_at: string;
  location_file?: string | null;
  location_start_line?: number | null;
  location_end_line?: number | null;
  reference_url?: string | null;
  cve?: string | null;
  fix_evidence_url?: string | null;
  verify_evidence_url?: string | null;
  review_note?: string | null;
  reviewed_by?: number | null;
  reviewed_at?: string | null;
};

export type UpdateVulnerabilityPayload = {
  status?: VulnerabilityStatus;
  assigned_to?: number | null;
  due_date?: string | null;
  fix_evidence_url?: string | null;
  verify_evidence_url?: string | null;
  review_action?: 'reject';
  review_note?: string | null;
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

  async getCommitDetails(projectId: number, sha: string): Promise<GitlabCommitDetail> {
    const response = await api.get<GitlabCommitDetail>(`/gitlab/${projectId}/commits/${sha}`);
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

  async getPipelineJobs(projectId: number, pipelineId: number): Promise<GitlabPipelineJob[]> {
    const response = await api.get<GitlabPipelineJob[]>(`/gitlab/${projectId}/pipelines/${pipelineId}/jobs`);
    return response.data;
  }

  async addMergeRequestComment(projectId: number, mrIid: string, body: string): Promise<any> {
    const response = await api.post(`/gitlab/${projectId}/merge-requests/${mrIid}/notes`, { body });
    return response.data;
  }

  async updateMergeRequestComment(projectId: number, mrIid: string, noteId: number, body: string): Promise<any> {
    const response = await api.put(`/gitlab/${projectId}/merge-requests/${mrIid}/notes/${noteId}`, { body });
    return response.data;
  }

  async deleteMergeRequestComment(projectId: number, mrIid: string, noteId: number): Promise<any> {
    const response = await api.delete(`/gitlab/${projectId}/merge-requests/${mrIid}/notes/${noteId}`);
    return response.data;
  }

  async getMergeRequestComments(projectId: number, mrIid: string): Promise<GitlabMergeRequestComment[]> {
    const response = await api.get<GitlabMergeRequestComment[]>(`/gitlab/${projectId}/merge-requests/${mrIid}/notes`);
    return response.data;
  }

  async getMergeRequestCommits(projectId: number, mrIid: string): Promise<GitlabCommit[]> {
    const response = await api.get<GitlabCommit[]>(`/gitlab/${projectId}/merge-requests/${mrIid}/commits`);
    return response.data;
  }

  async getMergeRequestPipelines(projectId: number, mrIid: string): Promise<GitlabPipeline[]> {
    const response = await api.get<GitlabPipeline[]>(`/gitlab/${projectId}/merge-requests/${mrIid}/pipelines`);
    return response.data;
  }

  async getMergeRequestSummary(projectId: number, mrIid: string): Promise<GitlabMergeRequestSummary> {
    const response = await api.get<GitlabMergeRequestSummary>(`/gitlab/${projectId}/merge-requests/${mrIid}/summary`);
    return response.data;
  }

  async updateMergeRequest(projectId: number, mrIid: string, payload: UpdateMergeRequestPayload): Promise<GitlabMergeRequestSummary> {
    const response = await api.put<GitlabMergeRequestSummary>(`/gitlab/${projectId}/merge-requests/${mrIid}`, payload);
    return response.data;
  }

  async acceptMergeRequest(projectId: number, mrIid: string, payload?: any): Promise<any> {
    const response = await api.put(`/gitlab/${projectId}/merge-requests/${mrIid}/merge`, payload || {});
    return response.data;
  }

  async closeMergeRequest(projectId: number, mrIid: string): Promise<GitlabMergeRequestSummary> {
    const response = await api.post<GitlabMergeRequestSummary>(`/gitlab/${projectId}/merge-requests/${mrIid}/close`);
    return response.data;
  }

  async reopenMergeRequest(projectId: number, mrIid: string): Promise<GitlabMergeRequestSummary> {
    const response = await api.post<GitlabMergeRequestSummary>(`/gitlab/${projectId}/merge-requests/${mrIid}/reopen`);
    return response.data;
  }

  async addMergeRequestComment(projectId: number, mrIid: string, body: string): Promise<any> {
    const response = await api.post(`/gitlab/${projectId}/merge-requests/${mrIid}/notes`, { body });
    return response.data;
  }

  async updateMergeRequestComment(projectId: number, mrIid: string, noteId: number, body: string): Promise<any> {
    const response = await api.put(`/gitlab/${projectId}/merge-requests/${mrIid}/notes/${noteId}`, { body });
    return response.data;
  }

  async deleteMergeRequestComment(projectId: number, mrIid: string, noteId: number): Promise<any> {
    const response = await api.delete(`/gitlab/${projectId}/merge-requests/${mrIid}/notes/${noteId}`);
    return response.data;
  }

  async getMergeRequestComments(projectId: number, mrIid: string): Promise<GitlabMergeRequestComment[]> {
    const response = await api.get<GitlabMergeRequestComment[]>(`/gitlab/${projectId}/merge-requests/${mrIid}/notes`);
    return response.data;
  }

  async getMergeRequestCommits(projectId: number, mrIid: string): Promise<GitlabCommit[]> {
    const response = await api.get<GitlabCommit[]>(`/gitlab/${projectId}/merge-requests/${mrIid}/commits`);
    return response.data;
  }

  async getMergeRequestPipelines(projectId: number, mrIid: string): Promise<GitlabPipeline[]> {
    const response = await api.get<GitlabPipeline[]>(`/gitlab/${projectId}/merge-requests/${mrIid}/pipelines`);
    return response.data;
  }

  async getMergeRequestSummary(projectId: number, mrIid: string): Promise<GitlabMergeRequestSummary> {
    const response = await api.get<GitlabMergeRequestSummary>(`/gitlab/${projectId}/merge-requests/${mrIid}/summary`);
    return response.data;
  }

  async updateMergeRequest(projectId: number, mrIid: string, payload: UpdateMergeRequestPayload): Promise<GitlabMergeRequestSummary> {
    const response = await api.put<GitlabMergeRequestSummary>(`/gitlab/${projectId}/merge-requests/${mrIid}`, payload);
    return response.data;
  }

  async acceptMergeRequest(projectId: number, mrIid: string, payload?: any): Promise<any> {
    const response = await api.put(`/gitlab/${projectId}/merge-requests/${mrIid}/merge`, payload || {});
    return response.data;
  }

  async closeMergeRequest(projectId: number, mrIid: string): Promise<GitlabMergeRequestSummary> {
    const response = await api.post<GitlabMergeRequestSummary>(`/gitlab/${projectId}/merge-requests/${mrIid}/close`);
    return response.data;
  }

  async reopenMergeRequest(projectId: number, mrIid: string): Promise<GitlabMergeRequestSummary> {
    const response = await api.post<GitlabMergeRequestSummary>(`/gitlab/${projectId}/merge-requests/${mrIid}/reopen`);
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

  async updateVulnerability(id: number, payload: UpdateVulnerabilityPayload): Promise<Vulnerability> {
    const response = await api.patch<Vulnerability>(`/gitlab/vulnerabilities/${id}`, payload);
    return response.data;
  }

  async updateVulnerabilityStatus(id: number, status: VulnerabilityStatus): Promise<Vulnerability> {
    return this.updateVulnerability(id, { status });
  }
}

export const gitlabService = new GitlabService();

