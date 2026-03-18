import { Router } from 'express';
import { userController } from '../controllers/user.controller';
import { internTrackingController } from '../controllers/intern-tracking.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';
import { uploadAvatar } from '../middlewares/upload.middleware';

const userRoutes = Router();

// Lấy thông tin user hiện tại
userRoutes.get('/me', authenticateAccessToken, (req, res) => userController.getCurrentUser(req as any, res));

// Lấy các hoạt động của user
userRoutes.get('/me/activities', authenticateAccessToken, (req, res) => userController.getUserActivities(req as any, res));

// Intern report by user id
userRoutes.get('/:id/intern-report', authenticateAccessToken, (req, res) => internTrackingController.getInternReport(req as any, res));
userRoutes.get('/:id/intern-report/stream', authenticateAccessToken, (req, res) => internTrackingController.streamInternReport(req as any, res));

// Cập nhật thông tin profile
userRoutes.put('/me/profile', authenticateAccessToken, (req, res) => userController.updateProfile(req as any, res));

// Upload avatar
userRoutes.post('/me/avatar', authenticateAccessToken, uploadAvatar, (req, res) => userController.uploadAvatar(req as any, res));

export default userRoutes;