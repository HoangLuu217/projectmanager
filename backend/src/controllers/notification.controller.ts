import { Request, Response } from "express";
import {
  NotificationRefTable,
  NotificationType,
} from "../models/notification.model";
import { notificationService } from "../services/notification.service";

export class NotificationController {
  // create, updateIsRead, getByUser, markAllAsRead được định nghĩa phía dưới
  async create(req: Request, res: Response) {
    try {
      const {
        user_id,
        type,
        title,
        content,
        ref_id,
        ref_table,
      }: {
        user_id: number;
        type: NotificationType;
        title: string;
        content: string;
        ref_id?: string | null;
        ref_table?: NotificationRefTable | null;
      } = req.body;

      const numericUserId = Number(user_id);
      if (!Number.isFinite(numericUserId)) {
        return res.status(400).json({ message: "user_id must be a number" });
      }

      if (!type || !title || !content) {
        return res.status(400).json({
          message: "type, title, content are required",
        });
      }

      const created = await notificationService.sendAndSaveByUserId({
        userId: numericUserId,
        type,
        title,
        content,
        refId: ref_id ?? null,
        refTable: ref_table ?? null,
      });

      return res.status(201).json({
        message: "Notification created and email sent (if SMTP configured)",
        data: created,
      });
    } catch (error: any) {
      return res.status(400).json({
        message: error?.message || "Failed to create notification",
      });
    }
  }

  async updateIsRead(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { is_read } = req.body as { is_read?: boolean };

      const numericId = Number(id);

      if (!Number.isFinite(numericId)) {
        return res.status(400).json({
          message: "id must be a number",
        });
      }

      if (typeof is_read !== "boolean") {
        return res.status(400).json({
          message: "is_read (boolean) is required in body",
        });
      }

      const updated = await notificationService.updateIsRead(numericId, is_read);

      return res.json({
        message: "Notification updated",
        data: updated,
      });
    } catch (error: any) {
      return res.status(400).json({
        message: error?.message || "Failed to update notification",
      });
    }
  }

  async getByUser(req: Request, res: Response) {
    try {
      const { user_id, is_read, limit } = req.query;

      if (!user_id || typeof user_id !== "string") {
        return res.status(400).json({
          message: "user_id is required",
        });
      }

      const numericUserId = Number(user_id);

      if (!Number.isFinite(numericUserId)) {
        return res.status(400).json({
          message: "user_id must be a number",
        });
      }

      const notifications = await notificationService.getByUserId(numericUserId, {
        isRead:
          typeof is_read === "string"
            ? is_read === "true"
            : undefined,
        limit:
          typeof limit === "string"
            ? Number(limit)
            : undefined,
      });

      return res.json({
        data: notifications,
      });
    } catch (error: any) {
      return res.status(400).json({
        message: error?.message || "Failed to get notifications",
      });
    }
  }

  async markAllAsRead(req: Request, res: Response) {
    try {
      const { user_id } = req.query;

      if (!user_id || typeof user_id !== "string") {
        return res.status(400).json({
          message: "user_id is required",
        });
      }

      const numericUserId = Number(user_id);
      if (!Number.isFinite(numericUserId)) {
        return res.status(400).json({
          message: "user_id must be a number",
        });
      }

      const result = await notificationService.markAllAsReadByUserId(numericUserId);

      return res.json({
        message: "All notifications marked as read",
        data: result,
      });
    } catch (error: any) {
      return res.status(400).json({
        message: error?.message || "Failed to update notifications",
      });
    }
  }

  async remove(req: Request, res: Response) {
    try {
      const { id } = req.params;
      const { user_id } = req.query;

      const numericId = Number(id);
      const numericUserId = Number(user_id);

      if (!Number.isFinite(numericId)) {
        return res.status(400).json({
          message: "id must be a number",
        });
      }

      if (!Number.isFinite(numericUserId)) {
        return res.status(400).json({
          message: "user_id must be a number",
        });
      }

      const result = await notificationService.deleteByIdAndUserId(
        numericId,
        numericUserId
      );

      if (!result.affected) {
        return res.status(404).json({
          message: "Notification not found",
        });
      }

      return res.json({
        message: "Notification deleted",
        data: result,
      });
    } catch (error: any) {
      return res.status(400).json({
        message: error?.message || "Failed to delete notification",
      });
    }
  }

  async removeMany(req: Request, res: Response) {
    try {
      const { user_id, ids } = req.body as {
        user_id?: number;
        ids?: number[];
      };

      const numericUserId = Number(user_id);
      if (!Number.isFinite(numericUserId)) {
        return res.status(400).json({
          message: "user_id must be a number",
        });
      }

      if (!Array.isArray(ids) || ids.length === 0) {
        return res.status(400).json({
          message: "ids (number[]) is required",
        });
      }

      const numericIds = ids
        .map((value) => Number(value))
        .filter((value) => Number.isFinite(value));

      if (numericIds.length === 0) {
        return res.status(400).json({
          message: "ids must contain valid numbers",
        });
      }

      const result = await notificationService.deleteManyByIdsAndUserId(
        numericIds,
        numericUserId
      );

      return res.json({
        message: "Notifications deleted",
        data: result,
      });
    } catch (error: any) {
      return res.status(400).json({
        message: error?.message || "Failed to delete notifications",
      });
    }
  }
}

