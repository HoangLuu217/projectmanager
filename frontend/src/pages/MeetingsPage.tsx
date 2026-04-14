import React, { useState, useEffect, useMemo } from 'react';
import { AxiosError } from 'axios';
import { useParams, useNavigate } from 'react-router-dom';
import { meetingAPI, Meeting } from '../api/meeting.api';
import MeetingFormModal, { MeetingFormData } from '../components/meetings/MeetingFormModal';
import AddParticipantModal, { User } from '../components/meetings/AddParticipantModal';
import ConfirmModal from '../components/ui/ConfirmModal';
import api from '../api/axiosInstance';
import { userService } from '../services/user.service';
import { usePageCache } from '../hooks/usePageCache';
import '../styles/meetings.css';

type ProjectMemberForMeeting = User & {
  role?: string | null;
};

// ============================================================================
// MAIN PAGE COMPONENT
// ============================================================================
const MeetingsPage: React.FC = () => {
  const { projectId, sprintId } = useParams<{ projectId: string; sprintId?: string }>();
  const navigate = useNavigate();
  
  // ✅ Cache meetings and members data with 5 minute TTL
  const meetingCache = usePageCache(`meeting-project-${projectId}-sprint-${sprintId}`, {
    initialData: [],
    ttl: 5 * 60 * 1000 // 5 minutes
  });

  const memberCache = usePageCache(`meeting-members-project-${projectId}`, {
    initialData: [],
    ttl: 5 * 60 * 1000 // 5 minutes
  });

  const userCache = usePageCache(`meeting-current-user`, {
    initialData: null,
    ttl: 15 * 60 * 1000 // 15 minutes
  });

  const [meetings, setMeetings] = useState<Meeting[]>(meetingCache.getCachedData() || []);
  const [projectMembers, setProjectMembers] = useState<ProjectMemberForMeeting[]>(memberCache.getCachedData() || []);
  const [loading, setLoading] = useState(false);
  const [formLoading, setFormLoading] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingMeeting, setEditingMeeting] = useState<Meeting | null>(null);
  const [filter, setFilter] = useState<'ALL' | 'SCHEDULED' | 'ONGOING' | 'COMPLETED'>('ALL');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [showAddParticipantModal, setShowAddParticipantModal] = useState(false);
  const [selectedMeetingForParticipants, setSelectedMeetingForParticipants] = useState<Meeting | null>(null);
  const [viewingMeeting, setViewingMeeting] = useState<Meeting | null>(null);
  const [currentUserId, setCurrentUserId] = useState<number | null>(userCache.getCachedData() || null);
  const [openActionMenuId, setOpenActionMenuId] = useState<number | null>(null);
  const [nowMs, setNowMs] = useState<number>(Date.now());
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

  const isOwnerOrMentorRole = (role: unknown) =>
    ['owner', 'mentor'].includes(String(role || '').toLowerCase());

  const getProjectMemberUserId = (member: any): number | null => {
    const userId = member?.userId ?? member?.user_id ?? member?.user?.id ?? member?.id;
    return typeof userId === 'number' ? userId : null;
  };

  const mapToProjectMembers = (rawMembers: any[]): ProjectMemberForMeeting[] =>
    rawMembers
      .map((member: any) => ({
        id: getProjectMemberUserId(member) || 0,
        username: member.user?.username || member.username || member.email?.split('@')[0],
        full_name: member.user?.full_name || member.full_name,
        email: member.user?.email || member.email,
        role: member.role || member.project_role || member.projectRole || member.memberRole || null,
      }))
      .filter((member) => member.id > 0);

  const canManageMeeting = useMemo(() => {
    if (!currentUserId) return false;
    const currentMembership = projectMembers.find((member) => member.id === currentUserId);
    return isOwnerOrMentorRole(currentMembership?.role);
  }, [projectMembers, currentUserId]);

  useEffect(() => {
    // ✅ Consolidated initial load: all data at once, with caching
    const initializeData = async () => {
      try {
        setLoading(true);
        
        // Check cache first
        const cachedMeetings = meetingCache.getCachedData();
        const cachedMembers = memberCache.getCachedData() as ProjectMemberForMeeting[] | null;
        const cachedUser = userCache.getCachedData();
        const shouldFetchMembers =
          !cachedMembers ||
          cachedMembers.length === 0 ||
          !cachedMembers.some((member) => Boolean(member.role));
        
        // Load all data in parallel only if cache is empty
        const [meetingsRes, membersRes, userRes] = await Promise.all([
          !cachedMeetings || cachedMeetings.length === 0 
            ? (sprintId 
                ? meetingAPI.getMeetingsBySprint(parseInt(sprintId, 10))
                : meetingAPI.getMeetingsByProject(parseInt(projectId, 10)))
            : Promise.resolve(null),
          shouldFetchMembers
            ? api.get<{ success: boolean; data: any[] }>(`/projects/${parseInt(projectId, 10)}/members`)
            : Promise.resolve(null),
          !cachedUser
            ? userService.getCurrentUser()
            : Promise.resolve(null)
        ]);

        // Process meetings
        let filteredMeetings = cachedMeetings && cachedMeetings.length > 0 ? cachedMeetings : meetingsRes?.data?.data || [];
        if (filter !== 'ALL') {
          filteredMeetings = filteredMeetings.filter((m: Meeting) => m.status === filter);
        }
        setMeetings(filteredMeetings);
        if (meetingsRes) meetingCache.setData(filteredMeetings); // Update cache if fetched

        // Process members
        let processedMembers: ProjectMemberForMeeting[] = [];
        if (cachedMembers && cachedMembers.length > 0) {
          processedMembers = cachedMembers;
        } else if (membersRes?.data) {
          const memberData = membersRes.data;
          if (Array.isArray(memberData)) {
            processedMembers = mapToProjectMembers(memberData);
          } else if (memberData?.data && Array.isArray(memberData.data)) {
            processedMembers = mapToProjectMembers(memberData.data);
          }
          memberCache.setData(processedMembers); // Update cache if fetched
        }
        setProjectMembers(processedMembers);

        // Process user
        let userId = cachedUser;
        if (!userId && userRes?.id) {
          userId = userRes.id;
          userCache.setData(userId); // Update cache if fetched
        }
        if (userId) {
          setCurrentUserId(userId);
        }

        setError(null);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load data';
        setError(message);
        console.error('Error during initialization:', err);
      } finally {
        setLoading(false);
      }
    };

    initializeData();
  }, [projectId, sprintId, filter]);

  // ✅ Consolidated useEffect: only reload meetings on filter change
  // No need to reload members or user on state changes
  useEffect(() => {
    if (currentUserId && meetings.length > 0) {
      // Member cache is already loaded, no need to reload
      console.log('Data already cached, skipping redundant API calls');
    }
  }, [currentUserId, meetings.length]);

  useEffect(() => {
    const handleDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (!target.closest('.meeting-actions-menu')) {
        setOpenActionMenuId(null);
      }
    };

    document.addEventListener('click', handleDocumentClick);
    return () => {
      document.removeEventListener('click', handleDocumentClick);
    };
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 30000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const loadMeetings = async () => {
    try {
      setLoading(true);
      setError(null);
      
      // Check cache first
      if (meetingCache.hasCachedData) {
        console.log('📦 Loading meetings from cache');
        const cachedData = meetingCache.getCachedData() as Meeting[];
        let filteredMeetings = cachedData;
        if (filter !== 'ALL') {
          filteredMeetings = filteredMeetings.filter((m: Meeting) => m.status === filter);
        }
        setMeetings(filteredMeetings);
        return;
      }

      // Load from API if cache is empty or expired
      console.log('📡 Loading meetings from API');
      let response;

      if (sprintId) {
        response = await meetingAPI.getMeetingsBySprint(parseInt(sprintId, 10));
      } else {
        response = await meetingAPI.getMeetingsByProject(parseInt(projectId, 10));
      }

      let filteredMeetings = response.data.data;
      setMeetings(filteredMeetings);
      meetingCache.setData(filteredMeetings); // ✅ Update cache
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load meetings';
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
        const members = mapToProjectMembers(response.data);
        console.log('Loaded project members:', members.length, members);
        setProjectMembers(members);
      } else if (response.data?.data && Array.isArray(response.data.data)) {
        // Fallback if response format is different
        const members = mapToProjectMembers(response.data.data);
        setProjectMembers(members);
      }
    } catch (err) {
      console.error('Error loading project members:', err);
      setProjectMembers([]);
    }
  };

  const handleFormSubmit = async (formData: MeetingFormData) => {
    try {
      if (!canManageMeeting) {
        setError('Only project owner or mentor can perform this action');
        return;
      }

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
        send_notifications: true,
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
      meetingCache.clearCache(); // ✅ Clear cache after creating/updating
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
    if (!canManageMeeting) {
      setError('Only project owner or mentor can perform this action');
      return;
    }

    setEditingMeeting(meeting);
    setShowFormModal(true);
  };

  const handleView = (meeting: Meeting) => {
    if (!canManageMeeting) {
      setError('Only project owner or mentor can perform this action');
      return;
    }

    setViewingMeeting(meeting);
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

    // Join directly
    if (meeting.jitsi_room_url) {
      window.open(meeting.jitsi_room_url, '_blank');
    } else {
      setError('Meeting room unavailable');
    }
  };

  const handleDelete = async (id: number) => {
    if (!canManageMeeting) {
      setError('Only project owner or mentor can perform this action');
      return;
    }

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
          meetingCache.clearCache(); // ✅ Clear cache after deleting
          await loadMeetings();
        } catch (err) {
          let message = 'Failed to delete meeting';
          
          // Extract error message from Axios response if available
          if (err instanceof Error) {
            const axiosError = err as AxiosError<{ message?: string }>;
            if (axiosError.response?.data?.message) {
              message = axiosError.response.data.message;
            } else {
              message = err.message;
            }
          }
          
          console.error('Delete error:', err);
          setError(message);
          setConfirmModal({ isOpen: false, title: '', message: '', onConfirm: () => {} });
        }
      },
    });
  };

  const handleEndMeeting = async (id: number) => {
    if (!canManageMeeting) {
      setError('Only project owner or mentor can perform this action');
      return;
    }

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
          meetingCache.clearCache(); // ✅ Clear cache after ending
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

  const getTimeUntilStart = (startTime: string, status: Meeting['status']) => {
    if (status === 'COMPLETED' || status === 'CANCELLED') {
      return '-';
    }

    const diffMs = new Date(startTime).getTime() - nowMs;
    if (diffMs <= 0) {
      return 'Started';
    }

    const totalMinutes = Math.floor(diffMs / 60000);
    const days = Math.floor(totalMinutes / (24 * 60));
    const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
    const minutes = totalMinutes % 60;

    if (days > 0) return `${days}d ${hours}h`;
    if (hours > 0) return `${hours}h ${minutes}m`;
    return `${minutes}m`;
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
      {sprintId && (
        <div className="meetings-header">
          <div className="meetings-header-actions">
            <p style={{ fontSize: '14px', color: '#666' }}>Sprint #{sprintId}</p>
          </div>
        </div>
      )}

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
        <div className="meetings-filter-tabs">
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
        {canManageMeeting && (
          <button
            className="btn-primary meetings-filters-create"
            onClick={() => {
              setEditingMeeting(null);
              setShowFormModal(true);
            }}
          >
            Create Meeting
          </button>
        )}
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
          <div className="meetings-table-wrap">
            <table className="meetings-table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Type</th>
                  <th>Start time</th>
                  <th>Starts in</th>
                  <th>Participants</th>
                  <th>Status</th>
                  <th className="actions-col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {meetings.map((meeting) => (
                  <tr key={meeting.id}>
                    <td>
                      <div className="meeting-cell-title">{meeting.title}</div>
                      {meeting.description && (
                        <div className="meeting-cell-description">{meeting.description}</div>
                      )}
                    </td>
                    <td>{meeting.meeting_type}</td>
                    <td>{formatDateTime(meeting.start_time)}</td>
                    <td>{getTimeUntilStart(meeting.start_time, meeting.status)}</td>
                    <td>
                      {meeting.max_participants
                        ? `${meeting.participant_count || 0}/${meeting.max_participants}`
                        : meeting.participant_count || 0}
                    </td>
                    <td>
                      <span className={`status-badge status-${meeting.status.toLowerCase()}`}>
                        {getStatusText(meeting.status)}
                      </span>
                    </td>
                    <td>
                      <div className="meeting-row-actions">
                        {(meeting.status === 'SCHEDULED' || meeting.status === 'ONGOING') && isUserParticipant(meeting) && (
                          <button
                            type="button"
                            onClick={() => handleJoin(meeting)}
                            className="btn-action btn-join"
                            title="Join meeting"
                          >
                            Join
                          </button>
                        )}
                        {meeting.recording_link && (
                          <button
                            type="button"
                            onClick={() => handleRecordingLinkClick(meeting.recording_link)}
                            className="btn-action btn-recording-link"
                            title="View recording"
                          >
                            Recording
                          </button>
                        )}
                        {canManageMeeting && (
                          <div className="meeting-actions-menu">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                setOpenActionMenuId((prev) => (prev === meeting.id ? null : meeting.id));
                              }}
                              className="btn-action btn-more"
                              title="More actions"
                              aria-haspopup="menu"
                              aria-expanded={openActionMenuId === meeting.id}
                            >
                              <i className="bi bi-three-dots-vertical" aria-hidden="true" />
                            </button>
                            {openActionMenuId === meeting.id && (
                              <div className="meeting-actions-dropdown" role="menu">
                                <button
                                  type="button"
                                  className="meeting-actions-dropdown-item"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    handleView(meeting);
                                  }}
                                >
                                  View
                                </button>
                                {(meeting.status === 'SCHEDULED' || meeting.status === 'ONGOING') && (
                                  <button
                                    type="button"
                                    className="meeting-actions-dropdown-item"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      setSelectedMeetingForParticipants(meeting);
                                      setShowAddParticipantModal(true);
                                    }}
                                  >
                                    Add member
                                  </button>
                                )}
                                {meeting.status === 'ONGOING' && (
                                  <button
                                    type="button"
                                    className="meeting-actions-dropdown-item"
                                    onClick={() => {
                                      setOpenActionMenuId(null);
                                      handleEndMeeting(meeting.id);
                                    }}
                                  >
                                    End
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="meeting-actions-dropdown-item"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    handleEdit(meeting);
                                  }}
                                >
                                  Edit
                                </button>
                                <button
                                  type="button"
                                  className="meeting-actions-dropdown-item danger"
                                  onClick={() => {
                                    setOpenActionMenuId(null);
                                    handleDelete(meeting.id);
                                  }}
                                >
                                  Delete
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {viewingMeeting && (
        <div className="meeting-view-modal-overlay" onClick={() => setViewingMeeting(null)}>
          <div className="meeting-view-modal" onClick={(event) => event.stopPropagation()}>
            <div className="meeting-view-modal-header">
              <h3>Meeting Details</h3>
              <button
                type="button"
                className="meeting-view-close"
                onClick={() => setViewingMeeting(null)}
                aria-label="Close view details"
              >
                x
              </button>
            </div>

            <div className="meeting-view-grid">
              <div className="meeting-view-item">
                <span className="meeting-view-label">Title</span>
                <span className="meeting-view-value">{viewingMeeting.title}</span>
              </div>
              <div className="meeting-view-item">
                <span className="meeting-view-label">Type</span>
                <span className="meeting-view-value">{viewingMeeting.meeting_type}</span>
              </div>
              <div className="meeting-view-item">
                <span className="meeting-view-label">Status</span>
                <span className="meeting-view-value">{getStatusText(viewingMeeting.status)}</span>
              </div>
              <div className="meeting-view-item">
                <span className="meeting-view-label">Start Time</span>
                <span className="meeting-view-value">{formatDateTime(viewingMeeting.start_time)}</span>
              </div>
              <div className="meeting-view-item">
                <span className="meeting-view-label">End Time</span>
                <span className="meeting-view-value">
                  {viewingMeeting.end_time ? formatDateTime(viewingMeeting.end_time) : 'Not ended yet'}
                </span>
              </div>
              <div className="meeting-view-item">
                <span className="meeting-view-label">Participants</span>
                <span className="meeting-view-value">
                  {viewingMeeting.max_participants
                    ? `${viewingMeeting.participant_count || 0}/${viewingMeeting.max_participants}`
                    : viewingMeeting.participant_count || 0}
                </span>
              </div>
              <div className="meeting-view-item meeting-view-item-full">
                <span className="meeting-view-label">Description</span>
                <span className="meeting-view-value">{viewingMeeting.description || 'No description'}</span>
              </div>
              <div className="meeting-view-item meeting-view-item-full">
                <span className="meeting-view-label">Room Link</span>
                {viewingMeeting.jitsi_room_url ? (
                  <a
                    href={viewingMeeting.jitsi_room_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="meeting-view-link"
                  >
                    Open meeting room
                  </a>
                ) : (
                  <span className="meeting-view-value">No room link</span>
                )}
              </div>
              <div className="meeting-view-item meeting-view-item-full">
                <span className="meeting-view-label">Recording Link</span>
                {viewingMeeting.recording_link ? (
                  <a
                    href={viewingMeeting.recording_link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="meeting-view-link"
                  >
                    Open recording
                  </a>
                ) : (
                  <span className="meeting-view-value">No recording link</span>
                )}
              </div>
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
        projectId={parseInt(projectId, 10)}
        meetingId={selectedMeetingForParticipants?.id || 0}
        currentParticipants={selectedMeetingForParticipants?.participant_list || []}
        availableUsers={projectMembers}
        onClose={() => {
          setShowAddParticipantModal(false);
          setSelectedMeetingForParticipants(null);
        }}
        onSuccess={async () => {
          // Reload meetings and update selectedMeetingForParticipants with fresh data
          await loadMeetings();
          if (selectedMeetingForParticipants) {
            try {
              const updatedMeeting = await meetingAPI.getMeeting(selectedMeetingForParticipants.id);
              if (updatedMeeting?.data?.data) {
                setSelectedMeetingForParticipants(updatedMeeting.data.data);
              }
            } catch (err) {
              console.error('Failed to refresh meeting data:', err);
            }
          }
          setSuccess('Participant list updated');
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
        confirmText="Confirm"
        cancelText="Cancel"
      />
    </div>
  );
};

export default MeetingsPage;
