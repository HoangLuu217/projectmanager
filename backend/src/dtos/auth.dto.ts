import { z } from 'zod';

export const googleLoginSchema = z.object({
	id_token: z.string().min(1, 'id_token is required'),
});

export type GoogleLoginDto = z.infer<typeof googleLoginSchema>;

export const refreshTokenSchema = z.object({
	refresh_token: z.string().min(1, 'refresh_token is required'),
});

export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;
