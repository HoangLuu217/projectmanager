import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { UserActivity } from '../../services/user.service';

type ActivityTableProps = {
  activities: UserActivity[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
};

export const ActivityTable = ({ activities, loading = false, error = null, onRetry }: ActivityTableProps) => {
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'GITLAB' | 'INTERNAL'>('ALL');
  const [eventFilter, setEventFilter] = useState<string>('all');
  const nowTick = Date.now();

  const normalizeType = (value: string) => {
    const raw = String(value || '')
      .replace(/[_-]/g, ' ')
      .trim()
      .toLowerCase();
    if (!raw) return 'other';
    if (raw.includes('push') || raw.includes('commit')) return 'push';
    if (raw.includes('merge')) return 'merge';
    if (raw.includes('issue')) return 'issue';
    if (raw.includes('comment') || raw.includes('note')) return 'comment';
    if (raw.includes('task')) return 'task';
    if (raw.includes('project')) return 'project';
    return raw.split(' ')[0] || 'other';
  };

  const inferSource = (activity: UserActivity) => {
    if (activity.source === 'GITLAB' || activity.source === 'INTERNAL') {
      return activity.source;
    }
    const haystack = `${activity.type} ${activity.description}`.toLowerCase();
    return haystack.includes('gitlab') ? 'GITLAB' : 'INTERNAL';
  };

  const formatTabLabel = (value: string) =>
    value
      .replace(/[_-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (char) => char.toUpperCase());

  const sourceScopedActivities = useMemo(
    () => activities.filter((activity) => (sourceFilter === 'ALL' ? true : inferSource(activity) === sourceFilter)),
    [activities, sourceFilter],
  );

  const eventTabs = useMemo(() => {
    const counts = new Map<string, number>();
    sourceScopedActivities.forEach((activity) => {
      const key = normalizeType(activity.type);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });

    return [
      { key: 'all', label: 'All', count: sourceScopedActivities.length },
      ...Array.from(counts.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 7)
        .map(([key, count]) => ({ key, label: formatTabLabel(key), count })),
    ];
  }, [sourceScopedActivities]);

  const visibleActivities = useMemo(
    () => sourceScopedActivities.filter((activity) => (eventFilter === 'all' ? true : normalizeType(activity.type) === eventFilter)),
    [sourceScopedActivities, eventFilter],
  );

  const formatTimeAgo = (isoString: string) => {
    const target = new Date(isoString).getTime();
    if (Number.isNaN(target)) return '';
    const diffSeconds = Math.max(1, Math.floor((nowTick - target) / 1000));
    if (diffSeconds < 60) return `${diffSeconds}s ago`;
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    return `${diffDays}d ago`;
  };

  const stripTags = (value: string) => value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
  const rawToProjectUrl = (raw: string | null | undefined) => {
    if (!raw) return null;
    const normalized = raw.replace(/\/$/, '');
    if (!normalized.includes('/api/v4/projects/')) {
      return normalized;
    }
    const match = normalized.match(/^(https?:\/\/[^/]+)\/api\/v4\/projects\/(.+)$/i);
    if (!match) return normalized;
    const host = match[1];
    const projectRef = decodeURIComponent(match[2].split('?')[0]);
    if (/^\d+$/.test(projectRef)) {
      return `${host}/projects/${projectRef}`;
    }
    return `${host}/${projectRef}`;
  };
  const isCommitSha = (value: string | null | undefined): value is string =>
    Boolean(value && /^[a-f0-9]{7,40}$/i.test(value) && /[a-f]/i.test(value));
  const extractMergeRequestIid = (activity: UserActivity) => {
    const fromDescription = activity.description?.match(/!(\d+)/);
    if (fromDescription?.[1]) return Number(fromDescription[1]);
    const fromEntity = Number(activity.entity_id);
    return Number.isFinite(fromEntity) ? fromEntity : null;
  };
  const getEntityUrl = (activity: UserActivity) => {
    if (inferSource(activity) !== 'GITLAB') {
      return null;
    }
    const projectUrl = rawToProjectUrl(activity.project_gitlab_url);
    if (!projectUrl) {
      return null;
    }
    if (/issue|work.?item/i.test(activity.entity_type)) {
      const iid = Number(activity.entity_id);
      if (Number.isFinite(iid)) return `${projectUrl}/-/work_items/${iid}`;
    }
    if (/merge/i.test(activity.entity_type)) {
      const iid = extractMergeRequestIid(activity);
      if (Number.isFinite(iid)) return `${projectUrl}/-/merge_requests/${iid}`;
    }
    if (/project/i.test(activity.entity_type)) {
      return projectUrl;
    }
    if (isCommitSha(activity.entity_id)) {
      return `${projectUrl}/-/commit/${activity.entity_id}`;
    }
    return projectUrl;
  };
  const getEntityDisplayLabel = (activity: UserActivity) => {
    if (/issue|work.?item/i.test(activity.entity_type)) return 'Issue';
    if (/merge/i.test(activity.entity_type)) return 'Merge Request';
    if (/commit/i.test(activity.entity_type) || isCommitSha(activity.entity_id)) return 'Commit';
    if (/project/i.test(activity.entity_type)) return 'Project';
    return formatTabLabel(activity.entity_type || 'Entity');
  };
  const getEntityDisplayText = (activity: UserActivity) => {
    const cleanedEntityName = stripTags(String(activity.entity_name || '')).trim();
    if (/issue|work.?item|merge/i.test(activity.entity_type)) {
      const numericId = Number(activity.entity_id);
      if (Number.isFinite(numericId)) {
        return `#${numericId}`;
      }
      if (cleanedEntityName) return cleanedEntityName;
      return `#${activity.entity_id}`;
    }
    if (/commit/i.test(activity.entity_type) || isCommitSha(activity.entity_id)) {
      return isCommitSha(activity.entity_id) ? activity.entity_id.slice(0, 8) : activity.entity_id;
    }
    if (/project/i.test(activity.entity_type)) {
      return cleanedEntityName || activity.project_name || activity.entity_id;
    }
    return cleanedEntityName || activity.project_name || activity.entity_id;
  };

  const getEventIcon = (activity: UserActivity) => {
    const key = normalizeType(activity.type);
    if (key === 'push') return 'bi-git';
    if (key === 'merge') return 'bi-diagram-3';
    if (key === 'issue') return 'bi-record-circle';
    if (key === 'comment') return 'bi-chat-left-text';
    if (key === 'task') return 'bi-check2-square';
    if (key === 'project') return 'bi-folder2-open';
    return 'bi-activity';
  };

  const getReadableDescription = (activity: UserActivity) => {
    const raw = stripTags(String(activity.description ?? '').trim());
    if (!raw) return formatTabLabel(normalizeType(activity.type));

    const jsonStart = raw.indexOf('{');
    if (jsonStart < 0) {
      return raw;
    }

    const head = raw.slice(0, jsonStart).trim();
    const payload = raw.slice(jsonStart).trim();
    try {
      const parsed = JSON.parse(payload) as {
        summary?: { fields?: string[]; total_changes?: number };
        changes?: Array<{ label?: string; field?: string }>;
      };
      const changedFields =
        parsed.summary?.fields?.filter(Boolean) ??
        parsed.changes?.map((item) => item.label || item.field || '').filter(Boolean) ??
        [];
      if (changedFields.length > 0) {
        return `${head} (${changedFields.slice(0, 3).join(', ')})`;
      }
      if (typeof parsed.summary?.total_changes === 'number') {
        return `${head} (${parsed.summary.total_changes} changes)`;
      }
      return head || formatTabLabel(normalizeType(activity.type));
    } catch {
      return head || formatTabLabel(normalizeType(activity.type));
    }
  };

  const getEntityText = (activity: UserActivity) => activity.entity_name || activity.project_name || activity.entity_id;
  const getInitials = (activity: UserActivity) => {
    const source = stripTags(String(activity.actor?.name || activity.actor?.username || activity.entity_name || activity.project_name || activity.type || 'U'));
    const parts = source.split(' ').filter(Boolean);
    if (parts.length === 0) return 'U';
    if (parts.length === 1) return parts[0].slice(0, 1).toUpperCase();
    return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`.toUpperCase();
  };
  const getActorName = (activity: UserActivity) =>
    stripTags(String(activity.actor?.name || activity.actor?.username || inferSource(activity)));

  const sourceTabs = [
    { key: 'GITLAB' as const, label: 'GitLab events' },
    { key: 'INTERNAL' as const, label: 'Internal events' },
    { key: 'ALL' as const, label: 'All sources' },
  ];

  return (
    <section className="dashboard-section project-detail-panel project-overview-page activity-table-page align-content-start">
      <p className="small text-muted mb-2">
        Project Hub / <strong className="text-body">Activity</strong>
      </p>
      {loading ? (
        <div className="empty-card">
          <p>Loading activity feed…</p>
        </div>
      ) : error ? (
        <div className="empty-card">
          <p className="error-text">{error}</p>
          {onRetry ? (
            <button type="button" className="btn btn-secondary" onClick={onRetry}>
              Try again
            </button>
          ) : null}
        </div>
      ) : activities.length === 0 ? (
        <div className="empty-card">
          <p>No recent activity.</p>
        </div>
      ) : (
        <div>
          <div className="activity-filter-dropdown d-sm-none mb-2">
            <label htmlFor="profile-activity-source-filter" className="form-label small text-muted mb-1">Source</label>
            <select
              id="profile-activity-source-filter"
              className="form-select form-select-sm"
              value={sourceFilter}
              onChange={(event) => setSourceFilter(event.target.value as 'ALL' | 'GITLAB' | 'INTERNAL')}
            >
              {sourceTabs.map((tab) => (
                <option key={tab.key} value={tab.key}>
                  {tab.label}
                </option>
              ))}
            </select>
          </div>

          <ul className="nav nav-pills flex-wrap gap-2 mb-3 activity-source-tabs">
            {sourceTabs.map((tab) => (
              <li className="nav-item" key={tab.key}>
                <button
                  type="button"
                  className={`nav-link ${sourceFilter === tab.key ? 'active' : ''}`}
                  onClick={() => setSourceFilter(tab.key)}
                >
                  {tab.label}
                </button>
              </li>
            ))}
          </ul>

          <div className="activity-filter-dropdown d-sm-none mb-2">
            <label htmlFor="profile-activity-event-filter" className="form-label small text-muted mb-1">Event type</label>
            <select
              id="profile-activity-event-filter"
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
              <p>No activity found for the selected filter.</p>
            </div>
          ) : (
            <div className="activity-feed">
              {visibleActivities.map((activity) => (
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
                      <div className="activity-entry__avatar activity-entry__avatar--fallback" style={{ width: 38, height: 38, fontSize: 12 }}>
                        {getInitials(activity)}
                      </div>
                    )}
                    <div className="activity-entry__body">
                      <div className="activity-entry__actor small">
                        <strong className="me-1">{getActorName(activity)}</strong>
                        {activity.actor?.username ? <span className="text-muted">@{activity.actor.username}</span> : null}
                      </div>
                      <div className="small activity-entry__line activity-entry__summary">
                        <i className={`bi ${getEventIcon(activity)} activity-entry__icon`} aria-hidden="true" />
                        <span className="activity-entry__line-text">{getReadableDescription(activity)}</span>
                        <span className="text-muted">-</span>
                        {getEntityUrl(activity) ? (
                          <a href={getEntityUrl(activity) ?? undefined} target="_blank" rel="noreferrer" className="activity-link activity-entry__line-text">
                            {getEntityDisplayLabel(activity)} {getEntityDisplayText(activity)}
                          </a>
                        ) : activity.project_id ? (
                          <Link to={`/projects/${activity.project_id}/activity`} className="activity-link activity-entry__line-text">
                            {getEntityDisplayLabel(activity)} {getEntityDisplayText(activity)}
                          </Link>
                        ) : (
                          <span className="activity-entry__line-text text-muted">
                            {getEntityDisplayLabel(activity)} {getEntityDisplayText(activity)}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <time className="small text-muted activity-entry__time">{formatTimeAgo(activity.timestamp)}</time>
                </article>
              ))}
            </div> 
          )}
        </div>
      )}
    </section>
  );
};
