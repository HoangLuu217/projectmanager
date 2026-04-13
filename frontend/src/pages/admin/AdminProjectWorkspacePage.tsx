import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { projectService, type Project, type ProjectMember } from '../../services/project.service';
import { AdminBreadcrumb } from '../../components/admin/AdminBreadcrumb';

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
  const location = useLocation();
  const navigate = useNavigate();
  const { projectId } = useParams();
  const parsedProjectId = Number(projectId);

  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<'repository' | 'delete' | null>(null);
  const [settingsMessage, setSettingsMessage] = useState<string | null>(null);

  const [linkedRepository, setLinkedRepository] = useState<any | null>(null);
  const [linkedRepoLoading, setLinkedRepoLoading] = useState(false);
  const [repoMessage, setRepoMessage] = useState<string | null>(null);

  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<string | null>(null);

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
  const statusLabel = String(project?.status || 'planning')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
  const isGitlabLinked = Boolean(project?.gitlabProjectId || project?.gitlabProjectUrl);
  const memberPreview = useMemo(() => members.slice(0, 4), [members]);
  const membersRoute = `/admin/projects/${parsedProjectId}/members`;

  useEffect(() => {
    if (loading) {
      return;
    }

    if (location.hash !== '#settings') {
      return;
    }

    const settingsSection = document.getElementById('settings');
    if (!settingsSection) {
      return;
    }

    window.requestAnimationFrame(() => {
      settingsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }, [location.hash, loading]);

  useEffect(() => {
    const searchParams = new URLSearchParams(location.search);
    const settingsAction = searchParams.get('settings');

    if (settingsAction === 'repository' || settingsAction === 'delete') {
      setSettingsMessage(null);
      setRepoMessage(null);
      setDeleteMessage(null);
      setDeleteConfirmText('');
      setActiveModal(settingsAction);
    }
  }, [location.search]);

  const closeModal = () => {
    setActiveModal(null);
    setRepoMessage(null);
    setDeleteMessage(null);
    setDeleteConfirmText('');

    const searchParams = new URLSearchParams(location.search);
    if (searchParams.has('settings')) {
      searchParams.delete('settings');
      const nextSearch = searchParams.toString();
      navigate(
        {
          pathname: location.pathname,
          search: nextSearch ? `?${nextSearch}` : '',
          hash: location.hash,
        },
        { replace: true },
      );
    }
  };

  const openRepositoryModal = () => {
    setSettingsMessage(null);
    setRepoMessage(null);
    setActiveModal('repository');
  };

  const openDeleteModal = () => {
    setSettingsMessage(null);
    setDeleteMessage(null);
    setDeleteConfirmText('');
    setActiveModal('delete');
  };

  useEffect(() => {
    if (activeModal !== 'repository' || !project || !Number.isFinite(parsedProjectId)) {
      return;
    }

    void (async () => {
      try {
        setLinkedRepoLoading(true);
        const repository = await projectService.getLinkedGitlabRepository(parsedProjectId);
        setLinkedRepository(repository);
      } catch {
        setLinkedRepository(null);
      } finally {
        setLinkedRepoLoading(false);
      }
    })();
  }, [activeModal, parsedProjectId, project]);

  const handleDeleteProject = async () => {
    if (!project) {
      return;
    }

    if (deleteConfirmText.trim() !== project.name.trim()) {
      setDeleteMessage('Please type the exact project name to confirm deletion.');
      return;
    }

    try {
      setDeleteLoading(true);
      setDeleteMessage(null);
      await projectService.deleteProject(parsedProjectId);
      closeModal();
      navigate('/admin/projects');
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Failed to delete project.';
      setDeleteMessage(message);
    } finally {
      setDeleteLoading(false);
    }
  };

  if (loading) {
    return (
      <>
      <AdminBreadcrumb />
      <section className="admin-section-page admin-project-workspace">
        <article className="admin-project-workspace__board admin-project-workspace__hero--glass">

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
      </>
    );
  }

  if (error || !project) {
    return (
      <>
      <AdminBreadcrumb />
      <section className="admin-section-page admin-project-workspace">
        <div className="admin-project-workspace__empty admin-project-workspace__empty--error">
          <p>{error || 'Project not found.'}</p>
          <Link className="btn btn-secondary btn-sm" to="/admin/projects">
            Back to admin projects
          </Link>
        </div>
      </section>
      </>
    );
  }

  return (
    <>
    <AdminBreadcrumb />
    <section className="admin-section-page admin-project-workspace">
      <article className="admin-project-workspace__board admin-project-workspace__hero--glass">
        <header className="admin-project-workspace__hero">
          <div className="admin-project-workspace__hero-main">
            <div className="admin-project-workspace__hero-copy">
              <p className="admin-project-workspace__eyebrow">Admin Project Workspace</p>

              <div className="admin-project-workspace__hero-title-row">
                <h2>{project.name}</h2>
              </div>

              <p className="admin-project-workspace__hero-description">{project.description || 'No description available for this project.'}</p>

              <div className="admin-project-workspace__hero-chips">
                <span className="admin-project-workspace__chip is-status">{statusLabel}</span>
                <span className={`admin-project-workspace__chip ${isGitlabLinked ? 'is-linked' : 'is-unlinked'}`}>
                  {isGitlabLinked ? 'GitLab linked' : 'GitLab unlinked'}
                </span>
                <span className="admin-project-workspace__chip is-neutral">{members.length} members</span>
                <span className="admin-project-workspace__chip is-neutral">{ownerCount} owners</span>
              </div>
            </div>

            <div className="admin-project-workspace__hero-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={openRepositoryModal}
              >
                View repository
              </button>
              <Link className="btn btn-primary btn-sm" to={membersRoute}>
                Manage members
              </Link>
            </div>
          </div>
        </header>

        <div className="admin-project-workspace__board-stats">
          <div className="admin-project-workspace__stats-card">
            <span>Total members</span>
            <strong>{members.length}</strong>
          </div>
          <div className="admin-project-workspace__stats-card">
            <span>Owners</span>
            <strong>{ownerCount}</strong>
          </div>
          <div className="admin-project-workspace__stats-card">
            <span>Contributors</span>
            <strong>{contributorCount}</strong>
          </div>
          <div className="admin-project-workspace__stats-card">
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

          <article id="settings" className="admin-project-workspace__board-card admin-project-workspace__settings">
            <div className="admin-project-workspace__panel-head">
              <h3>Project settings</h3>
            </div>
            {settingsMessage ? <div className="project-detail-inline-message">{settingsMessage}</div> : null}
            <div className="admin-project-workspace__setting-list">
              <div className="admin-project-workspace__setting-row">
                <div>
                  <strong>Repository actions</strong>
                  <p>
                    {isGitlabLinked
                      ? 'Project is linked to GitLab. You can open and review current repository settings.'
                      : 'Project is not linked to GitLab yet.'}
                  </p>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={openRepositoryModal}>
                  View repository
                </button>
              </div>

              <div className="admin-project-workspace__setting-row">
                <div>
                  <strong>Member actions</strong>
                  <p>Review current members and manage project roles.</p>
                </div>
                <Link className="btn btn-secondary btn-sm" to={membersRoute}>
                  Manage members
                </Link>
              </div>

              <div className="admin-project-workspace__setting-row admin-project-workspace__setting-row--danger">
                <div>
                  <strong>Delete project</strong>
                  <p>This action is permanent. All related records will be removed.</p>
                </div>
                <button type="button" className="btn btn-danger btn-sm" onClick={openDeleteModal}>
                  Delete project
                </button>
              </div>
            </div>
          </article>
        </div>
      </article>

      {activeModal ? (
        <div className="modal-overlay" onClick={closeModal}>
          <div className="project-setting-modal" onClick={(event) => event.stopPropagation()}>
            <div className="project-setting-modal__header">
              <h2>{activeModal === 'repository' ? 'Repository Settings' : 'Delete Project'}</h2>
              <button type="button" className="icon-button project-setting-modal__close" onClick={closeModal}>
                <i className="bi bi-x" aria-hidden="true" />
              </button>
            </div>

            {activeModal === 'repository' ? (
              <div className="project-setting-modal__content project-repository-modal">
                <p className="muted">Review linked GitLab repository for this workspace.</p>
                {repoMessage ? <div className="project-detail-inline-message project-detail-inline-message--danger">{repoMessage}</div> : null}

                <div className="project-repository-preview project-repository-preview--summary">
                  {linkedRepoLoading ? (
                    <div className="project-repository-preview__loading">Loading linked repository...</div>
                  ) : linkedRepository ? (
                    <>
                      <div>
                        <span>Name</span>
                        <strong>{linkedRepository.name}</strong>
                      </div>
                      <div>
                        <span>Path</span>
                        <strong>{linkedRepository.path_with_namespace}</strong>
                      </div>
                      <div>
                        <span>Visibility</span>
                        <strong>{linkedRepository.visibility ?? 'private'}</strong>
                      </div>
                    </>
                  ) : (
                    <div className="project-repository-preview__loading">No linked repository found.</div>
                  )}
                </div>

                <div className="project-detail-token-actions">
                  <button type="button" className="btn btn-secondary" onClick={closeModal}>
                    Cancel
                  </button>
                  {project.gitlabProjectUrl ? (
                    <a className="btn btn-primary" href={project.gitlabProjectUrl} target="_blank" rel="noreferrer">
                      Open repository
                    </a>
                  ) : (
                    <button type="button" className="btn btn-primary" disabled>
                      Open repository
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="project-setting-modal__content">
                <p className="muted">This action cannot be undone. Type project name to confirm.</p>
                {deleteMessage ? <div className="project-detail-inline-message project-detail-inline-message--danger">{deleteMessage}</div> : null}
                <label className="form-field">
                  <span>Type: {project.name}</span>
                  <input
                    type="text"
                    value={deleteConfirmText}
                    onChange={(event) => setDeleteConfirmText(event.target.value)}
                    placeholder="Enter project name"
                  />
                </label>
                <div className="project-detail-token-actions">
                  <button type="button" className="btn btn-secondary" onClick={closeModal} disabled={deleteLoading}>
                    Cancel
                  </button>
                  <button type="button" className="btn btn-danger" onClick={() => void handleDeleteProject()} disabled={deleteLoading}>
                    {deleteLoading ? 'Deleting...' : 'Delete project'}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </section>
    </>
  );
};
