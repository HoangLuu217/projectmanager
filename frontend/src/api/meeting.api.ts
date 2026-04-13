import api from './axiosInstance';

export interface Meeting {
  id: number;
  project_id: number;
  sprint_id: number | null;
  created_by: number;
  title: string;
  description: string | null;
  meeting_type: 'SPRINT_SYNC' | 'STANDUP' | 'RETROSPECTIVE' | 'PLANNING' | 'CUSTOM';
  status: 'SCHEDULED' | 'ONGOING' | 'COMPLETED' | 'CANCELLED';
  start_time: string;
  end_time: string | null;
  duration_minutes: number | null;
  jitsi_room_url: string;
  jitsi_room_name: string;
  recording_link: string | null;
  max_participants: number | null;
  participant_count: number;
  participant_list?: any[];
  organizer?: { id: number; full_name: string | null; email: string | null } | null;
  passcode: string | null;
  created_at: string;
  updated_at: string;
}

export interface MeetingParticipant {
  id: number;
  user_id: number;
  username: string;
  email: string;
  avatar?: string;
  role: 'HOST' | 'MODERATOR' | 'PARTICIPANT';
  joined_at: string | null;
  left_at: string | null;
  duration_seconds: number | null;
  had_camera?: boolean;
  had_microphone?: boolean;
}

export const meetingAPI = {
  /**
   * Create a new meeting
   */
  createMeeting: (data: any) =>
    api.post<{ success: boolean; data: Meeting }>('/meetings', data),

  /**
   * Get meeting by ID
   */
  getMeeting: (id: number) =>
    api.get<{ success: boolean; data: Meeting }>(`/meetings/${id}`),

  /**
   * Get all meetings for a project
   */
  getMeetingsByProject: (projectId: number) =>
    api.get<{ success: boolean; data: Meeting[] }>(`/meetings/project/${projectId}`),

  /**
   * Get all meetings for a sprint
   */
  getMeetingsBySprint: (sprintId: number) =>
    api.get<{ success: boolean; data: Meeting[] }>(`/meetings/sprint/${sprintId}`),

  /**
   * Update meeting
   */
  updateMeeting: (id: number, data: any) =>
    api.put<{ success: boolean; data: Meeting }>(`/meetings/${id}`, data),

  /**
   * Start meeting
   */
  startMeeting: (id: number) =>
    api.post<{ success: boolean; data: Meeting }>(`/meetings/${id}/start`, {}),

  /**
   * End meeting
   */
  endMeeting: (id: number) =>
    api.post<{ success: boolean; data: Meeting }>(`/meetings/${id}/end`, {}),

  /**
   * Get meeting join link with JWT token
   */
  getMeetingJoinLink: (id: number) =>
    api.get<{
      success: boolean;
      data: {
        meeting_id: number;
        join_url: string;
        room_name: string;
        is_moderator: boolean;
      };
    }>(`/meetings/${id}/join-link`),

  /**
   * Add participant to meeting
   */
  addParticipant: (id: number, userId: number, role?: string) =>
    api.post<{ success: boolean; data: MeetingParticipant[] }>(
      `/meetings/${id}/participants`,
      { user_id: userId, role }
    ),

  /**
   * Get meeting participants
   */
  getParticipants: (id: number) =>
    api.get<{ success: boolean; data: MeetingParticipant[] }>(`/meetings/${id}/participants`),

  /**
   * Remove participant from meeting
   */
  removeParticipant: (id: number, participantId: number) =>
    api.post<{ success: boolean; data: MeetingParticipant[] }>(
      `/meetings/${id}/participants/remove`,
      { participant_id: participantId }
    ),

  /**
   * Delete meeting
   */
  deleteMeeting: (id: number) =>
    api.delete<{ success: boolean; message: string }>(`/meetings/${id}`),
};
