import { Router } from 'express';
import { TeamController } from '../controllers/team.controller';

const router = Router();
const teamController = new TeamController();

// ==================== TEAMS ====================

router.post('/projects/:id/teams', (req, res) => teamController.createTeam(req, res));


router.get('/projects/:id/teams', (req, res) => teamController.getTeamsByProject(req, res));


router.put('/teams/:id', (req, res) => teamController.updateTeam(req, res));


router.delete('/teams/:id', (req, res) => teamController.deleteTeam(req, res));





// // ==================== TEAM MEMBERS ====================

// router.post('/teams/:id/members', (req, res) => teamController.addTeamMember(req, res));


// router.get('/teams/:id/members', (req, res) => teamController.getTeamMembers(req, res));


// router.put('/teams/:id/members/:userId', (req, res) => teamController.updateTeamMemberRole(req, res));


// router.delete('/teams/:id/members/:userId', (req, res) => teamController.removeTeamMember(req, res));

// // ==================== TEAM MEMBER PERMISSIONS ====================

// router.post('/teams/:id/permissions', (req, res) => teamController.addPermission(req, res));


// router.get('/teams/:id/permissions', (req, res) => teamController.getPermissions(req, res));


// router.delete('/teams/:id/permissions', (req, res) => teamController.removePermission(req, res));

export default router;
