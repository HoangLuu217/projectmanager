import { Response } from 'express';
import { AuthenticatedRequest } from '../middlewares/auth.middleware';
import { ProjectAIAgentService } from '../services/project-ai-agent.service';

const service = new ProjectAIAgentService();

export class AIAgentController {
  async analyzeProject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const projectId = Number(req.body.projectId);
      const sprintId = req.body.sprintId != null ? Number(req.body.sprintId) : undefined;

      if (Number.isNaN(projectId)) {
        res.status(400).json({ message: 'projectId is required' });
        return;
      }

      if (sprintId != null && Number.isNaN(sprintId)) {
        res.status(400).json({ message: 'sprintId must be a number' });
        return;
      }

      const data = await service.analyzeProject({ projectId, sprintId });
      res.json({
        message: 'AI analysis generated',
        data,
      });
    } catch (err: any) {
      res.status(400).json({ message: err.message || 'AI analysis failed' });
    }
  }

  async chatProject(req: AuthenticatedRequest, res: Response): Promise<void> {
    try {
      const projectId = Number(req.body.projectId);
      const sprintId = req.body.sprintId != null ? Number(req.body.sprintId) : undefined;
      const message = String(req.body.message || '');

      if (Number.isNaN(projectId)) {
        res.status(400).json({ message: 'projectId is required' });
        return;
      }

      if (sprintId != null && Number.isNaN(sprintId)) {
        res.status(400).json({ message: 'sprintId must be a number' });
        return;
      }

      if (!message.trim()) {
        res.status(400).json({ message: 'message is required' });
        return;
      }

      const userId = req.user!.sub;

      const data = await service.chatProject({ projectId, sprintId, message, userId });
      res.json({
        message: 'AI chat response generated',
        data,
      });
    } catch (err: any) {
      res.status(400).json({ message: err.message || 'AI chat failed' });
    }
  }
}
