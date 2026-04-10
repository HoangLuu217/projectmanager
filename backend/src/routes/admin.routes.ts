import { Router } from 'express';
import { userController } from '../controllers/user.controller';
import { authenticateAccessToken, requireAdminRole } from '../middlewares/auth.middleware';

const adminRoutes = Router();

adminRoutes.get('/admin/users', authenticateAccessToken, requireAdminRole, (req, res) =>
  userController.getUsersForAdmin(req as any, res),
);

adminRoutes.put('/admin/users/:id/role', authenticateAccessToken, requireAdminRole, (req, res) =>
  userController.updateUserRoleForAdmin(req as any, res),
);

adminRoutes.put('/admin/users/:id/status', authenticateAccessToken, requireAdminRole, (req, res) =>
  userController.updateUserStatusForAdmin(req as any, res),
);

export default adminRoutes;
