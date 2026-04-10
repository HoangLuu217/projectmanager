import crypto from 'crypto';
import jwt, { type SignOptions } from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { AppDataSource } from '../config/database';
import { User, UserRole } from '../models/user.model';
import { AuthProvider, UserProvider } from '../models/user-provider.model';
import { gitlabService } from './gitlab.service';

type LoginResult = {
	access_token: string;
	refresh_token: string;
	user: {
		id: number;
		email: string;
		full_name: string;
		avatar_url: string | null;
		role: UserRole;
		is_active: boolean;
		created_at: Date;
		providers: {
			provider: AuthProvider;
			provider_id: string | null;
			provider_email: string | null;
		}[];
	};
};

class AuthService {
	private readonly userRepository = AppDataSource.getRepository(User);
	private readonly providerRepository = AppDataSource.getRepository(UserProvider);

	private ensureUserIsActive(user: User): void {
		if (!user.is_active) {
			throw new Error('USER_INACTIVE');
		}
	}

	private async findAuthProvider(
		providerType: AuthProvider,
		providerId: string | undefined,
		providerEmail: string,
	): Promise<UserProvider | null> {
		if (providerId) {
			const byProviderId = await this.providerRepository.findOne({
				where: {
					provider: providerType,
					provider_id: providerId,
				},
				relations: ['user'],
			});

			if (byProviderId) {
				return byProviderId;
			}
		}

		return await this.providerRepository.findOne({
			where: {
				provider: providerType,
				provider_email: providerEmail,
			},
			relations: ['user'],
		});
	}

	private isLocalAvatar(avatarUrl?: string | null): boolean {
		return Boolean(avatarUrl && avatarUrl.startsWith('/uploads/'));
	}

	private async findUserByEmailInsensitive(email: string): Promise<User | null> {
		const normalizedEmail = email.trim().toLowerCase();

		return await this.userRepository
			.createQueryBuilder('user')
			.leftJoinAndSelect('user.providers', 'providers')
			.where('LOWER(TRIM(user.email)) = :email', { email: normalizedEmail })
			.getOne();
	}

	private signAccessToken(user: User): string {
		this.ensureUserIsActive(user);

		const jwtSecret = process.env.JWT_SECRET;
		if (!jwtSecret) {
			throw new Error('JWT_SECRET is not configured');
		}

		const expiresIn = (process.env.JWT_EXPIRES_IN ?? '15m') as SignOptions['expiresIn'];

		// JWT payload example: { sub: 1, email: 'user@acme.com', role: 'MEMBER' }
		return jwt.sign(
			{
				sub: user.id,
				email: user.email,
				role: user.role,
			},
			jwtSecret,
			{ expiresIn },
		);
	}

	private toLoginResult(user: User, provider: UserProvider): LoginResult {
		if (!provider.refresh_token) {
			throw new Error('Refresh token is missing');
		}

		return {
			access_token: this.signAccessToken(user),
			refresh_token: provider.refresh_token,
			user: {
				id: user.id,
				email: user.email,
				full_name: user.full_name,
				avatar_url: user.avatar_url ?? null,
				role: user.role,
				is_active: user.is_active,
				created_at: user.created_at,
				providers: (user.providers || []).map(p => ({
					provider: p.provider,
					provider_id: p.provider_id ?? null,
					provider_email: p.provider_email ?? null,
				})),
			},
		};
	}

	private generateRefreshToken(): { token: string; expiresAt: Date } {
		const token = crypto.randomBytes(48).toString('hex');
		const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
		return { token, expiresAt };
	}

