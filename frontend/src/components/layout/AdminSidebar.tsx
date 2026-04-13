import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { ADMIN_NAV_ITEMS } from './adminNav';

type AdminSidebarProps = {
  isOpen: boolean;
  onToggle: () => void;
  onAfterNavigate: () => void;
};

export const AdminSidebar = ({ isOpen, onToggle, onAfterNavigate }: AdminSidebarProps) => {
  const { pathname } = useLocation();
  const projectScopeMatch = pathname.match(/^\/admin\/projects\/([^/]+)/);
  const projectId = projectScopeMatch?.[1] ?? null;
  const [gitlabOpen, setGitlabOpen] = useState(false);

  const projectNavItems = projectId
    ? [
        { to: `/admin/projects/${projectId}`, label: 'Overview', icon: 'bi-grid' },
        { to: `/admin/projects/${projectId}/members`, label: 'Members', icon: 'bi-people' },
        { to: `/admin/projects/${projectId}/sprints`, label: 'Sprints', icon: 'bi-calendar-check' },
        { to: `/admin/projects/${projectId}/meetings`, label: 'Meetings', icon: 'bi-camera-video' },
      ]
    : [];

  return (
    <aside className={`admin-shell__sidebar${isOpen ? ' is-open' : ''}`} aria-label="Admin sidebar">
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
            <p className="admin-shell__nav-title">Project Management</p>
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

            <NavLink
              to="/admin/projects"
              className={({ isActive }) => `admin-shell__link${isActive ? ' active' : ''}`}
              onClick={onAfterNavigate}
            >
              <i className="bi bi-arrow-left-circle" aria-hidden="true" />
              <span>Back to Projects</span>
            </NavLink>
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
