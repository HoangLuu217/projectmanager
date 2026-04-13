import { useMemo, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext.ts';
import { gitlabService, type GitlabPipelineJob } from '../../services/gitlab.service';
import '../../styles/gitlab/GitlabPipelines.css';
import { getAvatarInitials, resolveAvatarUrl } from '../../utils/avatar';
import { PipelineStagesDisplay } from './PipelineStagesDisplay';
export default function GitlabPipelines() {
  const { pipelines, commits, configMissing } = useGitlabContext();
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const authorIdParam = searchParams.get('authorId');
  const authorNameQuery = searchParams.get('authorName') ?? '';
  const statusQuery = (searchParams.get('status') ?? '').toUpperCase();
  const parsedAuthorId = authorIdParam ? Number(authorIdParam) : NaN;
  const initialAuthorId = Number.isFinite(parsedAuthorId) && parsedAuthorId > 0 ? parsedAuthorId : null;
  const pipelineStatusFilter = statusQuery === 'SUCCESS' || statusQuery === 'FAILED' || statusQuery === 'RUNNING' ? statusQuery : null;
  const [activeTab, setActiveTab] = useState<'ALL' | 'FINISHED' | 'RUNNING'>('ALL');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('query') ?? '');
  const [expandedPipelineId, setExpandedPipelineId] = useState<number | null>(null);
  const [jobsByPipelineId, setJobsByPipelineId] = useState<Record<number, GitlabPipelineJob[]>>({});
  const [loadingJobsByPipelineId, setLoadingJobsByPipelineId] = useState<Record<number, boolean>>({});
  const [selectedAuthor, setSelectedAuthor] = useState<{ name: string; avatarUrl: string | null } | null>(null);

  const commitsByHash = useMemo(() => {
    const map = new Map<string, (typeof commits)[number]>();
    commits.forEach((commit) => {
      map.set(commit.commit_hash, commit);
    });
    return map;
  }, [commits]);

  const filtered = useMemo(() => {
    let source = pipelines;
    if (activeTab === 'FINISHED') {
      source = source.filter((p) => p.status === 'SUCCESS' || p.status === 'FAILED');
    } else if (activeTab === 'RUNNING') {
      source = source.filter((p) => p.status === 'RUNNING');
    }

    if (initialAuthorId !== null) {
      source = source.filter((pipeline, index) => {
        const commit = pipeline.sha ? commitsByHash.get(pipeline.sha) : commits[index % Math.max(commits.length, 1)];
        const commitAuthorId = commit?.author_id ?? commit?.author?.id ?? null;
        return commitAuthorId === initialAuthorId;
      });
    }

    if (pipelineStatusFilter !== null) {
      source = source.filter((pipeline) => pipeline.status === pipelineStatusFilter);
    }

    if (!searchQuery.trim()) return source;

    const query = searchQuery.trim().toLowerCase();
    return source.filter((p, index) => {
      const commit = p.sha ? commitsByHash.get(p.sha) : commits[index % Math.max(commits.length, 1)];
      const candidate = [
        String(p.id),
        String(p.gitlab_pipeline_id ?? ''),
        String(p.status ?? ''),
        String(p.ref ?? ''),
        String(p.sha ?? ''),
        String(commit?.message ?? ''),
        String(commit?.author?.full_name ?? commit?.author_name ?? ''),
      ]
        .join(' ')
        .toLowerCase();

      return candidate.includes(query);
    });
  }, [pipelines, activeTab, searchQuery, commitsByHash, commits, initialAuthorId, pipelineStatusFilter]);

  const runningCount = pipelines.filter((item) => item.status === 'RUNNING').length;
  const finishedCount = pipelines.filter((item) => item.status !== 'RUNNING').length;

  const loadPipelineJobs = async (pipelineGitlabId: number) => {
    const numericProjectId = Number(projectId);
    if (!Number.isFinite(numericProjectId)) return;

    if (jobsByPipelineId[pipelineGitlabId]) {
      return;
    }

    setLoadingJobsByPipelineId((prev) => ({ ...prev, [pipelineGitlabId]: true }));
    try {
      const jobs = await gitlabService.getPipelineJobs(numericProjectId, pipelineGitlabId);
      setJobsByPipelineId((prev) => ({ ...prev, [pipelineGitlabId]: jobs }));
    } finally {
      setLoadingJobsByPipelineId((prev) => ({ ...prev, [pipelineGitlabId]: false }));
    }
  };

  const togglePipelineJobs = (pipelineGitlabId: number) => {
    if (expandedPipelineId === pipelineGitlabId) {
      setExpandedPipelineId(null);
      return;
    }

    setExpandedPipelineId(pipelineGitlabId);
    void loadPipelineJobs(pipelineGitlabId);
  };

  const summarizeFailureReason = (jobs: GitlabPipelineJob[]) => {
    const failed = jobs.find((job) => job.status === 'failed');
    if (failed) return `Failed at stage ${failed.stage} / job ${failed.name}`;
    const running = jobs.find((job) => job.status === 'running' || job.status === 'pending');
    if (running) return `Running stage ${running.stage} / job ${running.name}`;
    return 'All jobs passed.';
  };

  if (configMissing) return null;

  return (
    <div className="gl-pipeline-container">
      <div className="gl-page-path">
        <span className="gl-breadcrumb-item" onClick={() => navigate('/')}>Project Hub</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}`)}>Projects</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}/gitlab/overview`)}>Gitlab</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <strong className="text-body gl-breadcrumb-item">Pipelines</strong>
      </div>

      <div className="gl-pipeline-tabs">
        <button
          type="button"
          className={`gl-pipeline-tab ${activeTab === 'ALL' ? 'active' : ''}`}
          onClick={() => setActiveTab('ALL')}
        >
          All <span>{pipelines.length}</span>
        </button>
        <button
          type="button"
          className={`gl-pipeline-tab ${activeTab === 'FINISHED' ? 'active' : ''}`}
          onClick={() => setActiveTab('FINISHED')}
        >
          Finished <span>{finishedCount}</span>
        </button>
        <button
          type="button"
          className={`gl-pipeline-tab ${activeTab === 'RUNNING' ? 'active' : ''}`}
          onClick={() => setActiveTab('RUNNING')}
        >
          Running <span>{runningCount}</span>
        </button>

        <div className="gl-filter-actions-right" style={{ alignSelf: 'center' }}>
          <button type="button" className="gl-btn-light">View analytics</button>
          <button type="button" className="gl-btn-light">Clear runner caches</button>
          <button type="button" className="gl-btn-primary">New pipeline</button>
        </div>
      </div>

      <div className="gl-pipeline-filterbar second-row">
        {initialAuthorId !== null ? (
          <span className="gl-pill-glow" style={{ alignSelf: 'center' }}>
            Author: {authorNameQuery || `#${initialAuthorId}`}
          </span>
        ) : null}
        <div className="gl-filter-input-wrap">
          <i className="bi bi-search" />
          <input
            type="text"
            className="gl-filter-input"
            placeholder="Filter by pipeline ID, status, ref, SHA, commit message, author"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
        </div>
        <button type="button" className="gl-btn-light">Show Pipeline ID</button>
      </div>

      <div className="gl-pipeline-table-header">
        <div>Status</div>
        <div>Pipeline</div>
        <div>Created by</div>
        <div>Stages</div>
        <div>Actions</div>
      </div>

      <div className="gl-pipeline-list">
        {filtered.map((pipeline, index) => {
          const commit = pipeline.sha ? commitsByHash.get(pipeline.sha) : commits[index % Math.max(commits.length, 1)];
          const commitMsg = commit?.message || `Pipeline #${pipeline.id}`;
          const authorName = commit?.author?.full_name || commit?.author_name || 'Unknown';
          const avatarUrl = resolveAvatarUrl(commit?.author?.avatar_url ?? null);
          const pipelineClass = pipeline.status.toLowerCase();
          const parsedGitlabPipelineId = pipeline.gitlab_pipeline_id ? Number(pipeline.gitlab_pipeline_id) : NaN;
          const pipelineGitlabId = Number.isFinite(parsedGitlabPipelineId) ? parsedGitlabPipelineId : pipeline.id;
          const jobs = jobsByPipelineId[pipelineGitlabId] ?? [];
          const jobsLoading = Boolean(loadingJobsByPipelineId[pipelineGitlabId]);
          const isExpanded = expandedPipelineId === pipelineGitlabId;
          const failureReason = jobs.length > 0 ? summarizeFailureReason(jobs) : null;

          return (
            <div key={pipeline.id} className="gl-pipeline-item-wrap">
              <div className="gl-pipeline-item">
                <div className="gl-status-col">
                  <span className={`gl-status-pill ${pipelineClass}`}>
                    <span className="dot" />
                    {pipeline.status === 'SUCCESS' ? 'Passed' : pipeline.status === 'FAILED' ? 'Failed' : 'Running'}
                  </span>
                </div>
                <div className="gl-pipeline-info">
                  <h4>{commitMsg}</h4>
                  <div className="gl-pipeline-meta">
                    <span>#{pipelineGitlabId}</span>
                    <span>coverage {pipeline.coverage ?? 0}%</span>
                    <span>{pipeline.duration_seconds ?? '-'}s</span>
                    {pipeline.ref ? <span>ref {pipeline.ref}</span> : null}
                  </div>
                  {failureReason ? <div className="gl-pipeline-reason">{failureReason}</div> : null}
                </div>
                <button
                  type="button"
                  className="gl-created-by gl-created-by--button"
                  onClick={() => setSelectedAuthor({ name: authorName, avatarUrl })}
                  title="View user profile"
                >
                  {avatarUrl ? (
                    <img className="gl-pipeline-avatar" src={avatarUrl} alt={authorName} />
                  ) : (
                    <div className="gl-pipeline-avatar gl-avatar-fallback">{getAvatarInitials(authorName)}</div>
                  )}
                  <span>{authorName}</span>
                </button>
                <PipelineStagesDisplay projectId={Number(projectId)} pipelineGitlabId={pipelineGitlabId} />
                <div className="gl-row-actions">
                  {pipeline.web_url ? (
                    <a className="gl-row-link" href={pipeline.web_url} target="_blank" rel="noreferrer" title="Open pipeline in GitLab">
                      <i className="bi bi-box-arrow-up-right" />
                    </a>
                  ) : null}
                  <button type="button" title="View jobs" onClick={() => togglePipelineJobs(pipelineGitlabId)}>
                    <i className={`bi ${isExpanded ? 'bi-chevron-up' : 'bi-chevron-down'}`} />
                  </button>
                </div>
              </div>

              {isExpanded ? (
                <div className="gl-pipeline-jobs">
                  {jobsLoading ? <div className="gl-pipeline-jobs-empty">Loading jobs...</div> : null}
                  {!jobsLoading && jobs.length === 0 ? <div className="gl-pipeline-jobs-empty">No jobs found for this pipeline.</div> : null}
                  {!jobsLoading && jobs.length > 0 ? (
                    <div className="gl-pipeline-jobs-list">
                      {jobs.map((job) => (
                        <div key={job.id} className="gl-pipeline-job-row">
                          <span className={`gl-job-status ${job.status}`}>{job.status}</span>
                          <span className="gl-job-stage">{job.stage}</span>
                          <span className="gl-job-name">{job.name}</span>
                          <span className="gl-job-duration">{job.duration ?? '-'}s</span>
                          {job.web_url ? (
                            <a href={job.web_url} target="_blank" rel="noreferrer" className="gl-job-link">
                              View job
                            </a>
                          ) : (
                            <span className="gl-job-link muted">No link</span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
        {filtered.length === 0 ? <div className="gl-empty-state">No pipelines found</div> : null}
      </div>

      {selectedAuthor ? (
        <div className="gl-user-modal-backdrop" role="presentation" onClick={() => setSelectedAuthor(null)}>
          <div className="gl-user-modal" role="dialog" aria-modal="true" aria-label="User profile" onClick={(e) => e.stopPropagation()}>
            <button type="button" className="gl-user-modal-close" onClick={() => setSelectedAuthor(null)} aria-label="Close">
              <i className="bi bi-x-lg" />
            </button>
            {selectedAuthor.avatarUrl ? (
              <img className="gl-user-modal-avatar" src={selectedAuthor.avatarUrl} alt={selectedAuthor.name} />
            ) : (
              <div className="gl-user-modal-avatar gl-avatar-fallback">{getAvatarInitials(selectedAuthor.name)}</div>
            )}
            <h4>{selectedAuthor.name}</h4>
          </div>
        </div>
      ) : null}
    </div>
  );
}

