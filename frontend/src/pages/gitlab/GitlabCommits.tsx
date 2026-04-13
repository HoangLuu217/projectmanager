import { useState, useMemo } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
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
  const { commits, configMissing, loadingData } = useGitlabContext();
  const { projectId } = useParams();
  const [searchParams] = useSearchParams();
  const authorIdParam = searchParams.get('authorId');
  const parsedAuthorId = authorIdParam ? Number(authorIdParam) : NaN;
  const initialAuthorId = Number.isFinite(parsedAuthorId) && parsedAuthorId > 0 ? parsedAuthorId : null;
  const authorNameQuery = searchParams.get('authorName') ?? '';
  const initialSearchQuery = searchParams.get('query') ?? '';
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [selectedCommit, setSelectedCommit] = useState<GitlabCommitDetail | null>(null);
  const [loadingCommitSha, setLoadingCommitSha] = useState<string | null>(null);
  const [diffPage, setDiffPage] = useState(1);
  const DIFF_ITEMS_PER_PAGE = 30;

  const [commitPage, setCommitPage] = useState(1);
  const COMMITS_PER_PAGE = 20;

  const { filteredCommits, groupedCommits } = useMemo(() => {
    let filtered = commits;

    if (initialAuthorId !== null) {
      filtered = filtered.filter(
        (c) => c.author_id === initialAuthorId || c.author?.id === initialAuthorId,
      );
    }

    if (searchQuery.trim()) {
      const lowQ = searchQuery.toLowerCase();
      filtered = filtered.filter((c) => {
        const authorName = c.author?.full_name || c.author_name || c.author_email || '';
        return (
          c.message.toLowerCase().includes(lowQ) ||
          authorName.toLowerCase().includes(lowQ)
        );
      });
    }

    const paginated = filtered.slice(0, commitPage * COMMITS_PER_PAGE);

    const groups: Record<string, GitlabCommit[]> = {};
    paginated.forEach((c) => {
      const dateKey = formatVietnamDate(c.committed_at);
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(c);
    });

    return {
      filteredCommits: filtered,
      groupedCommits: Object.entries(groups).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime())
    };
  }, [commits, initialAuthorId, searchQuery, commitPage]);

  const visibleCommitCount = filteredCommits.length;
  const displayedCount = Math.min(commitPage * COMMITS_PER_PAGE, visibleCommitCount);

  const authorFilterLabel = initialAuthorId !== null ? `Filtered by author: ${authorNameQuery || initialAuthorId}` : null;

  if (configMissing) return null;

  const openCommitDetails = async (commitHash: string) => {
    const numericProjectId = Number(projectId);
    if (!Number.isFinite(numericProjectId)) return;
    setLoadingCommitSha(commitHash);
    try {
      const details = await gitlabService.getCommitDetails(numericProjectId, commitHash);
      setDiffPage(1);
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
        <Link to={`/projects/${projectId}/gitlab/overview`}>Gitlab</Link>
        <span className="gl-breadcrumb-separator">/</span>
        <Link to={`/projects/${projectId}/gitlab/commits`} className="text-body gl-breadcrumb-current"><strong>Commits</strong></Link>
      </nav>
      <div className="gl-commits-toolbar">
        <div className="gl-toolbar-left">
          <button className="gl-branch-selector" title="Select branch">
            <i className="bi bi-diagram-2" />
            <span>main</span>
            <i className="bi bi-chevron-down" style={{ fontSize: '10px', marginLeft: '4px' }} />
          </button>
          <span className="gl-commits-path">Project Repository</span>
          <span className="gl-commits-count">Showing {displayedCount} / {visibleCommitCount} commits</span>
          {authorFilterLabel ? (
            <span className="gl-commits-filter-label">{authorFilterLabel}</span>
          ) : null}
        </div>
        <div className="gl-toolbar-right">
          <div className="gl-commits-search">
            <i className="bi bi-search" />
            <input
              type="text"
              placeholder="Search by message"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCommitPage(1);
              }}
            />
          </div>
        </div>
      </div>

      <div className="gl-commits-content">
        {loadingData ? (
          <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>Loading commits...</div>
        ) : groupedCommits.length === 0 ? (
          <div className="gl-commits-empty">No commits found.</div>
        ) : (
          <>
            {groupedCommits.map(([dateKey, groupCommits]) => (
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
            ))}
            {displayedCount < visibleCommitCount && (
               <div style={{ textAlign: 'center', marginTop: '20px', marginBottom: '20px' }}>
                 <button
                   type="button"
                   className="btn btn-secondary gl-commit-detail-btn"
                   style={{ width: '100%', minHeight: '40px', cursor: 'pointer' }}
                   onClick={() => setCommitPage(p => p + 1)}
                 >
                   Load more commits ({visibleCommitCount - displayedCount} remaining)
                 </button>
               </div>
            )}
          </>
        )}
      </div>

      {selectedCommit && (() => {
        const originalCommit = commits.find(c => c.commit_hash === selectedCommit.id);
        const avatarUrl = resolveAvatarUrl(originalCommit?.author?.avatar_url ?? null);

        return (
          <div className="gl-commit-modal-overlay" onClick={() => setSelectedCommit(null)}>
            <div className="gl-commit-modal" onClick={(e) => e.stopPropagation()}>
              <div className="gl-commit-modal-header">
                <h3>{selectedCommit.title || selectedCommit.short_id}</h3>
                <button className="gl-commit-modal-close" onClick={() => setSelectedCommit(null)}>
                  <i className="bi bi-x-lg" />
                </button>
              </div>
              
              <div className="gl-commit-modal-body">
                <div className="gl-commit-modal-meta-list">
                  <div className="gl-commit-modal-meta-item">
                    <span className="gl-meta-label">Author:</span>
                    <div className="gl-commit-author-wrapper">
                      <div className="gl-commit-avatar-small">
                        {avatarUrl ? (
                          <img 
                            src={avatarUrl} 
                            alt={selectedCommit.author_name} 
                            style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }} 
                            onError={(e) => {
                              (e.target as HTMLImageElement).style.display = 'none';
                              const fallback = (e.target as HTMLImageElement).nextElementSibling as HTMLDivElement;
                              if (fallback) fallback.style.display = 'flex';
                            }}
                          />
                        ) : null}
                        <div 
                          className="gl-avatar-fallback" 
                          style={{ display: avatarUrl ? 'none' : 'flex' }}
                        >
                          {getAvatarInitials(selectedCommit.author_name)}
                        </div>
                      </div>
                      <span className="gl-commit-author-name"><strong>{selectedCommit.author_name}</strong></span> 
                      <span className="gl-commit-author-email">({selectedCommit.author_email})</span>
                    </div>
                  </div>
                  <div className="gl-commit-modal-meta-item">
                    <span className="gl-meta-label">Commit:</span> <strong>{selectedCommit.short_id}</strong>
                  </div>
                  <div className="gl-commit-modal-meta-item">
                    <span className="gl-meta-label">Date:</span> <strong>{formatVietnamDateTime(selectedCommit.committed_date)}</strong>
                  </div>
                  {selectedCommit.web_url && (
                    <div className="gl-commit-modal-meta-item">
                      <a href={selectedCommit.web_url} target="_blank" rel="noreferrer" className="gl-commit-modal-link">
                        <i className="bi bi-box-arrow-up-right" style={{ marginRight: '6px' }} />
                        <strong>Open in GitLab</strong>
                      </a>
                    </div>
                  )}
                </div>

              <div className="gl-commit-modal-section">
                <h4 className="gl-commit-modal-section-title">RELATED MERGE REQUESTS</h4>
                {selectedCommit.merge_requests.length === 0 ? (
                  <div className="gl-commit-empty">No related merge requests found.</div>
                ) : (
                  <div className="gl-commit-list-group">
                    {selectedCommit.merge_requests.map((mr) => (
                      <a key={mr.id} href={mr.web_url} target="_blank" rel="noreferrer" className="gl-commit-list-item">
                        <span className="gl-item-id">!{mr.iid}</span>
                        <span className="gl-item-title">{mr.title}</span>
                        <span className={`gl-status-badge ${mr.state}`}>{mr.state}</span>
                      </a>
                    ))}
                  </div>
                )}
              </div>

              <div className="gl-commit-modal-section">
                <h4 className="gl-commit-modal-section-title">RELATED PIPELINES</h4>
                {selectedCommit.pipelines.length === 0 ? (
                  <div className="gl-commit-empty">No related pipelines found.</div>
                ) : (
                  <div className="gl-commit-list-group">
                    {selectedCommit.pipelines.map((pipeline) => (
                      <div key={pipeline.id} className="gl-commit-list-item">
                        <span className="gl-item-id">#{pipeline.id}</span>
                        <span className={`gl-status-badge ${pipeline.status}`}>{pipeline.status}</span>
                        <span className="gl-item-ref">{pipeline.ref || '-'}</span>
                        {pipeline.web_url ? (
                          <a href={pipeline.web_url} target="_blank" rel="noreferrer" className="gl-commit-item-link">Open</a>
                        ) : (
                          <span className="gl-item-empty">-</span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="gl-commit-modal-section">
                <h4 className="gl-commit-modal-section-title">CHANGED FILES</h4>
                {selectedCommit.diff.length === 0 ? (
                  <div className="gl-commit-empty">No diff details available.</div>
                ) : (
                  <>
                    <div className="gl-commit-list-group">
                      {selectedCommit.diff.slice(0, diffPage * DIFF_ITEMS_PER_PAGE).map((entry, idx) => {
                        const status = entry.new_file ? 'new' : entry.deleted_file ? 'deleted' : entry.rename_file ? 'renamed' : 'modified';
                        return (
                          <div key={`${entry.new_path}-${idx}`} className="gl-commit-list-item">
                            <span className="gl-item-filepath">{entry.new_path}</span>
                            <span className={`gl-file-status gl-file-${status}`}>{status}</span>
                          </div>
                        );
                      })}
                    </div>
                    {selectedCommit.diff.length > diffPage * DIFF_ITEMS_PER_PAGE && (
                      <button 
                        className="gl-commit-detail-btn"
                        style={{ marginTop: '10px', width: '100%' }}
                        onClick={() => setDiffPage(p => p + 1)}
                      >
                        Load more ({selectedCommit.diff.length - diffPage * DIFF_ITEMS_PER_PAGE} remaining)
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      );})()}
    </section>
  );
}
