import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext.ts';
import '../../styles/gitlab/GitlabMergeRequests.css';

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
  const [activeTab, setActiveTab] = useState<'OPEN' | 'MERGED' | 'CLOSED' | 'ALL'>('OPEN');
  const [searchQuery, setSearchQuery] = useState('');

  const counts = useMemo(() => ({
    OPEN: mergeRequests.filter((mr) => mr.status === 'OPEN').length,
    MERGED: mergeRequests.filter((mr) => mr.status === 'MERGED').length,
    CLOSED: mergeRequests.filter((mr) => mr.status === 'CLOSED').length,
    ALL: mergeRequests.length,
  }), [mergeRequests]);

  const filteredMRs = useMemo(() => {
    let filtered = mergeRequests;
    if (activeTab !== 'ALL') filtered = filtered.filter((mr) => mr.status === activeTab);
    if (searchQuery.trim()) {
      const lowQ = searchQuery.toLowerCase();
      filtered = filtered.filter((mr) => mr.title.toLowerCase().includes(lowQ));
    }
    return filtered.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [mergeRequests, activeTab, searchQuery]);

  if (configMissing) return null;

  return (
    <section className="gl-mr-container">
      <div className="gl-page-path">Project Hub / Projects / [ID: {projectId}] / Gitlab / Merge Requests</div>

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
                <div className="gl-mr-title-row">
                  <Link to={`/projects/${projectId}/gitlab/merge-requests/${mr.id}/changes`} className="gl-mr-title">
                    {mr.title}
                  </Link>
                </div>
                <div className="gl-mr-meta-row">
                  <span className="gl-mr-id">!{mr.id}</span>
                  <span className="gl-mr-meta-text"> created {getTimeAgo(mr.created_at)}</span>
                </div>
              </div>
              <div className="gl-mr-updated">updated {getTimeAgo(mr.updated_at)}</div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
