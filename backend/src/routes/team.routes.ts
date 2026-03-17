import express, { Request, Response } from 'express';
import { TeamController } from '../controllers/team.controller';

const router = express.Router();
const teamController = new TeamController();

// ==================== TEAMS ====================

router.post('/projects/:id/teams', (req: Request, res: Response) => teamController.createTeam(req, res));

router.get('/projects/:id/teams', (req: Request, res: Response) => teamController.getTeamsByProject(req, res));

// Update team (phải chỉ định project)
router.put('/projects/:projectId/teams/:id', (req: Request, res: Response) => teamController.updateTeam(req, res));

// Delete team (phải chỉ định project)
router.delete('/projects/:projectId/teams/:id', (req: Request, res: Response) => teamController.deleteTeam(req, res));

// ==================== TEAM MEMBERS ====================

router.post('/projects/:projectId/teams/:teamId/members', (req: Request, res: Response) => teamController.addTeamMember(req, res));

router.get('/projects/:projectId/teams/:teamId/members', (req: Request, res: Response) => teamController.getTeamMembers(req, res));

router.delete('/projects/:projectId/teams/:teamId/members/:userId', (req: Request, res: Response) => teamController.removeTeamMember(req, res));

// ==================== TEAM MEMBER PERMISSIONS ====================

router.post('/projects/:projectId/teams/:teamId/permissions', (req: Request, res: Response) => teamController.addPermission(req, res));

router.get('/projects/:projectId/teams/:teamId/permissions', (req: Request, res: Response) => teamController.getPermissions(req, res));

router.delete('/projects/:projectId/teams/:teamId/permissions', (req: Request, res: Response) => teamController.removePermission(req, res));

export default router;
