import { type Request, type Response } from 'express';
import crypto from 'crypto';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { authService } from '../services/auth.service';
import { otpAuthService, OtpAuthError } from '../services/otpAuth.service';
import { otpRequestSchema, otpVerifySchema } from '../dtos/auth.dto';

class AuthController {
	private getCookieValue(req: Request, name: string): string | undefined {
		const raw = req.headers.cookie;
		if (!raw) {
			return undefined;
		}

		const pairs = raw.split(';').map(value => value.trim());
		for (const pair of pairs) {
			const [key, ...rest] = pair.split('=');
			if (key === name) {
				return rest.join('=');
			}
		}

		return undefined;
	}

	private setOAuthStateCookie(res: Response, name: string, state: string): void {
		const isProduction = process.env.NODE_ENV === 'production';
		res.cookie(name, state, {
			httpOnly: true,
			sameSite: 'lax',
			secure: isProduction,
			maxAge: 5 * 60 * 1000,
		});
	}

	private clearOAuthStateCookie(res: Response, name: string): void {
		const isProduction = process.env.NODE_ENV === 'production';
		res.clearCookie(name, {
			httpOnly: true,
			sameSite: 'lax',
			secure: isProduction,
		});
	}

	private validateOAuthState(req: Request, res: Response, name: string): boolean {
		const expected = this.getCookieValue(req, name);
		const provided = typeof req.query.state === 'string' ? req.query.state : '';
		this.clearOAuthStateCookie(res, name);
		return Boolean(expected && provided && expected === provided);
	}

	async gitlabLogin(req: Request, res: Response): Promise<void> {
		try {
			const state = crypto.randomBytes(16).toString('hex');
			this.setOAuthStateCookie(res, 'gitlab_oauth_state', state);
			const authorizationUrl = authService.getGitlabAuthorizationUrl(state);
			res.redirect(authorizationUrl);
			return;
		} catch (error) {
			const message = error instanceof Error ? error.message : 'GitLab login failed';
			res.status(500).json({ message });
			return;
		}
	}

