import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../../auth/AuthContext';
import { projectService, type Project, type ProjectActivity, type ProjectMember } from '../../services/project.service';
import { gitlabService } from '../../services/gitlab.service';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeProjectRealtime,
} from '../../services/team-realtime-socket.service';

export const AdminProjectActivityPage = () => {
  const { projectId: projectIdParam } = useParams();
  const { accessToken } = useAuth();
  const projectId = Number(projectIdParam);

  const [project, setProject] = useState<Project | null>(null);
  const [activities, setActivities] = useState<ProjectActivity[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'GITLAB' | 'INTERNAL'>('GITLAB');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const [syncing, setSyncing] = useState(false);
  const [nowTick, setNowTick] = useState(() => Date.now());

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId]);

  useEffect(() => {
    if (!Number.isFinite(projectId) || !accessToken) {
      return;
    }

    const refreshActivities = async () => {
      try {
        const activityData = await projectService.getProjectActivities(projectId);
        setActivities(activityData);
      } catch {
        // Keep existing activity list on transient polling errors.
      }
    };

    connectTeamRealtimeSocket(accessToken);
    const off = subscribeProjectRealtime(projectId, (event) => {
      if (event.project_id !== projectId) {
        return;
      }

      if (
        event.source === 'team' ||
        event.source === 'gitlab-activity' ||
        event.source === 'internal-project'
      ) {
        void refreshActivities();
      }
    });

    return () => {
      off();
      disconnectTeamRealtimeSocket();
    };
  }, [accessToken, projectId]);

  useEffect(() => {
    const timerId = window.setInterval(() => {
      setNowTick(Date.now());
    }, 60000);
    return () => {
      window.clearInterval(timerId);
    };
  }, []);

  const loadData = async () => {
    if (!Number.isFinite(projectId)) {
      setError('Invalid project id.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const [projectData, activityData, memberData] = await Promise.all([
        projectService.getProjectById(projectId),
        projectService.getProjectActivities(projectId),
        projectService.getProjectMembers(projectId),
      ]);
      setProject(projectData);
      setActivities(activityData);
      setProjectMembers(memberData);
    } catch (err: any) {
      const message = err?.response?.data?.error || 'Unable to load project activity.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const formatEventLabel = (value: string) =>
    value
      .replace(/[_-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (char) => char.toUpperCase());

  const formatActionText = (rawAction: string | null | undefined) => {
    const action = String(rawAction ?? '').trim();
    if (!action) {
      return '';
    }

    const maybeJson = action.startsWith('{') || action.startsWith('[');
    if (!maybeJson) {
      return action;
    }

    try {
      const parsed = JSON.parse(action) as unknown;
      if (Array.isArray(parsed)) {
        return `${parsed.length} items updated`;
      }

      if (parsed && typeof parsed === 'object') {
        const entries = Object.entries(parsed as Record<string, unknown>);
        if (entries.length === 0) {
          return 'Updated';
        }

        return entries
          .slice(0, 4)
          .map(([key, value]) => `${formatEventLabel(key)}: ${String(value)}`)
          .join(' - ');
      }
    } catch {
      return action;
    }

    return action;
  };

  const formatActivityLabel = (activity: ProjectActivity) => {
    const actionText = formatActionText(activity.action);
    if (actionText) {
      return actionText;
    }
    return formatEventLabel(activity.type);
  };

  const formatEventTabLabel = (value: string) => {
    const base = formatEventLabel(value);
    return base.replace(/\bEvents?\b/gi, '').replace(/\s+/g, ' ').trim();
  };

  const inferEventKey = (activity: ProjectActivity) => {
    const raw = `${activity.type} ${activity.action} ${activity.entity_type}`.toLowerCase();
    if (raw.includes('push') || raw.includes('commit')) return 'push';
    if (raw.includes('merge')) return 'merge';
    if (raw.includes('issue')) return 'issue';
    if (raw.includes('comment') || raw.includes('note')) return 'comment';
    if (raw.includes('wiki')) return 'wiki';
    if (raw.includes('design')) return 'design';
    if (raw.includes('team') || raw.includes('member')) return 'team';
    if (raw.includes('pipeline') || raw.includes('ci')) return 'pipeline';
    if (raw.includes('task')) return 'task';
    return (activity.type || activity.entity_type || 'other').toLowerCase();
  };

  const sourceScopedActivities = useMemo(
    () => activities.filter((activity) => (sourceFilter === 'ALL' ? true : activity.source === sourceFilter)),
    [activities, sourceFilter],
  );

  const sourceTabs: Array<{ key: 'ALL' | 'GITLAB' | 'INTERNAL'; label: string }> = [
    { key: 'GITLAB', label: 'GitLab events' },
    { key: 'INTERNAL', label: 'Internal events' },
    { key: 'ALL', label: 'All sources' },
  ];

  const eventTabs = useMemo(() => {
    const counts = new Map<string, number>();
    sourceScopedActivities.forEach((activity) => {
      const key = inferEventKey(activity);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });

    return [
      { key: 'all', label: 'All', count: sourceScopedActivities.length },
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([key, count]) => ({ key, label: formatEventTabLabel(key) || formatEventLabel(key), count })),
    ];
  }, [sourceScopedActivities]);

  const visibleActivities = useMemo(
    () =>
      sourceScopedActivities.filter((activity) => {
        if (eventFilter === 'all') return true;
        return inferEventKey(activity) === eventFilter;
      }),
    [eventFilter, sourceScopedActivities],
  );

  useEffect(() => {
    setEventFilter('all');
  }, [sourceFilter]);

  const syncGitlabActivity = async () => {
    if (!Number.isFinite(projectId) || syncing) {
      return;
    }
    try {
      setSyncing(true);
      const response = await gitlabService.syncAll(projectId);
      await loadData();
      toast.success(response.message || 'GitLab activity synced.');
    } catch (err: any) {
      const message = err?.response?.data?.error || 'Unable to sync GitLab activity.';
      toast.error(message);
    } finally {
      setSyncing(false);
    }
  };

  const getActorName = (activity: ProjectActivity) => activity.actor?.name || activity.actor?.username || 'Unknown user';
  const getActorHandle = (activity: ProjectActivity) => activity.actor?.username || activity.actor?.email || null;
  const memberDisplayNameByUserId = useMemo(() => {
    const map = new Map<number, string>();
    projectMembers.forEach((member) => {
      const displayName =
        member.user?.full_name ||
        member.userName ||
        member.user?.email ||
        member.email ||
        null;
      if (displayName) {
        map.set(member.userId, displayName);
      }
    });
    return map;
  }, [projectMembers]);
  const formatActivityLineText = (activity: ProjectActivity) => {
    const label = formatActivityLabel(activity);
    if (activity.source !== 'INTERNAL') {
      return label;
    }
    return label.replace(/User\s+#(\d+)/gi, (_, rawUserId: string) => {
      const userId = Number(rawUserId);
      if (!Number.isFinite(userId)) {
        return `User #${rawUserId}`;
      }
      return memberDisplayNameByUserId.get(userId) || `User #${rawUserId}`;
    });
  };
  const rawGitlabProjectUrl = project?.gitlabProjectUrl?.replace(/\/$/, '') || null;
  const gitlabProjectHost = useMemo(() => {
    if (!rawGitlabProjectUrl) return null;
    try {
      return new URL(rawGitlabProjectUrl).origin;
    } catch {
      return null;
    }
  }, [rawGitlabProjectUrl]);

  const gitlabProjectUrl = useMemo(() => {
    if (!rawGitlabProjectUrl) return null;
    if (!rawGitlabProjectUrl.includes('/api/v4/projects/')) {
      return rawGitlabProjectUrl;
    }

    const match = rawGitlabProjectUrl.match(/^(https?:\/\/[^/]+)\/api\/v4\/projects\/(.+)$/i);
    if (!match) {
      return rawGitlabProjectUrl;
    }

    const host = match[1];
    const projectRef = decodeURIComponent(match[2].split('?')[0]);
    if (/^\d+$/.test(projectRef)) {
      return `${host}/projects/${projectRef}`;
    }
    return `${host}/${projectRef}`;
  }, [rawGitlabProjectUrl]);

  const isCommitSha = (value: string | null | undefined): value is string =>
    Boolean(value && /^[a-f0-9]{7,40}$/i.test(value) && /[a-f]/i.test(value));
  const shortSha = (value: string) => value.slice(0, 8);
  const extractMergeRequestIid = (activity: ProjectActivity) => {
    if (activity.target_iid && /^\d+$/.test(activity.target_iid)) {
      return Number(activity.target_iid);
    }
    const fromAction = activity.action?.match(/!(\d+)/);
    if (fromAction && fromAction[1]) {
      return Number(fromAction[1]);
    }
    const fromEntity = Number(activity.entity_id);
    return Number.isFinite(fromEntity) ? fromEntity : null;
  };

  const formatTimeAgo = (isoString: string) => {
    const target = new Date(isoString).getTime();
    if (Number.isNaN(target)) {
      return '';
    }
    const diffSeconds = Math.max(1, Math.floor((nowTick - target) / 1000));
    if (diffSeconds < 60) return `${diffSeconds}s ago`;
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 30) return `${diffDays}d ago`;
    const diffMonths = Math.floor(diffDays / 30);
    if (diffMonths < 12) return `${diffMonths}mo ago`;
    const diffYears = Math.floor(diffMonths / 12);
    return `${diffYears}y ago`;
  };

  const getEntityUrl = (activity: ProjectActivity) => {
    if (!gitlabProjectUrl) {
      return null;
    }

    if (/issue|work.?item/i.test(activity.entity_type)) {
      const iid = Number(activity.target_iid ?? activity.entity_id);
      if (Number.isFinite(iid)) {
        return `${gitlabProjectUrl}/-/work_items/${iid}`;
      }
    }

    if (/merge/i.test(activity.entity_type)) {
      const iid = extractMergeRequestIid(activity);
      if (Number.isFinite(iid)) {
        return `${gitlabProjectUrl}/-/merge_requests/${iid}`;
      }
    }

    if (/project/i.test(activity.entity_type)) {
      if (/^\d+$/.test(activity.entity_id) && gitlabProjectHost) {
        return `${gitlabProjectHost}/projects/${activity.entity_id}`;
      }
      return gitlabProjectUrl;
    }

    if (isCommitSha(activity.entity_id)) {
      return `${gitlabProjectUrl}/-/commit/${activity.entity_id}`;
    }

    return null;
  };

  const getGitlabNoteUrl = (activity: ProjectActivity): string | null => {
    if (!gitlabProjectUrl || activity.source !== 'GITLAB') {
      return null;
    }
    const n = activity.gitlab_note;
    if (!n?.id || !n.noteable_iid) {
      return null;
    }
    const anchor = `#note_${n.id}`;
    const iid = n.noteable_iid;
    const t = (n.noteable_type || '').toLowerCase();
    if (t.includes('merge')) {
      return `${gitlabProjectUrl}/-/merge_requests/${iid}${anchor}`;
    }
    if (t.includes('snippet')) {
      return `${gitlabProjectUrl}/-/snippets/${iid}${anchor}`;
    }
    return `${gitlabProjectUrl}/-/work_items/${iid}${anchor}`;
  };

  const getActivityActionLineUrl = (activity: ProjectActivity): string | null => {
    const noteUrl = getGitlabNoteUrl(activity);
    if (noteUrl) {
      return noteUrl;
    }
    if (activity.source !== 'GITLAB') {
      return null;
    }
    const actionLower = (activity.action || '').toLowerCase();
    const looksComment =
      actionLower.includes('comment') ||
      /note/i.test(activity.entity_type || '') ||
      inferEventKey(activity) === 'comment';
    if (looksComment) {
      return getEntityUrl(activity);
    }
    return null;
  };

  const getEntityDisplayId = (activity: ProjectActivity) => {
    if (/issue|work.?item/i.test(activity.entity_type) || /merge/i.test(activity.entity_type)) {
      if (activity.target_iid && /^\d+$/.test(activity.target_iid)) {
        return activity.target_iid;
      }
    }
    return activity.entity_id;
  };

  const getEntityDisplayLabel = (activity: ProjectActivity) => {
    if (/issue|work.?item/i.test(activity.entity_type)) {
      return 'Issue';
    }
    return formatEventLabel(activity.entity_type);
  };

  const getEntityDisplayText = (activity: ProjectActivity) => {
    const rawTitle = activity.target_title?.trim();
    if (rawTitle) {
      return `#${rawTitle}`;
    }
    return `#${getEntityDisplayId(activity)}`;
  };

  const getEventIconClass = (activity: ProjectActivity) => {
    const key = inferEventKey(activity);
    if (key === 'merge') return 'bi-diagram-3';
    if (key === 'push') return 'bi-git';
    if (key === 'issue') return 'bi-record-circle';
    if (key === 'comment') return 'bi-chat-left-text';
    if (key === 'wiki') return 'bi-journal-text';
    if (key === 'team') return 'bi-people';
    if (key === 'pipeline') return 'bi-gear';
    return 'bi-activity';
  };
  const getActorInitials = (activity: ProjectActivity) => {
    const name = getActorName(activity);
    const pieces = name
      .split(' ')
      .map((item) => item.trim())
      .filter(Boolean);
    if (pieces.length === 0) return 'U';
    if (pieces.length === 1) return pieces[0].slice(0, 1).toUpperCase();
    return `${pieces[0].slice(0, 1)}${pieces[pieces.length - 1].slice(0, 1)}`.toUpperCase();
  };

  return (
    <section className="project-detail-shell project-overview-page project-activity-page">
      <section className="project-detail-panel align-content-start">
        <p className="small text-muted mb-2">
          <Link to="/admin" className="text-muted text-decoration-none">Admin</Link>
          {' / '}
          <Link to="/admin/projects" className="text-muted text-decoration-none">Projects</Link>
          {' / '}
          <Link to={`/admin/projects/${projectId}`} className="text-muted text-decoration-none">
            {project?.name?.trim() ? project.name : `Project #${projectId}`}
          </Link>
          {' / '}
          <strong className="text-body">Activity</strong>
        </p>

        {loading ? (
          <div className="empty-card">
            <p>Loading project activity…</p>
          </div>
        ) : error || !project ? (
          <div className="empty-card">
            <p className="error-text">{error ?? 'Project not found.'}</p>
            <button type="button" className="btn btn-secondary" onClick={() => void loadData()}>
              Try again
            </button>
          </div>
        ) : (
          <>
            <div className="activity-filter-dropdown activity-filter-dropdown--source d-sm-none mb-2">
              <label htmlFor="admin-project-activity-source-filter" className="form-label small text-muted mb-1">Source</label>
              <select
                id="admin-project-activity-source-filter"
                className="form-select form-select-sm"
                value={sourceFilter}
                onChange={(event) => setSourceFilter(event.target.value as 'ALL' | 'GITLAB' | 'INTERNAL')}
              >
                {sourceTabs.map((item) => (
                  <option key={item.key} value={item.key}>
                    {item.label}
                  </option>
                ))}
              </select>
            </div>

            <ul className="nav nav-pills flex-wrap gap-2 mb-3 activity-source-tabs">
              {sourceTabs.map((item) => (
                <li className="nav-item" key={item.key}>
                  <button
                    type="button"
                    className={`nav-link ${sourceFilter === item.key ? 'active' : ''}`}
                    onClick={() => setSourceFilter(item.key)}
                  >
                    {item.label}
                  </button>
                </li>
              ))}
              <div className="d-none d-sm-flex flex-wrap justify-content-between align-items-center gap-2 mb-3 activity-sync-actions">
                <button type="button" className="btn btn-outline-primary" onClick={() => void syncGitlabActivity()} disabled={syncing}>
                  {syncing ? (
                    <>
                      <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                      Syncing...
                    </>
                  ) : (
                    <>
                      <i className="bi bi-arrow-clockwise me-2" aria-hidden="true" />
                      Sync GitLab
                    </>
                  )}
                </button>
              </div>
            </ul>

            <div className="project-activity-mobile-row d-sm-none mb-2">
              <div className="activity-filter-dropdown activity-filter-dropdown--event mb-0">
                <label htmlFor="admin-project-activity-event-filter" className="form-label small text-muted mb-1">Event type</label>
                <select
                  id="admin-project-activity-event-filter"
                  className="form-select form-select-sm"
                  value={eventFilter}
                  onChange={(event) => setEventFilter(event.target.value)}
                >
                  {eventTabs.map((tab) => (
                    <option key={tab.key} value={tab.key}>
                      {tab.label}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" className="btn btn-outline-primary" onClick={() => void syncGitlabActivity()} disabled={syncing}>
                {syncing ? (
                  <>
                    <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                    Syncing...
                  </>
                ) : (
                  <>
                    <i className="bi bi-arrow-clockwise me-2" aria-hidden="true" />
                    Sync GitLab
                  </>
                )}
              </button>
            </div>

            <ul className="nav nav-tabs flex-wrap mb-3 activity-event-tabs">
              {eventTabs.map((tab) => (
                <li className="nav-item" key={tab.key}>
                  <button
                    type="button"
                    className={`nav-link ${eventFilter === tab.key ? 'active' : ''}`}
                    onClick={() => setEventFilter(tab.key)}
                  >
                    {tab.label}
                  </button>
                </li>
              ))}
            </ul>

            {visibleActivities.length === 0 ? (
              <div className="empty-card">
                <p>No activity found for the selected filters.</p>
              </div>
            ) : (
              <div className="activity-feed">
                {visibleActivities.map((activity) => {
                  const actionLineUrl = getActivityActionLineUrl(activity);
                  const summaryText = formatActivityLineText(activity);
                  return (
                    <article className="activity-entry" key={activity.id}>
                      <div className="activity-entry__main">
                        {activity.actor?.avatar_url ? (
                          <img
                            src={activity.actor.avatar_url}
                            alt={getActorName(activity)}
                            className="activity-entry__avatar"
                            width={38}
                            height={38}
                          />
                        ) : (
                          <div
                            className="activity-entry__avatar activity-entry__avatar--fallback"
                            style={{ width: 38, height: 38, fontSize: 12 }}
                          >
                            {getActorInitials(activity)}
                          </div>
                        )}

                        <div className="activity-entry__body">
                          <div className="activity-entry__actor small">
                            <strong className="me-1">{getActorName(activity)}</strong>
                            {getActorHandle(activity) ? <span className="text-muted">@{getActorHandle(activity)}</span> : null}
                          </div>
                          <div className="small activity-entry__line activity-entry__summary">
                            <i className={`bi ${getEventIconClass(activity)} activity-entry__icon`} aria-hidden="true" />
                            {actionLineUrl ? (
                              <a
                                href={actionLineUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="activity-link activity-entry__line-text"
                              >
                                {summaryText}
                              </a>
                            ) : (
                              <span className="activity-entry__line-text">{summaryText}</span>
                            )}
                            {activity.source === 'GITLAB' && getEntityUrl(activity) ? (
                              <>
                                <span className="text-muted">-</span>
                                <a href={getEntityUrl(activity) ?? undefined} target="_blank" rel="noreferrer" className="activity-link activity-entry__line-text">
                                  {getEntityDisplayLabel(activity)} {getEntityDisplayText(activity)}
                                </a>
                              </>
                            ) : null}
                            {activity.source === 'GITLAB' && activity.commit?.to && isCommitSha(activity.commit.to) && gitlabProjectUrl ? (
                              <>
                                <span className="text-muted">-</span>
                                <a
                                  href={`${gitlabProjectUrl}/-/commit/${activity.commit.to}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="activity-link"
                                >
                                  {shortSha(activity.commit.to)}
                                </a>
                              </>
                            ) : null}
                            {activity.source === 'GITLAB' && activity.commit?.ref ? (
                              <>
                                <span className="text-muted">-</span>
                                <span className="activity-entry__line-text text-muted">branch {activity.commit.ref}</span>
                              </>
                            ) : null}
                            {activity.source === 'GITLAB' && activity.commit?.title ? (
                              <>
                                <span className="text-muted">-</span>
                                <span className="activity-entry__line-text text-muted">{activity.commit.title}</span>
                              </>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="project-activity-row__meta d-flex flex-column align-items-end gap-1">
                        <time className="small text-muted activity-entry__time">{formatTimeAgo(activity.occurred_at)}</time>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </section>
    </section>
  );
};

