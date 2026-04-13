import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { projectService } from '../services/project.service';
import { userService } from '../services/user.service';
import { gitlabService, type GitlabProjectWebhook, type ProjectWebhookInfo } from '../services/gitlab.service';

const TRIGGER_OPTIONS: Array<{ key: string; label: string; description: string }> = [
  { key: 'push_events', label: 'Push events', description: "A push is made to the repository." },
  { key: 'tag_push_events', label: 'Tag push events', description: 'A new tag is pushed to the repository.' },
  { key: 'note_events', label: 'Comments', description: 'A comment is made or edited on a work item or merge request.' },
  { key: 'confidential_note_events', label: 'Confidential comments', description: 'A comment is made or edited on a confidential work item.' },
  { key: 'issues_events', label: 'Work item events', description: 'A work item is created, updated, closed, or reopened.' },
  { key: 'confidential_issues_events', label: 'Confidential work item events', description: 'A confidential work item is created, updated, closed, or reopened.' },
  { key: 'work_item_events', label: 'Work item events (new)', description: 'Event stream for modern work item updates.' },
  { key: 'confidential_work_item_events', label: 'Confidential work item events (new)', description: 'Event stream for confidential work item updates.' },
  { key: 'merge_requests_events', label: 'Merge request events', description: 'A merge request is created, updated, or merged.' },
  { key: 'job_events', label: 'Job events', description: "A job's status changes." },
  { key: 'pipeline_events', label: 'Pipeline events', description: "A pipeline's status changes." },
  { key: 'wiki_page_events', label: 'Wiki page events', description: 'A wiki page is created or updated.' },
  { key: 'deployment_events', label: 'Deployment events', description: 'A deployment starts, finishes, fails, or is canceled.' },
  { key: 'feature_flag_events', label: 'Feature flag events', description: 'A feature flag is turned on or off.' },
  { key: 'releases_events', label: 'Releases events', description: 'A release is created, updated, or deleted.' },
  { key: 'milestone_events', label: 'Milestone events', description: 'A milestone is created, closed, reopened, or deleted.' },
  { key: 'emoji_events', label: 'Emoji events', description: 'A reaction is added or removed.' },
  { key: 'resource_access_token_events', label: 'Project access token events', description: 'A project access token is created, updated, or revoked.' },
];

const DEFAULT_TRIGGER_STATE = TRIGGER_OPTIONS.reduce<Record<string, boolean>>((acc, item) => {
  acc[item.key] = true;
  return acc;
}, {});

const WEBHOOK_BADGE_OPTIONS: Array<{ key: keyof GitlabProjectWebhook; label: string }> = [
  { key: 'push_events', label: 'Push events' },
  { key: 'merge_requests_events', label: 'Merge request events' },
  { key: 'pipeline_events', label: 'Pipeline events' },
];

const formatDate = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString();
};

