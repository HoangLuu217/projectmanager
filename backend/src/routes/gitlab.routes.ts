import { Router, Request, Response } from 'express';
import { GitlabController } from '../controllers/gitlab.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';
import { validateGitlabWebhook } from '../middlewares/webhook.middleware';
import { syncVulnerabilitiesFromReport } from '../services/gitlab-sast-parser';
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

// Sync từ file gl-sast-report.json (không cần JWT để test)
router.post('/sync-report/:projectId', async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const saved = await syncVulnerabilitiesFromReport(projectId, req.body);
    return res.status(200).json({
      message: `Synced ${saved} new vulnerabilities from SAST report`,
      count: saved,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Loi parse SAST report';
    return res.status(500).json({ message });
  }
});

// Mock issues - sinh sample issues và lưu vào DB (để test)
router.post('/sync-issues-mock/:projectId', (req, res) => controller.syncIssuesMock(req, res));

// Áp dụng xác thực JWT cho toàn bộ routes trong file này
router.use(authenticateAccessToken);

router.post('/config/:projectId', (req, res) => controller.saveConfig(req, res));
router.get('/config/:projectId', (req, res) => controller.getConfig(req, res));
router.get('/webhook/:projectId', (req, res) => controller.getProjectWebhooks(req, res));
router.post('/webhook/:projectId/create', (req, res) => controller.createProjectWebhook(req, res));
router.put('/webhook/:projectId/:hookId', (req, res) => controller.updateProjectWebhook(req, res));
router.delete('/webhook/:projectId/:hookId', (req, res) => controller.deleteProjectWebhook(req, res));
router.post('/webhook/:projectId/:hookId/test', (req, res) => controller.testProjectWebhook(req, res));

router.post('/sync/:projectId', (req, res) => controller.syncAll(req, res));
router.post('/sync/:projectId/reset', (req, res) => controller.resetAndSync(req, res));
router.post('/sync/:projectId/commits', (req, res) => controller.syncCommits(req, res));
router.post('/sync/:projectId/merge-requests', (req, res) => controller.syncMergeRequests(req, res));
router.post('/sync/:projectId/pipelines', (req, res) => controller.syncPipelines(req, res));
router.post('/sync/:projectId/pipelines/backfill', (req, res) => controller.backfillPipelineData(req, res));
router.post('/sync/:projectId/events', (req, res) => controller.syncProjectEvents(req, res));
router.post('/sync/:projectId/issues', (req, res) => controller.syncIssues(req, res));

router.get('/:projectId/commits', (req, res) => controller.getCommits(req, res));
router.get('/:projectId/commits/:sha', (req, res) => controller.getCommitDetails(req, res));
router.post('/:projectId/merge-requests/:mrIid/notes', (req, res) => controller.addMergeRequestComment(req, res));
router.put('/:projectId/merge-requests/:mrIid/notes/:noteId', (req, res) => controller.updateMergeRequestComment(req, res));
router.delete('/:projectId/merge-requests/:mrIid/notes/:noteId', (req, res) => controller.deleteMergeRequestComment(req, res));
router.get('/:projectId/merge-requests/:mrIid/notes', (req, res) => controller.getMergeRequestComments(req, res));
router.get('/:projectId/merge-requests/:mrIid/commits', (req, res) => controller.getMergeRequestCommits(req, res));
router.get('/:projectId/merge-requests/:mrIid/pipelines', (req, res) => controller.getMergeRequestPipelines(req, res));
router.get('/:projectId/merge-requests/:mrIid/summary', (req, res) => controller.getMergeRequestSummary(req, res));
router.put('/:projectId/merge-requests/:mrIid', (req, res) => controller.updateMergeRequest(req, res));  router.put('/:projectId/merge-requests/:mrIid/merge', (req, res) => controller.mergeMergeRequest(req, res));router.post('/:projectId/merge-requests/:mrIid/close', (req, res) => controller.closeMergeRequest(req, res));
router.post('/:projectId/merge-requests/:mrIid/reopen', (req, res) => controller.reopenMergeRequest(req, res));
router.get('/:projectId/merge-requests', (req, res) => controller.getMergeRequests(req, res));
router.get('/:projectId/pipelines', (req, res) => controller.getPipelines(req, res));
router.get('/:projectId/pipelines/:pipelineId/jobs', (req, res) => controller.getPipelineJobs(req, res));
router.get('/:projectId/changed-files', (req, res) => controller.getChangedFiles(req, res));
router.get('/:projectId/events', (req, res) => controller.getProjectEvents(req, res));
router.get('/:projectId/issues', (req, res) => controller.getIssues(req, res));
router.get('/:projectId/issues/:issueId', (req, res) => controller.getIssue(req, res));
router.post('/:projectId/issues', (req, res) => controller.createIssue(req, res));
router.put('/:projectId/issues/:issueId', (req, res) => controller.updateIssue(req, res));
router.delete('/:projectId/issues/:issueId', (req, res) => controller.deleteIssue(req, res));
router.post('/:projectId/issues/:issueId/close', (req, res) => controller.closeIssue(req, res));
router.post('/:projectId/issues/:issueId/reopen', (req, res) => controller.reopenIssue(req, res));

router.get('/:projectId/vulnerabilities', (req, res) => controller.getVulnerabilities(req, res));
router.post('/sync/:projectId/vulnerabilities', (req, res) => controller.syncVulnerabilities(req, res));
router.patch('/vulnerabilities/:id', (req, res) => controller.updateVulnerability(req, res));

export default router;
