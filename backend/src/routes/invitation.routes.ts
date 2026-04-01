import { Router } from 'express';
import { InvitationController } from '../controllers/invitation.controller';
import { authenticateAccessToken } from '../middlewares/auth.middleware';

const router = Router();
const controller = new InvitationController();

router.post('/projects/:projectId/join-links', authenticateAccessToken, (req, res) =>
  controller.createProjectJoinLink(req, res)
);

router.get('/join-links/:token', (req, res) =>
  controller.getJoinLinkDetails(req, res)
);

router.post('/join-links/:token/request', authenticateAccessToken, (req, res) =>
  controller.requestJoinByToken(req, res)
);

router.post('/projects/:projectId/join-link/request', authenticateAccessToken, (req, res) =>
  controller.requestJoinByProjectLink(req, res)
);

router.post('/projects/:projectId/invite', authenticateAccessToken, (req, res) =>
  controller.createInvitation(req, res)
);

router.get('/projects/:projectId/invitations', authenticateAccessToken, (req, res) =>
  controller.getProjectInvitations(req, res)
);

router.get('/invite/:token', (req, res) =>
  controller.getInvitationByToken(req, res)
);

router.post('/invite/:token/accept', authenticateAccessToken, (req, res) =>
  controller.acceptInvitation(req, res)
);

router.delete('/invitations/:invitationId', authenticateAccessToken, (req, res) =>
  controller.cancelInvitation(req, res)
);

router.post('/invitations/:invitationId/resend', authenticateAccessToken, (req, res) =>
  controller.resendInvitation(req, res)
);

router.post('/invitations/:invitationId/approve', authenticateAccessToken, (req, res) =>
  controller.approveInvitation(req, res)
);

router.post('/invitations/:invitationId/reject', authenticateAccessToken, (req, res) =>
  controller.rejectInvitation(req, res)
);

export default router;
