import express, { Request, Response } from "express";
import { NotificationController } from "../controllers/notification.controller";

const router = express.Router();
const controller = new NotificationController();

// Lấy danh sách notification theo user_id (query)
router.get("/", (req: Request, res: Response) => controller.getByUser(req, res));

// Tạo notification (lưu DB)
router.post("/", (req: Request, res: Response) => controller.create(req, res));

// Cập nhật is_read = true cho tất cả notification của user (query user_id)
router.patch("/mark-all-read", (req: Request, res: Response) => controller.markAllAsRead(req, res));

// Cập nhật trạng thái is_read của 1 notification
router.patch("/:id/is-read", (req: Request, res: Response) => controller.updateIsRead(req, res));

export default router;