	async gitlabCallback(req: Request, res: Response): Promise<void> {
		if (!this.validateOAuthState(req, res, 'gitlab_oauth_state')) {
			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			res.redirect(`${frontendUrl}/login?error=${encodeURIComponent('Invalid OAuth state')}`);
			return;
		}

		const code = typeof req.query.code === 'string' ? req.query.code : '';
		if (!code) {
			res.status(400).json({ message: 'Missing code' });
			return;
		}

		try {
			const result = await authService.loginWithGitlabCode(code);
			
			// Redirect về frontend với token trong URL
			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			const redirectUrl = `${frontendUrl}/oauth-callback#token=${result.access_token}&refresh_token=${result.refresh_token}&provider=gitlab`;
			res.redirect(redirectUrl);
			return;
		} catch (error) {
			console.error('GitLab login error:', error);
			const message = error instanceof Error ? error.message : 'GitLab login failed';
			
			// Redirect về login page với error
			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(message)}`);
			return;
		}
	}

	async googleLogin(req: Request, res: Response): Promise<void> {
		try {
			const state = crypto.randomBytes(16).toString('hex');
			this.setOAuthStateCookie(res, 'google_oauth_state', state);
			const authorizationUrl = authService.getGoogleAuthorizationUrl(state);
			res.redirect(authorizationUrl);
			return;
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Google login failed';
			res.status(500).json({ message });
			return;
		}
	}

	async googleCallback(req: Request, res: Response): Promise<void> {
		if (!this.validateOAuthState(req, res, 'google_oauth_state')) {
			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			res.redirect(`${frontendUrl}/login?error=${encodeURIComponent('Invalid OAuth state')}`);
			return;
		}

		const code = typeof req.query.code === 'string' ? req.query.code : '';
		if (!code) {
			res.status(400).json({ message: 'Missing code' });
			return;
		}

		try {
			const result = await authService.loginWithGoogleCode(code);

			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			const redirectUrl = `${frontendUrl}/oauth-callback#token=${result.access_token}&refresh_token=${result.refresh_token}&provider=google`;
			res.redirect(redirectUrl);
			return;
		} catch (error) {
			console.error('Google login error:', error);
			const message = error instanceof Error ? error.message : 'Google login failed';

			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			res.redirect(`${frontendUrl}/login?error=${encodeURIComponent(message)}`);
			return;
		}
	}

	async refreshToken(req: Request, res: Response): Promise<Response> {
		const refreshToken = typeof req.body.refresh_token === 'string' ? req.body.refresh_token : '';

		try {
			const result = await authService.refreshAccessToken(refreshToken);
			return res.status(200).json(result);
		} catch (error) {
			const message = error instanceof Error ? error.message : 'Refresh token failed';

			if (message === 'INVALID_REFRESH_TOKEN' || message === 'REFRESH_TOKEN_EXPIRED') {
				return res.status(401).json({ message: 'Unauthorized' });
			}

			return res.status(500).json({ message: 'Refresh token failed' });
		}
	}

	async requestOtp(req: Request, res: Response): Promise<Response> {
		const parsed = otpRequestSchema.safeParse(req.body);
		if (!parsed.success) {
			return res.status(400).json({
				message: 'Invalid request body',
				errors: parsed.error.flatten(),
			});
		}

		try {
			const result = await otpAuthService.requestOtp(
				parsed.data.email,
				parsed.data.captcha_token,
				req.ip,
			);
			return res.status(200).json({
				message: 'OTP sent',
				expires_at: result.expires_at,
			});
		} catch (error) {
			if (error instanceof OtpAuthError) {
				if (error.code === 'OTP_LOCKED') {
					return res.status(429).json({
						message: 'OTP_LOCKED',
						retry_at: error.retryAt ? error.retryAt.toISOString() : null,
						max_attempts: error.maxFailures ?? null,
						lock_minutes: error.lockMinutes ?? null,
					});
				}
			}

			const message = error instanceof Error ? error.message : 'OTP request failed';
			if (message === 'CAPTCHA_INVALID') {
				return res.status(401).json({ message });
			}
			return res.status(400).json({ message });
		}
	}

	async verifyOtp(req: Request, res: Response): Promise<Response> {
		const parsed = otpVerifySchema.safeParse(req.body);
		if (!parsed.success) {
			return res.status(400).json({
				message: 'Invalid request body',
				errors: parsed.error.flatten(),
			});
		}

		try {
			const result = await otpAuthService.verifyOtp(parsed.data.email, parsed.data.otp);
			return res.status(200).json(result);
		} catch (error) {
			if (error instanceof OtpAuthError) {
				if (error.code === 'OTP_LOCKED') {
					return res.status(429).json({
						message: 'OTP_LOCKED',
						retry_at: error.retryAt ? error.retryAt.toISOString() : null,
						max_attempts: error.maxFailures ?? null,
						lock_minutes: error.lockMinutes ?? null,
					});
				}

				if (error.code === 'OTP_EXPIRED' || error.code === 'OTP_INVALID' || error.code === 'OTP_MAX_ATTEMPTS') {
					const remainingAttempts =
						typeof error.failures === 'number' && typeof error.maxFailures === 'number'
							? Math.max(0, error.maxFailures - error.failures)
							: null;
					return res.status(401).json({
						message: error.code,
						remaining_attempts: remainingAttempts,
						max_attempts: error.maxFailures ?? null,
						lock_minutes: error.lockMinutes ?? null,
					});
				}
			}

			const message = error instanceof Error ? error.message : 'OTP verification failed';
			return res.status(400).json({ message });
		}
	}

	async logout(req: Request, res: Response): Promise<Response> {
		const user = (req as AuthenticatedRequest).user;
		if (!user?.sub) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		try {
			await authService.logout(user.sub);
			return res.status(200).json({ message: 'Logged out' });
		} catch {
			return res.status(500).json({ message: 'Logout failed' });
		}
	}
}

export const authController = new AuthController();
