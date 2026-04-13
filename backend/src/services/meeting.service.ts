import { AppDataSource } from '../config/database';
import { Meeting, MeetingStatus, MeetingType } from '../models/meeting.model';
import { MeetingParticipant, ParticipantRole } from '../models/meeting-participant.model';
import { CreateMeetingDto, UpdateMeetingDto, MeetingResponseDto } from '../dtos/meeting.dto';
import { generateJitsiToken } from '../utils/jitsi.utils';
import { notificationService } from './notification.service';
import { NotificationType } from '../models/notification.model';
import { User } from '../models/user.model';
import { Project } from '../models/project.model';
import { ProjectMember } from '../models/project-member.model';
import { v4 as uuidv4 } from 'uuid';

export class MeetingService {
  private meetingRepository = AppDataSource.getRepository(Meeting);
  private participantRepository = AppDataSource.getRepository(MeetingParticipant);
  private userRepository = AppDataSource.getRepository(User);
  private projectRepository = AppDataSource.getRepository(Project);
  private projectMemberRepository = AppDataSource.getRepository(ProjectMember);

  /**
   * Create a new meeting
   */
  async createMeeting(
    dto: CreateMeetingDto,
    userId: number
  ): Promise<MeetingResponseDto> {
    const roomName = `${dto.project_id}-${Date.now()}-${uuidv4().substring(0, 8)}`;
    const jitsiRoomUrl = `https://meet.jit.si/${roomName}`;

    const meeting = this.meetingRepository.create({
      project_id: dto.project_id,
      sprint_id: dto.sprint_id || null,
      created_by: userId,
      title: dto.title,
      description: dto.description || null,
      meeting_type: dto.meeting_type,
      status: MeetingStatus.SCHEDULED,
      start_time: new Date(dto.start_time),
      jitsi_room_url: jitsiRoomUrl,
      jitsi_room_name: roomName,
      recording_link: null,
      max_participants: dto.max_participants || null,
      passcode: dto.passcode || null,
      send_notifications: dto.send_notifications ?? false,
    });

    await this.meetingRepository.save(meeting);

    // Add creator as host
    const hostParticipant = this.participantRepository.create({
      meeting_id: meeting.id,
      user_id: userId,
      role: ParticipantRole.HOST,
    });

    await this.participantRepository.save(hostParticipant);

    // Send notifications if enabled
    if (dto.send_notifications) {
      try {
        // Get all project members
        const projectMembers = await this.projectMemberRepository.find({
          where: { projectId: dto.project_id },
          relations: ['user'],
        });

        // Send notification to each member (except creator)
        for (const member of projectMembers) {
          if (member.userId !== userId) {
            try {
              const notificationTitle = `New meeting: ${dto.title}`;
              const notificationContent = `A new meeting "${dto.title}" has been scheduled for ${new Date(dto.start_time).toLocaleString('en-US')}.`;

              await notificationService.sendAndSaveByUserId({
                userId: member.userId,
                type: NotificationType.INVITATION_RECEIVED,
                title: notificationTitle,
                content: notificationContent,
                refId: meeting.id.toString(),
                actionUrl: meeting.jitsi_room_url,
                actionLabel: 'Join Meeting',
              });
            } catch (err) {
              // Log but continue if notification for one member fails
              console.error(`Failed to send notification to user ${member.userId}:`, err);
            }
          }
        }
      } catch (err) {
        // Log but don't fail if notification sending fails
        console.error('Failed to send meeting creation notifications:', err);
      }
    }

    return this.formatMeetingResponse(meeting);
  }

