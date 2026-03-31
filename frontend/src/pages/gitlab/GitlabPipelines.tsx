import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext.ts';
import '../../styles/gitlab/GitlabPipelines.css';

export default function GitlabPipelines() {
  const { pipelines, commits, configMissing } = useGitlabContext();
  const { projectId } = useParams();
  const [activeTab, setActiveTab] = useState<'ALL' | 'FINISHED'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filtered = useMemo(() => {
    let source = pipelines;
    if (activeTab === 'FINISHED') {
      source = source.filter((p) => p.status === 'SUCCESS' || p.status === 'FAILED');
    }

    if (!searchQuery.trim()) return source;

    const query = searchQuery.trim().toLowerCase();
    return source.filter((p) => String(p.id).includes(query));
  }, [pipelines, activeTab, searchQuery]);

  const runningCount = pipelines.filter((item) => item.status === 'RUNNING').length;
  const finishedCount = pipelines.filter((item) => item.status !== 'RUNNING').length;

  if (configMissing) return null;

  return (
    <div className="gl-pipeline-container">
      <div className="gl-page-path">Project Hub / Projects / [ID: {projectId}] / Gitlab / Pipelines</div>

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
        <button type="button" className="gl-pipeline-tab static">Running <span>{runningCount}</span></button>
      </div>

      <div className="gl-pipeline-filterbar">
        <div className="gl-filter-actions-right">
          <button type="button" className="gl-btn-light">View analytics</button>
          <button type="button" className="gl-btn-light">Clear runner caches</button>
          <button type="button" className="gl-btn-primary">New pipeline</button>
        </div>
      </div>

      <div className="gl-pipeline-filterbar second-row">
        <div className="gl-filter-input-wrap">
          <i className="bi bi-search" />
          <input
            type="text"
            className="gl-filter-input"
            placeholder="Filter pipelines"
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
          const commit = commits[index % Math.max(commits.length, 1)];
          const commitMsg = commit?.message || `Pipeline #${pipeline.id}`;
          const pipelineClass = pipeline.status.toLowerCase();

          return (
            <div key={pipeline.id} className="gl-pipeline-item">
              <div className="gl-status-col">
                <span className={`gl-status-pill ${pipelineClass}`}>
                  <span className="dot" />
                  {pipeline.status === 'SUCCESS' ? 'Passed' : pipeline.status === 'FAILED' ? 'Failed' : 'Running'}
                </span>
              </div>
              <div className="gl-pipeline-info">
                <h4>{commitMsg}</h4>
                <div className="gl-pipeline-meta">
                  <span>#{pipeline.id}</span>
                  <span>coverage {pipeline.coverage ?? 0}%</span>
                  <span>{pipeline.duration_seconds ?? '-'}s</span>
                </div>
              </div>
              <div className="gl-created-by">
                <i className="bi bi-person-fill" />
              </div>
              <div className="gl-stages">
                <i className={`bi bi-check-circle${pipeline.status === 'FAILED' ? '' : '-fill'}`} />
                <i className={`bi bi-check-circle${pipeline.status === 'RUNNING' ? '' : '-fill'}`} />
                <i className={`bi ${pipeline.status === 'RUNNING' ? 'bi-arrow-repeat stage-spin' : 'bi-check-circle-fill'}`} />
              </div>
              <div className="gl-row-actions">
                <button type="button" title="Download"><i className="bi bi-download" /></button>
                <button type="button" title="More"><i className="bi bi-three-dots-vertical" /></button>
              </div>
            </div>
          );
        })}
        {filtered.length === 0 ? <div className="gl-empty-state">No pipelines found</div> : null}
      </div>
    </div>
  );
}
