import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { meetingAPI, Meeting } from '../api/meeting.api';
import MeetingFormModal, { MeetingFormData } from '../components/meetings/MeetingFormModal';
import AddParticipantModal, { User } from '../components/meetings/AddParticipantModal';
import ConfirmModal from '../components/ui/ConfirmModal';
import api from '../api/axiosInstance';
import '../styles/meetings.css';

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================
const MeetingsPage: React.FC = () => {
  const { projectId, sprintId } = useParams<{ projectId: string; sprintId?: string }>();
  const navigate = useNavigate();
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [projectMembers, setProjectMembers] = useState<User[]>([]);
  const [loading, setLoading] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'SCHEDULED' | 'ONGOING' | 'COMPLETED'>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);
  const [selectedMeetingForParticipants, setSelectedMeetingForParticipants] = useState<Meeting | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    onConfirm: () => void;
    isDangerous?: boolean;
    loading?: boolean;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });

  if (!projectId) {
    return <div className="page-shell"><p>Error: Project ID not found</p></div>;
  }

  useEffect(() => {
    loadMeetings();
    loadProjectMembers();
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

  const loadProjectMembers = async () => {
    try {
      const response = await api.get<{ success: boolean; data: any[] }>(`/projects/${projectId}/members`);
      if (response.data.data) {
        const members: User[] = response.data.data.map((member: any) => ({
          id: member.user_id,
          username: member.username,
          full_name: member.full_name,
          email: member.email,
        }));
        setProjectMembers(members);
      }
    } catch (err) {
      console.error('Error loading project members:', err);
    }
  };

  const handleFormSubmit = async (formData: MeetingFormData) => {
    try {
      setFormLoading(true);
      setError(null);

      const data: any = {
        project_id: parseInt(projectId, 10),
        sprint_id: sprintId ? parseInt(sprintId, 10) : null,
        title: formData.title,
        description: formData.description || null,
        meeting_type: formData.meeting_type,
        start_time: new Date(formData.start_time).toISOString(),
        max_participants: formData.max_participants ? parseInt(formData.max_participants, 10) : null,
        passcode: formData.passcode || null,
        send_notifications: true, // SEND NOTIFICATIONS when creating meeting
      };

      if (editingMeeting) {
        await meetingAPI.updateMeeting(editingMeeting.id, data);
        if (formData.recording_link) {
          await meetingAPI.updateMeeting(editingMeeting.id, { recording_link: formData.recording_link });
        }
      } else {
        await meetingAPI.createMeeting(data);
      }

      setShowFormModal(false);
      setEditingMeeting(null);
      await loadMeetings();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Lỗi tạo/cập nhật cuộc họp';
      setError(message);
      throw err;
    } finally {
      setFormLoading(false);
    }
  };

  const handleEdit = (meeting: Meeting) => {
    setEditingMeeting(meeting);
    setShowFormModal(true);
  };

  const handleJoin = (meeting: Meeting) => {
    if (meeting.jitsi_room_url) {
      window.open(meeting.jitsi_room_url, '_blank');
    } else {
      setError('Phòng họp không khả dụng');
    }
  };

  const handleDelete = async (id: number) => {
    setConfirmModal({
      isOpen: true,
      title: 'Xóa Cuộc Họp',
      message: 'Bạn chắc chắn muốn xóa cuộc họp này? Hành động này không thể hoàn tác.',
      isDangerous: true,
      loading: false,
      onConfirm: async () => {
        try {
          setConfirmModal((prev) => ({ ...prev, loading: true }));
          await meetingAPI.deleteMeeting(id);
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
          await loadMeetings();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Lỗi xóa cuộc họp';
          setError(message);
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        }
      },
    });
  };

  const handleEndMeeting = async (id: number) => {
    setConfirmModal({
      isOpen: true,
      title: 'Kết Thúc Cuộc Họp',
      message: 'Bạn chắc chắn muốn kết thúc cuộc họp này?',
      isDangerous: true,
      loading: false,
      onConfirm: async () => {
        try {
          setConfirmModal((prev) => ({ ...prev, loading: true }));
          await meetingAPI.endMeeting(id);
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
          setError(null);
          await loadMeetings();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Lỗi kết thúc cuộc họp';
          setError(message);
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        }
      },
    });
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
            style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 500 }}
          >
            Project Hub
          </span>
          {' / '}
          <span 
            onClick={() => navigate(`/projects/${projectId}`)} 
            style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 500 }}
          >
            Projects
          </span>
          {sprintId && (
            <>
              {' / '}
              <span 
                onClick={() => navigate(`/projects/${projectId}/sprints`)} 
                style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 500 }}
              >
                Sprints
              </span>
            </>
          )}
          {' / '}
          <strong style={{ color: '#1f2937', fontWeight: 600 }}>Meetings</strong>
        </p>
      </div>

      {/* HEADER */}
      <div className="meetings-header">
        <div>
          <h2>Cuộc Họp</h2>
          {sprintId && <p style={{ fontSize: '14px', color: '#666' }}>Sprint #{sprintId}</p>}
        </div>
        <button
          className="btn-primary"
          onClick={() => {
            setEditingMeeting(null);
            setShowFormModal(true);
          }}
        >
          Tạo Cuộc Họp
        </button>
      </div>

      {/* ERROR MESSAGE */}
      {error && <div className="error-message">{error}</div>}

      {/* FILTERS */}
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

      {/* CONTENT */}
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
              {/* Meeting Info */}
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
                      Người: {meeting.participant_count || 0}/{meeting.max_participants}
                    </div>
                  )}
                  {meeting.passcode && (
                    <div className="meeting-row-detail-item" title="Passcode protected">
                      🔐 Bảo mật
                    </div>
                  )}
                </div>
                {meeting.description && (
                  <div className="meeting-row-details" style={{ marginTop: '8px', fontSize: '13px', color: '#6b7280' }}>
                    {meeting.description}
                  </div>
                )}
              </div>

              {/* Status */}
              <div className={`meeting-row-status status-${meeting.status.toLowerCase()}`}>
                <span className="status-badge">
                  {getStatusText(meeting.status)}
                </span>
              </div>

              {/* Actions */}
              <div className="meeting-row-actions">
                {(meeting.status === 'SCHEDULED' || meeting.status === 'ONGOING') && (
                  <button
                    onClick={() => handleJoin(meeting)}
                    className="btn-action btn-join"
                    title="Tham gia cuộc họp"
                  >
                    {meeting.status === 'SCHEDULED' ? 'Vào' : 'Tiếp Tục'}
                  </button>
                )}
                {meeting.recording_link && (
                  <button
                    onClick={() => handleRecordingLinkClick(meeting.recording_link)}
                    className="btn-action btn-recording-link"
                    title="Xem record"
                  >
                    Record
                  </button>
                )}
                <button
                  onClick={() => {
                    setSelectedMeetingForParticipants(meeting);
                    setShowAddParticipantModal(true);
                  }}
                  className="btn-action"
                  title="Thêm người tham gia"
                >
                  +Người ({meeting.participant_list?.length || 0})
                </button>
                {(meeting.status === 'SCHEDULED' || meeting.status === 'ONGOING') && (
                  <button
                    onClick={() => handleEndMeeting(meeting.id)}
                    className="btn-action"
                    title="Kết thúc cuộc họp"
                  >
                    Kết Thúc
                  </button>
                )}
                <button
                  onClick={() => handleEdit(meeting)}
                  className="btn-action btn-edit"
                  title="Sửa cuộc họp"
                >
                  Sửa
                </button>
                <button
                  onClick={() => handleDelete(meeting.id)}
                  className="btn-action btn-delete"
                  title="Xóa cuộc họp"
                >
                  Xóa
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* FORM MODAL */}
      <MeetingFormModal
        isOpen={showFormModal}
        isEditing={editingMeeting !== null}
        initialData={editingMeeting ? {
          title: editingMeeting.title,
          description: editingMeeting.description || '',
          meeting_type: editingMeeting.meeting_type,
          start_time: new Date(editingMeeting.start_time).toISOString().slice(0, 16),
          max_participants: editingMeeting.max_participants?.toString() || '',
          passcode: '',
          recording_link: editingMeeting.recording_link || '',
        } : undefined}
        onClose={() => {
          setShowFormModal(false);
          setEditingMeeting(null);
        }}
        onSubmit={handleFormSubmit}
        loading={formLoading}
      />

      {/* ADD PARTICIPANT MODAL */}
      <AddParticipantModal
        isOpen={showAddParticipantModal}
        meetingId={selectedMeetingForParticipants?.id || 0}
        currentParticipants={selectedMeetingForParticipants?.participant_list || []}
        availableUsers={projectMembers}
        onClose={() => {
          setShowAddParticipantModal(false);
          setSelectedMeetingForParticipants(null);
        }}
        onSuccess={loadMeetings}
      />

      {/* CONFIRM MODAL */}
      <ConfirmModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        isDangerous={confirmModal.isDangerous}
        loading={confirmModal.loading}
        onConfirm={confirmModal.onConfirm}
        onCancel={() => {
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        }}
        confirmText="Xác Nhận"
        cancelText="Hủy"
      />
    </div>
  );
};

export default MeetingsPage;
