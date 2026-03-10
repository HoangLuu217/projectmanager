import { z } from 'zod';

export const refreshTokenSchema = z.object({
	refresh_token: z.string().min(1, 'refresh_token is required'),
});

export type RefreshTokenDto = z.infer<typeof refreshTokenSchema>;
