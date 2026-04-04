import { Router } from 'express';
import { TeamController } from '../controllers/team.controller';
import { internTrackingController } from '../controllers/intern-tracking.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';

const router = Router();
const teamController = new TeamController();

router.use(authenticateAccessToken);

// ==================== TEAMS ====================

router.post('/projects/:id/teams', (req, res) => teamController.createTeam(req, res));

router.get('/projects/:id/teams', (req, res) => teamController.getTeamsByProject(req, res));

router.get('/teams/:id/intern-performance', (req, res) => internTrackingController.getTeamInternPerformance(req as any, res));
router.get('/teams/:id/intern-performance/:userId', (req, res) => internTrackingController.getInternReportByTeam(req as any, res));

// Update team (phải chỉ định project)
router.put('/projects/:projectId/teams/:id', (req, res) => teamController.updateTeam(req, res));

// Delete team (phải chỉ định project)
router.delete('/projects/:projectId/teams/:id', (req, res) => teamController.deleteTeam(req, res));

// ==================== TEAM MEMBERS ====================

router.post('/projects/:projectId/teams/:teamId/members', (req, res) => teamController.addTeamMember(req, res));

router.get('/projects/:projectId/teams/:teamId/members', (req, res) => teamController.getTeamMembers(req, res));

router.delete('/projects/:projectId/teams/:teamId/members/:userId', (req, res) => teamController.removeTeamMember(req, res));

router.get('/search/list', (req, res) => teamController.searchTeams(req, res));

export default router;
