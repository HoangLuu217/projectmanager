import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { projectService, type AdminProjectOverview } from '../../services/project.service';

type StatusFilter = 'ALL' | 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';

type ApiErrorResponse = {
  response?: {
    data?: {
      error?: string;
      message?: string;
    };
  };
};

const normalizeText = (value: string | null | undefined) => String(value || '').trim().toLowerCase();
const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'planning', label: 'Planning' },
  { value: 'active', label: 'Active' },
  { value: 'on_hold', label: 'On hold' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const TABLE_COLUMNS = [
  'Project',
  'Status',
  'Members',
  'Owners',
  'Creator',
  'GitLab',
  'Updated',
  'Action',
] as const;

const getLoadError = (error: unknown): string => {
  const apiError = error as ApiErrorResponse;
  return apiError?.response?.data?.error || apiError?.response?.data?.message || 'Unable to load admin projects.';
};

const getStatusTone = (status?: string) => {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'active') return 'is-active';
  if (normalized === 'completed') return 'is-completed';
  if (normalized === 'on_hold') return 'is-on-hold';
  if (normalized === 'cancelled') return 'is-cancelled';
  return 'is-planning';
};

const formatStatus = (status?: string) => String(status || 'planning').replace(/_/g, ' ');

const formatDateText = (value?: string) => {
  if (!value) {
    return 'Recently updated';
  }

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return 'Recently updated';
  }

  return DATE_FORMATTER.format(date);
};

