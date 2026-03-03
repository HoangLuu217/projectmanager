import { Router } from "express";
import { NotificationController } from "../controllers/notification.controller";

const router = Router();
const controller = new NotificationController();

// API test: tạo notification + gửi email dựa trên body
router.post("/test", (req, res) => controller.testCreate(req, res));

export default router;