  /**
   * Get meeting by ID
   */
  async getMeetingById(meetingId: number): Promise<MeetingResponseDto> {
    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
      relations: ['creator', 'participants', 'participants.user'],
    });

    if (!meeting) {
      throw new Error('Meeting not found');
    }

    return this.formatMeetingResponse(meeting);
  }

  /**
   * Get all meetings for a project
   */
  async getMeetingsByProject(projectId: number): Promise<MeetingResponseDto[]> {
    const meetings = await this.meetingRepository.find({
      where: { project_id: projectId },
      relations: ['creator', 'participants', 'participants.user'],
      order: { start_time: 'DESC' },
    });

    // Auto-update status based on current time
    for (const meeting of meetings) {
      await this.autoUpdateMeetingStatus(meeting);
    }

    return meetings.map((m) => this.formatMeetingResponse(m));
  }

  /**
   * Get all meetings for a sprint
   */
  async getMeetingsBySprint(sprintId: number): Promise<MeetingResponseDto[]> {
    const meetings = await this.meetingRepository.find({
      where: { sprint_id: sprintId },
      relations: ['creator', 'participants', 'participants.user'],
      order: { start_time: 'DESC' },
    });

    // Auto-update status based on current time
    for (const meeting of meetings) {
      await this.autoUpdateMeetingStatus(meeting);
    }

    return meetings.map((m) => this.formatMeetingResponse(m));
  }

  /**
   * Update meeting details
   */
  async updateMeeting(
    meetingId: number,
    dto: UpdateMeetingDto,
    userId: number
  ): Promise<MeetingResponseDto> {
    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
    });

    if (!meeting) {
      throw new Error('Meeting not found');
    }

    // Check if user is the host
    const isHost = meeting.created_by === userId;
    if (!isHost) {
      throw new Error('Only the meeting host can update meeting details');
    }

    if (dto.title) meeting.title = dto.title;
    if (dto.description !== undefined) meeting.description = dto.description;
    if (dto.meeting_type) meeting.meeting_type = dto.meeting_type;
    if (dto.start_time) meeting.start_time = new Date(dto.start_time);
    if (dto.max_participants !== undefined)
      meeting.max_participants = dto.max_participants;
    if (dto.passcode !== undefined) meeting.passcode = dto.passcode;
    if (dto.send_notifications !== undefined)
      meeting.send_notifications = dto.send_notifications;
    if (dto.recording_link !== undefined) meeting.recording_link = dto.recording_link;

    await this.meetingRepository.save(meeting);

    return this.getMeetingById(meetingId);
  }

  /**
   * Start a meeting
   */
  async startMeeting(meetingId: number): Promise<MeetingResponseDto> {
    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
    });

    if (!meeting) {
      throw new Error('Meeting not found');
    }

    meeting.status = MeetingStatus.ONGOING;
    await this.meetingRepository.save(meeting);

    return this.getMeetingById(meetingId);
  }

  /**
   * End a meeting
   */
  async endMeeting(meetingId: number): Promise<MeetingResponseDto> {
    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
    });

    if (!meeting) {
      throw new Error('Meeting not found');
    }

    const endTime = new Date();
    meeting.status = MeetingStatus.COMPLETED;
    meeting.end_time = endTime;

    if (meeting.start_time) {
      const durationMs = endTime.getTime() - new Date(meeting.start_time).getTime();
      meeting.duration_minutes = Math.floor(durationMs / (1000 * 60));
    }

    await this.meetingRepository.save(meeting);

    return this.getMeetingById(meetingId);
  }

  /**
   * Add participant to meeting
   */
  async addParticipant(
    meetingId: number,
    userId: number,
    role: ParticipantRole = ParticipantRole.PARTICIPANT
  ): Promise<void> {
    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
    });

    if (!meeting) {
      throw new Error('Meeting not found');
    }

    // Check if participant already exists
    const existing = await this.participantRepository.findOne({
      where: { meeting_id: meetingId, user_id: userId },
    });

    if (existing) {
      return;
    }

    // Check max participants
    if (meeting.max_participants && meeting.participant_count >= meeting.max_participants) {
      throw new Error('Meeting is at maximum capacity');
    }

    const participant = this.participantRepository.create({
      meeting_id: meetingId,
      user_id: userId,
      role,
    });

    await this.participantRepository.save(participant);

    // Update participant count
    meeting.participant_count += 1;
    await this.meetingRepository.save(meeting);

    // Send notification and email to the added participant
    try {
      const user = await this.userRepository.findOne({ where: { id: userId } });
      if (user) {
        const notificationTitle = `You have been invited to a meeting`;
        const notificationContent = `You have been invited to the meeting "${meeting.title}" scheduled for ${new Date(meeting.start_time).toLocaleString('en-US')}.`;
        
        await notificationService.sendAndSaveByUserId({
          userId: userId,
          type: NotificationType.INVITATION_RECEIVED,
          title: notificationTitle,
          content: notificationContent,
          refId: meetingId.toString(),
          actionUrl: meeting.jitsi_room_url,
          actionLabel: 'Join Meeting',
        });
      }
    } catch (err) {
      // Log but don't fail if notification sending fails
      console.error('Failed to send notification for meeting participant:', err);
    }
  }

  /**
   * Remove participant from meeting
   */
  async removeParticipant(meetingId: number, userId: number): Promise<void> {
    const participant = await this.participantRepository.findOne({
      where: { meeting_id: meetingId, user_id: userId },
    });

    if (participant) {
      await this.participantRepository.remove(participant);

      // Update participant count
      const meeting = await this.meetingRepository.findOne({
        where: { id: meetingId },
      });

      if (meeting && meeting.participant_count > 0) {
        meeting.participant_count -= 1;
        await this.meetingRepository.save(meeting);
      }
    }
  }

  /**
   * Get participants for a meeting
   */
  async getParticipants(meetingId: number): Promise<any[]> {
    const participants = await this.participantRepository.find({
      where: { meeting_id: meetingId },
      relations: ['user'],
    });

    return participants.map((p) => ({
      id: p.id,
      user_id: p.user_id,
      username: p.user?.full_name || 'Unknown',
      email: p.user?.email,
      avatar: p.user?.avatar_url,
      role: p.role,
      joined_at: p.joined_at,
      left_at: p.left_at,
      duration_seconds: p.duration_seconds,
      had_camera: p.had_camera,
      had_microphone: p.had_microphone,
    }));
  }

  /**
   * Record participant joining
   */
  async recordParticipantJoin(meetingId: number, userId: number): Promise<void> {
    const participant = await this.participantRepository.findOne({
      where: { meeting_id: meetingId, user_id: userId },
    });

    if (participant) {
      participant.joined_at = new Date();
      await this.participantRepository.save(participant);
    }
  }

  /**
   * Record participant leaving
   */
  async recordParticipantLeave(meetingId: number, userId: number): Promise<void> {
    const participant = await this.participantRepository.findOne({
      where: { meeting_id: meetingId, user_id: userId },
    });

    if (participant) {
      participant.left_at = new Date();
      if (participant.joined_at) {
        const duration = Math.floor(
          (participant.left_at.getTime() - participant.joined_at.getTime()) / 1000
        );
        participant.duration_seconds = duration;
      }
      await this.participantRepository.save(participant);
    }
  }

  /**
   * Delete a meeting
   */
  async deleteMeeting(meetingId: number, userId: number): Promise<void> {
    const meeting = await this.meetingRepository.findOne({
      where: { id: meetingId },
      relations: ['participants', 'participants.user'],
    });

    if (!meeting) {
      throw new Error('Meeting not found');
    }

    // Check if user is the host
    if (meeting.created_by !== userId) {
      throw new Error('Only the meeting host can delete the meeting');
    }

    // Send cancellation emails to all participants before deleting
    if (meeting.participants && meeting.participants.length > 0) {
      for (const participant of meeting.participants) {
        if (participant.user) {
          try {
            await notificationService.sendAndSaveByUserId({
              userId: participant.user.id,
              type: NotificationType.INVITATION_RECEIVED,
              title: 'Meeting Cancelled',
              content: `The meeting "${meeting.title}" scheduled for ${new Date(meeting.start_time).toLocaleString('en-US')} has been cancelled.`,
              refId: meetingId.toString(),
              actionUrl: `/projects/${meeting.project_id}/meetings`,
            });
          } catch (err) {
            console.error(`Failed to send cancellation notification to user ${participant.user.id}:`, err);
          }
        }
      }
    }

    // Delete all participants first
    await this.participantRepository.remove(meeting.participants || []);

    // Delete the meeting
    await this.meetingRepository.remove(meeting);
  }

  /**
   * Auto-update meeting status based on current time
   */
  private async autoUpdateMeetingStatus(meeting: Meeting): Promise<void> {
    const now = new Date();
    const actualStartTime = new Date(meeting.start_time);
    
    // Calculate end time based on duration if available
    let actualEndTime = meeting.end_time ? new Date(meeting.end_time) : null;
    if (!actualEndTime && meeting.duration_minutes) {
      actualEndTime = new Date(actualStartTime.getTime() + meeting.duration_minutes * 60000);
    }

    // Auto-start if current time >= start_time and status is SCHEDULED
    if (meeting.status === MeetingStatus.SCHEDULED && now >= actualStartTime) {
      meeting.status = MeetingStatus.ONGOING;
      await this.meetingRepository.save(meeting);
    }

    // Auto-complete if current time >= end_time and status is ONGOING
    if (meeting.status === MeetingStatus.ONGOING && actualEndTime && now >= actualEndTime) {
      meeting.status = MeetingStatus.COMPLETED;
      if (!meeting.end_time) {
        meeting.end_time = actualEndTime;
      }
      await this.meetingRepository.save(meeting);
    }
  }

  /**
   * Format meeting response
   */
  private formatMeetingResponse(meeting: Meeting): MeetingResponseDto {
    return {
      id: meeting.id,
      project_id: meeting.project_id,
      sprint_id: meeting.sprint_id,
      created_by: meeting.created_by,
      organizer: meeting.creator
        ? {
            id: meeting.creator.id,
            full_name: meeting.creator.full_name ?? null,
            email: meeting.creator.email ?? null,
          }
        : null,
      title: meeting.title,
      description: meeting.description,
      meeting_type: meeting.meeting_type,
      status: meeting.status,
      start_time: meeting.start_time,
      end_time: meeting.end_time,
      duration_minutes: meeting.duration_minutes,
      jitsi_room_url: meeting.jitsi_room_url,
      jitsi_room_name: meeting.jitsi_room_name,
      recording_link: meeting.recording_link,
      max_participants: meeting.max_participants,
      participant_count: meeting.participant_count,
      participant_list: meeting.participants?.map((p) => ({
        id: p.id,
        user_id: p.user_id,
        username: p.user?.full_name || 'Unknown',
        email: p.user?.email,
        role: p.role,
        joined_at: p.joined_at,
      })),
      created_at: meeting.created_at,
      updated_at: meeting.updated_at,
    };
  }
}
