import { Router } from 'express';
import { userController } from '../controllers/user.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';

const userRoutes = Router();

// Lấy thông tin user hiện tại
userRoutes.get('/me', authenticateAccessToken, (req, res) => userController.getCurrentUser(req as any, res));

export default userRoutes;