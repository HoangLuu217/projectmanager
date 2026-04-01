import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';

export const Sidebar = () => {
  const location = useLocation();
  const projectMatch = location.pathname.match(/^\/projects\/(\d+)(?:\/|$)/);
  const projectId = projectMatch ? Number(projectMatch[1]) : null;
  const isProjectWorkspace = projectId !== null;
  const isGitlabRoute = location.pathname.includes('/gitlab');
  const [gitlabPinned, setGitlabPinned] = useState(false);
  const [gitlabHover, setGitlabHover] = useState(false);
  const gitlabExpanded = gitlabPinned || gitlabHover;
  const [managePinned, setManagePinned] = useState(false);
  const [manageHover, setManageHover] = useState(false);
  const manageExpanded = managePinned || manageHover;
  const [settingsPinned, setSettingsPinned] = useState(false);
  const [settingsHover, setSettingsHover] = useState(false);
  const settingsExpanded = settingsPinned || settingsHover;

  useEffect(() => {
    setGitlabPinned(isGitlabRoute);
    setGitlabHover(false);
    setManagePinned(
      location.pathname.endsWith('/members') ||
      location.pathname.includes('/teams') ||
      location.pathname.endsWith('/activity'),
    );
    setManageHover(false);
    setSettingsPinned(false);
    setSettingsHover(false);
  }, [location.pathname, isGitlabRoute]);

  return (
    <aside className="sidebar">
      <div className="sidebar-brand">
        <span className="brand-dot" />
        <div>
          <p className="brand-title">Project Hub</p>
          <p className="brand-subtitle">Workspace</p>
        </div>
      </div>

      <nav className="sidebar-nav">
        {isProjectWorkspace ? (
          <>
            <p className="sidebar-section-title">Project Workspace</p>
            <NavLink to={`/projects/${projectId}`} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              Overview
            </NavLink>
            <div
              className={`sidebar-settings-shell${gitlabExpanded ? ' is-open' : ''}`}
              onMouseEnter={() => setGitlabHover(true)}
              onMouseLeave={() => setGitlabHover(false)}
            >
              <button
                type="button"
                className={`sidebar-link sidebar-link--button${isGitlabRoute ? ' active' : ''}`}
                onClick={() => setGitlabPinned((prev) => !prev)}
                aria-expanded={gitlabExpanded}
                aria-haspopup="menu"
              >
                <span>GitLab Hub</span>
                <i className="bi bi-chevron-right sidebar-link__chevron" aria-hidden="true" />
              </button>
              <div className="sidebar-settings-submenu" role="menu">
                <NavLink
                  to={`/projects/${projectId}/gitlab/overview`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  Overview
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/commits`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  Commits
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/merge-requests`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  Merge Requests
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/pipelines`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  Pipelines
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/security`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  Security
                </NavLink>
              </div>
            </div>
            <div
              className={`sidebar-settings-shell${manageExpanded ? ' is-open' : ''}`}
              onMouseEnter={() => setManageHover(true)}
              onMouseLeave={() => setManageHover(false)}
            >
              <button
                type="button"
                className="sidebar-link sidebar-link--button"
                onClick={() => setManagePinned((prev) => !prev)}
                aria-expanded={manageExpanded}
                aria-haspopup="menu"
              >
                <span>Manage</span>
                <i className="bi bi-chevron-right sidebar-link__chevron" aria-hidden="true" />
              </button>
              <div className="sidebar-settings-submenu" role="menu">
                <NavLink
                  to={`/projects/${projectId}/members`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  Members
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/sprint`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  Sprint
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/teams`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  Teams
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/activity`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  Activity
                </NavLink>
              </div>
            </div>
            <div
              className={`sidebar-settings-shell${settingsExpanded ? ' is-open' : ''}`}
              onMouseEnter={() => setSettingsHover(true)}
              onMouseLeave={() => setSettingsHover(false)}
            >
              <button
                type="button"
                className="sidebar-link sidebar-link--button"
                onClick={() => setSettingsPinned((prev) => !prev)}
                aria-expanded={settingsExpanded}
                aria-haspopup="menu"
              >
                <span>Settings</span>
                <i className="bi bi-chevron-right sidebar-link__chevron" aria-hidden="true" />
              </button>
              <div className="sidebar-settings-submenu" role="menu">
                <Link
                  to={`/projects/${projectId}?settings=token#project-settings`}
                  className="sidebar-sub-link"
                  role="menuitem"
                  onClick={() => setSettingsPinned(false)}
                >
                  Project Access Token
                </Link>
                <Link
                  to={`/projects/${projectId}?settings=repository#project-settings`}
                  className="sidebar-sub-link"
                  role="menuitem"
                  onClick={() => setSettingsPinned(false)}
                >
                  Repository
                </Link>
                <Link
                  to={`/projects/${projectId}?settings=edit#project-settings`}
                  className="sidebar-sub-link"
                  role="menuitem"
                  onClick={() => setSettingsPinned(false)}
                >
                  Edit project
                </Link>
                <NavLink
                  to={`/projects/${projectId}/webhook`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setSettingsPinned(false)}
                >
                  Webhook
                </NavLink>
                <Link
                  to={`/projects/${projectId}?settings=delete#project-settings`}
                  className="sidebar-sub-link danger"
                  role="menuitem"
                  onClick={() => setSettingsPinned(false)}
                >
                  Delete project
                </Link>
              </div>
            </div>
            <NavLink to="/my-projects" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              Back to projects
            </NavLink>
          </>
        ) : (
          <>
            <NavLink to="/home" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              Dashboard
            </NavLink>
            <NavLink to="/my-projects" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              My Projects
            </NavLink>

            <NavLink to="/profile" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              Profile
            </NavLink>
          </>
        )}
      </nav>
    </aside>
  );
};