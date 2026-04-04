import React from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useGitlabContext } from "./GitlabContext";
import "../../styles/gitlab/GitlabFileChanges.css";

export default function GitlabMROverview() {
  const { projectId, mrId } = useParams();
  const navigate = useNavigate();
  const { mergeRequests } = useGitlabContext();
  const numericProjectId = Number(projectId);
  const selectedMergeRequest = mergeRequests.find((mr: any) => mr.iid === numericProjectId) || mergeRequests.find((mr: any) => String(mr.iid) === mrId);
  const mergeRequestTitle = selectedMergeRequest?.title || `Merge request !${mrId}`;
  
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
        <span className="gl-breadcrumb-item">Overview</span>
      </div>
      <div className="gl-mr-detail-head">
        <h2>{mergeRequestTitle}</h2>
        <div className="gl-mr-detail-tabs-row">
          <div className="gl-mr-detail-tabs" role="tablist">
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/overview`} className="gl-mr-detail-tab active">Overview</Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/commits`} className="gl-mr-detail-tab">Commits</Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/pipelines`} className="gl-mr-detail-tab">Pipelines</Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/changes`} className="gl-mr-detail-tab">Changes</Link>
          </div>
        </div>
      </div>
      <div style={{ padding: "20px" }}>
        <h3>Overview</h3>
        <p>This is the overview tab. Here you can load discussion, description and issues linked to this MR.</p>
      </div>
    </div>
  );
}

