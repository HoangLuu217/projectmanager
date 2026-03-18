import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { userService, type UserInfo } from '../services/user.service';
import { projectService, type Project, ProjectVisibility } from '../services/project.service';

export const ProjectsPage = () => {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadProjects();
  }, []);

  const loadProjects = async () => {
    try {
      setLoading(true);
      setError(null);
      const currentUser = await userService.getCurrentUser();
      setUser(currentUser);

      const allProjects = await projectService.getProjects();
      setProjects(allProjects);
    } catch (err) {
      console.error('Failed to load projects:', err);
      setError('Unable to load projects.');
    } finally {
      setLoading(false);
    }
  };

  const getVisibilityBadge = (visibility: ProjectVisibility) => {
    const colors = {
      PUBLIC: 'green',
      INTERNAL: 'blue',
      PRIVATE: 'gray'
    };
    return (
      <span style={{ 
        padding: '2px 8px', 
        borderRadius: '4px', 
        fontSize: '12px',
        backgroundColor: colors[visibility] === 'green' ? '#d4edda' : colors[visibility] === 'blue' ? '#cce5ff' : '#e2e3e5',
        color: colors[visibility] === 'green' ? '#155724' : colors[visibility] === 'blue' ? '#004085' : '#383d41'
      }}>
        {visibility}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading projects...</p>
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
    <AppLayout user={user} notifications={0}>
      <section className="dashboard-section">
        <div className="section-header">
          <h2>All Projects</h2>
          <p>Browse all available projects (PUBLIC and INTERNAL)</p>
        </div>

        {projects.length === 0 ? (
          <div className="empty-card">
            <p>No projects available.</p>
          </div>
        ) : (
          <div className="project-grid">
            {projects.map((project) => (
              <div key={project.id} className="project-card">
                <div>
                  <h3>
                    <Link to={`/projects/${project.id}`}>{project.name}</Link>
                  </h3>
                  <p>{project.description || 'No description'}</p>
                  <div style={{ marginTop: '8px' }}>
                    {getVisibilityBadge(project.visibility)}
                  </div>
                </div>
                <div className="project-actions">
                  <Link className="btn btn-secondary" to={`/projects/${project.id}/teams`}>
                    Teams
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </AppLayout>
  );
};
