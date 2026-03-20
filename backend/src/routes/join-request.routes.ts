import { Router } from 'express';
import { JoinRequestController } from '../controllers/join-request.controller';
import { authenticateAccessToken, type AuthenticatedRequest } from '../middlewares/auth.middleware';

const router = Router();
const controller = new JoinRequestController();

// Invitation creation by project owner/manager
router.post('/projects/:projectId/invite', authenticateAccessToken, (req, res) => 
  controller.createInvitation(req as AuthenticatedRequest, res)
);

// Get invitations for a project
router.get('/projects/:projectId/invitations', authenticateAccessToken, (req, res) => 
  controller.getProjectInvitations(req as AuthenticatedRequest, res)
);

// Accept invitation via token (user clicks link in email)
router.post('/invite/:token/accept', authenticateAccessToken, (req, res) => 
  controller.acceptInvitation(req as AuthenticatedRequest, res)
);

// Cancel/revoke an invitation
router.delete('/invitations/:invitationId', authenticateAccessToken, (req, res) => 
  controller.cancelInvitation(req as AuthenticatedRequest, res)
);

// Resend invitation email
router.post('/invitations/:invitationId/resend', authenticateAccessToken, (req, res) => 
  controller.resendInvitation(req as AuthenticatedRequest, res)
);

export default router;
