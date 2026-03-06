import { type Request, type Response } from 'express';
import { googleLoginSchema } from '../dtos/auth.dto';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { authService } from '../services/auth.service';

class AuthController {
	async gitlabLogin(req: Request, res: Response): Promise<void> {
		try {
			const state = typeof req.query.state === 'string' ? req.query.state : undefined;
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
		const code = typeof req.query.code === 'string' ? req.query.code : '';
		if (!code) {
			res.status(400).json({ message: 'Missing code' });
			return;
		}

		try {
			const result = await authService.loginWithGitlabCode(code);
			
			// Redirect về frontend với token trong URL
			const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
			const redirectUrl = `${frontendUrl}/oauth-callback?token=${result.access_token}&refresh_token=${result.refresh_token}`;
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

	async googleLogin(req: Request, res: Response): Promise<Response> {
		const parsed = googleLoginSchema.safeParse(req.body);
		if (!parsed.success) {
			return res.status(400).json({
				message: 'Invalid request body',
				errors: parsed.error.flatten(),
			});
		}

		try {
			const result = await authService.loginWithGoogleIdToken(parsed.data.id_token);
			return res.status(200).json(result);
		} catch (error) {
			console.error('Google login error:', error);
			const message = error instanceof Error ? error.message : 'Google login failed';

			if (
				message.includes('Invalid Google token') ||
				message.includes('Token used too late') ||
				message.includes('Wrong recipient') ||
				message.includes('Invalid')
			) {
				return res.status(401).json({ message: 'Invalid Google id_token' });
			}

			if (message.includes('configured')) {
				return res.status(500).json({ message });
			}

			return res.status(500).json({ message: 'Google login failed' });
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
