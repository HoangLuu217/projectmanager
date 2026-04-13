import React, { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { meetingAPI, Meeting } from '../api/meeting.api';
import MeetingFormModal, { MeetingFormData } from '../components/meetings/MeetingFormModal';
import AddParticipantModal, { User } from '../components/meetings/AddParticipantModal';
import ConfirmModal from '../components/ui/ConfirmModal';
import api from '../api/axiosInstance';
import { userService } from '../services/user.service';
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
  const [success, setSuccess] = useState<string | null>(null);
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);
  const [selectedMeetingForParticipants, setSelectedMeetingForParticipants] = useState<Meeting | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [pendingMeetingJoin, setPendingMeetingJoin] = useState<Meeting | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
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
    getCurrentUser();
    // Only reload on filter change, not auto-reload
  }, [projectId, sprintId]);

  useEffect(() => {
    loadMeetings();
  }, [filter]);

  // Reload meetings when currentUserId is first obtained
  useEffect(() => {
    if (currentUserId) {
      console.log('Current user ID loaded:', currentUserId);
      loadMeetings();
    }
  }, [currentUserId]);

  useEffect(() => {
    // Reload project members when modal opens
    if (showAddParticipantModal && projectMembers.length === 0) {
      console.log('Reloading project members...');
      loadProjectMembers();
    }
  }, [showAddParticipantModal]);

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

  const getCurrentUser = async () => {
    try {
      const user = await userService.getCurrentUser();
      if (user?.id) {
        setCurrentUserId(user.id);
      }
    } catch (err) {
      console.error('Failed to get current user:', err);
    }
  };

  const loadProjectMembers = async () => {
    try {
      // Load only project members
      const projectIdNum = parseInt(projectId, 10);
      const response = await api.get<{ success: boolean; data: any[] }>(
        `/projects/${projectIdNum}/members`
      );
      console.log('Project members API response:', response.data);
      if (response.data && Array.isArray(response.data)) {
        const members: User[] = response.data.map((member: any) => ({
          id: member.userId || member.user?.id,
          username: member.user?.username || member.username || member.email?.split('@')[0],
          full_name: member.user?.full_name || member.full_name,
          email: member.user?.email || member.email,
        }));
        console.log('Loaded project members:', members.length, members);
        setProjectMembers(members);
      } else if (response.data?.data && Array.isArray(response.data.data)) {
        // Fallback if response format is different
        const members: User[] = response.data.data.map((member: any) => ({
          id: member.userId || member.user?.id,
          username: member.user?.username || member.username || member.email?.split('@')[0],
          full_name: member.user?.full_name || member.full_name,
          email: member.user?.email || member.email,
        }));
        setProjectMembers(members);
      }
    } catch (err) {
      console.error('Error loading project members:', err);
      setProjectMembers([]);
    }
  };

  const handleFormSubmit = async (formData: MeetingFormData) => {
    try {
      setFormLoading(true);
      setError(null);

      // Ensure we have current user ID
      let userId = currentUserId;
      if (!userId) {
        try {
          const user = await userService.getCurrentUser();
          userId = user?.id;
          if (userId) {
            setCurrentUserId(userId);
          }
        } catch (err) {
          console.error('Failed to get current user:', err);
        }
      }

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
        const response = await meetingAPI.createMeeting(data);
        // Add current user as organizer/participant after creating meeting
        if (response?.data?.data?.id && userId) {
          try {
            await meetingAPI.addParticipant(response.data.data.id, userId, 'ORGANIZER');
          } catch (err) {
            console.error('Failed to add organizer to meeting:', err);
          }
        }
      }

      setShowFormModal(false);
      setEditingMeeting(null);
      await loadMeetings();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create/update meeting';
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

  const handlePasswordSubmit = () => {
    if (!pendingMeetingJoin) return;

    if (passwordInput !== pendingMeetingJoin.passcode) {
      setPasswordError('Incorrect password');
      return;
    }

    // Password correct, join meeting
    if (pendingMeetingJoin.jitsi_room_url) {
      window.open(pendingMeetingJoin.jitsi_room_url, '_blank');
      setShowPasswordModal(false);
      setPasswordInput('');
      setPendingMeetingJoin(null);
    } else {
      setPasswordError('Meeting room unavailable');
    }
  };

  const handleJoin = async (meeting: Meeting) => {
    // Check if current user is in participant list
    const isParticipant = isUserParticipant(meeting);
    console.log('Join clicked:', {
      meetingId: meeting.id,
      currentUserId,
      isParticipant,
      participantList: meeting.participant_list,
    });

    if (!isParticipant) {
      setError('You have not been added to this meeting');
      return;
    }

    // If meeting has passcode, show password modal
    if (meeting.passcode) {
      setPendingMeetingJoin(meeting);
      setShowPasswordModal(true);
      setPasswordInput('');
      setPasswordError(null);
    } else {
      // No passcode, join directly
      if (meeting.jitsi_room_url) {
        window.open(meeting.jitsi_room_url, '_blank');
      } else {
        setError('Meeting room unavailable');
      }
    }
  };

  const handleDelete = async (id: number) => {
    console.log('Delete button clicked for meeting:', id);
    setConfirmModal({
      isOpen: true,
      title: 'Delete Meeting',
      message: 'Are you sure you want to delete this meeting? This action cannot be undone.',
      isDangerous: true,
      loading: false,
      onConfirm: async () => {
        try {
          setConfirmModal((prev) => ({ ...prev, loading: true }));
          console.log('Confirming delete for meeting:', id);
          await meetingAPI.deleteMeeting(id);
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
          setSuccess('Meeting deleted successfully');
          setTimeout(() => setSuccess(null), 3000);
          await new Promise(resolve => setTimeout(resolve, 500));
          await loadMeetings();
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Failed to delete meeting';
          console.error('Delete error:', err);
          setError(message);
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        }
      },
    });
  };

  const handleEndMeeting = async (id: number) => {
    setConfirmModal({
      isOpen: true,
      title: 'End Meeting',
      message: 'Are you sure you want to end this meeting?',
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
          const message = err instanceof Error ? err.message : 'Failed to end meeting';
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
      SCHEDULED: 'Scheduled',
      ONGOING: 'Ongoing',
      COMPLETED: 'Completed',
      CANCELLED: 'Cancelled',
    };
    return texts[status] || status;
  };

  const formatDateTime = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleString('vi-VN');
  };

  const isUserParticipant = (meeting: Meeting): boolean => {
    if (!meeting.participant_list || !currentUserId) {
      return false;
    }
    return meeting.participant_list.some((p: any) => {
      const participantId = p.user_id || p.userId || p.user?.id;
      const matches = participantId === currentUserId;
      if (!matches) {
        console.log(`Comparing: participantId=${participantId} (${typeof participantId}) vs currentUserId=${currentUserId} (${typeof currentUserId})`);
      }
      return matches;
    });
  };

  return (
    <div className="meetings-page">
      {/* BREADCRUMB NAVIGATION */}
      <div style={{ padding: '16px 24px', borderRadius: '8px 8px 0 0', backgroundColor: '#f9fafb' }}>
        <p className="small text-muted" style={{ margin: 0, fontSize: '13px', color: '#9ca3af' }}>
          <span 
            onClick={() => navigate('/home')} 
            style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}
          >
            Project Hub
          </span>
          {' / '}
          <span 
            onClick={() => navigate(`/projects/${projectId}`)} 
            style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}
          >
            Projects
          </span>
          {sprintId && (
            <>
              {' / '}
              <span 
                onClick={() => navigate(`/projects/${projectId}/sprints`)} 
                style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}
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
          <h2>Meetings</h2>
          {sprintId && <p style={{ fontSize: '14px', color: '#666' }}>Sprint #{sprintId}</p>}
        </div>
        <button
          className="btn-primary"
          onClick={() => {
            setEditingMeeting(null);
            setShowFormModal(true);
          }}
        >
          Create Meeting
        </button>
      </div>

      {/* ERROR MESSAGE */}
      {error && (
        <div className="error-message">
          {error}
          <button onClick={() => setError(null)} style={{ marginLeft: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'inherit' }}>✕</button>
        </div>
      )}

      {/* SUCCESS MESSAGE */}
      {success && (
        <div style={{ 
          padding: '12px 16px', 
          marginBottom: '16px', 
          borderRadius: '6px', 
          background: '#dcfce7', 
          color: '#166534', 
          fontSize: '14px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center'
        }}>
          {success}
          <button onClick={() => setSuccess(null)} style={{ marginLeft: '8px', cursor: 'pointer', background: 'none', border: 'none', color: 'inherit' }}>✕</button>
        </div>
      )}

      {/* FILTERS */}
      <div className="meetings-filters">
        {(['ALL', 'SCHEDULED', 'ONGOING', 'COMPLETED'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`filter-btn ${filter === f ? 'active' : ''}`}
          >
            {f === 'ALL' ? 'All' : f === 'SCHEDULED' ? 'Scheduled' : f === 'ONGOING' ? 'Ongoing' : 'Completed'}
          </button>
        ))}
      </div>

      {/* CONTENT */}
      {loading ? (
        <div className="empty-state">
          <p>Loading...</p>
        </div>
      ) : meetings.length === 0 ? (
        <div className="empty-state">
          <h3>No meetings yet</h3>
          <p>Create a new meeting to get started</p>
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
                      Participants: {meeting.participant_count || 0}/{meeting.max_participants}
                    </div>
                  )}
                  {meeting.passcode && (
                    <div className="meeting-row-detail-item" title="Passcode protected">
                      Passcode Protected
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
                  title="Join meeting"
                  disabled={!isUserParticipant(meeting)}
                  style={{
                    opacity: isUserParticipant(meeting) ? 1 : 0.5,
                    cursor: isUserParticipant(meeting) ? 'pointer' : 'not-allowed',
                  }}
                >
                  Join
                </button>
              )}
                {meeting.recording_link && (
                  <button
                    onClick={() => handleRecordingLinkClick(meeting.recording_link)}
                    className="btn-action btn-recording-link"
                    title="View recording"
                  >
                    Recording
                  </button>
                )}
                {(meeting.status === 'SCHEDULED' || meeting.status === 'ONGOING') && (
                  <button
                    onClick={() => {
                      setSelectedMeetingForParticipants(meeting);
                      setShowAddParticipantModal(true);
                    }}
                    className="btn-action"
                    title="Manage participants"
                    style={{ fontSize: '12px' }}
                  >
                    Members ({meeting.participant_list?.length || 0})
                  </button>
                )}
                {meeting.status === 'ONGOING' && (
                  <button
                    onClick={() => handleEndMeeting(meeting.id)}
                    className="btn-action"
                    title="End meeting"
                  >
                    End
                  </button>
                )}
                <button
                  onClick={() => handleEdit(meeting)}
                  className="btn-action btn-edit"
                  title="Edit meeting"
                >
                  Edit
                </button>
                <button
                  onClick={() => handleDelete(meeting.id)}
                  className="btn-action btn-delete"
                  title="Delete meeting"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PASSWORD MODAL */}
      {showPasswordModal && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 3000,
          }}
          onClick={() => setShowPasswordModal(false)}
        >
          <div
            style={{
              backgroundColor: 'white',
              borderRadius: '8px',
              padding: '32px',
              maxWidth: '400px',
              width: '90%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 style={{ margin: '0 0 16px', fontSize: '18px', fontWeight: 600, color: '#1f2937' }}>
              Enter Passcode
            </h2>
            {passwordError && (
              <div style={{ padding: '8px 12px', marginBottom: '16px', borderRadius: '6px', background: '#fee2e2', color: '#dc2626', fontSize: '13px' }}>
                {passwordError}
              </div>
            )}
            <input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="Enter passcode"
              onKeyPress={(e) => {
                if (e.key === 'Enter') {
                  handlePasswordSubmit();
                }
              }}
              style={{
                width: '100%',
                padding: '8px 12px',
                borderRadius: '6px',
                border: '1px solid #d1d5db',
                fontSize: '14px',
                marginBottom: '16px',
                boxSizing: 'border-box',
              }}
            />
            <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setShowPasswordModal(false)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: '1px solid #d1d5db',
                  background: '#f3f4f6',
                  color: '#1f2937',
                  fontSize: '13px',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                Cancel
              </button>
              <button
                onClick={handlePasswordSubmit}
                style={{
                  padding: '8px 16px',
                  borderRadius: '6px',
                  border: 'none',
                  background: '#0f766e',
                  color: '#fff',
                  fontSize: '13px',
                  cursor: 'pointer',
                  fontWeight: 600,
                }}
              >
                Join
              </button>
            </div>
          </div>
        </div>
      )}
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
        onSuccess={async () => {
          await loadMeetings();
          setSuccess('Participant added successfully');
          setTimeout(() => setSuccess(null), 3000);
        }}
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
