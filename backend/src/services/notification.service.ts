import { AppDataSource } from "../config/database";
import { mailerTransporter } from "../config/mailer";
import {
  Notification,
  NotificationRefTable,
  NotificationType,
} from "../models/notification.model";
import { User } from "../models/user.model";
import {
  emitNotificationCreated,
  emitNotificationDeleted,
} from "../socket/notification.socket";

type CreateNotificationInput = {
  userEmail: string;
  type: NotificationType;
  title: string;
  content: string;
  refId?: string | null;
  refTable?: NotificationRefTable | null;
  actionUrl?: string | null;
  actionLabel?: string | null;
};

type CreateNotificationDbInput = {
  userId: number;
  type: NotificationType;
  title: string;
  content: string;
  isRead?: boolean;
  refId?: string | null;
  refTable?: NotificationRefTable | null;
  actionUrl?: string | null;
  actionLabel?: string | null;
};

type SendAndSaveByUserIdInput = {
  userId: number;
  type: NotificationType;
  title: string;
  content: string;
  isRead?: boolean;
  refId?: string | null;
  refTable?: NotificationRefTable | null;
  actionUrl?: string | null;
  actionLabel?: string | null;
};

class NotificationService {
  private notificationRepo = AppDataSource.getRepository(Notification);
  private userRepo = AppDataSource.getRepository(User);

  private async sendEmailNotification(
    input: CreateNotificationInput,
    user: User,
    from: string,
  ): Promise<void> {
    const { subject, text, html } = this.buildEmailContent(input, user);

    await mailerTransporter.sendMail({
      from,
      to: user.email,
      subject,
      text,
      html,
    });
  }

  async getByUserId(userId: number, options?: { isRead?: boolean; limit?: number }) {
    const qb = this.notificationRepo
      .createQueryBuilder("n")
      .where("n.user_id = :userId", { userId })
      .orderBy("n.created_at", "DESC");

    if (typeof options?.isRead === "boolean") {
      qb.andWhere("n.is_read = :isRead", { isRead: options.isRead });
    }

    if (options?.limit && options.limit > 0) {
      qb.take(options.limit);
    }

    return qb.getMany();
  }

  async updateIsRead(id: number, isRead: boolean) {
    const notification = await this.notificationRepo.findOne({
      where: { id },
    });

    if (!notification) {
      throw new Error("Notification not found");
    }

    notification.is_read = isRead;
    return this.notificationRepo.save(notification);
  }

  async markAllAsReadByUserId(userId: number) {
    const result = await this.notificationRepo
      .createQueryBuilder()
      .update(Notification)
      .set({ is_read: true })
      .where("user_id = :userId", { userId })
      .andWhere("is_read = :isRead", { isRead: false })
      .execute();

    return {
      affected: result.affected ?? 0,
    };
  }

  async deleteByIdAndUserId(id: number, userId: number) {
    const result = await this.notificationRepo
      .createQueryBuilder()
      .delete()
      .from(Notification)
      .where("id = :id", { id })
      .andWhere("user_id = :userId", { userId })
      .execute();

    return {
      affected: result.affected ?? 0,
    };
  }

  async deleteManyByIdsAndUserId(ids: number[], userId: number) {
    if (!ids.length) {
      return { affected: 0 };
    }

    const result = await this.notificationRepo
      .createQueryBuilder()
      .delete()
      .from(Notification)
      .where("id IN (:...ids)", { ids })
      .andWhere("user_id = :userId", { userId })
      .execute();

    return {
      affected: result.affected ?? 0,
    };
  }

  async deleteByUserIdTypeAndRefId(
    userId: number,
    type: NotificationType,
    refId: string
  ) {
    const result = await this.notificationRepo
      .createQueryBuilder()
      .delete()
      .from(Notification)
      .where("user_id = :userId", { userId })
      .andWhere("type = :type", { type })
      .andWhere("ref_id = :refId", { refId })
      .execute();

    return {
      affected: result.affected ?? 0,
    };
  }

