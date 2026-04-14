import { Request, Response } from 'express';
import { MeetingService } from '../services/meeting.service';
import { CreateMeetingDto, UpdateMeetingDto, AddParticipantDto } from '../dtos/meeting.dto';
import { generateJitsiMeetingUrl } from '../utils/jitsi.utils';

const meetingService = new MeetingService();

/**
 * Create a new meeting
 */
export async function createMeeting(req: Request, res: Response) {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const dto: CreateMeetingDto = req.body;

    // Validate required fields
    if (!dto.project_id || !dto.title || !dto.start_time || !dto.meeting_type) {
      return res.status(400).json({ message: 'Missing required fields' });
    }

    const meeting = await meetingService.createMeeting(dto, userId);

    res.status(201).json({
      success: true,
      data: meeting,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Get meeting by ID
 */
export async function getMeeting(req: Request, res: Response) {
  try {
    const { id } = req.params as { id: string };

    if (!id) {
      return res.status(400).json({ message: 'Meeting ID is required' });
    }

    const meeting = await meetingService.getMeetingById(parseInt(id, 10));

    res.status(200).json({
      success: true,
      data: meeting,
    });
  } catch (error: any) {
    res.status(404).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Get all meetings for a project
 */
export async function getMeetingsByProject(req: Request, res: Response) {
  try {
    const { projectId } = req.params as { projectId: string };

    if (!projectId) {
      return res.status(400).json({ message: 'Project ID is required' });
    }

    const meetings = await meetingService.getMeetingsByProject(parseInt(projectId, 10));

    res.status(200).json({
      success: true,
      data: meetings,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Get all meetings for a sprint
 */
export async function getMeetingsBySprint(req: Request, res: Response) {
  try {
    const { sprintId } = req.params as { sprintId: string };

    if (!sprintId) {
      return res.status(400).json({ message: 'Sprint ID is required' });
    }

    const meetings = await meetingService.getMeetingsBySprint(parseInt(sprintId, 10));

    res.status(200).json({
      success: true,
      data: meetings,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Update meeting
 */
export async function updateMeeting(req: Request, res: Response) {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { id } = req.params as { id: string };
    const dto: UpdateMeetingDto = req.body;

    const meeting = await meetingService.updateMeeting(parseInt(id, 10), dto, userId);

    res.status(200).json({
      success: true,
      data: meeting,
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Start meeting
 */
export async function startMeeting(req: Request, res: Response) {
  try {
    const { id } = req.params as { id: string };

    const meeting = await meetingService.startMeeting(parseInt(id, 10));

    res.status(200).json({
      success: true,
      data: meeting,
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * End meeting
 */
export async function endMeeting(req: Request, res: Response) {
  try {
    const { id } = req.params as { id: string };

    const meeting = await meetingService.endMeeting(parseInt(id, 10));

    res.status(200).json({
      success: true,
      data: meeting,
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Get meeting join link with JWT token
 */
export async function getMeetingJoinLink(req: Request, res: Response) {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { id } = req.params as { id: string };
    const meeting = await meetingService.getMeetingById(parseInt(id, 10));

    const isModerator = meeting.created_by === userId;
    const userName = req.user?.email || 'Participant';
    const userEmail = req.user?.email || 'unknown@example.com';
    const avatar = '';

    const joinUrl = generateJitsiMeetingUrl(
      meeting.jitsi_room_name,
      userId,
      userName,
      userEmail,
      isModerator,
      avatar
    );

    res.status(200).json({
      success: true,
      data: {
        meeting_id: meeting.id,
        join_url: joinUrl,
        room_name: meeting.jitsi_room_name,
        is_moderator: isModerator,
      },
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Add participant to meeting
 */
export async function addParticipant(req: Request, res: Response) {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { id } = req.params as { id: string };
    const { user_id, role } = req.body as AddParticipantDto;

    if (!user_id) {
      return res.status(400).json({ message: 'User ID is required' });
    }

    // Get meeting to check permissions
    const meeting = await meetingService.getMeetingById(parseInt(id, 10));
    
    // Only meeting creator (owner) can add participants
    if (meeting.created_by !== userId) {
      return res.status(403).json({ message: 'Only meeting creator can add participants' });
    }

    await meetingService.addParticipant(parseInt(id, 10), user_id, role as any);

    const participants = await meetingService.getParticipants(parseInt(id, 10));

    res.status(200).json({
      success: true,
      data: participants,
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Get meeting participants
 */
export async function getParticipants(req: Request, res: Response) {
  try {
    const { id } = req.params as { id: string };

    const participants = await meetingService.getParticipants(parseInt(id, 10));

    res.status(200).json({
      success: true,
      data: participants,
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Remove participant from meeting
 */
export async function removeParticipant(req: Request, res: Response) {
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    const { id } = req.params as { id: string };
    const { participant_id } = req.body;

    if (!participant_id) {
      return res.status(400).json({ message: 'Participant ID is required' });
    }

    // Get meeting to check permissions (only creator can remove)
    const meeting = await meetingService.getMeetingById(parseInt(id, 10));
    
    if (meeting.created_by !== userId) {
      return res.status(403).json({ message: 'Only meeting creator can remove participants' });
    }

    await meetingService.removeParticipant(parseInt(id, 10), participant_id);

    const participants = await meetingService.getParticipants(parseInt(id, 10));

    res.status(200).json({
      success: true,
      data: participants,
    });
  } catch (error: any) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
}

/**
 * Delete meeting
 */
export async function deleteMeeting(req: Request, res: Response) {
  const { id } = req.params as { id: string };
  
  try {
    const userId = req.user?.sub;
    if (!userId) {
      return res.status(401).json({ message: 'Unauthorized' });
    }

    await meetingService.deleteMeeting(parseInt(id, 10), userId);

    res.status(200).json({
      success: true,
      message: 'Meeting deleted successfully',
    });
  } catch (error: any) {
    console.error(`[DELETE /meetings/:id] Error deleting meeting ID ${id}:`, error);
    res.status(400).json({
      success: false,
      message: error.message || 'Failed to delete meeting',
    });
  }
}
