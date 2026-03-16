import crypto from 'crypto';
import axios from 'axios';
import { AppDataSource } from '../config/database';
import { User, UserRole } from '../models/user.model';
import { notificationService } from './notification.service';
import { NotificationType } from '../models/notification.model';
import { authService } from './auth.service';

const DEFAULT_OTP_TTL_MINUTES = 5;
const DEFAULT_OTP_MAX_ATTEMPTS = 5;

type OtpRecord = {
  otp_hash: string;
  expires_at: Date;
  attempts: number;
  created_at: Date;
};

const otpStore = new Map<string, OtpRecord>();

class OtpAuthService {
  private userRepo = AppDataSource.getRepository(User);

  private async verifyTurnstile(token: string, remoteIp?: string): Promise<void> {
    const secret = process.env.TURNSTILE_SECRET_KEY;
    if (!secret) {
      throw new Error('TURNSTILE_SECRET_KEY is not configured');
    }

    const payload = new URLSearchParams({
      secret,
      response: token,
    });

    if (remoteIp) {
      payload.append('remoteip', remoteIp);
    }

    const response = await axios.post(
      'https://challenges.cloudflare.com/turnstile/v0/siteverify',
      payload,
      { headers: { 'Content-Type': 'application/x-www-form-urlencoded' } },
    );

    if (!response.data?.success) {
      throw new Error('CAPTCHA_INVALID');
    }
  }

  private getOtpSecret(): string {
    const secret = process.env.OTP_SECRET || process.env.JWT_SECRET;
    if (!secret) {
      throw new Error('OTP_SECRET is not configured');
    }
    return secret;
  }

  private getOtpTtlMinutes(): number {
    const value = Number(process.env.OTP_TTL_MINUTES || DEFAULT_OTP_TTL_MINUTES);
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_OTP_TTL_MINUTES;
  }

  private getOtpMaxAttempts(): number {
    const value = Number(process.env.OTP_MAX_ATTEMPTS || DEFAULT_OTP_MAX_ATTEMPTS);
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_OTP_MAX_ATTEMPTS;
  }

  private normalizeEmail(email: string): string {
    return email.trim().toLowerCase();
  }

  private generateOtp(): string {
    const value = crypto.randomInt(0, 1_000_000);
    return value.toString().padStart(6, '0');
  }

  private hashOtp(otp: string): string {
    const secret = this.getOtpSecret();
    return crypto.createHmac('sha256', secret).update(otp).digest('hex');
  }

  private async ensureUser(email: string): Promise<User> {
    let user = await this.userRepo.findOne({ where: { email } });
    if (!user) {
      user = this.userRepo.create({
        email,
        full_name: email,
        avatar_url: null,
        role: UserRole.MEMBER,
        is_active: true,
      });
      user = await this.userRepo.save(user);
    }

    if (!user.is_active) {
      user.is_active = true;
      user = await this.userRepo.save(user);
    }

    return user;
  }

  async requestOtp(emailInput: string, captchaToken: string, remoteIp?: string): Promise<{ expires_at: Date }> {
    const email = this.normalizeEmail(emailInput);
    await this.verifyTurnstile(captchaToken, remoteIp);
    const user = await this.ensureUser(email);

    const otp = this.generateOtp();
    const ttlMinutes = this.getOtpTtlMinutes();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000);

    otpStore.set(user.email, {
      otp_hash: this.hashOtp(otp),
      expires_at: expiresAt,
      attempts: 0,
      created_at: new Date(),
    });

    const title = 'Your login OTP code';
    const content = `Your OTP code is ${otp}. It expires in ${ttlMinutes} minutes.`;

    await notificationService.sendAndSave({
      userEmail: user.email,
      type: NotificationType.OTP_LOGIN,
      title,
      content,
    });

    return { expires_at: expiresAt };
  }

  async verifyOtp(emailInput: string, otp: string) {
    const email = this.normalizeEmail(emailInput);
    const now = new Date();
    const record = otpStore.get(email);

    if (!record || record.expires_at.getTime() <= now.getTime()) {
      otpStore.delete(email);
      throw new Error('OTP_EXPIRED');
    }

    const maxAttempts = this.getOtpMaxAttempts();
    if (record.attempts >= maxAttempts) {
      otpStore.delete(email);
      throw new Error('OTP_MAX_ATTEMPTS');
    }

    const hashed = this.hashOtp(otp);
    if (hashed !== record.otp_hash) {
      record.attempts += 1;
      otpStore.set(email, record);
      throw new Error('OTP_INVALID');
    }

    otpStore.delete(email);

    return authService.loginWithEmailOtp(email);
  }
}

export const otpAuthService = new OtpAuthService();
