import { Router } from 'express';
import { GitlabController } from '../controllers/gitlab.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';

const router = Router();
const controller = new GitlabController();

// Áp dụng xác thực JWT cho toàn bộ routes trong file này
router.use(authenticateAccessToken);

router.post('/config/:projectId', (req, res) => controller.saveConfig(req, res));
router.get('/config/:projectId', (req, res) => controller.getConfig(req, res));

router.post('/sync/:projectId', (req, res) => controller.syncAll(req, res));
router.post('/sync/:projectId/commits', (req, res) => controller.syncCommits(req, res));
router.post('/sync/:projectId/merge-requests', (req, res) => controller.syncMergeRequests(req, res));
router.post('/sync/:projectId/pipelines', (req, res) => controller.syncPipelines(req, res));

router.get('/:projectId/commits', (req, res) => controller.getCommits(req, res));
router.get('/:projectId/merge-requests', (req, res) => controller.getMergeRequests(req, res));
router.get('/:projectId/pipelines', (req, res) => controller.getPipelines(req, res));
router.get('/:projectId/vulnerabilities', (req, res) => controller.getVulnerabilities(req, res));

router.patch('/vulnerabilities/:id', (req, res) => controller.updateVulnerability(req, res));

export default router;