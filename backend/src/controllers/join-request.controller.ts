import { Request, Response } from 'express';
import { CreateJoinRequestDto } from '../dtos/join-request.dto';
import { joinRequestService } from '../services/join-request.service';
import { ProjectRole } from '../models/project-member.model';

export class JoinRequestController {
  async create(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id || req.params.projectId);
      const userId = req.user?.sub;

      if (!userId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(projectId)) {
        return res.status(400).json({ message: 'Invalid project id' });
      }

      const data = req.body as CreateJoinRequestDto;

      if (!data?.requested_role) {
        return res.status(400).json({ message: 'requested_role is required' });
      }

      const allowedRoles = [ProjectRole.MENTOR, ProjectRole.DEVELOPER, ProjectRole.VIEWER];
      if (!allowedRoles.includes(data.requested_role)) {
        return res.status(400).json({ message: 'requested_role is invalid' });
      }

      const created = await joinRequestService.createJoinRequest(projectId, userId, data);
      return res.status(201).json(created);
    } catch (error: any) {
      if (error?.message === 'Join request already pending' || error?.message === 'User is already a member of this project') {
        return res.status(409).json({ message: error.message });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to create join request' });
    }
  }

  async approve(req: Request, res: Response) {
    try {
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      const reviewerId = req.user?.sub;

      if (!reviewerId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!token) {
        return res.status(400).json({ message: 'token is required' });
      }

      const result = await joinRequestService.approveByToken(token, reviewerId);
      return res.json({ message: 'Join request approved', data: result });
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('expired')) {
        return res.status(410).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to approve join request' });
    }
  }

  async reject(req: Request, res: Response) {
    try {
      const token = typeof req.query.token === 'string' ? req.query.token : '';
      const reviewerId = req.user?.sub;

      if (!reviewerId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!token) {
        return res.status(400).json({ message: 'token is required' });
      }

      const result = await joinRequestService.rejectByToken(token, reviewerId);
      return res.json({ message: 'Join request rejected', data: result });
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('expired')) {
        return res.status(410).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to reject join request' });
    }
  }

  async getProjectRequests(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id || req.params.projectId);
      const requesterId = req.user?.sub;

      if (!requesterId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(projectId)) {
        return res.status(400).json({ message: 'Invalid project id' });
      }

      const requests = await joinRequestService.getProjectJoinRequests(projectId, requesterId);
      return res.json(requests);
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to get join requests' });
    }
  }

  async approveById(req: Request, res: Response) {
    try {
      const requestId = Number(req.params.requestId);
      const reviewerId = req.user?.sub;

      if (!reviewerId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(requestId)) {
        return res.status(400).json({ message: 'Invalid request id' });
      }

      const result = await joinRequestService.approveById(requestId, reviewerId);
      return res.json({ message: 'Join request approved', data: result });
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to approve join request' });
    }
  }

  async rejectById(req: Request, res: Response) {
    try {
      const requestId = Number(req.params.requestId);
      const reviewerId = req.user?.sub;

      if (!reviewerId) {
        return res.status(401).json({ message: 'Unauthorized' });
      }

      if (!Number.isFinite(requestId)) {
        return res.status(400).json({ message: 'Invalid request id' });
      }

      const result = await joinRequestService.rejectById(requestId, reviewerId);
      return res.json({ message: 'Join request rejected', data: result });
    } catch (error: any) {
      if (error?.message === 'Forbidden') {
        return res.status(403).json({ message: 'Forbidden' });
      }

      if (error?.message?.includes('not found')) {
        return res.status(404).json({ message: error.message });
      }

      return res.status(400).json({ message: error?.message || 'Failed to reject join request' });
    }
  }
}