	private async ensureLocalProvider(user: User): Promise<UserProvider> {
		let provider = await this.providerRepository.findOne({
			where: {
				user_id: user.id,
				provider: AuthProvider.LOCAL,
			},
		});

		const refreshToken = this.generateRefreshToken();

		if (!provider) {
			provider = this.providerRepository.create({
				user_id: user.id,
				provider: AuthProvider.LOCAL,
				provider_email: user.email,
				refresh_token: refreshToken.token,
				token_expires_at: refreshToken.expiresAt,
			});
			return await this.providerRepository.save(provider);
		}

		provider.provider_email = user.email;
		provider.refresh_token = refreshToken.token;
		provider.token_expires_at = refreshToken.expiresAt;
		return await this.providerRepository.save(provider);
	}

	private getGoogleOAuthClient(): OAuth2Client {
		const googleClientId = process.env.GOOGLE_CLIENT_ID;
		const googleClientSecret = process.env.GOOGLE_CLIENT_SECRET;
		const googleRedirectUri = process.env.GOOGLE_REDIRECT_URI;

		if (!googleClientId) {
			throw new Error('GOOGLE_CLIENT_ID is not configured');
		}

		if (!googleClientSecret) {
			throw new Error('GOOGLE_CLIENT_SECRET is not configured');
		}

		if (!googleRedirectUri) {
			throw new Error('GOOGLE_REDIRECT_URI is not configured');
		}

		return new OAuth2Client(googleClientId, googleClientSecret, googleRedirectUri);
	}

	getGoogleAuthorizationUrl(state?: string): string {
		const googleClient = this.getGoogleOAuthClient();
		return googleClient.generateAuthUrl({
			access_type: 'offline',
			prompt: 'select_account',
			scope: ['openid', 'email', 'profile'],
			state,
		});
	}

	async loginWithGoogleCode(code: string): Promise<LoginResult> {
		const googleClient = this.getGoogleOAuthClient();
		const { tokens } = await googleClient.getToken(code);

		if (!tokens.id_token || !tokens.access_token) {
			throw new Error('Missing Google access token');
		}

		const ticket = await googleClient.verifyIdToken({
			idToken: tokens.id_token,
			audience: process.env.GOOGLE_CLIENT_ID,
		});

		const payload = ticket.getPayload();
		if (!payload?.sub || !payload.email) {
			throw new Error('Invalid Google token payload');
		}

		const providerId = payload.sub;
		const providerEmail = payload.email;
		const fullName = payload.name ?? providerEmail;
		const avatarUrl = payload.picture ?? null;
		const accessToken = tokens.access_token;
		const accessTokenExpiresAt = tokens.expiry_date
			? new Date(tokens.expiry_date)
			: undefined;

		// Tìm provider Google hiện tại, fallback theo email để tránh miss sau deploy/data migrate
		let provider = await this.findAuthProvider(AuthProvider.GOOGLE, providerId, providerEmail);

		let user: User;

		if (!provider) {
			// Chưa có provider Google này → liên kết theo email nếu đã tồn tại
			user = await this.userRepository.findOne({
				where: { email: providerEmail },
				relations: ['providers'],
			}) || undefined as any;

			const refreshToken = this.generateRefreshToken();

			if (!user) {
				user = this.userRepository.create({
					email: providerEmail,
					full_name: fullName,
					avatar_url: avatarUrl ?? null,
					role: UserRole.MEMBER,
					is_active: true,
				});

				user = await this.userRepository.save(user);
			} else {
				this.ensureUserIsActive(user);

				// User exists but no Google provider yet - link it
				// Only update if values changed, preserve full_name
				if (user.email !== providerEmail) {
					user.email = providerEmail;
				}
				if (!this.isLocalAvatar(user.avatar_url) && avatarUrl) {
					user.avatar_url = avatarUrl;
				}
				user = await this.userRepository.save(user);
			}

			// Tạo provider
			let newProvider = this.providerRepository.create({
				user_id: user.id,
				provider: AuthProvider.GOOGLE,
				provider_id: providerId,
				provider_email: providerEmail,
				access_token: accessToken,
				access_token_expires_at: accessTokenExpiresAt,
				refresh_token: refreshToken.token,
				token_expires_at: refreshToken.expiresAt,
			});

			try {
				newProvider = await this.providerRepository.save(newProvider);
			} catch {
				const existingProvider = await this.providerRepository.findOne({
					where: {
						user_id: user.id,
						provider: AuthProvider.GOOGLE,
					},
					relations: ['user'],
				});

				if (!existingProvider) {
					throw new Error('Failed to create Google provider');
				}

				existingProvider.provider_id = providerId;
				existingProvider.provider_email = providerEmail;
				existingProvider.access_token = accessToken;
				existingProvider.access_token_expires_at = accessTokenExpiresAt;
				existingProvider.refresh_token = refreshToken.token;
				existingProvider.token_expires_at = refreshToken.expiresAt;
				newProvider = await this.providerRepository.save(existingProvider);
			}

			// Load lại user với providers
			user = await this.userRepository.findOne({
				where: { id: user.id },
				relations: ['providers'],
			}) as User;

			return this.toLoginResult(user, newProvider);
		}

		// Đã có provider → update refresh token only (preserve user-edited name)
		user = provider.user;
		this.ensureUserIsActive(user);
		const refreshToken = this.generateRefreshToken();
		
		// Only update email and avatar if changed, preserve full_name
		if (user.email !== providerEmail) {
			user.email = providerEmail;
		}
		if (!this.isLocalAvatar(user.avatar_url) && avatarUrl && user.avatar_url !== avatarUrl) {
			user.avatar_url = avatarUrl;
		}
		await this.userRepository.save(user);

		// Update provider info
		provider.provider_email = providerEmail;
		provider.access_token = accessToken;
		provider.access_token_expires_at = accessTokenExpiresAt;
		provider.refresh_token = refreshToken.token;
		provider.token_expires_at = refreshToken.expiresAt;
		await this.providerRepository.save(provider);

		// Load lại user với providers
		user = await this.userRepository.findOne({
			where: { id: user.id },
			relations: ['providers'],
		}) as User;

		return this.toLoginResult(user, provider);
	}

