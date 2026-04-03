import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { projectService, type Project } from '../services/project.service';
import { FAVORITE_PROJECTS_UPDATED_EVENT, PROJECTS_REFRESH_EVENT, type FavoriteProjectsUpdatedDetail } from '../utils/project-events';
type SortBy = 'recent' | 'name';
type StatusFilter = 'all' | 'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled';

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

const getStatusTone = (status: string | null | undefined): string => {
  const value = (status ?? 'planning').toLowerCase();
  if (value === 'active') return 'is-active';
  if (value === 'completed') return 'is-completed';
  if (value === 'on_hold') return 'is-on-hold';
  if (value === 'cancelled') return 'is-cancelled';
  return 'is-planning';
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

  const gitlabLinkedCount = useMemo(() => projects.filter((project) => Boolean(project.gitlabProjectId)).length, [projects]);
  const activeCount = useMemo(
    () => projects.filter((project) => (project.status ?? 'planning').toLowerCase() === 'active').length,
    [projects],
  );
  const planningCount = useMemo(
    () => projects.filter((project) => (project.status ?? 'planning').toLowerCase() === 'planning').length,
    [projects],
  );

  const truncateDescription = (text: string | null | undefined, wordLimit: number = 10): string => {
    if (!text) return '';
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (words.length > wordLimit) {
      return words.slice(0, wordLimit).join(' ') + '...';
    }
    return words.join(' ');
  };

  const filteredProjects = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    const searched = projects.filter((project) => {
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
  }, [projects, query, sortBy, statusFilter]);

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
      <div className="projects-hero">
        <div>
          <p className="eyebrow">Workspace Projects</p>
          <h2>My Projects</h2>  
          <p className="projects-hero__description">Browse active workspaces, jump into detail pages, and monitor visibility at a glance.</p>
        </div>
        <div className="projects-hero__stats">
          <article className="projects-stat">
            <span>Total</span>
            <strong>{projects.length}</strong>
          </article>
          <article className="projects-stat">
            <span>Active</span>
            <strong>{activeCount}</strong>
          </article>
          <article className="projects-stat">
            <span>Planning</span>
            <strong>{planningCount}</strong>
          </article>
          <article className="projects-stat">
            <span>GitLab Linked</span>
            <strong>{gitlabLinkedCount}</strong>
          </article>
        </div>
      </div>

      <div className="projects-toolbar">
        <label className="projects-toolbar__search">
          <i className="bi bi-search" aria-hidden="true" />
          <input
            type="text"
            placeholder="Search by project name or description"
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
            <option value="recent">Recently created</option>
            <option value="name">Name A-Z</option>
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
        <div className="project-grid project-grid--modern">
          {filteredProjects.map((project) => (
            <article key={project.id} className="project-card project-card--modern">
              <div className="project-card__header project-card__header--modern project-card__top">
                <h3>
                  <Link to={`/projects/${project.id}`}>{project.name}</Link>
                </h3>
                <div className="project-card__header-actions">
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
                  <span className={`project-status-badge ${getStatusTone(project.status)}`}>
                    {formatStatusLabel(project.status)}
                  </span>
                </div>
              </div>

              <p className="project-description">{truncateDescription(project.description) || 'No description yet.'}</p>

              <div className="project-meta project-meta--modern">
                <span className="project-card__id">
                  <i className="bi bi-hash" aria-hidden="true" /> {project.id}
                </span>
                <span className={project.gitlabProjectId ? 'project-signal is-linked' : 'project-signal'}>
                  <i className="bi bi-git" aria-hidden="true" /> {project.gitlabProjectId ? 'GitLab linked' : 'No GitLab'}
                </span>
              </div>

              <div className="project-actions">
                <Link to={`/projects/${project.id}`} className="btn project-open-btn">
                  Open workspace
                  <i className="bi bi-arrow-up-right" aria-hidden="true" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
