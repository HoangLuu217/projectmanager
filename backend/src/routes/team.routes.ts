import { Router } from 'express';
import { TeamController } from '../controllers/team.controller';

const router = Router();
const teamController = new TeamController();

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

// ==================== TEAM MEMBER PERMISSIONS ====================

router.post('/projects/:projectId/teams/:teamId/permissions', (req, res) => teamController.addPermission(req, res));

router.get('/projects/:projectId/teams/:teamId/permissions', (req, res) => teamController.getPermissions(req, res));

router.delete('/projects/:projectId/teams/:teamId/permissions', (req, res) => teamController.removePermission(req, res));

export default router;
