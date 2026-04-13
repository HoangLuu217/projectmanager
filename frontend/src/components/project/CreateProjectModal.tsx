import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  projectService,
  type GitlabVisibility,
  type Project,
  type ProjectStatus,
} from '../../services/project.service';

type CreateProjectModalProps = {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (project: Project, mode: 'local' | 'gitlab') => void;
  isGitlabConnected: boolean;
  gitlabConnectionLabel: string | null;
  onRequestConnectGitlab: () => void;
};

type CreateProjectFormState = {
  name: string;
  description: string;
  status: ProjectStatus;
  visibility: GitlabVisibility;
  initialize_with_readme: boolean;
};

const DEFAULT_FORM_STATE: CreateProjectFormState = {
  name: '',
  description: '',
  status: 'planning' as ProjectStatus,
  visibility: 'private' as GitlabVisibility,
  initialize_with_readme: true,
};

const createInitialFormState = (): CreateProjectFormState => ({
  ...DEFAULT_FORM_STATE,
});

export const CreateProjectModal = ({
  isOpen,
  onClose,
  onCreated,
  isGitlabConnected,
  gitlabConnectionLabel,
  onRequestConnectGitlab,
}: CreateProjectModalProps) => {
  const [createMode, setCreateMode] = useState<'local' | 'gitlab'>('local');
  const [submittingCreate, setSubmittingCreate] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [createForm, setCreateForm] = useState<CreateProjectFormState>(createInitialFormState);

  useEffect(() => {
    if (!isGitlabConnected && createMode === 'gitlab') {
      setCreateMode('local');
    }
  }, [isGitlabConnected, createMode]);

  const resetModalState = useCallback(() => {
    setCreateForm(createInitialFormState());
    setCreateMode('local');
    setCreateError(null);
    setSubmittingCreate(false);
  }, []);

  const handleClose = () => {
    resetModalState();
    onClose();
  };

  const handleSubmitCreate = async (event: React.FormEvent) => {
    event.preventDefault();

    if (submittingCreate) {
      return;
    }

    const projectName = createForm.name.trim();
    if (!projectName) {
      setCreateError('Project name is required.');
      return;
    }

    if (createMode === 'gitlab' && !isGitlabConnected) {
      setCreateError('Your account is not connected to GitLab. Please connect GitLab in Profile first.');
      return;
    }

    const modeAtSubmit = createMode;

    setSubmittingCreate(true);
    setCreateError(null);

    try {
      const basePayload = {
        name: projectName,
        description: createForm.description.trim() || undefined,
        status: createForm.status,
      };

      const createdProject = modeAtSubmit === 'gitlab'
        ? await projectService.createGitlabProject({
            ...basePayload,
            visibility: createForm.visibility,
            initialize_with_readme: createForm.initialize_with_readme,
          })
        : await projectService.createProject(basePayload);

      resetModalState();
      onCreated(createdProject, modeAtSubmit);
    } catch (error: any) {
      const apiMessage = error?.response?.data?.error;
      setCreateError(typeof apiMessage === 'string' ? apiMessage : 'Unable to create project.');
    } finally {
      setSubmittingCreate(false);
    }
  };

  if (!isOpen) {
    return null;
  }

  return createPortal(
    <div className="modal-overlay" onClick={handleClose}>
      <div className="notification-modal create-project-modal" onClick={(event) => event.stopPropagation()}>
        <div className="notification-modal__header">
          <h3>Create Project</h3>
          <button type="button" className="icon-button" onClick={handleClose} aria-label="Close modal">
            <i className="bi bi-x-lg" aria-hidden="true" />
          </button>
        </div>

        <div className="create-project-mode">
          <button
            type="button"
            className={`btn btn-secondary${createMode === 'local' ? ' is-active' : ''}`}
            onClick={() => {
              setCreateMode('local');
              setCreateError(null);
            }}
          >
            Create local project
          </button>
          <button
            type="button"
            className={`btn btn-secondary${createMode === 'gitlab' ? ' is-active' : ''}`}
            onClick={() => {
              if (isGitlabConnected) {
                setCreateMode('gitlab');
                setCreateError(null);
              }
            }}
            disabled={!isGitlabConnected}
          >
            Create from GitLab
          </button>
        </div>

        {!isGitlabConnected && (
          <div className="create-project-alert">
            <p>GitLab project creation is unavailable for this account.</p>
            <button type="button" className="btn btn-secondary" onClick={onRequestConnectGitlab}>
              Connect GitLab in Profile
            </button>
          </div>
        )}

        {createMode === 'gitlab' && isGitlabConnected && gitlabConnectionLabel && (
          <div className="create-project-link-card">
            <div>
              <p className="create-project-link-card__eyebrow">Connected GitLab account</p>
              <strong>{gitlabConnectionLabel}</strong>
            </div>
            <span className="create-project-link-card__hint">The new project will be created under this connection.</span>
          </div>
        )}

        <form className="create-project-form" onSubmit={handleSubmitCreate}>
          <label>
            Project name
            <input
              type="text"
              value={createForm.name}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="e.g. Product roadmap Q3"
              required
            />
          </label>

          <label>
            Description
            <textarea
              value={createForm.description}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, description: event.target.value }))}
              rows={3}
              placeholder="Optional context for your team"
            />
          </label>

          <label>
            Status
            <select
              value={createForm.status}
              onChange={(event) => setCreateForm((prev) => ({ ...prev, status: event.target.value as ProjectStatus }))}
            >
              <option value="planning">Planning</option>
              <option value="active">Active</option>
              <option value="on_hold">On hold</option>
              <option value="completed">Completed</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>

          {createMode === 'gitlab' && (
            <>
              <label>
                GitLab visibility
                <select
                  value={createForm.visibility}
                  onChange={(event) => setCreateForm((prev) => ({ ...prev, visibility: event.target.value as GitlabVisibility }))}
                >
                  <option value="private">Private</option>
                  <option value="public">Public</option>
                </select>
              </label>

              <label className="create-project-checkbox">
                <input
                  type="checkbox"
                  checked={createForm.initialize_with_readme}
                  onChange={(event) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      initialize_with_readme: event.target.checked,
                    }))
                  }
                />
                <span>Initialize repository with README</span>
              </label>
            </>
          )}

          {createError && <p className="error-text">{createError}</p>}

          <div className="create-project-actions">
            <button type="button" className="btn btn-secondary" onClick={handleClose} disabled={submittingCreate}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submittingCreate}>
              {submittingCreate ? 'Creating...' : createMode === 'gitlab' ? 'Create with GitLab' : 'Create project'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
