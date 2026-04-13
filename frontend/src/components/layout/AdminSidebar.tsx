import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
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
        { to: `/projects/${projectId}/sprint`, label: 'Sprint', icon: 'bi-lightning' },
        { to: `/projects/${projectId}/meetings`, label: 'Meetings', icon: 'bi-calendar3' },
        { to: `/admin/projects/${projectId}/teams`, label: 'Teams', icon: 'bi-diagram-3' },
        { to: `/projects/${projectId}/gitlab/overview`, label: 'GitLab', icon: 'bi-git' },
        { to: `/admin/projects/${projectId}/activity`, label: 'Activity', icon: 'bi-activity' },
        { to: `/admin/projects/${projectId}/webhook`, label: 'Webhook', icon: 'bi-link-45deg' },
        { to: '/admin/projects', label: 'Back to projects', icon: 'bi-arrow-left-circle' }
      ]
    : [];

  return (
    <aside id="admin-sidebar" className={`admin-shell__sidebar${isOpen ? ' is-open' : ''}`} aria-label="Admin sidebar">
      <div className="admin-shell__sidebar-head">
        <div className="admin-shell__brand">
          <span className="admin-shell__badge">Admin</span>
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