	getGitlabAuthorizationUrl(state?: string): string {
		return gitlabService.getAuthorizationUrl(state);
	}

	async connectGitlabAccount(
		userId: number,
		code: string,
	): Promise<{ gitlab_user_id: number; gitlab_username: string }> {
		const token = await gitlabService.exchangeCodeForToken(code);
		if (!token.access_token) {
			throw new Error('Missing GitLab access token');
		}

		const profile = await gitlabService.fetchUser(token.access_token);
		if (!profile?.id) {
			throw new Error('Invalid GitLab user profile');
		}

		const gitlabProviderId = String(profile.id);
		const gitlabEmail = typeof profile.email === 'string' ? profile.email.trim().toLowerCase() : '';
		const gitlabUsername = profile.username || profile.name || profile.email;
		const expiresAt = token.expires_in
			? new Date(Date.now() + token.expires_in * 1000)
			: undefined;

		const user = await this.userRepository.findOne({
			where: { id: userId },
		});

		if (!user) {
			throw new Error('User not found');
		}

		const currentUserEmail = user.email.trim().toLowerCase();

		const existingProvider = await this.providerRepository.findOne({
			where: {
				provider: AuthProvider.GITLAB,
				provider_id: gitlabProviderId,
			},
		});

		let provider = await this.providerRepository.findOne({
			where: { user_id: userId, provider: AuthProvider.GITLAB },
		});
		let previousOwnerId: number | null = null;

		if (existingProvider && existingProvider.user_id !== userId) {
			if (!gitlabEmail || gitlabEmail !== currentUserEmail) {
				throw new Error('GITLAB_ACCOUNT_ALREADY_LINKED');
			}

			previousOwnerId = existingProvider.user_id;

			if (provider && provider.id !== existingProvider.id) {
				await this.providerRepository.delete({ id: provider.id });
			}

			provider = existingProvider;
			provider.user_id = userId;
		} else if (existingProvider && existingProvider.user_id === userId) {
			provider = existingProvider;
		}

		if (!provider) {
			provider = this.providerRepository.create({
				user_id: userId,
				provider: AuthProvider.GITLAB,
			});
		}

		if (provider.id) {
			await this.providerRepository.update(
				{ id: provider.id },
				{
					user_id: userId,
					provider: AuthProvider.GITLAB,
					provider_id: gitlabProviderId,
					provider_email: gitlabUsername,
					access_token: token.access_token,
					access_token_expires_at: expiresAt,
					refresh_token: provider.refresh_token ?? null,
					token_expires_at: provider.token_expires_at ?? null,
				},
			);
		} else {
			provider.provider_id = gitlabProviderId;
			provider.provider_email = gitlabUsername;
			provider.access_token = token.access_token;
			provider.access_token_expires_at = expiresAt;
			provider.refresh_token = provider.refresh_token ?? null;
			provider.token_expires_at = provider.token_expires_at ?? null;
			provider = await this.providerRepository.save(provider);
		}

		if (previousOwnerId) {
			await this.userRepository
				.createQueryBuilder()
				.update(User)
				.set({ gitlab_user_id: null })
				.where('id = :previousOwnerId AND gitlab_user_id = :gitlabUserId', {
					previousOwnerId,
					gitlabUserId: profile.id,
				})
				.execute();
		}

		await this.userRepository.update(
			{ id: userId },
			{
				gitlab_user_id: profile.id,
			},
		);

		return { gitlab_user_id: profile.id, gitlab_username: gitlabUsername };
	}

