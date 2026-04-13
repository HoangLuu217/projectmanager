import { Router } from 'express';
import { authController } from '../controllers/auth.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';
import { validateRefreshToken } from '../middlewares/refresh-token.middleware';

const authRoutes = Router();

authRoutes.get('/gitlab/login', (req, res) => authController.gitlabLogin(req, res));
authRoutes.get('/connect/gitlab', authenticateAccessToken, (req, res) => authController.gitlabConnect(req as any, res));
authRoutes.delete('/connect/gitlab', authenticateAccessToken, (req, res) => authController.disconnectGitlab(req, res));
authRoutes.get('/gitlab/callback', (req, res) => authController.gitlabCallback(req, res));
authRoutes.get('/google/login', (req, res) => authController.googleLogin(req, res));
authRoutes.get('/google/callback', (req, res) => authController.googleCallback(req, res));
authRoutes.post('/otp/request', (req, res) => authController.requestOtp(req, res));
authRoutes.post('/otp/verify', (req, res) => authController.verifyOtp(req, res));
authRoutes.post('/refresh', validateRefreshToken, (req, res) => authController.refreshToken(req, res));
authRoutes.post('/logout', authenticateAccessToken, (req, res) => authController.logout(req, res));

export default authRoutes;
