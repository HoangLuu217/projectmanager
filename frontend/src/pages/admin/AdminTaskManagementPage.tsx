import { useCallback, useEffect, useMemo, useState } from 'react';

type StatusFilter = 'ALL' | 'not_started' | 'in_progress' | 'in_code_review' | 'in_test' | 'ready_for_demo' | 'done';
type PriorityFilter = 'ALL' | 'low' | 'medium' | 'high' | 'critical';

const normalizeText = (value: string | null | undefined) => String(value || '').trim().toLowerCase();
const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'not_started', label: 'Not Started' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'in_code_review', label: 'Code Review' },
  { value: 'in_test', label: 'In Test' },
  { value: 'ready_for_demo', label: 'Ready for Demo' },
  { value: 'done', label: 'Done' },
];

const PRIORITY_OPTIONS: Array<{ value: PriorityFilter; label: string }> = [
  { value: 'ALL', label: 'All priorities' },
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

const TABLE_COLUMNS = ['Task', 'Status', 'Priority', 'Project', 'Assigned To', 'Due Date', 'Sprint', 'Action'] as const;

const getStatusTone = (status?: string) => {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'done') return 'is-done';
  if (normalized === 'in_code_review' || normalized === 'in_test' || normalized === 'ready_for_demo') return 'is-review';
  if (normalized === 'in_progress') return 'is-progress';
  return 'is-pending';
};

const getPriorityTone = (priority?: string) => {
  const normalized = String(priority || '').toLowerCase();
  if (normalized === 'critical') return 'is-critical';
  if (normalized === 'high') return 'is-high';
  if (normalized === 'medium') return 'is-medium';
  return 'is-low';
};

const formatStatus = (status?: string) => String(status || 'not_started').replace(/_/g, ' ');
const formatDateText = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return DATE_FORMATTER.format(date);
};