	async loginWithGitlabCode(code: string): Promise<LoginResult> {
		const token = await gitlabService.exchangeCodeForToken(code);
		if (!token.access_token) {
			throw new Error('Missing GitLab access token');
		}

		const profile = await gitlabService.fetchUser(token.access_token);
		if (!profile?.id || !profile.email) {
			throw new Error('Invalid GitLab user profile');
		}

		const expiresAt = token.expires_in
			? new Date(Date.now() + token.expires_in * 1000)
			: undefined;

		const gitlabProviderId = String(profile.id);
		const normalizedGitlabEmail = profile.email.trim().toLowerCase();
		const gitlabDisplayIdentity = profile.username || profile.name || profile.email;
		const fullName = profile.name || profile.username || profile.email;

		// Tìm GitLab provider, fallback theo email để tránh miss sau deploy/data migrate
		let provider = await this.findAuthProvider(AuthProvider.GITLAB, gitlabProviderId, normalizedGitlabEmail);

		let user: User;

		if (!provider) {
			// Chưa có GitLab provider → Kiểm tra user theo email
			user = await this.findUserByEmailInsensitive(normalizedGitlabEmail) || undefined as any;

			const refreshToken = this.generateRefreshToken();

			if (!user) {
				// Tạo user mới
				user = this.userRepository.create({
					email: normalizedGitlabEmail,
					full_name: fullName,
					avatar_url: profile.avatar_url ?? null,
					role: UserRole.MEMBER,
					is_active: true,
				});

				try {
					user = await this.userRepository.save(user);
				} catch (error: any) {
					// Another concurrent login may have created the same email first.
					if (error?.code !== '23505') {
						throw error;
					}

					const existingUser = await this.findUserByEmailInsensitive(normalizedGitlabEmail);

					if (!existingUser) {
						throw error;
					}

					user = existingUser;
				}
			} else {
				this.ensureUserIsActive(user);

				// User đã tồn tại
				await this.userRepository.save(user);
			}

			// Tạo GitLab provider mới
			let newProvider = this.providerRepository.create({
				user_id: user.id,
				provider: AuthProvider.GITLAB,
				provider_id: gitlabProviderId,
				provider_email: gitlabDisplayIdentity,
				access_token: token.access_token,
				access_token_expires_at: expiresAt,
				refresh_token: refreshToken.token,
				token_expires_at: refreshToken.expiresAt,
			});

			try {
				newProvider = await this.providerRepository.save(newProvider);
			} catch {
				const existingProvider = await this.providerRepository.findOne({
					where: {
						user_id: user.id,
						provider: AuthProvider.GITLAB,
					},
					relations: ['user'],
				});

				if (!existingProvider) {
					throw new Error('Failed to create GitLab provider');
				}

				existingProvider.provider_id = gitlabProviderId;
				existingProvider.provider_email = gitlabDisplayIdentity;
				existingProvider.access_token = token.access_token;
				existingProvider.access_token_expires_at = expiresAt;
				existingProvider.refresh_token = refreshToken.token;
				existingProvider.token_expires_at = refreshToken.expiresAt;
				newProvider = await this.providerRepository.save(existingProvider);
			}

			// Load lại user với providers
			user = await this.userRepository.findOne({
				where: { id: user.id },
				relations: ['providers'],
			}) as User;

			return this.toLoginResult(user, newProvider);
		}

		// Đã có GitLab provider → update (preserve user-edited name)
		user = provider.user;
		this.ensureUserIsActive(user);
		const refreshToken = this.generateRefreshToken();

		// Do not overwrite local account email from OAuth profile to avoid unique-email collisions.
		if (!this.isLocalAvatar(user.avatar_url)) {
			user.avatar_url = profile.avatar_url ?? null;
		}
		await this.userRepository.save(user);

		// Update GitLab provider
		provider.provider_email = gitlabDisplayIdentity;
		provider.access_token = token.access_token;
		provider.access_token_expires_at = expiresAt;
		provider.refresh_token = refreshToken.token;
		provider.token_expires_at = refreshToken.expiresAt;
		await this.providerRepository.save(provider);

		// Load lại user với providers
		user = await this.userRepository.findOne({
			where: { id: user.id },
			relations: ['providers'],
		}) as User;

		return this.toLoginResult(user, provider);
	}

