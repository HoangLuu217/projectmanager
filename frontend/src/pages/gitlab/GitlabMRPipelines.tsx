import { useEffect, useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext';
import { DebugErrorBoundary } from '../../components/DebugErrorBoundary';
import { gitlabService, type GitlabPipeline, type GitlabMergeRequestSummary } from '../../services/gitlab.service';
import { getAvatarInitials, resolveAvatarUrl } from '../../utils/avatar';
import { PipelineStagesDisplay } from './PipelineStagesDisplay';

import '../../styles/gitlab/GitlabMROverview.css';
import '../../styles/gitlab/GitlabPipelines.css';

const getPipelineStatusColor = (status: string) => {
  if (status === 'SUCCESS' || status === 'passed') return 'passed';
  if (status === 'FAILED' || status === 'failed') return 'failed';
  if (status === 'RUNNING' || status === 'running') return 'running';
  return 'unknown';
};

export default function GitlabMRPipelinesWrapper() {
  return (
    <DebugErrorBoundary>
      <GitlabMRPipelines />
    </DebugErrorBoundary>
  );
}

function GitlabMRPipelines() {
  const { projectId, mrId } = useParams();
  const navigate = useNavigate();
  const { mergeRequests, commits } = useGitlabContext();

  const [pipelines, setPipelines] = useState<GitlabPipeline[]>([]);
  const [summary, setSummary] = useState<GitlabMergeRequestSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedAuthor, setSelectedAuthor] = useState<{ name: string; avatarUrl: string | null } | null>(null);

  const numericProjectId = Number(projectId);
  const selectedMergeRequest = useMemo(
    () =>
      mergeRequests.find((mr) => String(mr.gitlab_mr_iid ?? mr.id) === String(mrId)) ??
      mergeRequests.find((mr) => mr.gitlab_mr_iid === Number(mrId)),
    [mergeRequests, mrId],
  );

  const mergeRequestTitle = summary?.title || selectedMergeRequest?.title || `Merge request !${mrId}`;
  
  const commentsBadge = summary?.commits_count ?? 0;
  const pipelinesBadge = summary?.pipelines_count ?? (selectedMergeRequest?.pipeline_status ? 1 : 0);
  const changesBadge = summary?.changes_count ?? 0;

  const commitsByHash = useMemo(() => {
    const map = new Map<string, (typeof commits)[number]>();
    commits.forEach((commit) => {
      map.set(commit.commit_hash, commit);
    });
    return map;
  }, [commits]);

  useEffect(() => {
    const loadData = async () => {
      if (!Number.isFinite(numericProjectId) || !mrId) return;

      try {
        setLoading(true);
        const [summaryRes, pipelinesRes] = await Promise.all([
          gitlabService.getMergeRequestSummary(numericProjectId, mrId).catch(() => null),
          gitlabService.getMergeRequestPipelines(numericProjectId, mrId).catch((err) => {
             console.error(err);
             return [];
          })
        ]);

        if (summaryRes) setSummary(summaryRes);
        if (pipelinesRes) setPipelines(pipelinesRes);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    void loadData();
  }, [numericProjectId, mrId]);

  return (
    <div className="gl-page-content gl-mr-overview-page">
      <div className="gl-page-path">
        <span className="gl-breadcrumb-item" onClick={() => navigate('/')}>Project Hub</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}`)}>Projects</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}/gitlab/overview`)}>Gitlab</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}/gitlab/merge-requests`)}>Merge Requests</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item">!{mrId || ''}</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <strong className="text-body gl-breadcrumb-item">Pipelines</strong>
      </div>

      <div className="gl-mr-detail-head">
        <h2>{mergeRequestTitle}</h2>

        <div className="gl-mr-detail-tabs-row" style={{ marginTop: '16px' }}>
          <div className="gl-mr-detail-tabs" role="tablist">
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/overview`} className="gl-mr-detail-tab">Overview</Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/commits`} className="gl-mr-detail-tab">Commits <span className="gl-inline-count">{commentsBadge}</span></Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/pipelines`} className="gl-mr-detail-tab active">Pipelines <span className="gl-inline-count">{pipelines.length || pipelinesBadge}</span></Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/changes`} className="gl-mr-detail-tab">Changes <span className="gl-inline-count">{changesBadge}</span></Link>
          </div>
        </div>
      </div>

      <div style={{ marginTop: '16px', gridColumn: '1 / -1' }}>
        <section className="gl-pipeline-container" style={{ padding: '0', background: 'transparent', minHeight: 'auto' }}>
          <div className="gl-pipeline-list" style={{ marginTop: '16px', borderTop: '1px solid #e1e4e8', paddingTop: '16px' }}>
            {loading ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>Loading...</div>
            ) : pipelines.length === 0 ? (
              <div className="gl-commits-empty">No pipelines found.</div>
            ) : (
               <>
                 <div className="gl-pipeline-table-header">
                    <div>Status</div>
                    <div>Pipeline</div>
                    <div>Created by</div>
                    <div>Stages</div>
                    <div>Actions</div>
                  </div>
                 {pipelines.map((pipeline, index) => {
                    const commit = pipeline.sha ? commitsByHash.get(pipeline.sha) : commits[index % Math.max(commits.length, 1)];
                    const commitMsg = commit?.message || `Pipeline #${pipeline.id}`;
                    const authorName = commit?.author?.full_name || commit?.author_name || selectedMergeRequest?.author_name || 'Unknown';
                    const avatarUrl = resolveAvatarUrl(commit?.author?.avatar_url ?? null);
                    const parsedGitlabPipelineId = pipeline.gitlab_pipeline_id ? Number(pipeline.gitlab_pipeline_id) : NaN;
                    const pipelineGitlabId = Number.isFinite(parsedGitlabPipelineId) ? parsedGitlabPipelineId : pipeline.id;
                    const statusClass = getPipelineStatusColor(pipeline.status);

                    return (
                        <div key={pipeline.id} className="gl-pipeline-item-wrap">
                          <div className="gl-pipeline-item">
                            <div className="gl-status-col">
                              <span className={`gl-status-pill ${statusClass === 'passed' ? 'success' : statusClass}`}>
                                <span className="dot" />
                                {pipeline.status === 'SUCCESS' ? 'Passed' : pipeline.status === 'FAILED' ? 'Failed' : 'Running'}
                              </span>
                            </div>
                            <div className="gl-pipeline-info">
                              <h4>{commitMsg}</h4>
                              <div className="gl-pipeline-meta">
                                <span style={{ color: '#0052cc', fontWeight: 500 }}>#{pipelineGitlabId}</span>
                                {pipeline.ref ? <span className="gl-branch-badge"><i className="bi bi-diagram-2" style={{marginRight: '4px'}}></i>{pipeline.ref}</span> : null}
                                <span style={{ color: '#0052cc', fontFamily: 'monospace' }}><i className="bi bi-usb-drive" style={{marginRight: '4px'}}></i>{(pipeline.sha || '').substring(0,8)}</span>
                              </div>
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
                              <span style={{fontWeight: 500, color: '#24292e'}}>{authorName}</span>
                            </button>
                            <PipelineStagesDisplay projectId={numericProjectId} pipelineGitlabId={pipelineGitlabId} />
                            <div className="gl-row-actions">
                              {pipeline.web_url ? (
                                <a className="gl-control-btn" style={{ textDecoration:'none' }} href={pipeline.web_url} target="_blank" rel="noreferrer" title="Download artifacts">
                                  <i className="bi bi-download" /> <i className="bi bi-chevron-down" style={{fontSize: 10, marginLeft: 2}}/>
                                </a>
                              ) : null}
                            </div>
                          </div>
                        </div>
                    );
                 })}
               </>
            )}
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
        </section>
      </div>
    </div>
  );
}