export const ProjectWebhookPage = () => {
  const { id, projectId: projectIdParam } = useParams<{ id?: string; projectId?: string }>();
  const projectIdRaw = projectIdParam ?? id;
  const projectId = Number(projectIdRaw);
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const isAdminView = pathname.startsWith('/admin/');

  const [webhookInfo, setWebhookInfo] = useState<ProjectWebhookInfo | null>(null);
  const [projectName, setProjectName] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [testingHookId, setTestingHookId] = useState<number | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingHookId, setEditingHookId] = useState<number | null>(null);
  const [webhookName, setWebhookName] = useState('');
  const [webhookDescription, setWebhookDescription] = useState('');
  const [triggers, setTriggers] = useState<Record<string, boolean>>({ ...DEFAULT_TRIGGER_STATE });
  const [canManageWebhooks, setCanManageWebhooks] = useState(false);

  useEffect(() => {
    void loadWebhookData();
  }, [projectId]);

  useEffect(() => {
    if (isAdminView || loading || !Number.isFinite(projectId)) {
      return;
    }

    if (!canManageWebhooks) {
      navigate(`/projects/${projectId}`, { replace: true });
    }
  }, [canManageWebhooks, isAdminView, loading, navigate, projectId]);

  const loadWebhookData = async () => {
    if (!Number.isFinite(projectId)) {
      setError('Invalid project id.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const [projectData, webhookData, memberData, currentUser] = await Promise.all([
        projectService.getProjectById(projectId),
        gitlabService.getProjectWebhooks(projectId),
        isAdminView ? Promise.resolve([]) : projectService.getProjectMembers(projectId).catch(() => []),
        isAdminView ? Promise.resolve(null) : userService.getCurrentUser().catch(() => null),
      ]);

      if (isAdminView) {
        setCanManageWebhooks(false);
      } else {
        const ownerByRole = String(projectData.memberRole || '').toLowerCase() === 'owner';
        const ownerByCreator = Number.isFinite(currentUser?.id ?? NaN) && projectData.created_by === currentUser?.id;
        const ownerByMembership = (memberData || []).some(
          (member) => member.userId === currentUser?.id && String(member.role || '').toLowerCase() === 'owner',
        );
        setCanManageWebhooks(ownerByRole || ownerByCreator || ownerByMembership);
      }

      setProjectName(projectData.name);
      setWebhookInfo(webhookData);
      if (!webhookName) setWebhookName(`${projectData.name}-webhook`);
      if (!webhookDescription) setWebhookDescription(`Webhook for ${projectData.name}`);
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.response?.data?.error || 'Unable to load webhooks.';
      setError(message);
      setWebhookInfo(null);
      setCanManageWebhooks(false);
    } finally {
      setLoading(false);
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3000);
  };

  const openCreateWebhookForm = () => {
    setEditingHookId(null);
    setTriggers({ ...DEFAULT_TRIGGER_STATE });
    setShowCreateForm(true);
  };

  const openEditWebhookForm = (hook: GitlabProjectWebhook) => {
    setEditingHookId(hook.id);
    setWebhookName(typeof hook.name === 'string' ? hook.name : webhookName);
    setTriggers(
      TRIGGER_OPTIONS.reduce<Record<string, boolean>>((acc, item) => {
        acc[item.key] = Boolean(hook[item.key]);
        return acc;
      }, {}),
    );
    setShowCreateForm(true);
  };

  const handleSaveWebhook = async () => {
    if (!Number.isFinite(projectId) || !canManageWebhooks) return;
    try {
      setCreating(true);
      setError(null);
      if (!Object.values(triggers).some(Boolean)) {
        setError('Please select at least one trigger.');
        return;
      }

      if (editingHookId) {
        await gitlabService.updateProjectWebhook(projectId, editingHookId, {
          name: webhookName.trim() || undefined,
          triggers,
        });
        showToast('Webhook updated successfully.');
      } else {
        const result = await gitlabService.createProjectWebhook(projectId, {
          name: webhookName.trim() || undefined,
          triggers,
        });
        showToast(result.created ? 'Webhook created successfully.' : 'Webhook already existed and has been updated.');
      }
      setShowCreateForm(false);
      setEditingHookId(null);
      const refreshed = await gitlabService.getProjectWebhooks(projectId);
      setWebhookInfo(refreshed);
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.response?.data?.error || 'Failed to create webhook.';
      showToast(message, 'error');
    } finally {
      setCreating(false);
    }
  };

  const handleDeleteWebhook = async (hookId: number) => {
    if (!Number.isFinite(projectId) || !canManageWebhooks) return;
    if (!window.confirm('Delete this webhook?')) return;
    try {
      await gitlabService.deleteProjectWebhook(projectId, hookId);
      const refreshed = await gitlabService.getProjectWebhooks(projectId);
      setWebhookInfo(refreshed);
      showToast('Webhook deleted successfully.');
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.response?.data?.error || 'Failed to delete webhook.';
      showToast(message, 'error');
    }
  };

  const handleTestWebhook = async (hookId: number) => {
    if (!Number.isFinite(projectId) || !canManageWebhooks) return;
    try {
      setTestingHookId(hookId);
      const result = await gitlabService.testProjectWebhook(projectId, hookId, 'push_events');
      const details = typeof result.result === 'object' && result.result !== null ? ' Response received from GitLab.' : '';
      showToast(`Webhook test sent successfully.${details}`);
    } catch (err: any) {
      const message = err?.response?.data?.message || err?.response?.data?.error || 'Failed to test webhook.';
      showToast(message, 'error');
    } finally {
      setTestingHookId(null);
    }
  };

  const toggleTrigger = (key: string) => {
    setTriggers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const hooks: GitlabProjectWebhook[] = webhookInfo?.webhooks ?? [];

  return (
    <section className="project-webhook-shell">
      <p className="small text-muted mb-2 project-webhook-breadcrumb">
        {isAdminView ? (
          <>
            <Link to="/admin" className="text-muted text-decoration-none">Admin</Link>
            {' / '}
            <Link to="/admin/projects" className="text-muted text-decoration-none">Projects</Link>
            {' / '}
            <Link to={`/admin/projects/${projectId}`} className="text-muted text-decoration-none">
              {projectName?.trim() ? projectName : `Project #${projectId}`}
            </Link>
            {' / '}
            <strong className="text-body">Webhooks</strong>
          </>
        ) : (
          <>
            Project Hub / Projects / <strong className="text-body">Webhooks</strong>
          </>
        )}
      </p>
      <header className="project-webhook-head">
        <h1>Webhooks</h1>
        <p>
          {isAdminView
            ? 'Read-only webhook overview for this project.'
            : 'Use webhooks to send notifications to external applications in response to events in a GitLab project or group. Consider using an integration instead.'}
        </p>
      </header>
      {toast ? <div className={`app-toast ${toast.type === 'error' ? 'toast-error' : 'toast-success'}`}>{toast.message}</div> : null}

      {loading ? (
        <div className="empty-card">
          <p>Loading webhook data…</p>
        </div>
      ) : !webhookInfo ? (
        <div className="empty-card">
          <p className="error-text">{error ?? 'Unable to load webhooks.'}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void loadWebhookData()}>
            Try again
          </button>
        </div>
      ) : (
        <>
      {error ? <div className="error-banner">{error}</div> : null}

      <section className="project-webhook-card">
        <div className="project-webhook-card__header">
          <div className="project-webhook-card__title">
            <span>Webhooks</span>
            <small>{hooks.length}</small>
          </div>
          <div className="project-webhook-header-actions">
            <button type="button" className="btn btn-secondary" onClick={() => void loadWebhookData()}>
              Refresh
            </button>
            {canManageWebhooks && !showCreateForm ? (
              <button type="button" className="btn btn-secondary" onClick={openCreateWebhookForm}>
                Add new webhook
              </button>
            ) : null}
          </div>
        </div>

        {canManageWebhooks && showCreateForm ? (
          <div className="token-options-form project-webhook-form">
            <label className="form-field">
              <span>Name (optional)</span>
              <input className="input-field" type="text" value={webhookName} onChange={(event) => setWebhookName(event.target.value)} placeholder="webhook name" />
            </label>
            <label className="form-field">
              <span>Description (optional)</span>
              <input className="input-field" type="text" value={webhookDescription} onChange={(event) => setWebhookDescription(event.target.value)} placeholder="description" />
            </label>
            <label className="form-field">
              <span>URL</span>
              <input className="input-field" type="text" value={webhookInfo?.expected_webhook_url ?? ''} readOnly />
            </label>
            <label className="form-field">
              <span>Secret token</span>
              <input className="input-field" type="password" value="Auto-managed by GITLAB_WEBHOOK_SECRET" readOnly />
            </label>
            <div className="form-field">
              <span>Trigger</span>
              <div className="project-webhook-trigger-grid">
                {TRIGGER_OPTIONS.map((trigger) => (
                  <label key={trigger.key} className="project-webhook-trigger-item">
                    <input type="checkbox" checked={Boolean(triggers[trigger.key])} onChange={() => toggleTrigger(trigger.key)} />
                    <span>
                      <strong>{trigger.label}</strong>
                      <small>{trigger.description}</small>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="project-detail-token-actions">
              <button type="button" className="btn btn-secondary" onClick={() => setShowCreateForm(false)} disabled={creating}>
                Cancel
              </button>
              <button type="button" className="btn btn-primary" onClick={() => void handleSaveWebhook()} disabled={creating}>
                {creating ? 'Saving...' : editingHookId ? 'Save changes' : 'Create webhook'}
              </button>
            </div>
          </div>
        ) : null}

        {hooks.length === 0 ? (
          <div className="empty-card">
            <p>No webhook found. Click "Add new webhook" to create one.</p>
          </div>
        ) : (
          <div className="project-webhook-list">
            {hooks.map((hook) => (
              <article className="project-webhook-row" key={hook.id}>
                <div className="project-webhook-row__top">
                  <strong>{hook.url}</strong>
                  {canManageWebhooks ? (
                    <div className="project-webhook-row__actions">
                      <button type="button" className="btn btn-secondary" onClick={() => void handleTestWebhook(hook.id)} disabled={testingHookId === hook.id}>
                        {testingHookId === hook.id ? 'Testing...' : 'Test'}
                      </button>
                      <button type="button" className="btn btn-secondary" onClick={() => openEditWebhookForm(hook)}>Edit</button>
                      <button type="button" className="btn btn-danger" onClick={() => void handleDeleteWebhook(hook.id)}>Delete</button>
                    </div>
                  ) : null}
                </div>
                <div className="project-webhook-row__badges">
                  {WEBHOOK_BADGE_OPTIONS.filter((item) => Boolean(hook[item.key])).map((item) => (
                    <span key={`${hook.id}-${item.key}`} className="project-webhook-badge">{item.label}</span>
                  ))}
                  <span className="project-webhook-badge">SSL Verification: {hook.enable_ssl_verification ? 'enabled' : 'disabled'}</span>
                  <span className="project-webhook-badge">Created: {formatDate(hook.created_at)}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
        </>
      )}
    </section>
  );
};
