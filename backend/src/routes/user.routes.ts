import { Router } from 'express';
import { userController } from '../controllers/user.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';
import { uploadAvatar } from '../middlewares/upload.middleware';

const userRoutes = Router();

// Get all active users
userRoutes.get('/all', authenticateAccessToken, (req, res) => userController.getAllUsers(req as any, res));

// Search users by name/email
userRoutes.get('/search', authenticateAccessToken, (req, res) => userController.searchUsers(req as any, res));

// Lấy thông tin user hiện tại
userRoutes.get('/me', authenticateAccessToken, (req, res) => userController.getCurrentUser(req as any, res));

// Lấy các hoạt động của user
userRoutes.get('/me/activities', authenticateAccessToken, (req, res) => userController.getUserActivities(req as any, res));

// Lấy thông tin profile của user khác
userRoutes.get('/:id/profile', authenticateAccessToken, (req, res) => userController.getUserProfileById(req as any, res));

// Cập nhật thông tin profile
userRoutes.put('/me/profile', authenticateAccessToken, (req, res) => userController.updateProfile(req as any, res));

// Upload avatar
userRoutes.post('/me/avatar', authenticateAccessToken, uploadAvatar, (req, res) => userController.uploadAvatar(req as any, res));

export default userRoutes;