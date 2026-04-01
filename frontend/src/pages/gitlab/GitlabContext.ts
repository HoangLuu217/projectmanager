import { useOutletContext } from 'react-router-dom';
import type { GitlabCommit, GitlabMergeRequest, GitlabPipeline, Vulnerability, VulnerabilityStatus } from '../../services/gitlab.service';
import type { ProjectMember } from '../../services/project.service';

export type GitlabOutletContext = {
  commits: GitlabCommit[];
  mergeRequests: GitlabMergeRequest[];
  pipelines: GitlabPipeline[];
  vulnerabilities: Vulnerability[];
  projectMembers: ProjectMember[];
  canUpdateVulnerability: boolean;
  canSync: boolean;
  syncing: boolean;
  configMissing: boolean;
  handleUpdateVulnerabilityStatus: (id: number, status: VulnerabilityStatus) => Promise<void>;
  handleUpdateVulnerability: (id: number, payload: {
    status?: VulnerabilityStatus;
    assigned_to?: number | null;
    due_date?: string | null;
    fix_evidence_url?: string | null;
    verify_evidence_url?: string | null;
  }) => Promise<void>;
  handleSyncVulnerabilities: () => Promise<void>;
};

export function useGitlabContext() {
  return useOutletContext<GitlabOutletContext>();
}