export const AdminTaskManagementPage = () => {
  const [tasks, setTasks] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('ALL');
  const [keyword, setKeyword] = useState('');

  const loadTasks = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setTasks([]);
    } catch (err: unknown) {
      setError('Unable to load tasks');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const filteredTasks = useMemo(() => {
    const q = normalizeText(keyword);
    return tasks.filter((task) => {
      const status = String(task.status || '').toLowerCase();
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;

      const priority = String(task.priority || '').toLowerCase();
      if (priorityFilter !== 'ALL' && priority !== priorityFilter) return false;

      if (!q) return true;
      const haystack = normalizeText(`${task.title || ''} ${task.project?.name || ''}`);
      return haystack.includes(q);
    });
  }, [tasks, statusFilter, priorityFilter, keyword]);

  const summary = useMemo(() => {
    const total = tasks.length;
    let completed = 0;
    let inProgress = 0;
    let overdue = 0;

    for (const task of tasks) {
      if (String(task.status || '').toLowerCase() === 'done') completed += 1;
      if (String(task.status || '').toLowerCase() === 'in_progress') inProgress += 1;
      if (task.due_date && new Date(task.due_date) < new Date() && String(task.status || '').toLowerCase() !== 'done') {
        overdue += 1;
      }
    }

    return { total, completed, inProgress, overdue };
  }, [tasks]);

  const sortedTasks = useMemo(() => {
    return [...filteredTasks].sort((a, b) => {
      const aDate = new Date(a.createdAt || 0).getTime();
      const bDate = new Date(b.createdAt || 0).getTime();
      return bDate - aDate;
    });
  }, [filteredTasks]);

  return (
    <section className="admin-section-page admin-tasks-page">
      <header className="admin-tasks-hero">
        <div className="admin-tasks-hero__copy">
          <h2>Task Management Center</h2>
          <div className="admin-tasks-hero__badges">
            <span className="admin-tasks-hero__badge">Full Visibility</span>
            <span className="admin-tasks-hero__badge admin-tasks-hero__badge--soft">
              {summary.inProgress} active
            </span>
            <span className="admin-tasks-hero__badge admin-tasks-hero__badge--soft">
              {summary.overdue} overdue
            </span>
          </div>
        </div>

        <div className="admin-tasks-kpis admin-tasks-kpis--in-hero">
          <article className="admin-task-kpi admin-task-kpi--total">
            <span>Total Tasks</span>
            <strong>{summary.total}</strong>
            <small>All tasks</small>
          </article>
          <article className="admin-task-kpi admin-task-kpi--completed">
            <span>Completed</span>
            <strong>{summary.completed}</strong>
            <small>Done tasks</small>
          </article>
          <article className="admin-task-kpi admin-task-kpi--progress">
            <span>In Progress</span>
            <strong>{summary.inProgress}</strong>
            <small>Currently working</small>
          </article>
          <article className="admin-task-kpi admin-task-kpi--overdue">
            <span>Overdue</span>
            <strong>{summary.overdue}</strong>
            <small>Need attention</small>
          </article>
        </div>
      </header>

      <article className="admin-tasks-workbench">
        <div className="admin-tasks-workbench__toolbar">
          <div className="admin-tasks-workbench__filters">
            <select
              className="form-select form-select-sm admin-tasks-select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <select
              className="form-select form-select-sm admin-tasks-select"
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value as typeof priorityFilter)}
            >
              {PRIORITY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <div className="admin-tasks-search-wrap">
              <span className="admin-tasks-search-wrap__icon" aria-hidden="true">
                Search
              </span>
              <input
                className="form-control form-control-sm admin-tasks-search"
                type="search"
                placeholder="Search task or project"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword ? (
                <button
                  type="button"
                  className="admin-tasks-search-wrap__clear"
                  onClick={() => setKeyword('')}
                  aria-label="Clear search"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <div className="admin-tasks-table-meta">
            <strong>{sortedTasks.length} tasks</strong>
          </div>
        </div>

        {loading ? (
          <div className="admin-tasks-table-shell">
            <div className="table-responsive">
              <table className="table admin-tasks-table align-middle">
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
                      <div className="admin-tasks-empty admin-tasks-empty--loading">
                        <div className="admin-tasks-empty__pulse" />
                        <p>Loading tasks...</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : error ? (
          <div className="admin-tasks-empty admin-tasks-empty--error">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadTasks()}>
              Retry
            </button>
          </div>
        ) : filteredTasks.length === 0 ? (
          <div className="admin-tasks-empty">
            <h3>No tasks found</h3>
            <p>Try adjusting your filters or search to see more results.</p>
          </div>
        ) : (
          <div className="admin-tasks-table-shell">
            <div className="table-responsive">
              <table className="table admin-tasks-table align-middle">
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
                  {sortedTasks.map((task) => (
                    <tr key={task.id}>
                      <td>
                        <div className="admin-tasks-task-cell">
                          <strong>{task.title}</strong>
                          {task.description && <p>{task.description.substring(0, 50)}</p>}
                        </div>
                      </td>
                      <td>
                        <span className={`admin-tasks-status ${getStatusTone(task.status)}`}>
                          {formatStatus(task.status)}
                        </span>
                      </td>
                      <td>
                        <span className={`admin-tasks-priority ${getPriorityTone(task.priority)}`}>
                          {task.priority || 'N/A'}
                        </span>
                      </td>
                      <td>
                        <span className="admin-tasks-project">{task.project?.name || 'N/A'}</span>
                      </td>
                      <td>
                        <span className="admin-tasks-assignee">{task.assignee?.full_name || 'Unassigned'}</span>
                      </td>
                      <td>
                        <span className="admin-tasks-date">{formatDateText(task.due_date)}</span>
                      </td>
                      <td>
                        <span className="admin-tasks-sprint">{task.sprint?.name || 'Unscheduled'}</span>
                      </td>
                      <td className="text-end">
                        <button className="btn btn-secondary btn-sm admin-tasks-action-btn">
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
