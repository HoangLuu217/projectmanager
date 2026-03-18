import { Router } from "express";
import { ProjectController } from "../controllers/project.controller";
import { JoinRequestController } from "../controllers/join-request.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { requireProjectPermission } from "../middlewares/permission.middleware";
import { ProjectPermission } from "../models/project-member-permission.model";

const router = Router();
const controller = new ProjectController();
const joinRequestController = new JoinRequestController();

// project CRUD
router.post(
  "/",
  authenticateAccessToken,
  controller.createProject.bind(controller)
);

router.post(
  "/gitlab",
  authenticateAccessToken,
  controller.createGitlabProject.bind(controller)
);

router.get(
  "/",
  authenticateAccessToken,
  controller.getAllProjects.bind(controller)
);

router.get(
  "/:id",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_PROJECT),
  controller.getProjectById.bind(controller)
);

// join requests
router.post(
  "/:id/join-request",
  authenticateAccessToken,
  joinRequestController.create.bind(joinRequestController)
);

router.get(
  "/:id/join-requests",
  authenticateAccessToken,
  joinRequestController.getProjectRequests.bind(joinRequestController)
);

router.post(
  "/:id/join-requests/:requestId/approve",
  authenticateAccessToken,
  joinRequestController.approveById.bind(joinRequestController)
);

router.post(
  "/:id/join-requests/:requestId/reject",
  authenticateAccessToken,
  joinRequestController.rejectById.bind(joinRequestController)
);

router.put(
  "/:id",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_MEMBER),
  controller.updateProject.bind(controller)
);

router.delete(
  "/:id",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_MEMBER),
  controller.deleteProject.bind(controller)
);

// activities
router.get(
  "/:id/activities",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_PROJECT),
  controller.getActivities.bind(controller)
);

// members
router.post(
  "/:id/members",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_MEMBER),
  controller.addMember.bind(controller)
);

router.get(
  "/:id/members",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_MEMBERS),
  controller.getMembers.bind(controller)
);

router.put(
  "/:id/members/:userId",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_MEMBER),
  controller.updateMemberRole.bind(controller)
);

router.delete(
  "/:id/members/:userId",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_MEMBER),
  controller.removeMember.bind(controller)
);

// permissions
router.post(
  "/:id/permissions",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_PERMISSIONS),
  controller.grantPermission.bind(controller)
);

router.get(
  "/:id/permissions",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_PERMISSIONS),
  controller.getPermissions.bind(controller)
);

router.delete(
  "/:id/permissions",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_PERMISSIONS),
  controller.revokePermission.bind(controller)
);

export default router;
