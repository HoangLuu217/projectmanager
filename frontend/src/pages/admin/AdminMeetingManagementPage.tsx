import { useCallback, useEffect, useMemo, useState } from 'react';

type StatusFilter = 'ALL' | 'scheduled' | 'ongoing' | 'completed' | 'cancelled';

const normalizeText = (value: string | null | undefined) => String(value || '').trim().toLowerCase();
const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const STATUS_OPTIONS: Array<{ value: StatusFilter; label: string }> = [
  { value: 'ALL', label: 'All statuses' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'ongoing', label: 'Ongoing' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];

const TABLE_COLUMNS = ['Meeting', 'Status', 'Project', 'Organizer', 'Participants', 'Start Time', 'Duration', 'Action'] as const;

const getStatusTone = (status?: string) => {
  const normalized = String(status || '').toLowerCase();
  if (normalized === 'ongoing') return 'is-ongoing';
  if (normalized === 'completed') return 'is-completed';
  if (normalized === 'cancelled') return 'is-cancelled';
  return 'is-scheduled';
};

const formatStatus = (status?: string) => String(status || 'scheduled').replace(/_/g, ' ');

const formatDateText = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return DATE_FORMATTER.format(date);
};

const truncateText = (text: string, maxLength: number = 80) => {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
};

const calculateDuration = (start?: string, end?: string) => {
  if (!start || !end) return '-';
  const s = new Date(start);
  const e = new Date(end);
  const minutes = Math.round((e.getTime() - s.getTime()) / (1000 * 60));
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return `${hours}h ${mins}m`;
};

