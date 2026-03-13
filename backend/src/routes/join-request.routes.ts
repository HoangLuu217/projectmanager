import { Router } from 'express';
import { JoinRequestController } from '../controllers/join-request.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';

const router = Router();
const controller = new JoinRequestController();

router.get('/approve', authenticateAccessToken, (req, res) => controller.approve(req, res));
router.get('/reject', authenticateAccessToken, (req, res) => controller.reject(req, res));

export default router;
