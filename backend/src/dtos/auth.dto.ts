import { z } from 'zod';

export const refreshTokenSchema = z.object({
	refresh_token: z.string().min(1, 'refresh_token is required'),
});

export const otpRequestSchema = z.object({
	email: z.string().email('email is invalid'),
	captcha_token: z.string().min(1, 'captcha_token is required'),
});

export const otpVerifySchema = z.object({
	email: z.string().email('email is invalid'),
	otp: z.string().length(6, 'otp must be 6 digits'),
});

export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;
export type OtpRequestDto = z.infer<typeof otpRequestSchema>;
export type OtpVerifyDto = z.infer<typeof otpVerifySchema>;
