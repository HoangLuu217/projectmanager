import { MeetingType, MeetingStatus } from '../models/meeting.model';

export class CreateMeetingDto {
  project_id: number;
  sprint_id?: number | null;
  title: string;
  description?: string | null;
  meeting_type: MeetingType;
  start_time: Date;
  max_participants?: number | null;
  passcode?: string | null;
  send_notifications?: boolean;
}

export class UpdateMeetingDto {
  title?: string;
  description?: string | null;
  meeting_type?: MeetingType;
  start_time?: Date;
  max_participants?: number | null;
  passcode?: string | null;
  send_notifications?: boolean;
  recording_link?: string | null;
}

export class MeetingResponseDto {
  id: number;
  project_id: number;
  sprint_id: number | null;
  created_by: number;
  organizer?: {
    id: number;
    full_name: string | null;
    email: string | null;
  } | null;
  title: string;
  description: string | null;
  meeting_type: MeetingType;
  status: MeetingStatus;
  start_time: Date;
  end_time: Date | null;
  duration_minutes: number | null;
  jitsi_room_url: string;
  jitsi_room_name: string;
  recording_link: string | null;
  max_participants: number | null;
  participant_count: number;
  participant_list?: any[];
  created_at: Date;
  updated_at: Date;
}

export class StartMeetingDto {
  meeting_id: number;
}

export class EndMeetingDto {
  meeting_id: number;
  end_time?: Date;
}

export class AddParticipantDto {
  user_id: number;
  role?: string;
}
