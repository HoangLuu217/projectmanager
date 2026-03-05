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

  private buildEmailContent(input: CreateNotificationInput, user: User) {
    const appName = process.env.APP_NAME || "Project Management Platform";

    const subjectPrefix = `[${appName}] `;
    const subject = `${subjectPrefix}${input.title}`;

    const text = `${input.title}\n\n${input.content}\n\n— ${appName}`;

    const html = `
      <div style="font-family: system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background-color: #f5f5f7; padding: 24px;">
        <div style="max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 12px; box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08); overflow: hidden;">
          <div style="padding: 20px 24px; border-bottom: 1px solid #e5e7eb; background: linear-gradient(135deg, #0f172a, #1f2937); color: #f9fafb;">
            <div style="font-size: 13px; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.8; margin-bottom: 4px;">
              Notification
            </div>
            <div style="font-size: 18px; font-weight: 600;">
              ${input.title}
            </div>
          </div>

          <div style="padding: 20px 24px; color: #111827; font-size: 14px; line-height: 1.6;">
            <p style="margin: 0 0 12px 0;">Xin chào <strong>${(user as any).full_name || user.email}</strong>,</p>
            <p style="margin: 0 0 16px 0; white-space: pre-line;">${input.content}</p>

            ${
              input.refId && input.refTable
                ? `<p style="margin: 16px 0 0 0; font-size: 12px; color: #6b7280;">
                     Tham chiếu: <strong>${input.refTable}</strong> – ID: <code style="background: #f3f4f6; padding: 2px 4px; border-radius: 4px;">${input.refId}</code>
                   </p>`
                : ""
            }
          </div>

          <div style="padding: 16px 24px; border-top: 1px solid #e5e7eb; background: #f9fafb; color: #6b7280; font-size: 12px;">
            <p style="margin: 0 0 4px 0;">Đây là email thông báo tự động từ hệ thống <strong>${appName}</strong>.</p>
            <p style="margin: 0;">Vui lòng không trả lời trực tiếp email này.</p>
          </div>
        </div>
      </div>
    `;

    return { subject, text, html };
  }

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
        const { subject, text, html } = this.buildEmailContent(input, user);

        await mailerTransporter.sendMail({
          from,
          to: user.email,
          subject,
          text,
          html,
        });
      } catch (error) {
        console.error("[notification] Failed to send email notification", error);
      }
    }

    return saved;
  }
}

export const notificationService = new NotificationService();

