import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AdminBreadcrumb } from '../../components/admin/AdminBreadcrumb';
import { gitlabService } from '../../services/gitlab.service';

type StateFilter = 'ALL' | 'opened' | 'closed';

const normalizeText = (value: string | null | undefined) => String(value || '').trim().toLowerCase();
const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const STATE_OPTIONS: Array<{ value: StateFilter; label: string }> = [
  { value: 'ALL', label: 'All states' },
  { value: 'opened', label: 'Opened' },
  { value: 'closed', label: 'Closed' },
];

const TABLE_COLUMNS = ['GitLab ID', 'Title', 'State', 'Author', 'Task', 'Created', 'Action'] as const;

const getStateTone = (status?: string) => {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'opened') return 'is-opened';
  if (normalized === 'closed') return 'is-closed';
  return 'is-pending';
};

const formatDateText = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return DATE_FORMATTER.format(date);
};

const truncateText = (text: string, maxLength: number = 80) => {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
};

const getIssueAuthorName = (issue: any) => {
  return (
    issue?.author?.full_name ||
    issue?.author?.name ||
    issue?.author?.email ||
    issue?.author_name ||
    'Unknown'
  );
};

export const AdminGitlabIssueManagementPage = () => {
  const { projectId } = useParams();
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState<StateFilter>('ALL');
  const [keyword, setKeyword] = useState('');
  const [selectedIssueDetail, setSelectedIssueDetail] = useState<any | null>(null);

  const loadIssues = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoading(true);
      setError(null);
      const response = await gitlabService.getIssues(Number(projectId));
      setIssues(response || []);
    } catch (err: unknown) {
      setError('Unable to load GitLab issues');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadIssues();
  }, [loadIssues]);

  const filteredIssues = useMemo(() => {
    const q = normalizeText(keyword);
    return issues.filter((issue) => {
      const status = String(issue.status || '').toLowerCase();
      if (stateFilter !== 'ALL' && status !== stateFilter) return false;

      if (!q) return true;
      const haystack = normalizeText(
        `${issue.title || ''} ${issue.description || ''} ${issue.project?.name || ''}`
      );
      return haystack.includes(q);
    });
  }, [issues, stateFilter, keyword]);

  const summary = useMemo(() => {
    const total = issues.length;
    let opened = 0;
    let closed = 0;

    for (const issue of issues) {
      const status = String(issue.status || '').toLowerCase();
      if (status === 'opened') opened += 1;
      if (status === 'closed') closed += 1;
    }

    return { total, opened, closed };
  }, [issues]);

  const sortedIssues = useMemo(() => {
    return [...filteredIssues].sort((a, b) => {
      const aDate = new Date(a.created_at || 0).getTime();
      const bDate = new Date(b.created_at || 0).getTime();
      return bDate - aDate;
    });
  }, [filteredIssues]);

  return (
    <>
      <AdminBreadcrumb />
      <section className="admin-section-page admin-gitlab-issues-page">
        <header className="admin-gitlab-issues-hero">
        <div className="admin-gitlab-issues-hero__copy">
          <h2>Project GitLab Issues</h2>
          <div className="admin-gitlab-issues-hero__badges">
            <span className="admin-gitlab-issues-hero__badge admin-gitlab-issues-hero__badge--soft">
              {summary.opened} open
            </span>
            <span className="admin-gitlab-issues-hero__badge admin-gitlab-issues-hero__badge--soft">
              {summary.closed} closed
            </span>
          </div>
        </div>

        <div className="admin-gitlab-issues-kpis admin-gitlab-issues-kpis--in-hero">
          <article className="admin-gitlab-issue-kpi admin-gitlab-issue-kpi--total">
            <span>Total Issues</span>
            <strong>{summary.total}</strong>
            <small>All issues</small>
          </article>
          <article className="admin-gitlab-issue-kpi admin-gitlab-issue-kpi--opened">
            <span>Opened</span>
            <strong>{summary.opened}</strong>
            <small>Active issues</small>
          </article>
          <article className="admin-gitlab-issue-kpi admin-gitlab-issue-kpi--closed">
            <span>Closed</span>
            <strong>{summary.closed}</strong>
            <small>Resolved issues</small>
          </article>
        </div>
      </header>

      <article className="admin-gitlab-issues-workbench">
        <div className="admin-gitlab-issues-workbench__toolbar">
          <div className="admin-gitlab-issues-workbench__filters">
            <select
              className="form-select form-select-sm admin-gitlab-issues-select"
              value={stateFilter}
              onChange={(event) => setStateFilter(event.target.value as typeof stateFilter)}
            >
              {STATE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <div className="admin-gitlab-issues-search-wrap">
              <span className="admin-gitlab-issues-search-wrap__icon" aria-hidden="true">
                Search
              </span>
              <input
                className="form-control form-control-sm admin-gitlab-issues-search"
                type="search"
                placeholder="Search issues or projects"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword ? (
                <button
                  type="button"
                  className="admin-gitlab-issues-search-wrap__clear"
                  onClick={() => setKeyword('')}
                  aria-label="Clear search"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <div className="admin-gitlab-issues-table-meta">
            <strong>{sortedIssues.length} issues</strong>
          </div>
        </div>

        {loading ? (
          <div className="admin-gitlab-issues-table-shell">
            <div className="table-responsive">
              <table className="table admin-gitlab-issues-table align-middle">
                <thead>
                  <tr>
                    {TABLE_COLUMNS.map((column) => (
                      <th key={column} scope="col" className={column === 'Action' ? 'text-end' : undefined}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={TABLE_COLUMNS.length}>
                      <div className="admin-gitlab-issues-empty admin-gitlab-issues-empty--loading">
                        <div className="admin-gitlab-issues-empty__pulse" />
                        <p>Loading GitLab issues...</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : error ? (
          <div className="admin-gitlab-issues-empty admin-gitlab-issues-empty--error">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadIssues()}>
              Retry
            </button>
          </div>
        ) : filteredIssues.length === 0 ? (
          <div className="admin-gitlab-issues-empty">
            <h3>No issues found</h3>
            <p>Try adjusting your filters or search to see more results.</p>
          </div>
        ) : (
          <div className="admin-gitlab-issues-table-shell">
            <div className="table-responsive">
              <table className="table admin-gitlab-issues-table align-middle">
                <thead>
                  <tr>
                    {TABLE_COLUMNS.map((column) => (
                      <th key={column} scope="col" className={column === 'Action' ? 'text-end' : undefined}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedIssues.map((issue) => (
                    <tr key={issue.id}>
                      <td>
                        <span className="admin-gitlab-issues-id">#{issue.gitlab_issue_id}</span>
                      </td>
                      <td>
                        <div className="admin-gitlab-issues-issue-cell">
                          <strong>{truncateText(issue.title)}</strong>
                        </div>
                      </td>
                      <td>
                        <span className={`admin-gitlab-issues-state ${getStateTone(issue.status)}`}>
                          {issue.status}
                        </span>
                      </td>
                      <td>
                        <span className="admin-gitlab-issues-author">{getIssueAuthorName(issue)}</span>
                      </td>
                      <td>
                        <span className="admin-gitlab-issues-task">{issue.task?.title || '-'}</span>
                      </td>
                      <td>
                        <span className="admin-gitlab-issues-date">{formatDateText(issue.created_at)}</span>
                      </td>
                      <td className="text-end">
                        <button
                          className="btn btn-primary btn-sm admin-gitlab-issues-action-btn"
                          onClick={() => setSelectedIssueDetail(issue)}
                        >
                          View Details
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </article>
    </section>

    {selectedIssueDetail && (
      <div className="modal-overlay" onClick={() => setSelectedIssueDetail(null)}>
        <div style={{ 
          padding: '32px', 
          maxWidth: '1000px', 
          width: '90%',
          maxHeight: '90vh',
          backgroundColor: '#ffffff', 
          borderRadius: '12px',
          overflow: 'auto',
          position: 'relative'
        }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', borderBottom: '1px solid #e5e7eb', paddingBottom: '20px' }}>
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: '700' }}>GitLab Issue Details</h2>
            <button onClick={() => setSelectedIssueDetail(null)} style={{ background: 'none', border: 'none', fontSize: '28px', cursor: 'pointer', color: '#6b7280', padding: 0, lineHeight: 1 }}>
              ×
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>GitLab ID</label>
              <p style={{ margin: 0, fontSize: '18px', fontWeight: '700', color: '#1f2937' }}>#{selectedIssueDetail.gitlab_issue_id}</p>
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Status</label>
              <span style={{ display: 'inline-block', fontSize: '14px', padding: '6px 12px', borderRadius: '6px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '600' }}>
                {selectedIssueDetail.status}
              </span>
            </div>

            <div style={{ gridColumn: '1 / -1' }}>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Title</label>
              <p style={{ margin: 0, fontSize: '18px', fontWeight: '600', color: '#1f2937' }}>{selectedIssueDetail.title}</p>
            </div>

            {selectedIssueDetail.description && (
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Description</label>
                <p style={{ margin: 0, fontSize: '15px', color: '#374151', lineHeight: '1.6', backgroundColor: '#f9fafb', padding: '12px', borderRadius: '6px', whiteSpace: 'pre-wrap' }}>{selectedIssueDetail.description}</p>
              </div>
            )}

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Author</label>
              <p style={{ margin: 0, fontSize: '15px', color: '#374151' }}>{getIssueAuthorName(selectedIssueDetail)}</p>
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Created</label>
              <p style={{ margin: 0, fontSize: '15px', color: '#374151' }}>{formatDateText(selectedIssueDetail.created_at)}</p>
            </div>

            {selectedIssueDetail.updated_at && (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Updated</label>
                <p style={{ margin: 0, fontSize: '15px', color: '#374151' }}>{formatDateText(selectedIssueDetail.updated_at)}</p>
              </div>
            )}

            {selectedIssueDetail.gitlab_web_url && (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>View on GitLab</label>
                <a href={selectedIssueDetail.gitlab_web_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '15px', color: '#0369a1', textDecoration: 'underline', cursor: 'pointer', fontWeight: '500' }}>
                  Open in GitLab →
                </a>
              </div>
            )}

            {selectedIssueDetail.priority && (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Priority</label>
                <span style={{ display: 'inline-block', fontSize: '14px', padding: '4px 10px', borderRadius: '4px', backgroundColor: `${selectedIssueDetail.priority === 'CRITICAL' ? '#fecaca' : selectedIssueDetail.priority === 'HIGH' ? '#fbbf24' : selectedIssueDetail.priority === 'MEDIUM' ? '#93c5fd' : '#c7d2e0'}`, color: `${selectedIssueDetail.priority === 'CRITICAL' ? '#991b1b' : selectedIssueDetail.priority === 'HIGH' ? '#92400e' : selectedIssueDetail.priority === 'MEDIUM' ? '#1e40af' : '#334155'}`, fontWeight: '600' }}>
                  {selectedIssueDetail.priority}
                </span>
              </div>
            )}

            {selectedIssueDetail.task && (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Linked Task</label>
                <p style={{ margin: 0, fontSize: '15px', color: '#374151', fontWeight: '500' }}>{selectedIssueDetail.task.title}</p>
              </div>
            )}

            {selectedIssueDetail.labels && selectedIssueDetail.labels.length > 0 && (
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Labels</label>
                <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                  {selectedIssueDetail.labels.map((label: string, idx: number) => (
                    <span key={idx} style={{ display: 'inline-block', fontSize: '13px', padding: '4px 10px', borderRadius: '4px', backgroundColor: '#e5e7eb', color: '#374151', fontWeight: '500' }}>
                      {label}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '12px', marginTop: '32px', justifyContent: 'flex-end', paddingTop: '20px', borderTop: '1px solid #e5e7eb' }}>
            <button onClick={() => setSelectedIssueDetail(null)} className="btn btn-secondary btn-sm">
              Close
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};
