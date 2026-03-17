import express, { Request, Response } from 'express';
import { userController } from '../controllers/user.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';

const userRoutes = express.Router();

// Lấy thông tin user hiện tại
userRoutes.get('/me', authenticateAccessToken, (req: Request, res: Response) => userController.getCurrentUser(req as any, res));

export default userRoutes;