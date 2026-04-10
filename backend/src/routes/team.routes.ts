import { Router } from 'express';
import { TeamController } from '../controllers/team.controller';
import { authenticateAccessToken, requireAdmin } from '../middlewares/auth.middleware';

const router = Router();
const teamController = new TeamController();

router.use(authenticateAccessToken);

// ==================== ADMIN TEAM MANAGEMENT ====================

router.get('/admin/projects/:projectId/members', requireAdmin, (req, res) => teamController.getAdminProjectMembers(req, res));

router.get('/admin/projects/:projectId/teams', requireAdmin, (req, res) => teamController.getAdminTeamsByProject(req, res));

router.post('/admin/projects/:projectId/teams', requireAdmin, (req, res) => teamController.createAdminTeam(req, res));

router.put('/admin/projects/:projectId/teams/:teamId', requireAdmin, (req, res) => teamController.updateAdminTeam(req, res));

router.delete('/admin/projects/:projectId/teams/:teamId', requireAdmin, (req, res) => teamController.deleteAdminTeam(req, res));

router.get('/admin/projects/:projectId/teams/:teamId/members', requireAdmin, (req, res) => teamController.getAdminTeamMembers(req, res));

router.post('/admin/projects/:projectId/teams/:teamId/members', requireAdmin, (req, res) => teamController.addAdminTeamMember(req, res));

router.delete('/admin/projects/:projectId/teams/:teamId/members/:userId', requireAdmin, (req, res) => teamController.removeAdminTeamMember(req, res));

// ==================== TEAMS ====================

router.post('/projects/:id/teams', (req, res) => teamController.createTeam(req, res));

router.get('/projects/:id/teams', (req, res) => teamController.getTeamsByProject(req, res));

// Update team (phải chỉ định project)
router.put('/projects/:projectId/teams/:id', (req, res) => teamController.updateTeam(req, res));

// Delete team (phải chỉ định project)
router.delete('/projects/:projectId/teams/:id', (req, res) => teamController.deleteTeam(req, res));

// ==================== TEAM MEMBERS ====================

router.post('/projects/:projectId/teams/:teamId/members', (req, res) => teamController.addTeamMember(req, res));

router.get('/projects/:projectId/teams/:teamId/members', (req, res) => teamController.getTeamMembers(req, res));

router.delete('/projects/:projectId/teams/:teamId/members/:userId', (req, res) => teamController.removeTeamMember(req, res));

router.get('/search/list', (req, res) => teamController.searchTeams(req, res));
router.delete('/projects/:projectId/teams/:teamId/leave', (req, res) => teamController.leaveTeam(req, res));

export default router;
