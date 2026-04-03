import { useState, useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext.ts';
import '../../styles/gitlab/GitlabCommits.css';
import { gitlabService, type GitlabCommit, type GitlabCommitDetail } from '../../services/gitlab.service';
import { formatVietnamDate, formatVietnamDateTime } from '../../utils/datetime';
import { getAvatarInitials, resolveAvatarUrl } from '../../utils/avatar';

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
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} months ago`;
  const years = Math.floor(days / 365);
  return `${years} years ago`;
};

export default function GitlabCommits() {
  const { commits, configMissing } = useGitlabContext();
  const { projectId } = useParams();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCommit, setSelectedCommit] = useState<GitlabCommitDetail | null>(null);
  const [loadingCommitSha, setLoadingCommitSha] = useState<string | null>(null);

  const groupedCommits = useMemo(() => {
    let filtered = commits;
    if (searchQuery.trim()) {
      const lowQ = searchQuery.toLowerCase();
      filtered = filtered.filter((c) => c.message.toLowerCase().includes(lowQ));
    }

    const groups: Record<string, GitlabCommit[]> = {};
    filtered.forEach((c) => {
      const dateKey = formatVietnamDate(c.committed_at);
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(c);
    });

    return Object.entries(groups).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime());
  }, [commits, searchQuery]);

  if (configMissing) return null;

  const openCommitDetails = async (commitHash: string) => {
    const numericProjectId = Number(projectId);
    if (!Number.isFinite(numericProjectId)) return;
    setLoadingCommitSha(commitHash);
    try {
      const details = await gitlabService.getCommitDetails(numericProjectId, commitHash);
      setSelectedCommit(details);
    } finally {
      setLoadingCommitSha(null);
    }
  };

  return (
    <section className="gl-commits-container">
      <nav className="gl-breadcrumb">
        <Link to="/projects">Project Hub</Link>
        <span className="gl-breadcrumb-separator">/</span>
        <Link to={`/projects/${projectId}`}>Projects</Link>
        <span className="gl-breadcrumb-separator">/</span>
        <Link to={`/projects/${projectId}/gitlab/commits`} className="gl-breadcrumb-current">Commits</Link>
      </nav>
      <div className="gl-commits-toolbar">
        <div className="gl-toolbar-left">
          <button className="gl-branch-selector" title="Select branch">
            <i className="bi bi-diagram-2" />
            <span>main</span>
            <i className="bi bi-chevron-down" style={{ fontSize: '10px', marginLeft: '4px' }} />
          </button>
          <span className="gl-commits-path">Project Repository</span>
        </div>
        <div className="gl-toolbar-right">
          <div className="gl-commits-search">
            <i className="bi bi-search" />
            <input
              type="text"
              placeholder="Search by message"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="gl-commits-content">
        {groupedCommits.length === 0 ? (
          <div className="gl-commits-empty">No commits found.</div>
        ) : (
          groupedCommits.map(([dateKey, groupCommits]) => (
            <div key={dateKey} className="gl-date-group">
              <div className="gl-date-header">{dateKey}</div>
              <div className="gl-commit-list">
                {groupCommits.map((commit) => (
                  <div key={commit.id} className="gl-commit-item">
                    <div className="gl-commit-left">
                      {(() => {
                        const author = commit.author;
                        const avatarUrl = resolveAvatarUrl(author?.avatar_url ?? null);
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
                        <p className="gl-commit-message">{commit.message}</p>
                        <div className="gl-commit-meta">
                          <span className="gl-commit-author">
                            {commit.author?.full_name || commit.author_name || `User ${commit.author_id ?? 'Unknown'}`}
                          </span>
                          <span>authored {getTimeAgo(commit.committed_at)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="gl-commit-right">
                      {commit.web_url ? (
                        <a href={commit.web_url} target="_blank" rel="noreferrer" className="gl-commit-hash">{(commit.short_hash || commit.commit_hash).slice(0, 8)}</a>
                      ) : (
                        <span className="gl-commit-hash">{(commit.short_hash || commit.commit_hash).slice(0, 8)}</span>
                      )}
                      <button
                        type="button"
                        className="gl-commit-detail-btn"
                        onClick={() => void openCommitDetails(commit.commit_hash)}
                        disabled={loadingCommitSha === commit.commit_hash}
                      >
                        {loadingCommitSha === commit.commit_hash ? 'Loading...' : 'Details'}
                      </button>
                      <Link
                        to={`/projects/${projectId}/gitlab/commits/${encodeURIComponent(commit.commit_hash)}/changes`}
                        className="gl-commit-detail-btn"
                      >
                        Changes
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      {selectedCommit ? (
        <div className="gl-commit-modal-overlay" onClick={() => setSelectedCommit(null)}>
          <div className="gl-commit-modal" onClick={(e) => e.stopPropagation()}>
            <div className="gl-commit-modal-head">
              <h4>{selectedCommit.title || selectedCommit.short_id}</h4>
              <button type="button" onClick={() => setSelectedCommit(null)}>&times;</button>
            </div>
            <div className="gl-commit-modal-body">
              <p className="gl-commit-modal-message">{selectedCommit.message}</p>
              <div className="gl-commit-modal-meta">
                <span>Author: {selectedCommit.author_name} ({selectedCommit.author_email})</span>
                <span>Commit: {selectedCommit.short_id}</span>
                <span>Date: {formatVietnamDateTime(selectedCommit.committed_date)}</span>
                {selectedCommit.web_url ? (
                  <a href={selectedCommit.web_url} target="_blank" rel="noreferrer">Open in GitLab</a>
                ) : null}
              </div>

              <div className="gl-commit-section">
                <h5>Related Merge Requests</h5>
                {selectedCommit.merge_requests.length === 0 ? (
                  <p className="gl-commit-empty">No related merge requests found.</p>
                ) : (
                  selectedCommit.merge_requests.map((mr) => (
                    <a key={mr.id} href={mr.web_url} target="_blank" rel="noreferrer" className="gl-commit-link-row">
                      !{mr.iid} - {mr.title} ({mr.state})
                    </a>
                  ))
                )}
              </div>

              <div className="gl-commit-section">
                <h5>Related Pipelines</h5>
                {selectedCommit.pipelines.length === 0 ? (
                  <p className="gl-commit-empty">No related pipelines found.</p>
                ) : (
                  selectedCommit.pipelines.map((pipeline) => (
                    <div key={pipeline.id} className="gl-commit-pipeline-row">
                      <span>#{pipeline.id}</span>
                      <span>{pipeline.status}</span>
                      <span>{pipeline.ref || '-'}</span>
                      {pipeline.web_url ? (
                        <a href={pipeline.web_url} target="_blank" rel="noreferrer">Open</a>
                      ) : (
                        <span>-</span>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="gl-commit-section">
                <h5>Changed Files</h5>
                {selectedCommit.diff.length === 0 ? (
                  <p className="gl-commit-empty">No diff details available.</p>
                ) : (
                  selectedCommit.diff.slice(0, 30).map((entry, idx) => (
                    <div key={`${entry.new_path}-${idx}`} className="gl-commit-diff-row">
                      <strong>{entry.new_path}</strong>
                      <span>{entry.new_file ? 'new' : entry.deleted_file ? 'deleted' : entry.rename_file ? 'renamed' : 'modified'}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