export const AdminMeetingManagementPage = () => {
  const [meetings, setMeetings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [keyword, setKeyword] = useState('');

  const loadMeetings = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setMeetings([]);
    } catch (err: unknown) {
      setError('Unable to load meetings');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadMeetings();
  }, [loadMeetings]);

  const filteredMeetings = useMemo(() => {
    const q = normalizeText(keyword);
    return meetings.filter((meeting) => {
      const status = String(meeting.status || '').toLowerCase();
      if (statusFilter !== 'ALL' && status !== statusFilter) return false;

      if (!q) return true;
      const haystack = normalizeText(
        `${meeting.title || ''} ${meeting.description || ''} ${meeting.project?.name || ''}`
      );
      return haystack.includes(q);
    });
  }, [meetings, statusFilter, keyword]);

  const summary = useMemo(() => {
    const total = meetings.length;
    let scheduled = 0;
    let ongoing = 0;
    let completed = 0;
    let totalParticipants = 0;

    for (const meeting of meetings) {
      const status = String(meeting.status || '').toLowerCase();
      if (status === 'scheduled') scheduled += 1;
      if (status === 'ongoing') ongoing += 1;
      if (status === 'completed') completed += 1;
      totalParticipants += meeting.participants?.length || 0;
    }

    return { total, scheduled, ongoing, completed, totalParticipants };
  }, [meetings]);

  const sortedMeetings = useMemo(() => {
    return [...filteredMeetings].sort((a, b) => {
      const aDate = new Date(a.startTime || 0).getTime();
      const bDate = new Date(b.startTime || 0).getTime();
      return bDate - aDate;
    });
  }, [filteredMeetings]);

  return (
    <section className="admin-section-page admin-meetings-page">
      <header className="admin-meetings-hero">
        <div className="admin-meetings-hero__copy">
          <h2>Meeting Management Center</h2>
          <div className="admin-meetings-hero__badges">
            <span className="admin-meetings-hero__badge">Full Control</span>
            <span className="admin-meetings-hero__badge admin-meetings-hero__badge--soft">
              {summary.ongoing} now
            </span>
            <span className="admin-meetings-hero__badge admin-meetings-hero__badge--soft">
              {summary.scheduled} upcoming
            </span>
          </div>
        </div>

        <div className="admin-meetings-kpis admin-meetings-kpis--in-hero">
          <article className="admin-meeting-kpi admin-meeting-kpi--total">
            <span>Total Meetings</span>
            <strong>{summary.total}</strong>
            <small>All meetings</small>
          </article>
          <article className="admin-meeting-kpi admin-meeting-kpi--scheduled">
            <span>Scheduled</span>
            <strong>{summary.scheduled}</strong>
            <small>Upcoming</small>
          </article>
          <article className="admin-meeting-kpi admin-meeting-kpi--ongoing">
            <span>Ongoing</span>
            <strong>{summary.ongoing}</strong>
            <small>In progress</small>
          </article>
          <article className="admin-meeting-kpi admin-meeting-kpi--participants">
            <span>Participants</span>
            <strong>{summary.totalParticipants}</strong>
            <small>Total joined</small>
          </article>
        </div>
      </header>

      <article className="admin-meetings-workbench">
        <div className="admin-meetings-workbench__toolbar">
          <div className="admin-meetings-workbench__filters">
            <select
              className="form-select form-select-sm admin-meetings-select"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
            >
              {STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
            <div className="admin-meetings-search-wrap">
              <span className="admin-meetings-search-wrap__icon" aria-hidden="true">
                Search
              </span>
              <input
                className="form-control form-control-sm admin-meetings-search"
                type="search"
                placeholder="Search meetings or projects"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword ? (
                <button
                  type="button"
                  className="admin-meetings-search-wrap__clear"
                  onClick={() => setKeyword('')}
                  aria-label="Clear search"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <div className="admin-meetings-table-meta">
            <strong>{sortedMeetings.length} meetings</strong>
          </div>
        </div>

        {loading ? (
          <div className="admin-meetings-table-shell">
            <div className="table-responsive">
              <table className="table admin-meetings-table align-middle">
                <thead>
                  <tr>
                    {TABLE_COLUMNS.map((column) => (
                      <th key={column} scope="col" className={column === 'Action' ? 'text-end' : undefined}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={TABLE_COLUMNS.length}>
                      <div className="admin-meetings-empty admin-meetings-empty--loading">
                        <div className="admin-meetings-empty__pulse" />
                        <p>Loading meetings...</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : error ? (
          <div className="admin-meetings-empty admin-meetings-empty--error">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadMeetings()}>
              Retry
            </button>
          </div>
        ) : filteredMeetings.length === 0 ? (
          <div className="admin-meetings-empty">
            <h3>No meetings found</h3>
            <p>Try adjusting your filters or search to see more results.</p>
          </div>
        ) : (
          <div className="admin-meetings-table-shell">
            <div className="table-responsive">
              <table className="table admin-meetings-table align-middle">
                <thead>
                  <tr>
                    {TABLE_COLUMNS.map((column) => (
                      <th key={column} scope="col" className={column === 'Action' ? 'text-end' : undefined}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedMeetings.map((meeting) => (
                    <tr key={meeting.id}>
                      <td>
                        <div className="admin-meetings-meeting-cell">
                          <strong>{truncateText(meeting.title)}</strong>
                          {meeting.description && <p>{truncateText(meeting.description, 60)}</p>}
                        </div>
                      </td>
                      <td>
                        <span className={`admin-meetings-status ${getStatusTone(meeting.status)}`}>
                          {formatStatus(meeting.status)}
                        </span>
                      </td>
                      <td>
                        <span className="admin-meetings-project">{meeting.project?.name || 'N/A'}</span>
                      </td>
                      <td>
                        <span className="admin-meetings-organizer">{meeting.organizer?.full_name || 'Unknown'}</span>
                      </td>
                      <td>
                        <span className="admin-meetings-participants">{meeting.participants?.length || 0}</span>
                      </td>
                      <td>
                        <span className="admin-meetings-date">{formatDateText(meeting.startTime)}</span>
                      </td>
                      <td>
                        <span className="admin-meetings-duration">
                          {calculateDuration(meeting.startTime, meeting.endTime)}
                        </span>
                      </td>
                      <td className="text-end">
                        <button className="btn btn-secondary btn-sm admin-meetings-action-btn">
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </article>
    </section>
  );
};
