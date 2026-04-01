import crypto from 'crypto';
import axios from 'axios';
import { AppDataSource } from '../config/database';
import { getRedisClient } from '../config/redis';
import { User, UserRole } from '../models/user.model';
import { notificationService } from './notification.service';
import { NotificationType } from '../models/notification.model';
import { authService } from './auth.service';

const DEFAULT_OTP_TTL_MINUTES = 5;
const DEFAULT_OTP_MAX_ATTEMPTS = 5;
const LOGIN_LOCK_15_MINUTES_MS = 15 * 60 * 1000;
const LOGIN_LOCK_24_HOURS_MS = 24 * 60 * 60 * 1000;
const LOGIN_LOCK_THRESHOLD = 5;
const LOGIN_LOCK_HARD_THRESHOLD = 10;
const FAIL_TTL_SECONDS = 24 * 60 * 60;
const FAIL_KEY_PREFIX = 'auth:otp:fail:';
const LOCK_KEY_PREFIX = 'auth:otp:lock:';

type OtpRecord = {
  otp_hash: string;
  expires_at: Date;
  attempts: number;
  created_at: Date;
};

type LoginFailRecord = {
  failures: number;
  lock_until?: Date;
  last_failure_at: Date;
};

type FailureResult = {
  failures: number;
  lockUntil: Date | null;
  lockMs: number;
};

type OtpErrorCode = 'OTP_LOCKED' | 'OTP_INVALID' | 'OTP_EXPIRED' | 'OTP_MAX_ATTEMPTS';

export class OtpAuthError extends Error {
  code: OtpErrorCode;
  failures?: number;
  maxFailures?: number;
  retryAt?: Date | null;
  lockMinutes?: number;

  constructor(
    code: OtpErrorCode,
    options?: {
      failures?: number;
      maxFailures?: number;
      retryAt?: Date | null;
      lockMinutes?: number;
    },
  ) {
    super(code);
    this.code = code;
    this.failures = options?.failures;
    this.maxFailures = options?.maxFailures;
    this.retryAt = options?.retryAt ?? null;
    this.lockMinutes = options?.lockMinutes;
  }
}

const otpStore = new Map<string, OtpRecord>();
const loginFailStore = new Map<string, LoginFailRecord>();

class OtpAuthService {
  private userRepo = AppDataSource.getRepository(User);

  private isRedisConnectionReset(error: unknown): boolean {
    if (!error || typeof error !== 'object' || !('code' in error)) {
      return false;
    }

    return String((error as { code?: unknown }).code) === 'ECONNRESET';
  }

  private logRedisFallback(error: unknown, context: string): void {
    if (this.isRedisConnectionReset(error)) {
      console.warn(`[redis] fallback to in-memory in ${context} due to ECONNRESET`);
      return;
    }

    console.warn(`[redis] fallback to in-memory in ${context}:`, error);
  }

  private async verifyTurnstile(token: string, remoteIp?: string): Promise<void> {
    const bypassCaptcha = process.env.NODE_ENV !== 'production' && process.env.TURNSTILE_BYPASS === 'true';
    if (bypassCaptcha) {
      return;
    }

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

    let response;
    try {
      response = await axios.post(
        'https://challenges.cloudflare.com/turnstile/v0/siteverify',
        payload,
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 10000,
        },
      );
    } catch {
      throw new Error('CAPTCHA_UNREACHABLE');
    }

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

  private async getActiveLock(email: string, now: Date): Promise<Date | null> {
    const redis = await getRedisClient();
    if (redis) {
      try {
        const lockKey = `${LOCK_KEY_PREFIX}${email}`;
        const lockValue = await redis.get(lockKey);
        if (!lockValue) {
          return null;
        }

        const lockUntil = new Date(lockValue);
        if (Number.isNaN(lockUntil.getTime()) || lockUntil.getTime() <= now.getTime()) {
          await redis.del(lockKey);
          return null;
        }

        return lockUntil;
      } catch (error) {
        this.logRedisFallback(error, 'getActiveLock');
      }
    }

    const record = loginFailStore.get(email);
    if (!record?.lock_until) {
      return null;
    }

    if (record.lock_until.getTime() <= now.getTime()) {
      loginFailStore.delete(email);
      return null;
    }

    return record.lock_until;
  }

