import { useEffect, useMemo, useState } from 'react';
import {
  projectService,
  type Project,
  type ProjectActivity,
} from '../../services/project.service';
import { userService, type UserActivity } from '../../services/user.service';

type AuditScope = 'project' | 'user';
type AuditRow = {
  id: string;
  timestamp: string;
  type: string;
  source: 'INTERNAL' | 'GITLAB';
  projectId: number | null;
  projectName: string | null;
  entity: string;
  description: string;
};

const normalizeText = (value: string | null | undefined) =>
  String(value || '')
    .trim()
    .toLowerCase();

const formatDate = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '--';
  return date.toLocaleString();
};

export const AdminAuditPage = () => {
  const [allProjects, setAllProjects] = useState<Project[]>([]);
  const [projectActivities, setProjectActivities] = useState<ProjectActivity[]>([]);
  const [userActivities, setUserActivities] = useState<UserActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scope, setScope] = useState<AuditScope>('project');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'INTERNAL' | 'GITLAB'>('ALL');
  const [projectFilter, setProjectFilter] = useState<string>('ALL');
  const [keyword, setKeyword] = useState('');

  const loadInitialData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [projects, userLogs] = await Promise.all([
        projectService.getProjects(),
        userService.getUserActivities(100),
      ]);
      setAllProjects(projects);
      setUserActivities(userLogs);
    } catch {
      setError('Khong the tai audit logs. Vui long thu lai.');
    } finally {
      setLoading(false);
    }
  };

  const loadProjectLogs = async (selectedProjectId: string, projects: Project[]) => {
    try {
      setLoading(true);
      setError(null);

      const targetProjectIds =
        selectedProjectId === 'ALL'
          ? projects.map((project) => project.id)
          : [Number(selectedProjectId)].filter(Number.isFinite);

      const logResponses = await Promise.all(
        targetProjectIds.map(async (projectId) => {
          try {
            return await projectService.getProjectActivities(projectId);
          } catch {
            return [];
          }
        }),
      );

      setProjectActivities(logResponses.flat());
    } catch {
      setError('Khong the tai project logs. Vui long thu lai.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInitialData();
  }, []);

  useEffect(() => {
    if (scope !== 'project' || allProjects.length === 0) return;
    void loadProjectLogs(projectFilter, allProjects);
  }, [scope, projectFilter, allProjects]);

  const projectRows: AuditRow[] = useMemo(
    () =>
      projectActivities.map((activity) => ({
        id: `project-${activity.id}`,
        timestamp: activity.occurred_at,
        type: activity.type,
        source: activity.source,
        projectId: activity.project_id ?? null,
        projectName: allProjects.find((project) => project.id === activity.project_id)?.name ?? null,
        entity: activity.target_title || activity.entity_type || String(activity.entity_id),
        description: activity.action || activity.type,
      })),
    [projectActivities, allProjects],
  );

  const userRows: AuditRow[] = useMemo(
    () =>
      userActivities.map((activity) => ({
        id: `user-${activity.id}`,
        timestamp: activity.timestamp,
        type: activity.type,
        source: activity.source || 'INTERNAL',
        projectId: activity.project_id ?? null,
        projectName: activity.project_name ?? null,
        entity: activity.entity_name || activity.entity_type || activity.entity_id,
        description: activity.description,
      })),
    [userActivities],
  );

  const scopedRows = scope === 'project' ? projectRows : userRows;

  const filteredLogs = useMemo(() => {
    const q = normalizeText(keyword);
    return scopedRows.filter((activity) => {
      if (sourceFilter !== 'ALL' && activity.source !== sourceFilter) return false;
      if (scope === 'project' && projectFilter !== 'ALL') {
        const currentProjectId = String(activity.projectId ?? '');
        if (currentProjectId !== projectFilter) return false;
      }
      if (!q) return true;
      const haystack = normalizeText(
        `${activity.type} ${activity.description} ${activity.entity} ${activity.projectName || ''}`,
      );
      return haystack.includes(q);
    });
  }, [scopedRows, sourceFilter, keyword, scope, projectFilter]);

  const projectOptions = useMemo(() => {
    return allProjects
      .map((project) => ({ value: String(project.id), label: project.name || `Project #${project.id}` }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allProjects]);

  const todayCount = useMemo(() => {
    const today = new Date();
    return filteredLogs.filter((activity) => {
      const date = new Date(activity.timestamp);
      return (
        date.getFullYear() === today.getFullYear() &&
        date.getMonth() === today.getMonth() &&
        date.getDate() === today.getDate()
      );
    }).length;
  }, [filteredLogs]);

  return (
    <section className="admin-section-page">
      <header className="admin-section-page__header">
        <h2>Audit Logs</h2>
        <p>Admins can view all activity across all projects in the system and user action logs.</p>
      </header>

      <div className="admin-section-page__cards">
        <article className="admin-section-page__card">
          <h3>Total logs</h3>
          <p>{filteredLogs.length} records theo bo loc hien tai.</p>
        </article>
        <article className="admin-section-page__card">
          <h3>Today events</h3>
          <p>{todayCount} records trong ngay hom nay.</p>
        </article>
      </div>

      <article className="admin-section-page__card admin-audit-card">
        <div className="admin-audit-toolbar">
          <div className="admin-audit-tabs" role="tablist" aria-label="Audit scopes">
            <button
              type="button"
              className={`btn btn-sm ${scope === 'project' ? 'btn-primary' : 'btn-outline-secondary'}`}
              onClick={() => {
                setScope('project');
                setProjectFilter('ALL');
              }}
            >
              Project Logs
            </button>
            <button
              type="button"
              className={`btn btn-sm ${scope === 'user' ? 'btn-primary' : 'btn-outline-secondary'}`}
              onClick={() => setScope('user')}
            >
              User Logs
            </button>
          </div>

          <div className="admin-audit-filters">
            {scope === 'project' ? (
              <select
                className="form-select form-select-sm"
                value={projectFilter}
                onChange={(event) => setProjectFilter(event.target.value)}
              >
                <option value="ALL">All projects</option>
                {projectOptions.map((project) => (
                  <option key={project.value} value={project.value}>
                    {project.label}
                  </option>
                ))}
              </select>
            ) : null}
            <select
              className="form-select form-select-sm"
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value as 'ALL' | 'INTERNAL' | 'GITLAB')}
            >
              <option value="ALL">All sources</option>
              <option value="INTERNAL">Internal</option>
              <option value="GITLAB">GitLab</option>
            </select>
            <input
              className="form-control form-control-sm"
              type="search"
              placeholder="Search description, entity..."
              value={keyword}
              onChange={(event) => setKeyword(event.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p className="admin-audit-state">Dang tai audit logs...</p>
        ) : error ? (
          <div className="admin-audit-state">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadInitialData()}>
              Thu lai
            </button>
          </div>
        ) : filteredLogs.length === 0 ? (
          <p className="admin-audit-state">Khong co log phu hop voi bo loc hien tai.</p>
        ) : (
          <div className="table-responsive">
            <table className="table table-sm admin-audit-table">
              <thead>
                <tr>
                  <th scope="col">Time</th>
                  <th scope="col">Type</th>
                  <th scope="col">Source</th>
                  <th scope="col">Project</th>
                  <th scope="col">Entity</th>
                  <th scope="col">Description</th>
                </tr>
              </thead>
              <tbody>
                {filteredLogs.map((activity) => (
                  <tr key={activity.id}>
                    <td>{formatDate(activity.timestamp)}</td>
                    <td>{activity.type}</td>
                    <td>{activity.source}</td>
                    <td>{activity.projectName || (activity.projectId ? `#${activity.projectId}` : '--')}</td>
                    <td>{activity.entity}</td>
                    <td>{activity.description}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </section>
  );
};