  /** Matches `invite:{token}` and `invite:{token}:{projectId}`; notifies clients via socket */
  async deleteInvitationReceivedByInviteToken(userId: number, token: string) {
    const prefix = `invite:${token}`;
    const rows = await this.notificationRepo
      .createQueryBuilder("n")
      .where("n.user_id = :userId", { userId })
      .andWhere("n.type = :type", { type: NotificationType.INVITATION_RECEIVED })
      .andWhere("n.ref_id LIKE :prefix", { prefix: `${prefix}%` })
      .getMany();

    const ids = rows.map((n) => n.id);
    if (!ids.length) {
      return { affected: 0 };
    }

    await this.notificationRepo
      .createQueryBuilder()
      .delete()
      .from(Notification)
      .where("id IN (:...ids)", { ids })
      .andWhere("user_id = :userId", { userId })
      .execute();

    emitNotificationDeleted(userId, ids);

    return {
      affected: ids.length,
    };
  }

  async createNotification(input: CreateNotificationDbInput) {
    const notification = this.notificationRepo.create({
      user_id: input.userId,
      type: input.type,
      title: input.title,
      content: input.content,
      is_read: typeof input.isRead === "boolean" ? input.isRead : false,
      ref_id: input.refId ?? null,
      ref_table: input.refTable ?? null,
    });

    const saved = await this.notificationRepo.save(notification);
    emitNotificationCreated(saved);
    return saved;
  }

  async sendAndSaveByUserId(input: SendAndSaveByUserIdInput) {
    const user = await this.userRepo.findOne({
      where: { id: input.userId },
    });

    if (!user) {
      throw new Error("User not found for given id");
    }

    console.log(`[Notification] Creating notification for user ${user.id} (${user.email}), type: ${input.type}`);

    const notification = this.notificationRepo.create({
      user_id: user.id,
      type: input.type,
      title: input.title,
      content: input.content,
      is_read: typeof input.isRead === "boolean" ? input.isRead : false,
      ref_id: input.refId ?? null,
      ref_table: input.refTable ?? null,
    });

    const saved = await this.notificationRepo.save(notification);
    console.log(`[Notification] Notification saved with ID ${saved.id}`);
    emitNotificationCreated(saved);

    const from =
      process.env.MAIL_FROM || process.env.SMTP_USER || "no-reply@example.com";

    if (mailerTransporter.options && (mailerTransporter as any).transporter) {
      // noop: keep type checker calm in case implementation changes
    }

    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      console.log(`[Notification] SMTP configured, queueing email to ${user.email}`);
      setImmediate(() => {
        void this.sendEmailNotification(
          {
            userEmail: user.email,
            type: input.type,
            title: input.title,
            content: input.content,
            refId: input.refId,
            refTable: input.refTable,
            actionUrl: input.actionUrl,
            actionLabel: input.actionLabel,
          },
          user,
          from,
        )
          .then(() => {
            console.log(`[Notification] Email sent successfully to ${user.email}`);
          })
          .catch((error) => {
            console.error("[notification] Failed to send email notification by user id", error);
          });
      });
    } else {
      console.log(`[Notification] SMTP not configured (SMTP_HOST: ${!!process.env.SMTP_HOST}, SMTP_USER: ${!!process.env.SMTP_USER}, SMTP_PASS: ${!!process.env.SMTP_PASS})`);
    }

