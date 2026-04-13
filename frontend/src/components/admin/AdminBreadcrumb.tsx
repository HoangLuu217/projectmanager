import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { projectService } from '../../services/project.service';

export const AdminBreadcrumb = () => {
  const location = useLocation();
  const { projectId, sprintId } = useParams();
  const [projectName, setProjectName] = useState<string>('');

  useEffect(() => {
    if (projectId) {
      projectService
        .getProjectById(Number(projectId))
        .then((project) => setProjectName(project.name))
        .catch(() => setProjectName(''));
    }
  }, [projectId]);

  return (
    <nav className="admin-detail-breadcrumb" aria-label="Breadcrumb">
      <Link to="/admin">Admin</Link>
      <span>/</span>
      <Link to="/admin/projects">Projects</Link>
      {sprintId && (
        <>
          <span>/</span>
          <Link to={`/admin/projects/${projectId}/sprints`}>Sprint {sprintId}</Link>
        </>
      )}
      {location.pathname.includes('/sprints') && !location.pathname.includes('/tasks') && (
        <>
          <span>/</span>
          <strong>Sprints</strong>
        </>
      )}
      {location.pathname.includes('/tasks') && (
        <>
          <span>/</span>
          <strong>Tasks</strong>
        </>
      )}
      {location.pathname.includes('/members') && (
        <>
          <span>/</span>
          <strong>Members</strong>
        </>
      )}
      {location.pathname.includes('/comments') && (
        <>
          <span>/</span>
          <strong>Comments</strong>
        </>
      )}
      {location.pathname.includes('/meetings') && (
        <>
          <span>/</span>
          <strong>Meetings</strong>
        </>
      )}
      {location.pathname.includes('/gitlab-issues') && (
        <>
          <span>/</span>
          <strong>GitLab Issues</strong>
        </>
      )}
    </nav>
  );
};
