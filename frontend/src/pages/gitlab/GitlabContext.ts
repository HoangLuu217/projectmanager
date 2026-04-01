import { useOutletContext } from 'react-router-dom';
import type { GitlabCommit, GitlabMergeRequest, GitlabPipeline, Vulnerability, VulnerabilityStatus } from '../../services/gitlab.service';

export type GitlabOutletContext = {
  commits: GitlabCommit[];
  mergeRequests: GitlabMergeRequest[];
  pipelines: GitlabPipeline[];
  vulnerabilities: Vulnerability[];
  canUpdateVulnerability: boolean;
  canSync: boolean;
  syncing: boolean;
  configMissing: boolean;
  handleUpdateVulnerabilityStatus: (id: number, status: VulnerabilityStatus) => Promise<void>;
  handleSyncVulnerabilities: () => Promise<void>;
};

export function useGitlabContext() {
  return useOutletContext<GitlabOutletContext>();
}
