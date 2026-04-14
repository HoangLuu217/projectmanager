import { useOutletContext } from 'react-router-dom';
import type { GitlabCommit, GitlabMergeRequest, GitlabPipeline, Vulnerability, VulnerabilityStatus } from '../../services/gitlab.service';
import type { ProjectMember, ProjectMetrics } from '../../services/project.service';

export type GitlabOutletContext = {
  commits: GitlabCommit[];
  mergeRequests: GitlabMergeRequest[];
  pipelines: GitlabPipeline[];
  vulnerabilities: Vulnerability[];
  projectMembers: ProjectMember[];
  lastSyncedAt: string | null;
  isDataStale: boolean;
  canUpdateVulnerability: boolean;
  canReviewVulnerability: boolean;
  canManageVulnerabilityPlanning: boolean;
  canSync: boolean;
  syncing: boolean;
  loadingData: boolean;
  configMissing: boolean;
  projectMetrics: ProjectMetrics | null;
  handleRefreshGitlabData: () => Promise<void>;
  handleSyncAll: () => Promise<void>;
  handleUpdateVulnerabilityStatus: (id: number, status: VulnerabilityStatus) => Promise<void>;
  handleUpdateVulnerability: (id: number, payload: {
    status?: VulnerabilityStatus;
    assigned_to?: number | null;
    due_date?: string | null;
    fix_evidence_url?: string | null;
    verify_evidence_url?: string | null;
    review_action?: 'reject';
    review_note?: string | null;
  }) => Promise<boolean>;
  handleSyncVulnerabilities: () => Promise<void>;
};

export function useGitlabContext() {
  return useOutletContext<GitlabOutletContext>();
}
