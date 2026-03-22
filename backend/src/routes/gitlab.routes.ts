import { Router, Request, Response } from 'express';
import { GitlabController } from '../controllers/gitlab.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';
import { validateGitlabWebhook } from '../middlewares/webhook.middleware';
const router = Router();
const controller = new GitlabController();

router.post('/webhook/:projectId', 
  validateGitlabWebhook,  // ← Middleware sẽ check token trước
  (req: Request, res: Response) => controller.handleWebhook(req, res)  // ← Sau đó mới gọi controller
);

// Route không cần JWT để test dễ hơn (XÓA SAU KHI PRODUCTION)
router.post('/config-no-auth/:projectId', (req, res) => controller.saveConfig(req, res));

// Mock webhook để test mà không cần GitLab (dùng cho học sinh test)
router.post('/webhook-mock/:projectId', (req, res) => controller.handleWebhookMock(req, res));

// Mock sync - sinh sample vulnerabilities và lưu vào DB
router.post('/sync-mock/:projectId', (req, res) => controller.syncVulnerabilitiesMock(req, res));

// Áp dụng xác thực JWT cho toàn bộ routes trong file này
router.use(authenticateAccessToken);

router.post('/config/:projectId', (req, res) => controller.saveConfig(req, res));
router.get('/config/:projectId', (req, res) => controller.getConfig(req, res));

router.post('/sync/:projectId', (req, res) => controller.syncAll(req, res));
router.post('/sync/:projectId/commits', (req, res) => controller.syncCommits(req, res));
router.post('/sync/:projectId/merge-requests', (req, res) => controller.syncMergeRequests(req, res));
router.post('/sync/:projectId/pipelines', (req, res) => controller.syncPipelines(req, res));
router.post('/sync/:projectId/events', (req, res) => controller.syncProjectEvents(req, res));

router.get('/:projectId/commits', (req, res) => controller.getCommits(req, res));
router.get('/:projectId/merge-requests', (req, res) => controller.getMergeRequests(req, res));
router.get('/:projectId/pipelines', (req, res) => controller.getPipelines(req, res));
router.get('/:projectId/events', (req, res) => controller.getProjectEvents(req, res));
router.get('/:projectId/vulnerabilities', (req, res) => controller.getVulnerabilities(req, res));
router.post('/sync/:projectId/vulnerabilities', (req, res) => controller.syncVulnerabilities(req, res));
router.patch('/vulnerabilities/:id', (req, res) => controller.updateVulnerability(req, res));

export default router;