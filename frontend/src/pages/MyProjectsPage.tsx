import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { projectService, type Project } from '../services/project.service';
import { PROJECTS_REFRESH_EVENT } from '../utils/project-events';
type SortBy = 'recent' | 'name';

export const MyProjectsPage = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortBy>('recent');

  const loadProjects = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);

      const allProjects = await projectService.getProjects();
      setProjects(allProjects);
    } catch (err) {
      console.error('Failed to load my projects:', err);
      setError('Unable to load your projects.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects]);

  useEffect(() => {
    const handleProjectsRefresh = () => {
      void loadProjects();
    };

    window.addEventListener(PROJECTS_REFRESH_EVENT, handleProjectsRefresh);
    return () => {
      window.removeEventListener(PROJECTS_REFRESH_EVENT, handleProjectsRefresh);
    };
  }, [loadProjects]);

  const gitlabLinkedCount = useMemo(() => projects.filter((project) => Boolean(project.gitlabProjectId)).length, [projects]);
  const withDescriptionCount = useMemo(
    () => projects.filter((project) => Boolean(project.description?.trim())).length,
    [projects],
  );

  const truncateDescription = (text: string | null | undefined, wordLimit: number = 15): string => {
    if (!text) return '';
    const words = text.split(' ');
    if (words.length > wordLimit) {
      return words.slice(0, wordLimit).join(' ') + '...';
    }
    return text;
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

    const sorted = [...searched].sort((a, b) => {
      if (sortBy === 'name') {
        return a.name.localeCompare(b.name);
      }
      return b.id - a.id;
    });

    return sorted;
  }, [projects, query, sortBy]);

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading your projects...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-shell">
        <p className="error-text">{error}</p>
        <button type="button" className="btn btn-secondary" onClick={loadProjects}>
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
            <span>GitLab Linked</span>
            <strong>{gitlabLinkedCount}</strong>
          </article>
          <article className="projects-stat">
            <span>With Description</span>
            <strong>{withDescriptionCount}</strong>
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
            value={sortBy}
            onChange={(event) => setSortBy(event.target.value as SortBy)}
            aria-label="Sort projects"
          >
            <option value="recent">Recently created</option>
            <option value="name">Name A-Z</option>
          </select>
        </div>
      </div>

      {filteredProjects.length === 0 ? (
        <div className="empty-card projects-empty">
          <p>No projects match your current filters.</p>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setQuery('');
              setSortBy('recent');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="project-grid project-grid--modern">
          {filteredProjects.map((project) => (
            <article key={project.id} className="project-card project-card--modern">
              <div className="project-card__header project-card__header--modern">
                <h3>
                  <Link to={`/projects/${project.id}`}>{project.name}</Link>
                </h3>
              </div>

              <p className="project-description">{truncateDescription(project.description) || 'No description yet.'}</p>

              <div className="project-meta project-meta--modern">
                <span>
                  <i className="bi bi-hash" aria-hidden="true" /> {project.id}
                </span>
                <span>
                  <i className="bi bi-kanban" aria-hidden="true" /> {project.status ?? 'planning'}
                </span>
              </div>

              <div className="project-actions">
                <Link to={`/projects/${project.id}`} className="btn btn-secondary">
                  Open workspace
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};
