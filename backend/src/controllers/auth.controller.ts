import { type Request, type Response } from 'express';
import crypto from 'crypto';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { authService } from '../services/auth.service';
import { otpAuthService, OtpAuthError } from '../services/otpAuth.service';
import { otpRequestSchema, otpVerifySchema } from '../dtos/auth.dto';

class AuthController {
	private readonly oauthStateTtlMs = 5 * 60 * 1000;

	private getJwtSecret(): string {
		const secret = process.env.JWT_SECRET;
		if (!secret) {
			throw new Error('JWT_SECRET is not configured');
		}
		return secret;
	}

	private createSignedState(payload: Record<string, unknown>): string {
		const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
		const signature = crypto
			.createHmac('sha256', this.getJwtSecret())
			.update(encoded)
			.digest('base64url');
		return `${encoded}.${signature}`;
	}

	private parseSignedState(state: string): Record<string, unknown> | null {
		const [encoded, signature] = state.split('.');
		if (!encoded || !signature) {
			return null;
		}
		const expected = crypto
			.createHmac('sha256', this.getJwtSecret())
			.update(encoded)
			.digest('base64url');
		if (expected !== signature) {
			return null;
		}
		try {
			const json = Buffer.from(encoded, 'base64url').toString('utf-8');
			return JSON.parse(json) as Record<string, unknown>;
		} catch {
			return null;
		}
	}

	private isValidSignedOAuthState(
		state: string,
		options: { intent: 'login' | 'connect'; expectedUserId?: number }
	): boolean {
		const payload = this.parseSignedState(state);
		if (!payload) {
			return false;
		}

		if (payload.intent !== options.intent) {
			return false;
		}

		if (typeof payload.nonce !== 'string' || payload.nonce.length < 8) {
			return false;
		}

		if (typeof payload.exp !== 'number' || Date.now() > payload.exp) {
			return false;
		}

		if (typeof options.expectedUserId === 'number') {
			if (typeof payload.user_id !== 'number' || payload.user_id !== options.expectedUserId) {
				return false;
			}
		}

		return true;
	}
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
			const state = this.createSignedState({
				intent: 'login',
				nonce: crypto.randomBytes(16).toString('hex'),
				exp: Date.now() + this.oauthStateTtlMs,
			});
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

	async gitlabConnect(req: AuthenticatedRequest, res: Response): Promise<void> {
		try {
			const statePayload = {
				intent: 'connect',
				user_id: req.user.sub,
				nonce: crypto.randomBytes(16).toString('hex'),
				exp: Date.now() + this.oauthStateTtlMs,
			};
			const state = this.createSignedState(statePayload);
			this.setOAuthStateCookie(res, 'gitlab_connect_state', state);
			const authorizationUrl = authService.getGitlabAuthorizationUrl(state);
			res.status(200).json({ authorization_url: authorizationUrl });
			return;
		} catch (error) {
			const message = error instanceof Error ? error.message : 'GitLab connect failed';
			res.status(500).json({ message });
			return;
		}
	}

	async gitlabCallback(req: Request, res: Response): Promise<void> {
		const providedState = typeof req.query.state === 'string' ? req.query.state : '';
		const connectState = this.getCookieValue(req, 'gitlab_connect_state');
		const loginState = this.getCookieValue(req, 'gitlab_oauth_state');
		const isConnectFlowByCookie = Boolean(connectState && providedState && connectState === providedState);
		const isConnectFlowBySignature = Boolean(
			providedState && this.isValidSignedOAuthState(providedState, { intent: 'connect' })
		);
		const isConnectFlow = isConnectFlowByCookie || isConnectFlowBySignature;
		const isLoginFlowByCookie = Boolean(loginState && providedState && loginState === providedState);
		const isLoginFlowBySignature = Boolean(
			providedState && this.isValidSignedOAuthState(providedState, { intent: 'login' })
		);
		const isLoginFlow = isLoginFlowByCookie || isLoginFlowBySignature;

		if (isConnectFlow) {
			this.clearOAuthStateCookie(res, 'gitlab_connect_state');
		} else if (isLoginFlow) {
			this.clearOAuthStateCookie(res, 'gitlab_oauth_state');
		}

		if (!isConnectFlow && !isLoginFlow) {
			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			res.redirect(`${frontendUrl}/login?error=${encodeURIComponent('Invalid OAuth state')}`);
			return;
		}

		const code = typeof req.query.code === 'string' ? req.query.code : '';
		if (!code) {
			res.status(400).json({ message: 'Missing code' });
			return;
		}

		if (isConnectFlow) {
			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			const payload = this.parseSignedState(providedState);
			const userId = typeof payload?.user_id === 'number' ? payload.user_id : null;
			if (!userId) {
				res.redirect(`${frontendUrl}/profile?gitlab_error=${encodeURIComponent('Invalid connect state')}`);
				return;
			}

			try {
				const result = await authService.connectGitlabAccount(userId, code);
				const redirectUrl = `${frontendUrl}/profile?gitlab=connected&gitlab_username=${encodeURIComponent(result.gitlab_username)}`;
				res.redirect(redirectUrl);
				return;
			} catch (error) {
				console.error('GitLab connect error:', error);
				const message = error instanceof Error ? error.message : 'GitLab connect failed';
				res.redirect(`${frontendUrl}/profile?gitlab_error=${encodeURIComponent(message)}`);
				return;
			}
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

			if (message === 'USER_INACTIVE') {
				return res.status(403).json({ message: 'Account is inactive' });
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
			if (message === 'CAPTCHA_UNREACHABLE') {
				return res.status(503).json({ message });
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
			if (message === 'USER_INACTIVE') {
				return res.status(403).json({ message: 'Account is inactive' });
			}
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

	async disconnectGitlab(req: Request, res: Response): Promise<Response> {
		const user = (req as AuthenticatedRequest).user;
		if (!user?.sub) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		try {
			await authService.disconnectGitlab(user.sub);
			return res.status(200).json({ message: 'GitLab disconnected' });
		} catch {
			return res.status(500).json({ message: 'Failed to disconnect GitLab' });
		}
	}
}

export const authController = new AuthController();
