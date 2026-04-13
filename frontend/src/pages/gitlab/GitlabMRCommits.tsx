import { useEffect, useState, useMemo } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext';
import { DebugErrorBoundary } from '../../components/DebugErrorBoundary';
import { gitlabService, type GitlabCommit, type GitlabMergeRequestSummary } from '../../services/gitlab.service';
import { formatVietnamDate } from '../../utils/datetime';
import { getAvatarInitials, resolveAvatarUrl } from '../../utils/avatar';

import '../../styles/gitlab/GitlabMROverview.css';
import '../../styles/gitlab/GitlabCommits.css';

const getTimeAgo = (dateString?: string | null) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return `${Math.max(0, seconds)} seconds ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} days ago`;

  return `${Math.floor(days / 30)} months ago`;
};

export default function GitlabMRCommitsWrapper() {
  return (
    <DebugErrorBoundary>
      <GitlabMRCommits />
    </DebugErrorBoundary>
  );
}

function GitlabMRCommits() {
  const { projectId, mrId } = useParams();
  const navigate = useNavigate();
  const { mergeRequests } = useGitlabContext();

  const [commits, setCommits] = useState<GitlabCommit[]>([]);
  const [summary, setSummary] = useState<GitlabMergeRequestSummary | null>(null);
  const [loading, setLoading] = useState(false);

  const numericProjectId = Number(projectId);
  const selectedMergeRequest = useMemo(
    () =>
      mergeRequests.find((mr) => String(mr.gitlab_mr_iid ?? mr.id) === String(mrId)) ??
      mergeRequests.find((mr) => mr.gitlab_mr_iid === Number(mrId)),
    [mergeRequests, mrId],
  );

  const mergeRequestTitle = summary?.title || selectedMergeRequest?.title || `Merge request !${mrId}`;
  
  const pipelinesBadge = summary?.pipelines_count ?? (selectedMergeRequest?.pipeline_status ? 1 : 0);
  const changesBadge = summary?.changes_count ?? 0;

  useEffect(() => {
    const loadData = async () => {
      if (!Number.isFinite(numericProjectId) || !mrId) return;

      try {
        setLoading(true);
        const [summaryRes, commitsRes] = await Promise.all([
          gitlabService.getMergeRequestSummary(numericProjectId, mrId).catch(() => null),
          gitlabService.getMergeRequestCommits(numericProjectId, mrId)
        ]);

        if (summaryRes) setSummary(summaryRes);
        if (commitsRes) setCommits(commitsRes);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };

    void loadData();
  }, [numericProjectId, mrId]);

  const groupedCommits = useMemo(() => {
    const groups: Record<string, GitlabCommit[]> = {};
    commits.forEach((c) => {
      const dateKey = formatVietnamDate(c.committed_at || new Date().toISOString());
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(c);
    });

    return Object.entries(groups).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime());
  }, [commits]);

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
        <strong className="text-body gl-breadcrumb-item">Commits</strong>
      </div>

      <div className="gl-mr-detail-head">
        <h2>{mergeRequestTitle}</h2>

        <div className="gl-mr-detail-tabs-row" style={{ marginTop: '16px' }}>
          <div className="gl-mr-detail-tabs" role="tablist">
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/overview`} className="gl-mr-detail-tab">Overview</Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/commits`} className="gl-mr-detail-tab active">Commits <span className="gl-inline-count">{commits.length || summary?.commits_count || 0}</span></Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/pipelines`} className="gl-mr-detail-tab">Pipelines <span className="gl-inline-count">{pipelinesBadge}</span></Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/changes`} className="gl-mr-detail-tab">Changes <span className="gl-inline-count">{changesBadge}</span></Link>
          </div>
        </div>
      </div>

      <div style={{ marginTop: '16px', gridColumn: '1 / -1' }}>
        <section className="gl-commits-container" style={{ padding: '0', background: 'transparent', minHeight: 'auto' }}>
          <div className="gl-commits-content">
            {loading ? (
              <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>Loading...</div>
            ) : groupedCommits.length === 0 ? (
              <div className="gl-commits-empty">No commits found.</div>
            ) : (
              groupedCommits.map(([dateKey, groupCommits]) => (
                <div key={dateKey} className="gl-date-group">
                  <div className="gl-date-header">{dateKey}</div>
                  <div className="gl-commit-list">
                    {groupCommits.map((commit: any) => (
                      <div key={commit.id || commit.short_id || commit.commit_hash} className="gl-commit-item">
                        <div className="gl-commit-left">
                          {(() => {
                            const author = commit.author;
                            const avatarUrl = resolveAvatarUrl(author?.avatar_url || commit.author_avatar_url || null);
                            const displayName = author?.full_name || commit.author_name || commit.author_email || 'Unknown';

                            return avatarUrl ? (
                              <img className="gl-commit-avatar gl-avatar-image" src={avatarUrl} alt={displayName} />
                            ) : (
                              <div className="gl-commit-avatar gl-avatar-fallback" title={displayName}>
                                {getAvatarInitials(displayName)}
                              </div>
                            );
                          })()}
                          <div className="gl-commit-info">
                            <p className="gl-commit-message" style={{ fontWeight: 600 }}>{commit.message}</p>
                            <div className="gl-commit-meta">
                              <span className="gl-commit-author" style={{ fontWeight: 500 }}>
                                {commit.author?.full_name || commit.author_name || `User ${commit.author_id ?? 'Unknown'}`}
                              </span>
                              <span>authored {getTimeAgo(commit.created_at || commit.committed_at)}</span>
                            </div>
                          </div>
                        </div>
                        <div className="gl-commit-right">
                          {commit.web_url ? (
                            <a href={commit.web_url} target="_blank" rel="noreferrer" className="gl-commit-hash">{(commit.short_id || commit.short_hash || commit.id || '').toString().slice(0, 8)}</a>
                          ) : (
                            <span className="gl-commit-hash">{(commit.short_id || commit.short_hash || commit.id || '').toString().slice(0, 8)}</span>
                          )}
                          <button
                            type="button"
                            className="gl-commit-detail-btn"
                          >
                            <i className="bi bi-files" title="Copy commit SHA"></i>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
