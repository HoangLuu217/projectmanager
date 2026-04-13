import { useMemo, useState } from 'react';
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext.ts';
import '../../styles/gitlab/GitlabMergeRequests.css';
import { formatVietnamDateTime } from '../../utils/datetime';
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
  return `${Math.floor(days / 30)} months ago`;
};

export default function GitlabMergeRequests() {
  const { mergeRequests, configMissing } = useGitlabContext();
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const tabQuery = (searchParams.get('tab') ?? '').toUpperCase();
  const initialTab: 'OPEN' | 'MERGED' | 'CLOSED' | 'ALL' =
    tabQuery === 'OPEN' || tabQuery === 'MERGED' || tabQuery === 'CLOSED' || tabQuery === 'ALL' ? tabQuery : 'OPEN';
  const authorIdParam = searchParams.get('authorId');
  const authorNameQuery = searchParams.get('authorName') ?? '';
  const parsedAuthorId = authorIdParam ? Number(authorIdParam) : NaN;
  const initialAuthorId = Number.isFinite(parsedAuthorId) && parsedAuthorId > 0 ? parsedAuthorId : null;
  const overdue48hOnly = searchParams.get('overdue48h') === '1';

  const [activeTab, setActiveTab] = useState<'OPEN' | 'MERGED' | 'CLOSED' | 'ALL'>(initialTab);
  const [searchQuery, setSearchQuery] = useState(searchParams.get('query') ?? '');

  const counts = useMemo(() => ({
    OPEN: mergeRequests.filter((mr) => mr.status === 'OPEN').length,
    MERGED: mergeRequests.filter((mr) => mr.status === 'MERGED').length,
    CLOSED: mergeRequests.filter((mr) => mr.status === 'CLOSED').length,
    ALL: mergeRequests.length,
  }), [mergeRequests]);

  const filteredMRs = useMemo(() => {
    let filtered = mergeRequests;

    if (initialAuthorId !== null) {
      filtered = filtered.filter((mr) => (mr.author_id ?? mr.author?.id ?? null) === initialAuthorId);
    }

    if (overdue48hOnly) {
      const now = Date.now();
      const thresholdMs = 48 * 60 * 60 * 1000;
      filtered = filtered.filter((mr) => mr.status === 'OPEN' && now - new Date(mr.created_at).getTime() > thresholdMs);
    }

    if (activeTab !== 'ALL') filtered = filtered.filter((mr) => mr.status === activeTab);
    if (searchQuery.trim()) {
      const lowQ = searchQuery.toLowerCase();
      filtered = filtered.filter((mr) => mr.title.toLowerCase().includes(lowQ));
    }
    return filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [mergeRequests, activeTab, searchQuery, initialAuthorId, overdue48hOnly]);

  if (configMissing) return null;

  return (
    <section className="gl-mr-container">
      <div className="gl-page-path">
        <span className="gl-breadcrumb-item" onClick={() => navigate('/')}>Project Hub</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}`)}>Projects</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}/gitlab/overview`)}>Gitlab</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <strong className="text-body gl-breadcrumb-item">Merge Requests</strong>
      </div>

      <div className="gl-mr-top-actions">
        <button type="button" className="gl-control-btn">Bulk edit</button>
        <button type="button" className="gl-control-btn gl-control-btn-primary">New merge request</button>
        <button type="button" className="gl-control-btn">Actions</button>
      </div>

      <div className="gl-mr-header">
        <div className="gl-mr-tabs">
          <button className={`gl-tab ${activeTab === 'OPEN' ? 'active' : ''}`} onClick={() => setActiveTab('OPEN')}>Open <span className="gl-badge">{counts.OPEN}</span></button>
          <button className={`gl-tab ${activeTab === 'MERGED' ? 'active' : ''}`} onClick={() => setActiveTab('MERGED')}>Merged <span className="gl-badge">{counts.MERGED}</span></button>
          <button className={`gl-tab ${activeTab === 'CLOSED' ? 'active' : ''}`} onClick={() => setActiveTab('CLOSED')}>Closed <span className="gl-badge">{counts.CLOSED}</span></button>
          <button className={`gl-tab ${activeTab === 'ALL' ? 'active' : ''}`} onClick={() => setActiveTab('ALL')}>All <span className="gl-badge">{counts.ALL}</span></button>
        </div>
      </div>

      <div className="gl-mr-filter-bar">
        {initialAuthorId !== null ? (
          <span className="gl-pill-glow" style={{ alignSelf: 'center' }}>
            Author: {authorNameQuery || `#${initialAuthorId}`}
          </span>
        ) : null}
        {overdue48hOnly ? (
          <span className="gl-pill-glow" style={{ alignSelf: 'center' }}>
            Only MR open {'>'} 48h
          </span>
        ) : null}
        <button type="button" className="gl-icon-btn" title="Refresh">
          <i className="bi bi-arrow-clockwise" />
        </button>
        <div className="gl-search-box">
          <i className="bi bi-search" />
          <input type="text" placeholder="Search or filter results..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        </div>
        <button type="button" className="gl-control-btn">Created date</button>
      </div>

      <div className="gl-mr-list">
        {filteredMRs.length === 0 ? (
          <div className="gl-empty-state">No merge requests found</div>
        ) : (
          filteredMRs.map((mr) => (
            <div key={mr.id} className="gl-mr-item">
              <div className="gl-mr-item-content">
                <div className="gl-mr-author-row">
                  {(() => {
                    const authorName = mr.author?.full_name || mr.author_name || 'Unknown author';
                    const avatarUrl = resolveAvatarUrl(mr.author?.avatar_url ?? mr.author_avatar_url ?? null);

                    return avatarUrl ? (
                      <img className="gl-mr-avatar gl-avatar-image" src={avatarUrl} alt={authorName} />
                    ) : (
                      <div className="gl-mr-avatar gl-avatar-fallback" title={authorName}>
                        {getAvatarInitials(authorName)}
                      </div>
                    );
                  })()}
                  <div className="gl-mr-author-meta">
                    <span className="gl-mr-author-name">{mr.author?.full_name || mr.author_name || 'Unknown author'}</span>
                    {mr.author_username ? <span className="gl-mr-author-handle">@{mr.author_username}</span> : null}
                  </div>
                </div>
                <div className="gl-mr-title-row">
                  {mr.gitlab_mr_iid ? (
                    <Link to={`/projects/${projectId}/gitlab/merge-requests/${mr.gitlab_mr_iid}/overview`} className="gl-mr-title">
                      {mr.title}
                    </Link>
                  ) : (
                    <span className="gl-mr-title gl-mr-title-disabled" title="MR chua co GitLab IID, hay bam Sync All de cap nhat.">
                      {mr.title}
                    </span>
                  )}
                </div>
                <div className="gl-mr-meta-row">
                  <span className="gl-mr-id">!{mr.gitlab_mr_iid ?? mr.id}</span>
                  <span className="gl-mr-meta-text"> created {getTimeAgo(mr.created_at)}</span>
                  {mr.pipeline_status ? <span className={`gl-mr-badge gl-pipeline-${mr.pipeline_status.toLowerCase()}`}>{mr.pipeline_status}</span> : null}
                  <span className="gl-mr-badge gl-comment-badge">
                    <i className="bi bi-chat-square-text"> {mr.comment_count ?? 0}</i></span>
                </div>
              </div>
              <div className="gl-mr-updated">updated {getTimeAgo(mr.updated_at)} · {formatVietnamDateTime(mr.updated_at)}</div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