  private async registerFailure(email: string, now: Date): Promise<FailureResult> {
    const redis = await getRedisClient();
    if (redis) {
      try {
        const failKey = `${FAIL_KEY_PREFIX}${email}`;
        const lockKey = `${LOCK_KEY_PREFIX}${email}`;
        const failures = await redis.incr(failKey);
        if (failures === 1) {
          await redis.expire(failKey, FAIL_TTL_SECONDS);
        }

        const lockMs = failures >= LOGIN_LOCK_HARD_THRESHOLD
          ? LOGIN_LOCK_24_HOURS_MS
          : failures >= LOGIN_LOCK_THRESHOLD
            ? LOGIN_LOCK_15_MINUTES_MS
            : 0;

        if (lockMs > 0) {
          const lockUntil = new Date(now.getTime() + lockMs);
          await redis.set(lockKey, lockUntil.toISOString(), { PX: lockMs });
          return { failures, lockUntil, lockMs };
        }

        return { failures, lockUntil: null, lockMs: 0 };
      } catch (error) {
        this.logRedisFallback(error, 'registerFailure');
      }
    }

    const record = loginFailStore.get(email) ?? {
      failures: 0,
      last_failure_at: now,
    };

    record.failures += 1;
    record.last_failure_at = now;

    const lockMs = record.failures >= LOGIN_LOCK_HARD_THRESHOLD
      ? LOGIN_LOCK_24_HOURS_MS
      : record.failures >= LOGIN_LOCK_THRESHOLD
        ? LOGIN_LOCK_15_MINUTES_MS
        : 0;

    if (lockMs > 0) {
      record.lock_until = new Date(now.getTime() + lockMs);
    }

    loginFailStore.set(email, record);
    return { failures: record.failures, lockUntil: record.lock_until ?? null, lockMs };
  }

  private async clearFailures(email: string): Promise<void> {
    const redis = await getRedisClient();
    if (redis) {
      try {
        const failKey = `${FAIL_KEY_PREFIX}${email}`;
        const lockKey = `${LOCK_KEY_PREFIX}${email}`;
        await redis.del([failKey, lockKey]);
        return;
      } catch (error) {
        this.logRedisFallback(error, 'clearFailures');
      }
    }

    loginFailStore.delete(email);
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
    const now = new Date();
    const lockUntil = await this.getActiveLock(email, now);
    if (lockUntil) {
      throw new OtpAuthError('OTP_LOCKED', {
        retryAt: lockUntil,
        maxFailures: LOGIN_LOCK_THRESHOLD,
        lockMinutes: Math.round(LOGIN_LOCK_15_MINUTES_MS / 60000),
      });
    }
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

    // Return OTP response immediately; sending email runs in background to avoid blocking the login UI.
    void notificationService.sendAndSave({
      userEmail: user.email,
      type: NotificationType.OTP_LOGIN,
      title,
      content,
    }).catch((error) => {
      console.error('[otp] failed to enqueue OTP notification', error);
    });

    return { expires_at: expiresAt };
  }

  async verifyOtp(emailInput: string, otp: string) {
    const email = this.normalizeEmail(emailInput);
    const now = new Date();
    const lockUntil = await this.getActiveLock(email, now);
    if (lockUntil) {
      throw new OtpAuthError('OTP_LOCKED', {
        retryAt: lockUntil,
        maxFailures: LOGIN_LOCK_THRESHOLD,
        lockMinutes: Math.round(LOGIN_LOCK_15_MINUTES_MS / 60000),
      });
    }
    const record = otpStore.get(email);

    if (!record || record.expires_at.getTime() <= now.getTime()) {
      otpStore.delete(email);
      const failure = await this.registerFailure(email, now);
      if (failure.lockUntil) {
        throw new OtpAuthError('OTP_LOCKED', {
          failures: failure.failures,
          maxFailures: LOGIN_LOCK_THRESHOLD,
          retryAt: failure.lockUntil,
          lockMinutes: Math.round(failure.lockMs / 60000),
        });
      }
      throw new OtpAuthError('OTP_EXPIRED', {
        failures: failure.failures,
        maxFailures: LOGIN_LOCK_THRESHOLD,
        lockMinutes: Math.round(LOGIN_LOCK_15_MINUTES_MS / 60000),
      });
    }

    const maxAttempts = this.getOtpMaxAttempts();
    if (record.attempts >= maxAttempts) {
      otpStore.delete(email);
      const failure = await this.registerFailure(email, now);
      if (failure.lockUntil) {
        throw new OtpAuthError('OTP_LOCKED', {
          failures: failure.failures,
          maxFailures: LOGIN_LOCK_THRESHOLD,
          retryAt: failure.lockUntil,
          lockMinutes: Math.round(failure.lockMs / 60000),
        });
      }
      throw new OtpAuthError('OTP_MAX_ATTEMPTS', {
        failures: failure.failures,
        maxFailures: LOGIN_LOCK_THRESHOLD,
        lockMinutes: Math.round(LOGIN_LOCK_15_MINUTES_MS / 60000),
      });
    }

    const hashed = this.hashOtp(otp);
    if (hashed !== record.otp_hash) {
      record.attempts += 1;
      otpStore.set(email, record);
      const failure = await this.registerFailure(email, now);
      if (failure.lockUntil) {
        throw new OtpAuthError('OTP_LOCKED', {
          failures: failure.failures,
          maxFailures: LOGIN_LOCK_THRESHOLD,
          retryAt: failure.lockUntil,
          lockMinutes: Math.round(failure.lockMs / 60000),
        });
      }
      throw new OtpAuthError('OTP_INVALID', {
        failures: failure.failures,
        maxFailures: LOGIN_LOCK_THRESHOLD,
        lockMinutes: Math.round(LOGIN_LOCK_15_MINUTES_MS / 60000),
      });
    }

    otpStore.delete(email);
    await this.clearFailures(email);

    return authService.loginWithEmailOtp(email);
  }
}

export const otpAuthService = new OtpAuthService();
