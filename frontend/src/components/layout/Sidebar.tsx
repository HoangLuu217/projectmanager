import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { projectService, type Project } from '../../services/project.service';
import { userService } from '../../services/user.service';
import { FAVORITE_PROJECTS_UPDATED_EVENT, type FavoriteProjectsUpdatedDetail } from '../../utils/project-events';

type SidebarProps = {
  isOpen: boolean;
  onClose: () => void;
};

export const Sidebar = ({ isOpen, onClose }: SidebarProps) => {
  const location = useLocation();
  const projectMatch = location.pathname.match(/^\/projects\/(\d+)(?:\/|$)/);
  const projectId = projectMatch ? Number(projectMatch[1]) : null;
  const isProjectWorkspace = projectId !== null;
  const isGitlabRoute = location.pathname.includes('/gitlab');
  const [gitlabPinned, setGitlabPinned] = useState(false);
  const gitlabExpanded = gitlabPinned;
  const [managePinned, setManagePinned] = useState(false);
  const manageExpanded = managePinned;
  const [settingsPinned, setSettingsPinned] = useState(false);
  const settingsExpanded = settingsPinned;
  const [favoriteProjects, setFavoriteProjects] = useState<Project[]>([]);
  const [isFavoriteLoading, setIsFavoriteLoading] = useState(false);
  const [favoriteActionProjectId, setFavoriteActionProjectId] = useState<number | null>(null);
  const [projectMemberCount, setProjectMemberCount] = useState<number | null>(null);
  const [currentProjectName, setCurrentProjectName] = useState<string>('');
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [canManageWebhook, setCanManageWebhook] = useState(false);
  const [isProjectOwnerByMembership, setIsProjectOwnerByMembership] = useState(false);

  const loadFavoriteProjects = useCallback(async () => {
    try {
      setIsFavoriteLoading(true);
      const favorites = await projectService.getFavoriteProjects();
      setFavoriteProjects(favorites);
    } catch (error) {
      console.error('Failed to load favorite projects:', error);
    } finally {
      setIsFavoriteLoading(false);
    }
  }, []);

  useEffect(() => {
    setGitlabPinned(isGitlabRoute);
    setManagePinned(
      location.pathname.endsWith('/members') ||
      location.pathname.includes('/teams') ||
      location.pathname.includes('/sprint') ||
      location.pathname.includes('/meetings') ||
      location.pathname.endsWith('/activity'),
    );
    const settingsQueryOpen = new URLSearchParams(location.search).has('settings');
    setSettingsPinned(location.pathname.endsWith('/webhook') || settingsQueryOpen);
  }, [location.pathname, location.search, isGitlabRoute]);

  useEffect(() => {
    void loadFavoriteProjects();
  }, [loadFavoriteProjects]);

  useEffect(() => {
    if (!isProjectWorkspace) {
      setCurrentUserId(null);
      return;
    }

    let isMounted = true;
    void userService
      .getCurrentUser()
      .then((currentUser) => {
        if (isMounted) {
          setCurrentUserId(currentUser.id);
        }
      })
      .catch(() => {
        if (isMounted) {
          setCurrentUserId(null);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [isProjectWorkspace]);

  useEffect(() => {
    if (!isProjectWorkspace || !projectId) {
      setProjectMemberCount(null);
      setIsProjectOwnerByMembership(false);
      return;
    }

    let isMounted = true;

    void (async () => {
      try {
        const members = await projectService.getProjectMembers(projectId);
        if (!isMounted) {
          return;
        }
        setProjectMemberCount(members.length);
        const ownerMember = members.some(
          (member) => member.userId === currentUserId && String(member.role || '').toLowerCase() === 'owner',
        );
        setIsProjectOwnerByMembership(ownerMember);
      } catch (error) {
        console.error('Failed to load project member count:', error);
        if (isMounted) {
          setProjectMemberCount(null);
          setIsProjectOwnerByMembership(false);
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, [isProjectWorkspace, projectId, location.pathname, currentUserId]);

  useEffect(() => {
    if (!isProjectWorkspace || !projectId) {
      setCurrentProjectName('');
      setCanManageWebhook(false);
      return;
    }

    const cachedProjectName = favoriteProjects.find((project) => project.id === projectId)?.name;
    if (cachedProjectName) {
      setCurrentProjectName(cachedProjectName);
    }

    let isMounted = true;
    void projectService
      .getProjectById(projectId)
      .then((project) => {
        if (!isMounted) {
          return;
        }
        setCurrentProjectName(project.name?.trim() || `Project #${projectId}`);
        const ownerByRole = String(project.memberRole || '').toLowerCase() === 'owner';
        const ownerByCreator = Number.isFinite(currentUserId ?? NaN) && project.created_by === currentUserId;
        setCanManageWebhook(ownerByRole || ownerByCreator || isProjectOwnerByMembership);
      })
      .catch(() => {
        if (isMounted && !cachedProjectName) {
          setCurrentProjectName(`Project #${projectId}`);
        }
        if (isMounted) {
          setCanManageWebhook(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [favoriteProjects, isProjectWorkspace, projectId, currentUserId, isProjectOwnerByMembership]);

  const sidebarSubtitle = isProjectWorkspace
    ? currentProjectName || `Project #${projectId}`
    : 'Workspace';

  useEffect(() => {
    const handleFavoriteProjectsUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<FavoriteProjectsUpdatedDetail>;
      setFavoriteProjects(customEvent.detail.favorites as Project[]);
    };

    window.addEventListener(FAVORITE_PROJECTS_UPDATED_EVENT, handleFavoriteProjectsUpdated);
    return () => {
      window.removeEventListener(FAVORITE_PROJECTS_UPDATED_EVENT, handleFavoriteProjectsUpdated);
    };
  }, []);

  const favoriteProjectIds = useMemo(
    () => new Set(favoriteProjects.map((project) => project.id)),
    [favoriteProjects],
  );

  const handleToggleFavorite = useCallback(
    async (targetProjectId: number, shouldFavorite: boolean) => {
      try {
        setFavoriteActionProjectId(targetProjectId);
        const nextFavorites = shouldFavorite
          ? await projectService.addFavoriteProject(targetProjectId)
          : await projectService.removeFavoriteProject(targetProjectId);
        setFavoriteProjects(nextFavorites);
      } catch (error) {
        console.error('Failed to toggle favorite project:', error);
      } finally {
        setFavoriteActionProjectId(null);
      }
    },
    [],
  );

  return (
    <aside className={`sidebar${isOpen ? ' is-open' : ''}`}>
      <div className="sidebar-brand">
        <div>
          <Link to="/home" className="brand-title sidebar-brand__title-link">
            Project Hub
          </Link>
          <p className="brand-subtitle">{sidebarSubtitle}</p>
        </div>
      </div>

      <nav className="sidebar-nav">
        {isProjectWorkspace ? (
          <>
            <NavLink to={`/projects/${projectId}`} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <i className="bi bi-grid sidebar-link__icon" aria-hidden="true" />
              <span>Overview</span>
            </NavLink>
            <div
              className={`sidebar-settings-shell sidebar-settings-shell--flyout${gitlabExpanded ? ' is-open' : ''}`}
            >
              <button
                type="button"
                className={`sidebar-link sidebar-link--button${isGitlabRoute ? ' active' : ''}`}
                onClick={() => setGitlabPinned((prev) => !prev)}
                aria-expanded={gitlabExpanded}
                aria-haspopup="menu"
              >
                <span className="sidebar-link__content">
                  <i className="bi bi-git sidebar-link__icon" aria-hidden="true" />
                  <span>GitLab Hub</span>
                </span>
                <i className="bi bi-chevron-right sidebar-link__chevron" aria-hidden="true" />
              </button>
              <div className="sidebar-settings-submenu" role="menu">
                <NavLink
                  to={`/projects/${projectId}/gitlab/overview`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  <i className="bi bi-house-door sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Overview</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/commits`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  <i className="bi bi-git sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Commits</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/merge-requests`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  <i className="bi bi-diagram-3 sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Merge Requests</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/pipelines`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  <i className="bi bi-gear sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Pipelines</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/security`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  <i className="bi bi-shield-check sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Security</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/gitlab/issues`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setGitlabPinned(true)}
                >
                  <i className="bi bi-exclamation-circle sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Issues</span>
                </NavLink>
              </div>
            </div>
            <div
              className={`sidebar-settings-shell sidebar-settings-shell--flyout${manageExpanded ? ' is-open' : ''}`}
            >
              <button
                type="button"
                className="sidebar-link sidebar-link--button"
                onClick={() => setManagePinned((prev) => !prev)}
                aria-expanded={manageExpanded}
                aria-haspopup="menu"
              >
                <span className="sidebar-link__content">
                  <i className="bi bi-sliders sidebar-link__icon" aria-hidden="true" />
                  <span>Manage</span>
                </span>
                <i className="bi bi-chevron-right sidebar-link__chevron" aria-hidden="true" />
              </button>
              <div className="sidebar-settings-submenu" role="menu">
                <NavLink
                  to={`/projects/${projectId}/members`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  <i className="bi bi-people sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Members</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/sprint`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  <i className="bi bi-lightning-charge sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Sprint</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/meetings`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  <i className="bi bi-calendar-event sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Meetings</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/teams`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  <i className="bi bi-diagram-2 sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Teams</span>
                </NavLink>
                <NavLink
                  to={`/projects/${projectId}/activity`}
                  className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                  role="menuitem"
                  onClick={() => setManagePinned(true)}
                >
                  <i className="bi bi-activity sidebar-sub-link__icon" aria-hidden="true" />
                  <span>Activity</span>
                </NavLink>
              </div>
            </div>
            <div
              className={`sidebar-settings-shell sidebar-settings-shell--flyout${settingsExpanded ? ' is-open' : ''}`}
            >
              <button
                type="button"
                className="sidebar-link sidebar-link--button"
                onClick={() => setSettingsPinned((prev) => !prev)}
                aria-expanded={settingsExpanded}
                aria-haspopup="menu"
              >
                <span className="sidebar-link__content">
                  <i className="bi bi-gear-wide-connected sidebar-link__icon" aria-hidden="true" />
                  <span>Settings</span>
                </span>
                <i className="bi bi-chevron-right sidebar-link__chevron" aria-hidden="true" />
              </button>
              <div className="sidebar-settings-submenu" role="menu">
                {canManageWebhook ? (
                  <>
                    <Link
                      to={`/projects/${projectId}?settings=token#project-settings`}
                      className="sidebar-sub-link"
                      role="menuitem"
                      onClick={() => setSettingsPinned(true)}
                    >
                      <i className="bi bi-key sidebar-sub-link__icon" aria-hidden="true" />
                      <span>GitLab Access Token</span>
                    </Link>
                    <Link
                      to={`/projects/${projectId}?settings=repository#project-settings`}
                      className="sidebar-sub-link"
                      role="menuitem"
                      onClick={() => setSettingsPinned(true)}
                    >
                      <i className="bi bi-folder2-open sidebar-sub-link__icon" aria-hidden="true" />
                      <span>Repository</span>
                    </Link>
                  </>
                ) : null}
                {canManageWebhook ? (
                  <Link
                    to={`/projects/${projectId}?settings=edit#project-settings`}
                    className="sidebar-sub-link"
                    role="menuitem"
                    onClick={() => setSettingsPinned(true)}
                  >
                    <i className="bi bi-pencil-square sidebar-sub-link__icon" aria-hidden="true" />
                    <span>Edit project</span>
                  </Link>
                ) : null}
                {canManageWebhook ? (
                  <NavLink
                    to={`/projects/${projectId}/webhook`}
                    className={({ isActive }) => `sidebar-sub-link${isActive ? ' active' : ''}`}
                    role="menuitem"
                    onClick={() => setSettingsPinned(true)}
                  >
                    <i className="bi bi-broadcast-pin sidebar-sub-link__icon" aria-hidden="true" />
                    <span>Gitlab Webhook</span>
                  </NavLink>
                ) : null}
                {projectMemberCount === 1 ? null : (
                  <Link
                    to={`/projects/${projectId}?settings=leave#project-settings`}
                    className="sidebar-sub-link danger"
                    role="menuitem"
                    onClick={() => setSettingsPinned(true)}
                  >
                    <i className="bi bi-box-arrow-right sidebar-sub-link__icon" aria-hidden="true" />
                    <span>Leave project</span>
                  </Link>
                )}
                {canManageWebhook ? (
                  <Link
                    to={`/projects/${projectId}?settings=delete#project-settings`}
                    className="sidebar-sub-link danger"
                    role="menuitem"
                    onClick={() => setSettingsPinned(true)}
                  >
                    <i className="bi bi-trash sidebar-sub-link__icon" aria-hidden="true" />
                    <span>Delete project</span>
                  </Link>
                ) : null}
                
              </div>
            </div>
          </>
        ) : (
          <>
            <NavLink to="/home" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <i className="bi bi-house-door sidebar-link__icon" aria-hidden="true" />
              <span>Dashboard</span>
            </NavLink>
            <NavLink to="/my-projects" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <i className="bi bi-kanban sidebar-link__icon" aria-hidden="true" />
              <span>My Projects</span>
            </NavLink>

            <NavLink to="/activity" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <i className="bi bi-activity sidebar-link__icon" aria-hidden="true" />
              <span>Activity</span>
            </NavLink>
            <NavLink to="/notifications" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <i className="bi bi-bell sidebar-link__icon" aria-hidden="true" />
              <span>Notifications</span>
            </NavLink>
            <NavLink to="/profile" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
              <i className="bi bi-person-circle sidebar-link__icon" aria-hidden="true" />
              <span>Profile</span>
            </NavLink>
            <div className="sidebar-favorites-section">
              <div className="sidebar-favorites-section__header">
                <i className="bi bi-star sidebar-favorites-section__header-icon" aria-hidden="true" />
                <span>Favorite Projects</span>
              </div>

              <div className="sidebar-favorites-section__list">
                {isFavoriteLoading ? (
                  <p className="sidebar-favorites-popover__empty">Loading favorites...</p>
                ) : favoriteProjects.length === 0 ? (
                  <p className="sidebar-favorites-popover__empty">No pinned project yet.</p>
                ) : (
                  <div className="sidebar-favorites-popover__list">
                    {favoriteProjects.map((project) => (
                      <div key={project.id} className="sidebar-favorites-popover__item-row">
                        <NavLink
                          to={`/projects/${project.id}`}
                          state={{ project }}
                          className={({ isActive }) => `sidebar-sub-link sidebar-favorites-popover__item${isActive ? ' active' : ''}`}
                        >
                          <span className="sidebar-favorites-popover__name">{project.name}</span>
                        </NavLink>
                        <button
                          type="button"
                          className={`sidebar-favorites-popover__pin-toggle${favoriteProjectIds.has(project.id) ? ' is-active' : ''}`}
                          onClick={() => {
                            if (favoriteActionProjectId !== null) {
                              return;
                            }
                            void handleToggleFavorite(project.id, favoriteProjectIds.has(project.id));
                          }}
                          disabled={favoriteActionProjectId !== null}
                          aria-label={favoriteProjectIds.has(project.id) ? `Unpin ${project.name}` : `Pin ${project.name}`}
                          title={favoriteProjectIds.has(project.id) ? 'Unpin project' : 'Pin project'}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </nav>
      {isProjectWorkspace ? (
        <div className="sidebar-footer">
          <NavLink to="/my-projects" className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
            <i className="bi bi-arrow-left-circle sidebar-link__icon" aria-hidden="true" />
            <span>Back to projects</span>
          </NavLink>
        </div>
      ) : null}
    </aside>
  );
};