import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { sprintService } from '../../services/sprint.service';
import { adminTaskService } from '../../services/adminTask.service';
import { AdminBreadcrumb } from '../../components/admin/AdminBreadcrumb';

type StatusFilter = 'ALL' | 'planning' | 'active' | 'completed';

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
  { value: 'completed', label: 'Completed' },
];

const TABLE_COLUMNS = [
  'Sprint',
  'Status',
  'Tasks',
  'Duration',
  'Start Date',
  'End Date',
  'Action',
] as const;

const getStatusTone = (status?: string) => {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'active') return 'is-active';
  if (normalized === 'completed') return 'is-completed';
  return 'is-planning';
};

const formatStatus = (status?: string) => String(status || 'planning').replace(/_/g, ' ');

const formatDateText = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return DATE_FORMATTER.format(date);
};

const calculateDuration = (start?: string, end?: string) => {
  if (!start || !end) return '-';
  const s = new Date(start);
  const e = new Date(end);
  const days = Math.ceil((e.getTime() - s.getTime()) / (1000 * 60 * 60 * 24));
  return `${days} days`;
};

export const AdminSprintManagementPage = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const [sprints, setSprints] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [keyword, setKeyword] = useState('');

  const loadSprints = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoading(true);
      setError(null);
      const response = await sprintService.getByProject(Number(projectId));
      const sprintsData = response.data || [];

      // Load tasks for each sprint
      const sprintsWithTasks = await Promise.all(
        sprintsData.map(async (sprint: any) => {
          try {
            const tasksRes = await adminTaskService.getBySprint(sprint.id);
            const tasks = Array.isArray(tasksRes.data) ? tasksRes.data : [];
            return { ...sprint, tasks };
          } catch (err) {
            console.error(`Error loading tasks for sprint ${sprint.id}:`, err);
            return { ...sprint, tasks: [] };
          }
        })
      );

      setSprints(sprintsWithTasks);
    } catch (err: unknown) {
      setError('Unable to load sprints');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    void loadSprints();
  }, [loadSprints]);

  const filteredSprints = useMemo(() => {
    const q = normalizeText(keyword);
    return sprints.filter((sprint) => {
      const status = String(sprint.status || '').toLowerCase();
      if (statusFilter !== 'ALL' && status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = normalizeText(`${sprint.name || ''}`);
      return haystack.includes(q);
    });
  }, [sprints, statusFilter, keyword]);

  const summary = useMemo(() => {
    const total = sprints.length;
    let active = 0;
    let completed = 0;
    let totalTasks = 0;

    for (const sprint of sprints) {
      if (String(sprint.status || '').toLowerCase() === 'active') active += 1;
      if (String(sprint.status || '').toLowerCase() === 'completed') completed += 1;
      totalTasks += sprint.tasks?.length || 0;
    }

    return { total, active, completed, totalTasks };
  }, [sprints]);

  const sortedSprints = useMemo(() => {
    return [...filteredSprints].sort((a, b) => {
      const aDate = new Date(a.updatedAt || a.createdAt || 0).getTime();
      const bDate = new Date(b.updatedAt || b.createdAt || 0).getTime();
      return bDate - aDate;
    });
  }, [filteredSprints]);

  return (
    <>
      <AdminBreadcrumb />
      <section className="admin-section-page admin-sprints-page">
        <header className="admin-sprints-hero">
        <div className="admin-sprints-hero__copy">
          <h2>Project Sprints</h2>
          <div className="admin-sprints-hero__badges">
            <span className="admin-sprints-hero__badge admin-sprints-hero__badge--soft">
              {summary.active} ongoing
            </span>
            <span className="admin-sprints-hero__badge admin-sprints-hero__badge--soft">
              {summary.completed} completed
            </span>
          </div>
        </div>

        <div className="admin-sprints-kpis admin-sprints-kpis--in-hero">
          <article className="admin-sprint-kpi admin-sprint-kpi--total">
            <span>Total Sprints</span>
            <strong>{summary.total}</strong>
            <small>All sprints</small>
          </article>
          <article className="admin-sprint-kpi admin-sprint-kpi--active">
            <span>Active</span>
            <strong>{summary.active}</strong>
            <small>Currently running</small>
          </article>
          <article className="admin-sprint-kpi admin-sprint-kpi--completed">
            <span>Completed</span>
            <strong>{summary.completed}</strong>
            <small>Finished sprints</small>
          </article>
          <article className="admin-sprint-kpi admin-sprint-kpi--tasks">
            <span>Total Tasks</span>
            <strong>{summary.totalTasks}</strong>
            <small>Across all sprints</small>
          </article>
        </div>
      </header>

      <article className="admin-sprints-workbench">
        <div className="admin-sprints-workbench__toolbar">
          <div className="admin-sprints-workbench__filters">
            <select
              className="form-select form-select-sm admin-sprints-select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <div className="admin-sprints-search-wrap">
              <span className="admin-sprints-search-wrap__icon" aria-hidden="true">
                Search
              </span>
              <input
                className="form-control form-control-sm admin-sprints-search"
                type="search"
                placeholder="Search sprint or project"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword ? (
                <button
                  type="button"
                  className="admin-sprints-search-wrap__clear"
                  onClick={() => setKeyword('')}
                  aria-label="Clear search"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <div className="admin-sprints-table-meta">
            <strong>{sortedSprints.length} sprints</strong>
          </div>
        </div>

        {loading ? (
          <div className="admin-sprints-table-shell">
            <div className="table-responsive">
              <table className="table admin-sprints-table align-middle">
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
                      <div className="admin-sprints-empty admin-sprints-empty--loading">
                        <div className="admin-sprints-empty__pulse" />
                        <p>Loading sprints...</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : error ? (
          <div className="admin-sprints-empty admin-sprints-empty--error">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadSprints()}>
              Retry
            </button>
          </div>
        ) : filteredSprints.length === 0 ? (
          <div className="admin-sprints-empty">
            <h3>No sprints found</h3>
            <p>Try adjusting your filters or search to see more results.</p>
          </div>
        ) : (
          <div className="admin-sprints-table-shell">
            <div className="table-responsive">
              <table className="table admin-sprints-table align-middle">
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
                  {sortedSprints.map((sprint) => {
                    const status = formatStatus(sprint.status);
                    const duration = calculateDuration(sprint.start_date, sprint.end_date);
                    const taskCount = sprint.tasks?.length || 0;

                    return (
                      <tr key={sprint.id}>
                        <td>
                          <div className="admin-sprints-sprint-cell">
                            <strong>{sprint.name}</strong>
                          </div>
                        </td>
                        <td>
                          <span className={`admin-sprints-status ${getStatusTone(sprint.status)}`}>{formatStatus(sprint.status)}</span>
                        </td>
                        <td>
                          <span className="admin-sprints-count">{sprint.tasks?.length || 0}</span>
                        </td>
                        <td>
                          <span className="admin-sprints-duration">{calculateDuration(sprint.start_date, sprint.end_date)}</span>
                        </td>
                        <td>
                          <span className="admin-sprints-date">{formatDateText(sprint.start_date)}</span>
                        </td>
                        <td>
                          <span className="admin-sprints-date">{formatDateText(sprint.end_date)}</span>
                        </td>
                        <td className="text-end">
                          <div className="d-flex gap-2 justify-content-end">
                            <button 
                              type="button"
                              className="btn btn-secondary btn-sm admin-sprints-action-btn"
                              onClick={() => navigate(`/admin/projects/${projectId}/sprints/${sprint.id}/analytics`)}
                            >
                              Analytics
                            </button>
                            <button 
                              type="button"
                              className="btn btn-primary btn-sm admin-sprints-action-btn"
                              onClick={() => navigate(`/admin/projects/${projectId}/sprints/${sprint.id}/tasks`)}
                            >
                              Show Tasks
                            </button>
                          </div>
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
    </>
  );
};
