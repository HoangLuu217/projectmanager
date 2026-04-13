import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { ADMIN_NAV_ITEMS } from './adminNav';
import { projectService } from '../../services/project.service';

type AdminSidebarProps = {
  isOpen: boolean;
  onToggle: () => void;
  onAfterNavigate: () => void;
};

export const AdminSidebar = ({ isOpen, onToggle, onAfterNavigate }: AdminSidebarProps) => {
  const { pathname } = useLocation();
  const projectScopeMatch = pathname.match(/^\/admin\/projects\/([^/]+)/);
  const projectId = projectScopeMatch?.[1] ?? null;
  const parsedProjectId = Number(projectId);
  const [gitlabOpen, setGitlabOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [currentProjectName, setCurrentProjectName] = useState<string>('');

  useEffect(() => {
    if (!projectId || !Number.isFinite(parsedProjectId)) {
      setCurrentProjectName('');
      return;
    }

    let isMounted = true;
    void projectService
      .getProjectById(parsedProjectId)
      .then((project) => {
        if (!isMounted) {
          return;
        }
        setCurrentProjectName(project.name?.trim() || `Project #${projectId}`);
      })
      .catch(() => {
        if (!isMounted) {
          return;
        }
        setCurrentProjectName(`Project #${projectId}`);
      });

    return () => {
      isMounted = false;
    };
  }, [projectId, parsedProjectId]);

  const projectNavItems = projectId
    ? [
        { to: `/admin/projects/${projectId}`, label: 'Overview', icon: 'bi-grid' },
        { to: `/admin/projects/${projectId}/members`, label: 'Members', icon: 'bi-people' },
        { to: `/admin/projects/${projectId}/sprints`, label: 'Sprints', icon: 'bi-calendar-check' },
        { to: `/admin/projects/${projectId}/teams`, label: 'Teams', icon: 'bi-diagram-3' },
        { to: `/admin/projects/${projectId}/activity`, label: 'Activity', icon: 'bi-activity' },
        { to: `/admin/projects/${projectId}/webhook`, label: 'Webhook', icon: 'bi-link-45deg' },
      ]
    : [];

  return (
    <aside id="admin-sidebar" className={`admin-shell__sidebar${isOpen ? ' is-open' : ''}`} aria-label="Admin sidebar">
      <div className="admin-shell__sidebar-head">
        <div className="admin-shell__brand">        
          <h2 className="admin-shell__brand-title">Project Hub</h2>
        </div>

        <button
          type="button"
          className="admin-shell__menu-toggle"
          onClick={onToggle}
          aria-label={isOpen ? 'Collapse admin sidebar' : 'Expand admin sidebar'}
          aria-expanded={isOpen}
        >
          <i
            className={`bi ${isOpen ? 'bi-layout-text-sidebar' : 'bi-layout-text-sidebar-reverse'}`}
            aria-hidden="true"
          />
        </button>
      </div>

      <nav className="admin-shell__nav" aria-label="Admin navigation">
        {projectId ? (
          <>
            <p className="admin-shell__nav-title">{currentProjectName || `Project #${projectId}`}</p>
            {projectNavItems.map((item) => (
              <NavLink
                key={item.label}
                to={item.to}
                end={item.to === `/admin/projects/${projectId}`}
                className={({ isActive }) => `admin-shell__link${isActive ? ' active' : ''}`}
                onClick={onAfterNavigate}
              >
                <i className={`bi ${item.icon}`} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            ))}

            <div className="admin-shell__dropdown">
              <button
                type="button"
                className="admin-shell__dropdown-toggle"
                onClick={() => setSettingsOpen(!settingsOpen)}
                aria-expanded={settingsOpen}
              >
                <i className="bi bi-gear" aria-hidden="true" />
                <span>Settings</span>
                <i className={`bi bi-chevron-down${settingsOpen ? ' is-open' : ''}`} aria-hidden="true" />
              </button>
              {settingsOpen && (
                <div className="admin-shell__dropdown-menu">
                  <Link
                    to={`/admin/projects/${projectId}?settings=repository#settings`}
                    className="admin-shell__dropdown-link"
                    onClick={onAfterNavigate}
                  >
                    <i className="bi bi-link-45deg" aria-hidden="true" />
                    <span>Repository GitLab</span>
                  </Link>
                  <Link
                    to={`/admin/projects/${projectId}?settings=delete#settings`}
                    className="admin-shell__dropdown-link"
                    onClick={onAfterNavigate}
                  >
                    <i className="bi bi-trash" aria-hidden="true" />
                    <span>Delete project</span>
                  </Link>
                </div>
              )}
            </div>
            
            <div className="admin-shell__dropdown">
              <button
                type="button"
                className="admin-shell__dropdown-toggle"
                onClick={() => setGitlabOpen(!gitlabOpen)}
                aria-expanded={gitlabOpen}
              >
                <i className="bi bi-git" aria-hidden="true" />
                <span>GitLab</span>
                <i className={`bi bi-chevron-down${gitlabOpen ? ' is-open' : ''}`} aria-hidden="true" />
              </button>
              {gitlabOpen && (
                <div className="admin-shell__dropdown-menu">
                  <NavLink
                    to={`/admin/projects/${projectId}/gitlab-issues`}
                    className={({ isActive }) => `admin-shell__dropdown-link${isActive ? ' active' : ''}`}
                    onClick={onAfterNavigate}
                  >
                    <i className="bi bi-exclamation-circle" aria-hidden="true" />
                    <span>Issues</span>
                  </NavLink>
                </div>
              )}
            </div>

            <Link
              to="/admin/projects"
              className="admin-shell__link admin-shell__link--bottom"
              onClick={onAfterNavigate}
            >
              <i className="bi bi-arrow-left-circle" aria-hidden="true" />
              <span>Back to Projects</span>
            </Link>
          </>
        ) : (
          ADMIN_NAV_ITEMS.map((item) => (
            <NavLink
              key={item.label}
              to={item.to}
              end={item.to === '/admin'}
              className={({ isActive }) => `admin-shell__link${isActive ? ' active' : ''}`}
              onClick={onAfterNavigate}
            >
              <i className={`bi ${item.icon}`} aria-hidden="true" />
              <span>{item.label}</span>
            </NavLink>
          ))
        )}
      </nav>
    </aside>
  );
};
