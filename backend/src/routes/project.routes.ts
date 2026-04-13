import { Router } from "express";
import { ProjectController } from "../controllers/project.controller";
import { getProjectVelocity } from "../controllers/adminSprintAnalytics.controller";
import { authenticateAccessToken, requireAdminRole } from "../middlewares/auth.middleware";
import { requireProjectPermission } from "../middlewares/permission.middleware";
import { ProjectPermission } from "../models/project-member-permission.model";

const router = Router();
const controller = new ProjectController();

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

router.post(
  "/:id/gitlab/access-token",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_PERMISSIONS),
  controller.rotateGitlabProjectAccessToken.bind(controller)
);

router.get(
  "/:id/gitlab/access-token",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_PERMISSIONS),
  controller.getGitlabProjectAccessToken.bind(controller)
);

router.get(
  "/:id/gitlab/repository",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_PROJECT),
  controller.getLinkedGitlabRepository.bind(controller)
);

router.get(
  "/:id/gitlab/repositories",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_PERMISSIONS),
  controller.listGitlabRepositories.bind(controller)
);

router.put(
  "/:id/gitlab/repository",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_PERMISSIONS),
  controller.linkGitlabRepository.bind(controller)
);

router.get(
  "/",
  authenticateAccessToken,
  controller.getAllProjects.bind(controller)
);

// Analytics routes
router.get(
  "/:projectId/analytics/velocity",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_PROJECT),
  (req, res) => getProjectVelocity(req, res)
);

router.get(
  "/favorites",
  authenticateAccessToken,
  controller.getFavoriteProjects.bind(controller)
);

router.get(
  "/admin/list",
  authenticateAccessToken,
  requireAdminRole,
  controller.getAdminProjects.bind(controller)
);

router.post(
  "/:id/favorite",
  authenticateAccessToken,
  controller.addFavoriteProject.bind(controller)
);

router.delete(
  "/:id/favorite",
  authenticateAccessToken,
  controller.removeFavoriteProject.bind(controller)
);

router.get(
  "/:id",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_PROJECT),
  controller.getProjectById.bind(controller)
);

router.get(
  "/:id/metrics",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_PROJECT),
  controller.getProjectMetrics.bind(controller)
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

router.delete(
  "/:id/leave",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.VIEW_PROJECT),
  controller.leaveProject.bind(controller)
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

router.get(
  "/:id/my-permissions",
  authenticateAccessToken,
  controller.getMyPermissions.bind(controller)
);

router.delete(
  "/:id/permissions",
  authenticateAccessToken,
  requireProjectPermission(ProjectPermission.MANAGE_PERMISSIONS),
  controller.revokePermission.bind(controller)
);

router.get(
  "/search/list",
  authenticateAccessToken,
  controller.searchProjects.bind(controller)
);

export default router;
