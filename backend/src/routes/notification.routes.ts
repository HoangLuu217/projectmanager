import { Router } from "express";
import { NotificationController } from "../controllers/notification.controller";

const router = Router();
const controller = new NotificationController();

// Lấy danh sách notification theo user_id (query)
router.get("/", (req, res) => controller.getByUser(req, res));

// Tạo notification (lưu DB)
router.post("/", (req, res) => controller.create(req, res));

// Cập nhật is_read = true cho tất cả notification của user (query user_id)
router.patch("/mark-all-read", (req, res) => controller.markAllAsRead(req, res));

// Cập nhật trạng thái is_read của 1 notification
router.patch("/:id/is-read", (req, res) => controller.updateIsRead(req, res));

// Xóa 1 notification theo id + user_id
router.delete("/:id", (req, res) => controller.remove(req, res));

// Xóa nhiều notification theo ids + user_id
router.delete("/", (req, res) => controller.removeMany(req, res));

export default router;

