import { useCallback, useEffect, useMemo, useState } from 'react';

type StateFilter = 'ALL' | 'opened' | 'closed' | 'merged';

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
  { value: 'merged', label: 'Merged' },
];

const TABLE_COLUMNS = ['GitLab ID', 'Issue', 'State', 'Project', 'Author', 'Created', 'Action'] as const;

const getStateTone = (state?: string) => {
  const normalized = String(state || '').toLowerCase();
  if (normalized === 'opened') return 'is-opened';
  if (normalized === 'closed') return 'is-closed';
  if (normalized === 'merged') return 'is-merged';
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

export const AdminGitlabIssueManagementPage = () => {
  const [issues, setIssues] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stateFilter, setStateFilter] = useState<StateFilter>('ALL');
  const [keyword, setKeyword] = useState('');

  const loadIssues = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setIssues([]);
    } catch (err: unknown) {
      setError('Unable to load GitLab issues');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadIssues();
  }, [loadIssues]);

  const filteredIssues = useMemo(() => {
    const q = normalizeText(keyword);
    return issues.filter((issue) => {
      const state = String(issue.state || '').toLowerCase();
      if (stateFilter !== 'ALL' && state !== stateFilter) return false;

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
    let merged = 0;

    for (const issue of issues) {
      const state = String(issue.state || '').toLowerCase();
      if (state === 'opened') opened += 1;
      if (state === 'closed') closed += 1;
      if (state === 'merged') merged += 1;
    }

    return { total, opened, closed, merged };
  }, [issues]);

  const sortedIssues = useMemo(() => {
    return [...filteredIssues].sort((a, b) => {
      const aDate = new Date(a.createdAt || 0).getTime();
      const bDate = new Date(b.createdAt || 0).getTime();
      return bDate - aDate;
    });
  }, [filteredIssues]);

  return (
    <section className="admin-section-page admin-gitlab-issues-page">
      <header className="admin-gitlab-issues-hero">
        <div className="admin-gitlab-issues-hero__copy">
          <h2>GitLab Issue Management Center</h2>
          <div className="admin-gitlab-issues-hero__badges">
            <span className="admin-gitlab-issues-hero__badge">Repository Control</span>
            <span className="admin-gitlab-issues-hero__badge admin-gitlab-issues-hero__badge--soft">
              {summary.opened} open
            </span>
            <span className="admin-gitlab-issues-hero__badge admin-gitlab-issues-hero__badge--soft">
              {summary.merged} merged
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
          <article className="admin-gitlab-issue-kpi admin-gitlab-issue-kpi--merged">
            <span>Merged</span>
            <strong>{summary.merged}</strong>
            <small>Merged MRs</small>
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
                        <span className="admin-gitlab-issues-id">#{issue.iid}</span>
                      </td>
                      <td>
                        <div className="admin-gitlab-issues-issue-cell">
                          <strong>{truncateText(issue.title)}</strong>
                          {issue.description && <p>{truncateText(issue.description, 60)}</p>}
                        </div>
                      </td>
                      <td>
                        <span className={`admin-gitlab-issues-state ${getStateTone(issue.state)}`}>
                          {issue.state}
                        </span>
                      </td>
                      <td>
                        <span className="admin-gitlab-issues-project">{issue.project?.name || 'N/A'}</span>
                      </td>
                      <td>
                        <span className="admin-gitlab-issues-author">{issue.author?.name || 'Unknown'}</span>
                      </td>
                      <td>
                        <span className="admin-gitlab-issues-date">{formatDateText(issue.createdAt)}</span>
                      </td>
                      <td className="text-end">
                        <button className="btn btn-secondary btn-sm admin-gitlab-issues-action-btn">
                          View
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
  );
};
