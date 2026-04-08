import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { meetingAPI, Meeting } from '../api/meeting.api';
import '../styles/meetings.css';

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================
const MeetingsPage: React.FC = () => {
  const { projectId, sprintId } = useParams<{ projectId: string; sprintId?: string }>();
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'SCHEDULED' | 'ONGOING' | 'COMPLETED'>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [formData, setFormData] = useState({
    title: '',
    description: '',
    meeting_type: 'CUSTOM',
    start_time: '',
    max_participants: '',
    passcode: '',
  });
  const [recordingLink, setRecordingLink] = useState<string>('');
  const [selectedMeetingForParticipants, setSelectedMeetingForParticipants] = useState<Meeting | null>(null);
  const [addParticipantUserId, setAddParticipantUserId] = useState<string>('');
  const [showParticipantsModal, setShowParticipantsModal] = useState(false);

  if (!projectId) {
    return <div className="page-shell"><p>Error: Project ID not found</p></div>;
  }

  useEffect(() => {
    loadMeetings();
    const interval = setInterval(loadMeetings, 30000);
    return () => clearInterval(interval);
  }, [projectId, sprintId, filter]);

  const loadMeetings = async () => {
    try {
      setLoading(true);
      setError(null);
      let response;

      if (sprintId) {
        response = await meetingAPI.getMeetingsBySprint(parseInt(sprintId, 10));
      } else {
        response = await meetingAPI.getMeetingsByProject(parseInt(projectId, 10));
      }

      let filteredMeetings = response.data.data;
      if (filter !== 'ALL') {
        filteredMeetings = filteredMeetings.filter((m) => m.status === filter);
      }
      setMeetings(filteredMeetings);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Không thể tải cuộc họp';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    try {
      const data: any = {
        project_id: parseInt(projectId, 10),
        sprint_id: sprintId ? parseInt(sprintId, 10) : null,
        title: formData.title,
        description: formData.description || null,
        meeting_type: formData.meeting_type,
        start_time: new Date(formData.start_time).toISOString(),
        max_participants: formData.max_participants ? parseInt(formData.max_participants, 10) : null,
        passcode: formData.passcode || null,
        send_notifications: false,
      };

      if (editingMeeting) {
        await meetingAPI.updateMeeting(editingMeeting.id, data);
        if (recordingLink) {
          await meetingAPI.updateMeeting(editingMeeting.id, { recording_link: recordingLink });
        }
      } else {
        await meetingAPI.createMeeting(data);
      }

      setShowForm(false);
      setEditingMeeting(null);
      setFormData({ title: '', description: '', meeting_type: 'CUSTOM', start_time: '', max_participants: '', passcode: '' });
      setRecordingLink('');
      await loadMeetings();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi tạo/cập nhật cuộc họp';
      setError(message);
    }
  };

  const handleEdit = (meeting: Meeting) => {
    setEditingMeeting(meeting);
    setFormData({
      title: meeting.title,
      description: meeting.description || '',
      meeting_type: meeting.meeting_type,
      start_time: new Date(meeting.start_time).toISOString().slice(0, 16),
      max_participants: meeting.max_participants?.toString() || '',
      passcode: '',
    });
    setRecordingLink(meeting.recording_link || '');
    setShowForm(true);
  };

  const handleJoin = (meeting: Meeting) => {
    if (meeting.jitsi_room_url) {
      window.open(meeting.jitsi_room_url, '_blank');
    } else {
      setError('Phòng họp không khả dụng');
    }
  };

  const handleDelete = async (id: number) => {
    if (window.confirm('Bạn chắc chắn muốn xóa cuộc họp này?')) {
      try {
        await meetingAPI.deleteMeeting(id);
        await loadMeetings();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Lỗi xóa cuộc họp';
        setError(message);
      }
    }
  };

  const handleEndMeeting = async (id: number) => {
    if (window.confirm('Bạn chắc chắn muốn kết thúc cuộc họp này?')) {
      try {
        await meetingAPI.endMeeting(id);
        setError(null);
        await loadMeetings();
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Lỗi kết thúc cuộc họp';
        setError(message);
      }
    }
  };

  const handleAddParticipant = async (meetingId: number) => {
    if (!addParticipantUserId.trim()) {
      setError('Vui lòng nhập ID người dùng');
      return;
    }

    try {
      await meetingAPI.addParticipant(meetingId, parseInt(addParticipantUserId, 10), 'PARTICIPANT');
      setAddParticipantUserId('');
      await loadMeetings();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi thêm người tham gia';
      setError(message);
    }
  };

  const handleRecordingLinkClick = (recordingLink: string | null) => {
    if (recordingLink) {
      window.open(recordingLink, '_blank');
    }
  };

  const getStatusText = (status: string) => {
    const texts: Record<string, string> = {
      SCHEDULED: 'Lên Lịch',
      ONGOING: 'Đang Họp',
      COMPLETED: 'Đã Kết Thúc',
      CANCELLED: 'Hủy',
    };
    return texts[status] || status;
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('vi-VN');
  };

  return (
    <div className="meetings-page">
      {/* BREADCRUMB NAVIGATION */}
      <div style={{ padding: '16px 24px' }}>
        <p className="small text-muted" style={{ margin: 0, fontSize: '13px', color: '#9ca3af' }}>
          <span 
            onClick={() => navigate('/home')} 
            style={{ cursor: 'pointer', color: '#3b82f6', textDecoration: 'none' }}
          >
            Project Hub
          </span>
          {' / '}
          <span 
            onClick={() => navigate(`/projects/${projectId}`)} 
            style={{ cursor: 'pointer', color: '#3b82f6', textDecoration: 'none' }}
          >
            Projects
          </span>
          {sprintId && (
            <>
              {' / '}
              <span 
                onClick={() => navigate(`/projects/${projectId}/sprints`)} 
                style={{ cursor: 'pointer', color: '#3b82f6', textDecoration: 'none' }}
              >
                Sprints
              </span>
            </>
          )}
          {' / '}
          <strong style={{ color: '#1f2937', fontWeight: 600 }}>Meetings</strong>
        </p>
      </div>

      <div className="meetings-header">
        <div>
          <h2>Cuộc Họp</h2>
          {sprintId && <p style={{ fontSize: '14px', color: '#666' }}>Sprint #{sprintId}</p>}
        </div>
        <button
          className="btn-primary"
          onClick={() => {
            setEditingMeeting(null);
            setFormData({ title: '', description: '', meeting_type: 'CUSTOM', start_time: '', max_participants: '', passcode: '' });
            setRecordingLink('');
            setShowForm(true);
          }}
        >
          Tạo Cuộc Họp
        </button>
      </div>

      {error && <div className="error-message">{error}</div>}

      <div className="meetings-filters">
        {(['ALL', 'SCHEDULED', 'ONGOING', 'COMPLETED'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`filter-btn ${filter === f ? 'active' : ''}`}
          >
            {f === 'ALL' ? 'Tất Cả' : f === 'SCHEDULED' ? 'Lên Lịch' : f === 'ONGOING' ? 'Đang Họp' : 'Đã Kết Thúc'}
          </button>
        ))}
      </div>

      {showForm && (
        <div className="meetings-form-wrapper">
          <h3>{editingMeeting ? 'Cập Nhật Cuộc Họp' : 'Tạo Cuộc Họp'}</h3>
          <form onSubmit={handleSubmit} className="meeting-form">
            <div className="form-group">
              <label>Tên cuộc họp</label>
              <input
                type="text"
                name="title"
                placeholder="Tên cuộc họp"
                value={formData.title}
                onChange={handleInputChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Loại cuộc họp</label>
              <select
                name="meeting_type"
                value={formData.meeting_type}
                onChange={handleInputChange}
              >
                <option value="CUSTOM">Tùy chỉnh</option>
                <option value="SPRINT_SYNC">Sprint Sync</option>
                <option value="STANDUP">Standup</option>
                <option value="RETROSPECTIVE">Retrospective</option>
                <option value="PLANNING">Planning</option>
              </select>
            </div>
            <div className="form-group">
              <label>Mô tả</label>
              <textarea
                name="description"
                placeholder="Mô tả"
                value={formData.description}
                onChange={handleInputChange}
              />
            </div>
            <div className="form-group">
              <label>Thời gian bắt đầu</label>
              <input
                type="datetime-local"
                name="start_time"
                value={formData.start_time}
                onChange={handleInputChange}
                required
              />
            </div>
            <div className="form-group">
              <label>Số lượng tối đa</label>
              <input
                type="number"
                name="max_participants"
                placeholder="Số lượng tối đa (tùy chọn)"
                value={formData.max_participants}
                onChange={handleInputChange}
              />
            </div>
            <div className="form-group">
              <label>Mật khẩu</label>
              <input
                type="text"
                name="passcode"
                placeholder="Mật khẩu (tùy chọn)"
                value={formData.passcode}
                onChange={handleInputChange}
              />
            </div>
            {editingMeeting && (
              <div className="form-group form-full">
                <label>Link lưu trữ record</label>
                <input
                  type="url"
                  placeholder="Link lưu trữ record (tùy chọn)"
                  value={recordingLink}
                  onChange={(e) => setRecordingLink(e.target.value)}
                />
              </div>
            )}
            <div className="form-actions">
              <button type="submit" className="btn btn-submit">
                {editingMeeting ? 'Cập Nhật' : 'Tạo'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="btn btn-cancel"
              >
                Hủy
              </button>
            </div>
          </form>
        </div>
      )}

      {loading ? (
        <div className="empty-state">
          <p>Đang tải...</p>
        </div>
      ) : meetings.length === 0 ? (
        <div className="empty-state">
          <h3>Chưa có cuộc họp nào</h3>
          <p>Hãy tạo cuộc họp mới để bắt đầu</p>
        </div>
      ) : (
        <div className="meetings-list">
          {meetings.map((meeting) => (
            <div key={meeting.id} className="meeting-row">
              <div className="meeting-row-info">
                <h3 className="meeting-row-title">{meeting.title}</h3>
                <div className="meeting-row-details">
                  <div className="meeting-row-detail-item">
                    {meeting.meeting_type}
                  </div>
                  <div className="meeting-row-detail-item">
                    {formatDateTime(meeting.start_time)}
                  </div>
                  {meeting.max_participants && (
                    <div className="meeting-row-detail-item">
                      Participants: {meeting.participant_count || 0}/{meeting.max_participants}
                    </div>
                  )}
                  {meeting.passcode && (
                    <div className="meeting-row-detail-item" title="Passcode protected">
                      Protected
                    </div>
                  )}
                </div>
                {meeting.description && (
                  <div className="meeting-row-details" style={{ marginTop: '8px', fontSize: '13px', color: '#6b7280' }}>
                    {meeting.description}
                  </div>
                )}
              </div>

              <div className={`meeting-row-status status-${meeting.status.toLowerCase()}`}>
                <span className="status-badge" style={{
                  backgroundColor: meeting.status === 'SCHEDULED' ? '#dbeafe' :
                    meeting.status === 'ONGOING' ? '#fed7aa' :
                    meeting.status === 'COMPLETED' ? '#dcfce7' : '#fee2e2',
                  color: meeting.status === 'SCHEDULED' ? '#1e40af' :
                    meeting.status === 'ONGOING' ? '#92400e' :
                    meeting.status === 'COMPLETED' ? '#166534' : '#991b1b'
                }}>
                  {getStatusText(meeting.status)}
                </span>
              </div>

              <div className="meeting-row-actions">
                {(meeting.status === 'SCHEDULED' || meeting.status === 'ONGOING') && (
                  <button
                    onClick={() => handleJoin(meeting)}
                    className={`btn-action ${meeting.status === 'SCHEDULED' ? 'btn-join' : ''}`}
                    style={{
                      backgroundColor: meeting.status === 'SCHEDULED' ? '#dcfce7' : '#fed7aa',
                      color: meeting.status === 'SCHEDULED' ? '#16a34a' : '#92400e',
                    }}
                  >
                    {meeting.status === 'SCHEDULED' ? 'Vào Họp' : 'Tiếp Tục'}
                  </button>
                )}
                {meeting.recording_link && (
                  <button
                    onClick={() => handleRecordingLinkClick(meeting.recording_link)}
                    className="btn-action btn-recording-link"
                  >
                    Record
                  </button>
                )}
                {(meeting.status === 'SCHEDULED' || meeting.status === 'ONGOING') && (
                  <button
                    onClick={() => handleEndMeeting(meeting.id)}
                    className="btn-action"
                    style={{
                      backgroundColor: '#fee2e2',
                      color: '#991b1b',
                    }}
                  >
                    Kết Thúc
                  </button>
                )}
                <button
                  onClick={() => {
                    setSelectedMeetingForParticipants(meeting);
                    setShowParticipantsModal(true);
                  }}
                  className="btn-action"
                  style={{
                    backgroundColor: '#dbeafe',
                    color: '#1e40af',
                  }}
                >
                  Người ({meeting.participant_list?.length || 0})
                </button>
                <button
                  onClick={() => handleEdit(meeting)}
                  className="btn-action btn-edit"
                >
                  Sửa
                </button>
                <button
                  onClick={() => handleDelete(meeting.id)}
                  className="btn-action btn-delete"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PARTICIPANTS MODAL */}
      {showParticipantsModal && selectedMeetingForParticipants && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.5)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 1000,
        }}>
          <div style={{
            backgroundColor: 'white',
            borderRadius: '8px',
            padding: '24px',
            maxWidth: '500px',
            width: '90%',
            maxHeight: '80vh',
            overflow: 'auto',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h2 style={{ margin: 0, fontSize: '18px' }}>Người Tham Gia Cuộc Họp</h2>
              <button
                onClick={() => setShowParticipantsModal(false)}
                style={{
                  background: 'none',
                  border: 'none',
                  fontSize: '24px',
                  cursor: 'pointer',
                  color: '#666',
                }}
              >
                ✕
              </button>
            </div>

            {/* CURRENT PARTICIPANTS */}
            <div style={{ marginBottom: '20px' }}>
              <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>
                Danh Sách Người Tham Gia ({selectedMeetingForParticipants.participant_list?.length || 0})
              </h3>
              {selectedMeetingForParticipants.participant_list && selectedMeetingForParticipants.participant_list.length > 0 ? (
                <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                  {selectedMeetingForParticipants.participant_list.map((participant: any) => (
                    <div key={participant.id} style={{
                      padding: '10px',
                      borderBottom: '1px solid #e5e7eb',
                      fontSize: '14px',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                    }}>
                      <div>
                        <div style={{ fontWeight: 500 }}>{participant.username}</div>
                        <div style={{ fontSize: '12px', color: '#9ca3af' }}>{participant.email}</div>
                      </div>
                      <span style={{
                        padding: '4px 8px',
                        backgroundColor: participant.role === 'HOST' ? '#dcfce7' : '#e5e7eb',
                        color: participant.role === 'HOST' ? '#166534' : '#374151',
                        borderRadius: '4px',
                        fontSize: '12px',
                        fontWeight: 500,
                      }}>
                        {participant.role === 'HOST' ? 'Chủ Trì' : 'Tham Gia'}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <div style={{ padding: '10px', color: '#9ca3af', fontSize: '14px' }}>
                  Chưa có người tham gia
                </div>
              )}
            </div>

            {/* ADD PARTICIPANT SECTION - only for host/owner */}
            {selectedMeetingForParticipants.created_by === parseInt(localStorage.getItem('userId') || '0', 10) && (
              <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '16px' }}>
                <h3 style={{ fontSize: '14px', fontWeight: 600, marginBottom: '8px' }}>
                  Thêm Người Tham Gia
                </h3>
                <p style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px' }}>
                  * Chỉ chủ trì cuộc họp mới có thể thêm người tham gia
                </p>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="number"
                    placeholder="Nhập ID người dùng"
                    value={addParticipantUserId}
                    onChange={(e) => setAddParticipantUserId(e.target.value)}
                    style={{
                      flex: 1,
                      padding: '8px',
                      border: '1px solid #d1d5db',
                      borderRadius: '4px',
                      fontSize: '14px',
                    }}
                  />
                  <button
                    onClick={() => handleAddParticipant(selectedMeetingForParticipants.id)}
                    style={{
                      padding: '8px 12px',
                      backgroundColor: '#3b82f6',
                      color: 'white',
                      border: 'none',
                      borderRadius: '4px',
                      cursor: 'pointer',
                      fontSize: '14px',
                      fontWeight: 500,
                    }}
                  >
                    Thêm
                  </button>
                </div>
              </div>
            )}

            <button
              onClick={() => setShowParticipantsModal(false)}
              style={{
                width: '100%',
                marginTop: '16px',
                padding: '8px 16px',
                backgroundColor: '#e5e7eb',
                color: '#374151',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontSize: '14px',
                fontWeight: 500,
              }}
            >
              Đóng
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MeetingsPage;
