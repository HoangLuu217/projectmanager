import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AdminBreadcrumb } from '../../components/admin/AdminBreadcrumb';
import { meetingAPI } from '../../api/meeting.api';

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

const TABLE_COLUMNS = ['Meeting', 'Status', 'Organizer', 'Participants', 'Start Time', 'Duration', 'Action'] as const;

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

const getOrganizerName = (meeting: any) => {
  return (
    meeting?.organizer?.full_name ||
    meeting?.organizer?.name ||
    meeting?.organizer?.email ||
    (meeting?.created_by ? `User #${meeting.created_by}` : 'Unknown')
  );
};

export const AdminMeetingManagementPage = () => {
  const { projectId } = useParams();
  const [meetings, setMeetings] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [keyword, setKeyword] = useState('');
  const [selectedMeetingDetail, setSelectedMeetingDetail] = useState<any | null>(null);

  const loadMeetings = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoading(true);
      setError(null);
      const response = await meetingAPI.getMeetingsByProject(Number(projectId));
      setMeetings(response.data.data || []);
    } catch (err: unknown) {
      setError('Unable to load meetings');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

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
      totalParticipants += meeting.participant_list?.length || 0;
    }

    return { total, scheduled, ongoing, completed, totalParticipants };
  }, [meetings]);

  const sortedMeetings = useMemo(() => {
    return [...filteredMeetings].sort((a, b) => {
      const aDate = new Date(a.start_time || 0).getTime();
      const bDate = new Date(b.start_time || 0).getTime();
      return bDate - aDate;
    });
  }, [filteredMeetings]);

  return (
    <>
      <AdminBreadcrumb />
      <section className="admin-section-page admin-meetings-page">
        <header className="admin-meetings-hero">
        <div className="admin-meetings-hero__copy">
          <h2>Project Meetings</h2>
          <div className="admin-meetings-hero__badges">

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
                        </div>
                      </td>
                      <td>
                        <span className={`admin-meetings-status ${getStatusTone(meeting.status)}`}>
                          {formatStatus(meeting.status)}
                        </span>
                      </td>
                      <td>
                        <span className="admin-meetings-organizer">{getOrganizerName(meeting)}</span>
                      </td>
                      <td>
                        <span className="admin-meetings-participants">{meeting.participant_list?.length || 0}</span>
                      </td>
                      <td>
                        <span className="admin-meetings-date">{formatDateText(meeting.start_time)}</span>
                      </td>
                      <td>
                        <span className="admin-meetings-duration">
                          {calculateDuration(meeting.start_time, meeting.end_time)}
                        </span>
                      </td>
                      <td className="text-end">
                        <button
                          className="btn btn-primary btn-sm admin-meetings-action-btn"
                          onClick={() => setSelectedMeetingDetail(meeting)}
                        >
                          View Details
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

    {selectedMeetingDetail && (
      <div className="modal-overlay" onClick={() => setSelectedMeetingDetail(null)}>
        <div style={{ 
          padding: '32px', 
          maxWidth: '1000px', 
          width: '90%',
          maxHeight: '90vh',
          backgroundColor: '#ffffff', 
          borderRadius: '12px',
          overflow: 'auto',
          position: 'relative'
        }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px', borderBottom: '1px solid #e5e7eb', paddingBottom: '20px' }}>
            <h2 style={{ margin: 0, fontSize: '24px', fontWeight: '700' }}>Meeting Details</h2>
            <button onClick={() => setSelectedMeetingDetail(null)} style={{ background: 'none', border: 'none', fontSize: '28px', cursor: 'pointer', color: '#6b7280', padding: 0, lineHeight: 1 }}>
              ×
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px' }}>
            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Title</label>
              <p style={{ margin: 0, fontSize: '16px', fontWeight: '600', color: '#1f2937' }}>{selectedMeetingDetail.title}</p>
            </div>

            {selectedMeetingDetail.description && (
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Description</label>
                <p style={{ margin: 0, fontSize: '15px', color: '#374151', lineHeight: '1.6', backgroundColor: '#f9fafb', padding: '12px', borderRadius: '6px' }}>{selectedMeetingDetail.description}</p>
              </div>
            )}

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Status</label>
              <span style={{ display: 'inline-block', fontSize: '14px', padding: '6px 12px', borderRadius: '6px', backgroundColor: '#e0f2fe', color: '#0369a1', fontWeight: '600' }}>
                {formatStatus(selectedMeetingDetail.status)}
              </span>
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Start Time</label>
              <p style={{ margin: 0, fontSize: '15px', color: '#374151' }}>{formatDateText(selectedMeetingDetail.start_time)}</p>
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Organizer</label>
              <p style={{ margin: 0, fontSize: '15px', color: '#374151' }}>{getOrganizerName(selectedMeetingDetail)}</p>
            </div>

            <div>
              <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Participants</label>
              <p style={{ margin: 0, fontSize: '15px', color: '#374151' }}>
                <strong>{selectedMeetingDetail.participant_list?.length || 0}</strong> joined
              </p>
            </div>

            {selectedMeetingDetail.start_time && selectedMeetingDetail.end_time && (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Duration</label>
                <p style={{ margin: 0, fontSize: '15px', color: '#374151' }}>{calculateDuration(selectedMeetingDetail.start_time, selectedMeetingDetail.end_time)}</p>
              </div>
            )}

            {selectedMeetingDetail.passcode && (
              <div>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '8px', textTransform: 'uppercase' }}>Has Passcode</label>
                <p style={{ margin: 0, fontSize: '15px', color: '#374151' }}>Yes (Protected)</p>
              </div>
            )}

            {selectedMeetingDetail.participant_list && selectedMeetingDetail.participant_list.length > 0 && (
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '13px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '12px', textTransform: 'uppercase' }}>Participant List</label>
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid #e5e7eb', backgroundColor: '#f9fafb' }}>
                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: '600', color: '#6b7280', fontSize: '13px' }}>User</th>
                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: '600', color: '#6b7280', fontSize: '13px' }}>Email</th>
                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: '600', color: '#6b7280', fontSize: '13px' }}>Role</th>
                        <th style={{ padding: '10px', textAlign: 'left', fontWeight: '600', color: '#6b7280', fontSize: '13px' }}>Joined At</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedMeetingDetail.participant_list.map((p: any, idx: number) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f3f4f6' }}>
                          <td style={{ padding: '10px', fontSize: '14px', color: '#374151' }}>{p.username}</td>
                          <td style={{ padding: '10px', fontSize: '14px', color: '#374151' }}>{p.email}</td>
                          <td style={{ padding: '10px', fontSize: '14px' }}><span style={{ display: 'inline-block', padding: '2px 8px', backgroundColor: '#fef3c7', color: '#b45309', borderRadius: '4px', fontSize: '12px', fontWeight: '600' }}>{p.role}</span></td>
                          <td style={{ padding: '10px', fontSize: '14px', color: '#374151' }}>{formatDateText(p.joined_at)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '12px', marginTop: '32px', justifyContent: 'flex-end', paddingTop: '20px', borderTop: '1px solid #e5e7eb' }}>
            <button onClick={() => setSelectedMeetingDetail(null)} className="btn btn-secondary btn-sm">
              Close
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};