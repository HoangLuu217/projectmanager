import { Request, Response } from "express";
import {
  NotificationRefTable,
  NotificationType,
} from "../models/notification.model";
import { notificationService } from "../services/notification.service";

export class NotificationController {
  async testCreate(req: Request, res: Response) {
    try {
      const {
        user_email,
        type,
        title,
        content,
        ref_id,
        ref_table,
      }: {
        user_email: string;
        type: NotificationType;
        title: string;
        content: string;
        ref_id?: string | null;
        ref_table?: NotificationRefTable | null;
      } = req.body;

      if (!user_email || !type || !title || !content) {
        return res.status(400).json({
          message:
            "user_email, type, title, content are required to create test notification",
        });
      }

      const notification = await notificationService.sendAndSave({
        userEmail: user_email,
        type,
        title,
        content,
        refId: ref_id ?? null,
        refTable: ref_table ?? null,
      });

      return res.json({
        message: "Notification created and email sent (if SMTP configured)",
        data: notification,
      });
    } catch (error: any) {
      return res.status(400).json({
        message: error?.message || "Failed to create notification",
      });
    }
  }
}

