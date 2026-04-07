import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { projectService, type Project } from '../services/project.service';
import { FAVORITE_PROJECTS_UPDATED_EVENT, PROJECTS_REFRESH_EVENT, type FavoriteProjectsUpdatedDetail } from '../utils/project-events';
type SortBy = 'recent' | 'name';
type StatusFilter = 'all' | 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';
type ViewTab = 'contributed' | 'starred' | 'personal' | 'member' | 'inactive';

const formatStatusLabel = (status: string | null | undefined): string => {
  const value = (status ?? 'planning').toLowerCase();
  switch (value) {
    case 'on_hold':
      return 'On hold';
    case 'completed':
      return 'Completed';
    case 'cancelled':
      return 'Cancelled';
    case 'active':
      return 'Active';
    default:
      return 'Planning';
  }
};

const formatRoleLabel = (role: string | null | undefined): string => {
  const value = (role ?? 'member').toLowerCase();
  if (value === 'owner') return 'Owner';
  if (value === 'mentor') return 'Mentor';
  if (value === 'developer') return 'Developer';
  if (value === 'viewer') return 'Viewer';
  return 'Member';
};

const getVisibilityInfo = (project: Project): { icon: string; label: string } => {
  const visibility = String(project.gitlabVisibility ?? '').toLowerCase();
  if (visibility === 'public') {
    return { icon: 'bi-globe2', label: 'Public' };
  }
  if (visibility === 'internal') {
    return { icon: 'bi-building', label: 'Internal' };
  }
  return { icon: 'bi-shield-lock', label: 'Private' };
};

const isInactiveProject = (project: Project): boolean => {
  const status = (project.status ?? 'planning').toLowerCase();
  return status === 'on_hold' || status === 'completed' || status === 'cancelled';
};

const isOwnerProject = (project: Project): boolean => (project.memberRole ?? '').toLowerCase() === 'owner';

const isContributorProject = (project: Project): boolean => {
  const role = (project.memberRole ?? '').toLowerCase();
  return role === 'owner' || role === 'mentor' || role === 'developer';
};

type MyProjectsCache = {
  projects: Project[];
  savedAt: number;
};

let myProjectsCache: MyProjectsCache | null = null;

