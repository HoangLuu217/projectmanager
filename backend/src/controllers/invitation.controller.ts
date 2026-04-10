import { Request, Response } from 'express';
import { CreateInvitationDto } from '../dtos/invitation.dto';
import { invitationService } from '../services/invitation.service';
import { ProjectRole } from '../models/project-member.model';

export class InvitationController {
  async createProjectJoinLink(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const creatorId = req.user?.sub;
      const role = String(req.body?.role || 'developer').toLowerCase() as ProjectRole;

      if (!creatorId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(projectId)) {
        return res.status(400).json({ message: 'Invalid project id' });
      }

      const allowedRoles = [ProjectRole.VIEWER, ProjectRole.DEVELOPER, ProjectRole.MENTOR];
      if (!allowedRoles.includes(role)) {
        return res.status(400).json({ message: 'Invalid role' });
      }

      const data = await invitationService.createProjectJoinLink(projectId, creatorId, role);
      return res.status(201).json(data);
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to create join link' });
    }
  }

  async getJoinLinkDetails(req: Request, res: Response) {
    try {
      const token = typeof req.params.token === 'string' ? req.params.token : '';
      if (!token) {
        return res.status(400).json({ message: 'Invalid join link token' });
      }

      const details = await invitationService.getJoinLinkDetailsByToken(token);
      return res.json(details);
    } catch (error: any) {
      if (error?.message?.includes('expired')) {
        return res.status(410).json({ message: error.message });
      }

      if (error?.message?.includes('Invalid join link token')) {
        return res.status(404).json({ message: error.message });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to get join link details' });
    }
  }

  async requestJoinByToken(req: Request, res: Response) {
    try {
      const token = typeof req.params.token === 'string' ? req.params.token : '';
      const userId = req.user?.sub;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!token) {
        return res.status(400).json({ message: 'Invalid join link token' });
      }

      const result = await invitationService.requestJoinByTokenLink(token, userId);
      return res.status(201).json({ message: 'Join request submitted. Waiting for project owner approval.', data: result });
    } catch (error: any) {
      if (error?.message?.includes('expired')) {
        return res.status(410).json({ message: error.message });
      }

      if (error?.message?.includes('Invalid join link token')) {
        return res.status(404).json({ message: error.message });
      }

      if (error?.message?.includes('already a member') || error?.message?.includes('already pending')) {
        return res.status(409).json({ message: error.message });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to submit join request' });
    }
  }

  async requestJoinByProjectLink(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const userId = req.user?.sub;
      const requestedRole = String(req.body?.role || 'developer').toLowerCase() as ProjectRole;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(projectId)) {
        return res.status(400).json({ message: 'Invalid project id' });
      }

      const allowedRoles = [ProjectRole.VIEWER, ProjectRole.DEVELOPER, ProjectRole.MENTOR];
      if (!allowedRoles.includes(requestedRole)) {
        return res.status(400).json({ message: 'Invalid requested role' });
      }

      const result = await invitationService.requestJoinByProjectLink(projectId, userId, requestedRole);
      return res.status(201).json({ message: 'Join request submitted. Waiting for project owner approval.', data: result });
    } catch (error: any) {
      if (error?.message?.includes('Admin accounts cannot join projects')) {
        return res.status(403).json({ message: error.message });
      }

      if (error?.message?.includes('Admin accounts cannot join projects')) {
        return res.status(403).json({ message: error.message });
      }

      if (error?.message?.includes('already a member') || error?.message?.includes('already pending')) {
        return res.status(409).json({ message: error.message });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to submit join request' });
    }
  }

  async createInvitation(req: Request, res: Response) {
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

      const invitation = await invitationService.createInvitation(projectId, inviterId, data);
      return res.status(201).json(invitation);
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('Admin accounts cannot join projects')) {
        return res.status(403).json({ message: error.message });
      }

      if (error?.message?.includes('Resend cooldown active')) {
        return res.status(429).json({ message: error.message });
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

  async getProjectInvitations(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId || req.params.id);
      const requesterId = req.user?.sub;

      if (!requesterId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(projectId)) {
        return res.status(400).json({ message: 'Invalid project id' });
      }

      const invitations = await invitationService.getProjectInvitations(projectId, requesterId);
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

  async getInvitationByToken(req: Request, res: Response) {
    try {
      const token = typeof req.params.token === 'string' ? req.params.token : '';
      if (!token) {
        return res.status(400).json({ message: 'Invalid invitation token' });
      }

      const invitation = await invitationService.getInvitationByToken(token);
      return res.status(200).json(invitation);
    } catch (error: any) {
      if (error?.message === 'Invalid invitation token') {
        return res.status(404).json({ message: error.message });
      }

      if (error?.message?.includes('Admin accounts cannot join projects')) {
        return res.status(403).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to get invitation' });
    }
  }

  async acceptInvitation(req: Request, res: Response) {
    try {
      const token = typeof req.params.token === 'string' ? req.params.token : '';
      const userId = req.user?.sub;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!token) {
        return res.status(400).json({ message: 'Invalid invitation token' });
      }

      const result = await invitationService.acceptInvitationByToken(token, userId);
      return res.status(200).json({ message: 'Invitation accepted', data: result });
    } catch (error: any) {
      if (error?.message === 'Invalid invitation token') {
        return res.status(404).json({ message: error.message });
      }

      if (error?.message?.includes('expired')) {
        return res.status(410).json({ message: error.message });
      }

      if (error?.message?.includes('not pending') || error?.message?.includes('already a member')) {
        return res.status(409).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to accept invitation' });
    }
  }

  async approveInvitation(req: Request, res: Response) {
    try {
      const invitationId = Number(req.params.invitationId);
      const approverId = req.user?.sub;

      if (!approverId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(invitationId)) {
        return res.status(400).json({ message: 'Invalid invitation id' });
      }

      const result = await invitationService.approveInvitation(invitationId, approverId);
      return res.json({ message: 'Join request approved', data: result });
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Only project owner can approve join requests' });
      }

      if (error?.message?.includes('Admin accounts cannot join projects')) {
        return res.status(403).json({ message: error.message });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      if (error?.message?.includes('already a member') || error?.message?.includes('Only requested invitations can be approved')) {
        return res.status(409).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to approve invitation' });
    }
  }

  async rejectInvitation(req: Request, res: Response) {
    try {
      const invitationId = Number(req.params.invitationId);
      const reviewerId = req.user?.sub;

      if (!reviewerId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(invitationId)) {
        return res.status(400).json({ message: 'Invalid invitation id' });
      }

      const result = await invitationService.rejectInvitation(invitationId, reviewerId);
      return res.json({ message: 'Join request rejected', data: result });
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Only project owner can reject join requests' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      if (error?.message?.includes('Only requested invitations can be rejected')) {
        return res.status(409).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to reject invitation' });
    }
  }

  async cancelInvitation(req: Request, res: Response) {
    try {
      const invitationId = Number(req.params.invitationId);
      const requesterId = req.user?.sub;

      if (!requesterId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(invitationId)) {
        return res.status(400).json({ message: 'Invalid invitation id' });
      }

      const result = await invitationService.cancelInvitation(invitationId, requesterId);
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

  async resendInvitation(req: Request, res: Response) {
    try {
      const invitationId = Number(req.params.invitationId);
      const requesterId = req.user?.sub;

      if (!requesterId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(invitationId)) {
        return res.status(400).json({ message: 'Invalid invitation id' });
      }

      const result = await invitationService.resendInvitation(invitationId, requesterId);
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
