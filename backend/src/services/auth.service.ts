import crypto from 'crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { AppDataSource } from '../config/database';
import { AuthProvider, User, UserRole } from '../models/user.model';

type LoginResult = {
	access_token: string;
	refresh_token: string;
	user: {
		id: number;
		email: string;
		full_name: string;
		avatar_url: string | null;
		provider: AuthProvider;
		provider_id: string | null;
		provider_email: string | null;
		role: UserRole;
		is_active: boolean;
		created_at: Date;
	};
};

class AuthService {
	private readonly userRepository = AppDataSource.getRepository(User);
	private readonly googleClient = new OAuth2Client();

	private signAccessToken(user: User): string {
		const jwtSecret = process.env.JWT_SECRET;
		if (!jwtSecret) {
			throw new Error('JWT_SECRET is not configured');
		}

		const expiresIn = (process.env.JWT_EXPIRES_IN ?? '15m') as SignOptions['expiresIn'];

		// JWT payload example: { sub: 1, email: 'user@acme.com', role: 'MEMBER', provider: 'GOOGLE' }
		return jwt.sign(
			{
				sub: user.id,
				email: user.email,
				role: user.role,
				provider: user.provider,
			},
			jwtSecret,
			{ expiresIn },
		);
	}

	private toLoginResult(user: User): LoginResult {
		if (!user.refresh_token) {
			throw new Error('Refresh token is missing');
		}

		return {
			access_token: this.signAccessToken(user),
			refresh_token: user.refresh_token,
			user: {
				id: user.id,
				email: user.email,
				full_name: user.full_name,
				avatar_url: user.avatar_url,
				provider: user.provider,
				provider_id: user.provider_id,
				provider_email: user.provider_email,
				role: user.role,
				is_active: user.is_active,
				created_at: user.created_at,
			},
		};
	}

	private generateRefreshToken(): { token: string; expiresAt: Date } {
		const token = crypto.randomBytes(48).toString('hex');
		const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
		return { token, expiresAt };
	}

	async loginWithGoogleIdToken(idToken: string): Promise<LoginResult> {
		const googleClientId = process.env.GOOGLE_CLIENT_ID;
		if (!googleClientId) {
			throw new Error('GOOGLE_CLIENT_ID is not configured');
		}

		const ticket = await this.googleClient.verifyIdToken({
			idToken,
			audience: googleClientId,
		});

		const payload = ticket.getPayload();
		if (!payload?.sub || !payload.email) {
			throw new Error('Invalid Google token payload');
		}

		const providerId = payload.sub;
		const providerEmail = payload.email;
		const fullName = payload.name ?? providerEmail;
		const avatarUrl = payload.picture ?? null;

		let user = await this.userRepository.findOne({
			where: {
				provider: AuthProvider.GOOGLE,
				provider_id: providerId,
			},
		});

		if (!user) {
			const refreshToken = this.generateRefreshToken();
			const newUser = this.userRepository.create({
				email: providerEmail,
				password_hash: null,
				full_name: fullName,
				avatar_url: avatarUrl,
				provider: AuthProvider.GOOGLE,
				provider_id: providerId,
				provider_email: providerEmail,
				role: UserRole.MEMBER,
				is_active: true,
				refresh_token: refreshToken.token,
				token_expires_at: refreshToken.expiresAt,
			});

			user = await this.userRepository.save(newUser);
			return this.toLoginResult(user);
		}

		const refreshToken = this.generateRefreshToken();
		user.email = providerEmail;
		user.provider_email = providerEmail;
		user.full_name = fullName;
		user.avatar_url = avatarUrl;
		user.is_active = true;
		user.refresh_token = refreshToken.token;
		user.token_expires_at = refreshToken.expiresAt;
		user = await this.userRepository.save(user);

		return this.toLoginResult(user);
	}

	async refreshAccessToken(refreshToken: string): Promise<{ access_token: string }> {
		const user = await this.userRepository.findOne({
			where: { refresh_token: refreshToken },
		});

		if (!user || !user.token_expires_at) {
			throw new Error('INVALID_REFRESH_TOKEN');
		}

		if (user.token_expires_at.getTime() <= Date.now()) {
			throw new Error('REFRESH_TOKEN_EXPIRED');
		}

		return { access_token: this.signAccessToken(user) };
	}

	async logout(userId: number): Promise<void> {
		// Reset refresh token to revoke the only active session immediately.
		await this.userRepository.update(
			{ id: userId },
			{ refresh_token: null, token_expires_at: null },
		);
	}
}

export const authService = new AuthService();
