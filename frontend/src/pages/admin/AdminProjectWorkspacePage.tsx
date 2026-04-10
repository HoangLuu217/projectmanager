import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { projectService, type Project, type ProjectMember } from '../../services/project.service';

type ApiErrorResponse = {
  response?: {
    data?: {
      error?: string;
      message?: string;
    };
  };
};

const getWorkspaceError = (error: unknown): string => {
  const apiError = error as ApiErrorResponse;
  return apiError?.response?.data?.error || apiError?.response?.data?.message || 'Unable to load admin project workspace.';
};

export const AdminProjectWorkspacePage = () => {
  const { projectId } = useParams();
  const parsedProjectId = Number(projectId);

  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      if (!Number.isFinite(parsedProjectId)) {
        setError('Invalid project id.');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setError(null);

        const [projectData, memberData] = await Promise.all([
          projectService.getProjectById(parsedProjectId),
          projectService.getProjectMembers(parsedProjectId),
        ]);

        setProject(projectData);
        setMembers(memberData);
      } catch (err: unknown) {
        setError(getWorkspaceError(err));
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [parsedProjectId]);

  const ownerCount = useMemo(
    () => members.filter((member) => String(member.role || '').toLowerCase() === 'owner').length,
    [members],
  );
  const contributorCount = Math.max(members.length - ownerCount, 0);
  const statusLabel = String(project?.status || 'planning').replace(/_/g, ' ');
  const isGitlabLinked = Boolean(project?.gitlabProjectId || project?.gitlabProjectUrl);
  const memberPreview = useMemo(() => members.slice(0, 6), [members]);
  const membersRoute = `/admin/projects/${parsedProjectId}/members`;
  const teamsRoute = `/admin/projects/${parsedProjectId}/teams`;

  const renderBreadcrumb = (currentLabel: string) => (
    <nav className="admin-breadcrumb admin-breadcrumb--shell" aria-label="Breadcrumb">
      <Link to="/admin">Admin</Link>
      <span className="admin-breadcrumb__sep">/</span>
      <Link to="/admin/projects">Projects</Link>
      <span className="admin-breadcrumb__sep">/</span>
      <strong>{currentLabel}</strong>
    </nav>
  );

  if (loading) {
    return (
      <section className="admin-section-page admin-project-workspace">
        <article className="admin-project-workspace__board admin-project-workspace__hero--glass">
          <div className="admin-project-workspace__hero-breadcrumb">{renderBreadcrumb('Workspace')}</div>

          <header className="admin-project-workspace__hero">
            <span className="admin-project-workspace__skeleton-line admin-project-workspace__skeleton-line--sm" />
            <span className="admin-project-workspace__skeleton-line admin-project-workspace__skeleton-line--title" />
            <span className="admin-project-workspace__skeleton-line admin-project-workspace__skeleton-line--md" />
            <div className="admin-project-workspace__skeleton-chip-row">
              <span className="admin-project-workspace__skeleton-chip" />
              <span className="admin-project-workspace__skeleton-chip" />
              <span className="admin-project-workspace__skeleton-chip" />
            </div>
          </header>

          <div className="admin-project-workspace__board-stats">
            {Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="admin-project-workspace__skeleton-stat">
                <span className="admin-project-workspace__skeleton-line admin-project-workspace__skeleton-line--sm" />
                <span className="admin-project-workspace__skeleton-line admin-project-workspace__skeleton-line--value" />
              </div>
            ))}
          </div>

          <div className="admin-project-workspace__board-body">
            <article className="admin-project-workspace__board-card admin-project-workspace__members">
              <span className="admin-project-workspace__skeleton-line admin-project-workspace__skeleton-line--md" />
              {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="admin-project-workspace__skeleton-member" />
              ))}
            </article>
          </div>
        </article>
      </section>
    );
  }

  if (error || !project) {
    return (
      <section className="admin-section-page admin-project-workspace">
        {renderBreadcrumb('Workspace')}
        <div className="admin-project-workspace__empty admin-project-workspace__empty--error">
          <p>{error || 'Project not found.'}</p>
          <Link className="btn btn-secondary btn-sm" to="/admin/projects">
            Back to admin projects
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="admin-section-page admin-project-workspace">
      <article className="admin-project-workspace__board admin-project-workspace__hero--glass">
        <div className="admin-project-workspace__hero-breadcrumb">{renderBreadcrumb(project.name)}</div>

        <header className="admin-project-workspace__hero">
          <p className="admin-project-workspace__eyebrow">Admin Project Workspace</p>

          <div className="d-flex justify-content-end">
            <Link className="btn btn-secondary btn-sm" to={teamsRoute}>
              Manage teams
            </Link>
          </div>

          <div className="admin-project-workspace__hero-title-row">
            <h2>{project.name}</h2>
            <span className="admin-project-workspace__chip is-status">{statusLabel}</span>
          </div>

          <p className="admin-project-workspace__hero-description">{project.description || 'No description available for this project.'}</p>

          <div className="admin-project-workspace__hero-chips">
            <span className={`admin-project-workspace__chip ${isGitlabLinked ? 'is-linked' : 'is-unlinked'}`}>
              {isGitlabLinked ? 'GitLab linked' : 'GitLab unlinked'}
            </span>
            <span className="admin-project-workspace__chip is-neutral">{members.length} members</span>
            <span className="admin-project-workspace__chip is-neutral">{ownerCount} owners</span>
          </div>
        </header>

        <div className="admin-project-workspace__board-stats">
          <div>
            <span>Total members</span>
            <strong>{members.length}</strong>
          </div>
          <div>
            <span>Owners</span>
            <strong>{ownerCount}</strong>
          </div>
          <div>
            <span>Contributors</span>
            <strong>{contributorCount}</strong>
          </div>
          <div>
            <span>Repository</span>
            <strong>{isGitlabLinked ? 'Linked' : 'Unlinked'}</strong>
          </div>
        </div>

        <div className="admin-project-workspace__board-body">
          <article className="admin-project-workspace__board-card admin-project-workspace__members">
            <div className="admin-project-workspace__panel-head">
              <h3>Member snapshot</h3>
              <Link to={membersRoute}>Open full list</Link>
            </div>
            {memberPreview.length === 0 ? (
              <p className="admin-project-workspace__panel-empty">No member data available.</p>
            ) : (
              <div className="admin-project-workspace__member-list">
                {memberPreview.map((member) => {
                  const name = member.user?.full_name || member.user?.email || `User #${member.userId}`;
                  const email = member.user?.email || member.email || 'No email';
                  const avatarText = name.trim().charAt(0).toUpperCase() || '?';
                  return (
                    <div key={member.id} className="admin-project-workspace__member-row">
                      <span className="admin-project-workspace__avatar">{avatarText}</span>
                      <div>
                        <strong>{name}</strong>
                        <p>{email}</p>
                      </div>
                      <span className="admin-project-workspace__role">{member.role}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </article>
        </div>
      </article>
    </section>
  );
};
