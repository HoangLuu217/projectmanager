import { Request, Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import { CreateInvitationDto } from '../dtos/join-request.dto';
import { joinRequestService } from '../services/join-request.service';

export class JoinRequestController {
  /**
   * Create an invitation to join a project
   * POST /projects/{id}/invite
   */
  async createInvitation(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = Number(req.params.projectId || req.params.id);
      const inviterId = req.user?.sub;

      if (!inviterId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(projectId)) {
        return res.status(400).json({ message: 'Invalid project id' });
      }

      const data = req.body as CreateInvitationDto;

      if (!data?.email || !data?.role) {
        return res.status(400).json({ message: 'email and role are required' });
      }

      const invitation = await joinRequestService.createInvitation(projectId, inviterId, data);
      return res.status(201).json(invitation);
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      if (error?.message === 'Invitation already pending for this email' || error?.message === 'User is already a member of this project') {
        return res.status(409).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to create invitation' });
    }
  }

  /**
   * Get all invitations for a project
   * GET /projects/{id}/invitations
   */
  async getProjectInvitations(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = Number(req.params.projectId || req.params.id);
      const requesterId = req.user?.sub;

      if (!requesterId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(projectId)) {
        return res.status(400).json({ message: 'Invalid project id' });
      }

      const invitations = await joinRequestService.getProjectInvitations(projectId, requesterId);
      return res.json(invitations);
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to get invitations' });
    }
  }

  /**
   * Accept an invitation via token
   * POST /invite/{token}/accept
   */
  async acceptInvitation(req: AuthenticatedRequest, res: Response) {
    try {
      const token = typeof req.params.token === 'string' ? req.params.token : '';
      const userId = req.user?.sub;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!token) {
        return res.status(400).json({ message: 'Invalid invitation token' });
      }

      const result = await joinRequestService.acceptInvitationByToken(token, userId);
      return res.status(200).json({ message: 'Invitation accepted', data: result });
    } catch (error: any) {
      if (error?.message === 'Invalid invitation token') {
        return res.status(404).json({ message: error.message });
      }

      if (error?.message?.includes('expired')) {
        return res.status(410).json({ message: error.message });
      }

      if (error?.message?.includes('not pending')) {
        return res.status(409).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to accept invitation' });
    }
  }

  /**
   * Cancel an invitation
   * DELETE /invitations/{id}
   */
  async cancelInvitation(req: AuthenticatedRequest, res: Response) {
    try {
      const invitationId = Number(req.params.invitationId);
      const requesterId = req.user?.sub;

      if (!requesterId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(invitationId)) {
        return res.status(400).json({ message: 'Invalid invitation id' });
      }

      const result = await joinRequestService.cancelInvitation(invitationId, requesterId);
      return res.json({ message: 'Invitation cancelled', data: result });
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to cancel invitation' });
    }
  }

  /**
   * Resend invitation email
   * POST /invitations/{id}/resend
   */
  async resendInvitation(req: AuthenticatedRequest, res: Response) {
    try {
      const invitationId = Number(req.params.invitationId);
      const requesterId = req.user?.sub;

      if (!requesterId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(invitationId)) {
        return res.status(400).json({ message: 'Invalid invitation id' });
      }

      const result = await joinRequestService.resendInvitation(invitationId, requesterId);
      return res.json({ message: 'Invitation resent', data: result });
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to resend invitation' });
    }
  }
}
