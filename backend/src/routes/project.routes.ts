import { Router } from "express";
import { ProjectController } from "../controllers/project.controller";
import { authenticateAccessToken } from "../middlewares/auth.middleware";
import { requireProjectPermission } from "../middlewares/permission.middleware";

const router = Router();
const controller = new ProjectController();

// project CRUD
router.post(
  "/",
  authenticateAccessToken,
  controller.createProject.bind(controller)
);

router.get(
  "/",
  authenticateAccessToken,
  controller.getAllProjects.bind(controller)
);

router.get(
  "/:id",
  authenticateAccessToken,
  requireProjectPermission("VIEW_PROJECT"),
  controller.getProjectById.bind(controller)
);

router.put(
  "/:id",
  authenticateAccessToken,
  requireProjectPermission("MANAGE_MEMBER"),
  controller.updateProject.bind(controller)
);

router.delete(
  "/:id",
  authenticateAccessToken,
  requireProjectPermission("MANAGE_MEMBER"),
  controller.deleteProject.bind(controller)
);

// members
router.post(
  "/:id/members",
  authenticateAccessToken,
  requireProjectPermission("MANAGE_MEMBER"),
  controller.addMember.bind(controller)
);

router.get(
  "/:id/members",
  authenticateAccessToken,
  requireProjectPermission("VIEW_PROJECT"),
  controller.getMembers.bind(controller)
);

router.put(
  "/:id/members/:userId",
  authenticateAccessToken,
  requireProjectPermission("MANAGE_MEMBER"),
  controller.updateMemberRole.bind(controller)
);

router.delete(
  "/:id/members/:userId",
  authenticateAccessToken,
  requireProjectPermission("MANAGE_MEMBER"),
  controller.removeMember.bind(controller)
);

// permissions
router.post(
  "/:id/permissions",
  authenticateAccessToken,
  requireProjectPermission("MANAGE_MEMBER"),
  controller.grantPermission.bind(controller)
);

router.get(
  "/:id/permissions",
  authenticateAccessToken,
  requireProjectPermission("MANAGE_MEMBER"),
  controller.getPermissions.bind(controller)
);

router.delete(
  "/:id/permissions",
  authenticateAccessToken,
  requireProjectPermission("MANAGE_MEMBER"),
  controller.revokePermission.bind(controller)
);

export default router;
