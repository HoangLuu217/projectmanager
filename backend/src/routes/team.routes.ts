import { Router } from 'express';
import { TeamController } from '../controllers/team.controller';

const router = Router();
const teamController = new TeamController();

// ==================== TEAMS ====================
// POST /projects/:id/teams → Tạo team
router.post('/projects/:id/teams', (req, res) => teamController.createTeam(req, res));

// GET /projects/:id/teams → Danh sách teams
router.get('/projects/:id/teams', (req, res) => teamController.getTeamsByProject(req, res));

// PUT /teams/:id → Sửa team
router.put('/teams/:id', (req, res) => teamController.updateTeam(req, res));

// DELETE /teams/:id → Xóa team
router.delete('/teams/:id', (req, res) => teamController.deleteTeam(req, res));

// ==================== TEAM MEMBERS ====================
// POST /teams/:id/members → Thêm user vào team
router.post('/teams/:id/members', (req, res) => teamController.addTeamMember(req, res));

// GET /teams/:id/members → Xem danh sách members
router.get('/teams/:id/members', (req, res) => teamController.getTeamMembers(req, res));

// PUT /teams/:id/members/:userId → Đổi role
router.put('/teams/:id/members/:userId', (req, res) => teamController.updateTeamMemberRole(req, res));

// DELETE /teams/:id/members/:userId → Remove khỏi team
router.delete('/teams/:id/members/:userId', (req, res) => teamController.removeTeamMember(req, res));

// ==================== TEAM MEMBER PERMISSIONS ====================
// POST /teams/:id/permissions → Thêm permission
router.post('/teams/:id/permissions', (req, res) => teamController.addPermission(req, res));

// GET /teams/:id/permissions → Xem permissions
router.get('/teams/:id/permissions', (req, res) => teamController.getPermissions(req, res));

// DELETE /teams/:id/permissions → Xóa permission
router.delete('/teams/:id/permissions', (req, res) => teamController.removePermission(req, res));

export default router;
