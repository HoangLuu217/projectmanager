import React from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import '../../styles/gitlab/GitlabFileChanges.css';

export default function GitlabMRPipelines() {
  const { projectId, mrId } = useParams();
  const navigate = useNavigate();
  return (
    <div className="gl-page-content">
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
        <span className="gl-breadcrumb-item">Pipelines</span>
      </div>
      <div className="gl-mr-detail-head">
        <h2>Pipelines (Coming soon)</h2>
        <div className="gl-mr-detail-tabs-row">
          <div className="gl-mr-detail-tabs" role="tablist">
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/overview`} className="gl-mr-detail-tab">Overview</Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/commits`} className="gl-mr-detail-tab">Commits</Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/pipelines`} className="gl-mr-detail-tab active">Pipelines</Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/changes`} className="gl-mr-detail-tab">Changes</Link>
          </div>
        </div>
      </div>
      <div style={{ padding: '20px', textAlign: 'center', color: '#666' }}>
        Tinh năng hiển thị pipeline trong Merge Request su được cập nhật.
      </div>
    </div>
  );
}