export const MyProjectsPage = () => {
  const [projects, setProjects] = useState<Project[]>(myProjectsCache?.projects ?? []);
  const [loading, setLoading] = useState(!myProjectsCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [favoriteProjectIds, setFavoriteProjectIds] = useState<Set<number>>(new Set());
  const [favoriteActionProjectId, setFavoriteActionProjectId] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('recent');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [viewTab, setViewTab] = useState<ViewTab>('contributed');

  const loadProjects = useCallback(async (background = false) => {
    try {
      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const [allProjects, favoriteProjects] = await Promise.all([
        projectService.getProjects(),
        projectService.getFavoriteProjects(),
      ]);
      setProjects(allProjects);
      setFavoriteProjectIds(new Set(favoriteProjects.map((project) => project.id)));
      myProjectsCache = {
        projects: allProjects,
        savedAt: Date.now(),
      };
    } catch (err) {
      console.error('Failed to load my projects:', err);
      setError('Unable to load your projects.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects(Boolean(myProjectsCache));
  }, [loadProjects]);

  useEffect(() => {
    const handleProjectsRefresh = () => {
      void loadProjects(Boolean(myProjectsCache));
    };

    window.addEventListener(PROJECTS_REFRESH_EVENT, handleProjectsRefresh);
    return () => {
      window.removeEventListener(PROJECTS_REFRESH_EVENT, handleProjectsRefresh);
    };
  }, [loadProjects]);

  useEffect(() => {
    const handleFavoriteProjectsUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<FavoriteProjectsUpdatedDetail>;
      setFavoriteProjectIds(new Set(customEvent.detail.favorites.map((project) => project.id)));
    };

    window.addEventListener(FAVORITE_PROJECTS_UPDATED_EVENT, handleFavoriteProjectsUpdated);
    return () => {
      window.removeEventListener(FAVORITE_PROJECTS_UPDATED_EVENT, handleFavoriteProjectsUpdated);
    };
  }, []);

  const tabCounts = useMemo(
    () => ({
      contributed: projects.filter(isContributorProject).length,
      starred: favoriteProjectIds.size,
      personal: projects.filter(isOwnerProject).length,
      member: projects.filter((project) => !isOwnerProject(project)).length,
      inactive: projects.filter(isInactiveProject).length,
    }),
    [projects, favoriteProjectIds],
  );

  const filteredProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const tabScoped = projects.filter((project) => {
      if (viewTab === 'contributed') {
        return isContributorProject(project);
      }
      if (viewTab === 'starred') {
        return favoriteProjectIds.has(project.id);
      }
      if (viewTab === 'personal') {
        return isOwnerProject(project);
      }
      if (viewTab === 'member') {
        return !isOwnerProject(project);
      }
      if (viewTab === 'inactive') {
        return isInactiveProject(project);
      }
      return true;
    });

    const searched = tabScoped.filter((project) => {
      if (!normalizedQuery) {
        return true;
      }
      const haystack = `${project.name} ${project.description ?? ''}`.toLowerCase();
      return haystack.includes(normalizedQuery);
    });

    const byStatus = searched.filter((project) => {
      if (statusFilter === 'all') {
        return true;
      }
      return (project.status ?? 'planning').toLowerCase() === statusFilter;
    });

    const sorted = [...byStatus].sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      return b.id - a.id;
    });

    return sorted;
  }, [projects, favoriteProjectIds, query, sortBy, statusFilter, viewTab]);

  const handleToggleFavorite = useCallback(
    async (projectId: number) => {
      try {
        setFavoriteActionProjectId(projectId);
        const isFavorite = favoriteProjectIds.has(projectId);
        const updatedFavorites = isFavorite
          ? await projectService.removeFavoriteProject(projectId)
          : await projectService.addFavoriteProject(projectId);
        setFavoriteProjectIds(new Set(updatedFavorites.map((project) => project.id)));
      } catch (err) {
        console.error('Failed to update project favorite:', err);
      } finally {
        setFavoriteActionProjectId(null);
      }
    },
    [favoriteProjectIds],
  );

  if (error) {
    return (
      <div className="page-shell">
        <p className="error-text">{error}</p>
        <button type="button" className="btn btn-secondary" onClick={() => loadProjects()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <section className="dashboard-section projects-hub">
      <div className="projects-list-header">
        <div>
          <p className="projects-list-header__crumb">
            Your work / <strong>Projects</strong>
          </p>
          <h2>Projects</h2>
        </div>
        <div className="projects-list-header__actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              window.dispatchEvent(new CustomEvent('app:create-project-open'));
            }}
          >
            New project
          </button>
        </div>
      </div>

      <ul className="projects-view-tabs" role="tablist" aria-label="Project categories">
        {[
          { key: 'contributed' as const, label: 'Contributed' },
          { key: 'starred' as const, label: 'Starred' },
          { key: 'personal' as const, label: 'Personal' },
          { key: 'member' as const, label: 'Member' },
          { key: 'inactive' as const, label: 'Inactive' },
        ].map((tab) => (
          <li key={tab.key}>
            <button
              type="button"
              className={`projects-view-tabs__btn${viewTab === tab.key ? ' is-active' : ''}`}
              onClick={() => setViewTab(tab.key)}
            >
              <span>{tab.label}</span>
              <span className="projects-view-tabs__count">{tabCounts[tab.key]}</span>
            </button>
          </li>
        ))}
      </ul>

      <div className="projects-filter-row">
        <label className="projects-toolbar__search">
          <i className="bi bi-funnel" aria-hidden="true" />
          <input
            type="text"
            placeholder="Filter or search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div className="projects-toolbar__controls">
          <select
            value={statusFilter}
            onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
            aria-label="Filter projects by status"
          >
            <option value="all">All statuses</option>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="on_hold">On hold</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
          </select>
          <select
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortBy)}
            aria-label="Sort projects"
          >
            <option value="name">Name</option>
            <option value="recent">Recent</option>
          </select>
        </div>
      </div>

      {refreshing ? <div className="helper-text">Refreshing projects...</div> : null}

      {loading ? (
        <div className="empty-card projects-empty">
          <p>Loading your projects...</p>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="empty-card projects-empty">
          <p>No projects match your current view.</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setQuery('');
              setStatusFilter('all');
              setSortBy('recent');
            }}
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="projects-list-shell">
          {filteredProjects.map((project) => {
            const visibilityInfo = getVisibilityInfo(project);
            return (
              <article key={project.id} className="project-row">
              <div className="project-row__main">
                <span className="project-row__avatar" aria-hidden="true">
                  {project.name.slice(0, 1).toUpperCase()}
                </span>
                <div className="project-row__title-wrap">
                  <h3>
                    <Link to={`/projects/${project.id}`} state={{ project }}>{project.name}</Link>
                    <span className="project-row__badge">{formatRoleLabel(project.memberRole)}</span>
                    <span className="project-row__visibility" title={visibilityInfo.label} aria-label={visibilityInfo.label}>
                      <i className={`bi ${visibilityInfo.icon}`} aria-hidden="true" />
                    </span>
                  </h3>
                </div>
              </div>
              <div className="project-row__meta">
                <span className="project-row__stats">
                  <i className="bi bi-record-circle" aria-hidden="true" /> {formatStatusLabel(project.status)}
                </span>
              </div>
              <div className="project-row__actions">
                <button
                  type="button"
                  className={`project-pin-btn${favoriteProjectIds.has(project.id) ? ' is-pinned' : ''}`}
                  onClick={() => void handleToggleFavorite(project.id)}
                  disabled={favoriteActionProjectId === project.id}
                  aria-label={favoriteProjectIds.has(project.id) ? 'Unpin project' : 'Pin project'}
                  title={favoriteProjectIds.has(project.id) ? 'Unpin project' : 'Pin project'}
                >
                  <i
                    className={`bi ${favoriteProjectIds.has(project.id) ? 'bi-pin-angle-fill' : 'bi-pin-angle'}`}
                    aria-hidden="true"
                  />
                </button>
              </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