export const AdminProjectsPage = () => {
  const [projects, setProjects] = useState<AdminProjectOverview[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [keyword, setKeyword] = useState('');

  const loadProjects = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await projectService.getAdminProjects();
      setProjects(data);
    } catch (err: unknown) {
      setError(getLoadError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  const filteredProjects = useMemo(() => {
    const q = normalizeText(keyword);
    return projects.filter((project) => {
      const status = String(project.status || '').toLowerCase();
      if (statusFilter !== 'ALL' && status !== statusFilter) {
        return false;
      }

      if (!q) {
        return true;
      }

      const haystack = normalizeText(
        `${project.name} ${project.description || ''} ${project.creator?.full_name || ''} ${project.creator?.email || ''}`,
      );
      return haystack.includes(q);
    });
  }, [projects, statusFilter, keyword]);

  const summary = useMemo(() => {
    const total = projects.length;
    let active = 0;
    let atRisk = 0;
    let linkedGitlab = 0;

    for (const project of projects) {
      if (String(project.status || '').toLowerCase() === 'active') {
        active += 1;
      }

      if (project.ownerCount < 1 || project.memberCount < 1) {
        atRisk += 1;
      }

      if (project.gitlabProjectId || project.gitlabProjectUrl) {
        linkedGitlab += 1;
      }
    }

    const coverageRate = total > 0 ? Math.round(((total - atRisk) / total) * 100) : 0;
    const activeRate = total > 0 ? Math.round((active / total) * 100) : 0;
    return { total, active, atRisk, linkedGitlab, coverageRate, activeRate };
  }, [projects]);

  const sortedProjects = useMemo(() => {
    return [...filteredProjects].sort((a, b) => {
      const left = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const right = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return right - left;
    });
  }, [filteredProjects]);

  return (
    <section className="admin-section-page admin-projects-page">
      <header className="admin-projects-hero">
        <div className="admin-projects-hero__copy">
          <h2>Project Command Center</h2>
          <div className="admin-projects-hero__badges">
            <span className="admin-projects-hero__badge">Live oversight</span>
            <span className="admin-projects-hero__badge admin-projects-hero__badge--soft">
              {summary.coverageRate}% coverage
            </span>
            <span className="admin-projects-hero__badge admin-projects-hero__badge--soft">
              {summary.atRisk} need attention
            </span>
          </div>
        </div>

        <div className="admin-projects-kpis admin-projects-kpis--in-hero">
          <article className="admin-project-kpi admin-project-kpi--total">
            <span>Total portfolio</span>
            <strong>{summary.total}</strong>
            <small>All governed projects</small>
          </article>
          <article className="admin-project-kpi admin-project-kpi--active">
            <span>Active delivery</span>
            <strong>{summary.active}</strong>
            <small>{summary.activeRate}% of portfolio</small>
          </article>
          <article className="admin-project-kpi admin-project-kpi--risk">
            <span>Coverage alerts</span>
            <strong>{summary.atRisk}</strong>
            <small>Need owner/member review</small>
          </article>
          <article className="admin-project-kpi admin-project-kpi--gitlab">
            <span>GitLab linked</span>
            <strong>{summary.linkedGitlab}</strong>
            <small>{summary.coverageRate}% governance coverage</small>
          </article>
        </div>
      </header>

      <article className="admin-projects-workbench">
        <div className="admin-projects-workbench__toolbar">
          <div className="admin-projects-workbench__filters">
            <select
              className="form-select form-select-sm admin-projects-select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <div className="admin-projects-search-wrap">
              <span className="admin-projects-search-wrap__icon" aria-hidden="true">
                Search
              </span>
              <input
                className="form-control form-control-sm admin-projects-search"
                type="search"
                placeholder="Search project, description or creator"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword ? (
                <button
                  type="button"
                  className="admin-projects-search-wrap__clear"
                  onClick={() => setKeyword('')}
                  aria-label="Clear search"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <div className="admin-projects-table-meta">
            <strong>{sortedProjects.length} projects</strong>
          </div>
        </div>

        {loading ? (
          <div className="admin-projects-table-shell">
            <div className="table-responsive">
              <table className="table admin-projects-table align-middle">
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
                      <div className="admin-projects-empty admin-projects-empty--loading">
                        <div className="admin-projects-empty__pulse" />
                        <p>Loading project intelligence...</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : error ? (
          <div className="admin-projects-empty admin-projects-empty--error">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadProjects()}>
              Thu lai
            </button>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="admin-projects-empty">
            <h3>Không tìm thấy project phù hợp</h3>
            <p>Thử đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm để xem nhiều kết quả hơn.</p>
          </div>
        ) : (
          <div className="admin-projects-table-shell">
            <div className="table-responsive">
              <table className="table admin-projects-table align-middle">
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
                  {sortedProjects.map((project) => {
                    const status = formatStatus(project.status);
                    const creatorName = project.creator?.full_name || project.creator?.email || `User #${project.created_by}`;
                    const linkedGitlab = Boolean(project.gitlabProjectId || project.gitlabProjectUrl);
                    const governanceFlag = project.ownerCount < 1 || project.memberCount < 1;
                    const updatedText = formatDateText(project.updatedAt || project.createdAt);

                    return (
                      <tr key={project.id} className={governanceFlag ? 'is-flagged' : undefined}>
                        <td>
                          <div className="admin-projects-project-cell">
                            <strong>{project.name}</strong>
                            <p>{project.description || 'No description available for this project.'}</p>
                          </div>
                        </td>
                        <td>
                          <span className={`admin-projects-status ${getStatusTone(project.status)}`}>{status}</span>
                        </td>
                        <td>
                          <span className="admin-projects-count">{project.memberCount}</span>
                        </td>
                        <td>
                          <span className="admin-projects-count">{project.ownerCount}</span>
                          {governanceFlag ? <span className="admin-projects-flag">Attention</span> : null}
                        </td>
                        <td>
                          <span className="admin-projects-creator">{creatorName}</span>
                        </td>
                        <td>
                          <span className={`admin-projects-chip ${linkedGitlab ? 'is-linked' : 'is-unlinked'}`}>
                            {linkedGitlab ? 'Linked' : 'Unlinked'}
                          </span>
                        </td>
                        <td>
                          <span className="admin-projects-updated">{updatedText}</span>
                        </td>
                        <td className="text-end">
                          <Link className="btn btn-secondary btn-sm admin-projects-open-btn" to={`/admin/projects/${project.id}`}>
                            Open
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </article>
    </section>
  );
};
