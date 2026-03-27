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

  async updateVulnerabilityStatus(id: number, status: VulnerabilityStatus): Promise<Vulnerability> {
    const response = await api.patch<Vulnerability>(`/gitlab/vulnerabilities/${id}`, { status });
    return response.data;
  }
}

export const gitlabService = new GitlabService();