	async loginWithEmailOtp(email: string): Promise<LoginResult> {
		let user = await this.userRepository.findOne({
			where: { email },
			relations: ['providers'],
		});

		if (!user) {
			user = this.userRepository.create({
				email,
				full_name: email,
				avatar_url: null,
				role: UserRole.MEMBER,
				is_active: true,
			});
			user = await this.userRepository.save(user);
		} else {
			this.ensureUserIsActive(user);
		}

		const provider = await this.ensureLocalProvider(user);

		user = await this.userRepository.findOne({
			where: { id: user.id },
			relations: ['providers'],
		}) as User;

		return this.toLoginResult(user, provider);
	}

	async refreshAccessToken(refreshToken: string): Promise<{ access_token: string }> {
		const provider = await this.providerRepository.findOne({
			where: { refresh_token: refreshToken },
			relations: ['user'],
		});

		if (!provider || !provider.token_expires_at || !provider.user) {
			throw new Error('INVALID_REFRESH_TOKEN');
		}

		if (provider.token_expires_at.getTime() <= Date.now()) {
			throw new Error('REFRESH_TOKEN_EXPIRED');
		}

		this.ensureUserIsActive(provider.user);

		return { access_token: this.signAccessToken(provider.user) };
	}

	async disconnectGitlab(userId: number): Promise<void> {
		await this.providerRepository.delete({
			user_id: userId,
			provider: AuthProvider.GITLAB,
		});

		await this.userRepository.update(
			{ id: userId },
			{
				gitlab_user_id: () => 'NULL',
			},
		);
	}

	async logout(userId: number): Promise<void> {

		await this.providerRepository.update(
			{ user_id: userId, provider: AuthProvider.LOCAL },
			{
				refresh_token: () => 'NULL',
				token_expires_at: () => 'NULL',
			},
		);
	}
}

export const authService = new AuthService();
