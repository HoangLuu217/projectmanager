import { Router } from 'express';
import { AIAgentController } from '../controllers/ai-agent.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';
import { requireProjectPermission } from '../middlewares/permission.middleware';
import { ProjectPermission } from '../models/project-member-permission.model';

const router = Router();
const controller = new AIAgentController();

router.post(
  '/analyze-project',
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_TASK),
  (req, res) => controller.analyzeProject(req as any, res),
);

router.post(
  '/chat-project',
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_TASK),
  (req, res) => controller.chatProject(req as any, res),
);

export default router;
