import { AppDataSource } from "../config/database";
import { mailerTransporter } from "../config/mailer";
import {
  Notification,
  NotificationRefTable,
  NotificationType,
} from "../models/notification.model";
import { User } from "../models/user.model";

type CreateNotificationInput = {
  userEmail: string;
  type: NotificationType;
  title: string;
  content: string;
  refId?: string | null;
  refTable?: NotificationRefTable | null;
};

class NotificationService {
  private notificationRepo = AppDataSource.getRepository(Notification);
  private userRepo = AppDataSource.getRepository(User);

  async sendAndSave(input: CreateNotificationInput) {
    const user = await this.userRepo.findOne({
      where: { email: input.userEmail },
    });

    if (!user) {
      throw new Error("User not found for given email");
    }

    const notification = this.notificationRepo.create({
      user_id: user.id,
      type: input.type,
      title: input.title,
      content: input.content,
      ref_id: input.refId ?? null,
      ref_table: input.refTable ?? null,
    });

    const saved = await this.notificationRepo.save(notification);

    const from =
      process.env.MAIL_FROM || process.env.SMTP_USER || "no-reply@example.com";

    if (mailerTransporter.options && (mailerTransporter as any).transporter) {
      // noop: keep type checker calm in case implementation changes
    }

    // Gửi email nếu SMTP được cấu hình đầy đủ
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      try {
        await mailerTransporter.sendMail({
          from,
          to: user.email,
          subject: input.title,
          text: input.content,
          html: `<p>${input.content}</p>`,
        });
      } catch (error) {
        console.error("[notification] Failed to send email notification", error);
      }
    }

    return saved;
  }
}

export const notificationService = new NotificationService();