    return saved;
  }

  private buildFullUrl(url: string): string {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    // If relative path, prepend APP_URL or use default
    const baseUrl = process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:3000';
    return `${baseUrl}${url}`;
  }

  private buildEmailContent(input: CreateNotificationInput, user: User) {
    const appName = process.env.APP_NAME || "Project Management Platform";

    const subjectPrefix = `[${appName}] `;
    const subject = `${subjectPrefix}${input.title}`;

    const text = `${input.title}\n\n${input.content}\n\n— ${appName}`;

    if (input.type === NotificationType.OTP_LOGIN) {
      const otpMatch = input.content.match(/\b(\d{4,8})\b/);
      const otpCode = otpMatch?.[1] ?? '------';
      const minutesMatch = input.content.match(/(\d+)\s*minute/i);
      const expiresIn = minutesMatch?.[1] ?? 'a few';

      const otpHtml = `
      <div style="font-family:'Segoe UI', Arial, sans-serif; background:#f3f6fb; padding:28px;">
        <div style="max-width:640px; margin:0 auto; background:#ffffff; border:1px solid #dbe3ef; border-radius:16px; overflow:hidden; box-shadow:0 10px 30px rgba(15,23,42,0.08);">
          <div style="padding:18px 24px; background:linear-gradient(120deg,#1e293b,#0f766e); color:#ffffff;">
            <div style="font-size:12px; letter-spacing:0.08em; text-transform:uppercase; opacity:0.9;">${appName}</div>
            <h2 style="margin:8px 0 0 0; font-size:24px; line-height:1.25;">Login Verification Code</h2>
          </div>

          <div style="padding:24px; color:#0f172a;">
            <p style="margin:0 0 12px 0; font-size:14px;">Hi <strong>${(user as any).full_name || user.email}</strong>,</p>
            <p style="margin:0 0 16px 0; font-size:14px; line-height:1.6;">Use this one-time code to complete your sign in:</p>

            <div style="margin:0 0 16px 0; padding:16px; border:1px dashed #94a3b8; border-radius:12px; background:#f8fafc; text-align:center;">
              <div style="font-size:34px; line-height:1; letter-spacing:8px; font-weight:800; color:#0f172a;">${otpCode}</div>
            </div>

            <p style="margin:0; font-size:13px; color:#475569;">This code expires in <strong>${expiresIn} minute(s)</strong>.</p>
          </div>

          <div style="padding:14px 24px; border-top:1px solid #e2e8f0; background:#f8fafc; color:#64748b; font-size:12px; line-height:1.5;">
            Never share this OTP with anyone. If you did not request it, please ignore this email.
          </div>
        </div>
      </div>
    `;

      const otpText = [
        input.title,
        '',
        `OTP code: ${otpCode}`,
        `Expires in: ${expiresIn} minute(s)`,
        '',
        'Never share this OTP with anyone.',
        `- ${appName}`,
      ].join('\n');

      return { subject, text: otpText, html: otpHtml };
    }

    const actionLabel = input.actionLabel?.trim() || 'View Details';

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
            <p style="margin: 0 0 12px 0;">Hello <strong>${(user as any).full_name || user.email}</strong>,</p>
            <p style="margin: 0 0 16px 0; white-space: pre-line;">${input.content}</p>
            ${
              input.actionUrl
                ? `
                <div style="margin: 20px 0 16px 0;">
                  <a href="${this.buildFullUrl(input.actionUrl)}" style="display: inline-block; padding: 12px 24px; background: #0f766e; color: #ffffff; text-decoration: none; border-radius: 8px; font-weight: 600; font-size: 14px;">
                    ${actionLabel}
                  </a>
                </div>
                `
                : ''
            }
          </div>

          <div style="padding: 16px 24px; border-top: 1px solid #e5e7eb; background: #f9fafb; color: #6b7280; font-size: 12px;">
            <p style="margin: 0 0 4px 0;">This is an automated notification email from <strong>${appName}</strong>.</p>
            <p style="margin: 0;">Please do not reply directly to this email.</p>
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
    emitNotificationCreated(saved);

    const from =
      process.env.MAIL_FROM || process.env.SMTP_USER || "no-reply@example.com";

    if (mailerTransporter.options && (mailerTransporter as any).transporter) {
      // noop: keep type checker calm in case implementation changes
    }

    // Send email if SMTP is fully configured
    if (process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS) {
      setImmediate(() => {
        void this.sendEmailNotification(input, user, from).catch((error) => {
          console.error("[notification] Failed to send email notification", error);
        });
      });
    }

    return saved;
  }
}

export const notificationService = new NotificationService();

