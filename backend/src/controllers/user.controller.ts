import { type Response } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { AppDataSource } from '../config/database';
import { User, UserRole } from '../models/user.model';
import { userService } from '../services/user.service';
import { FileUploadService } from '../services/file-upload.service';
import { ILike } from 'typeorm';

class UserController {
	private buildAvatarUrl(req: AuthenticatedRequest, avatarUrl: string | null): string | null {
		if (!avatarUrl) {
			return null;
		}

		if (avatarUrl.startsWith('/')) {
			const host = req.get('host');
			if (!host) {
				return avatarUrl;
			}
			return `${req.protocol}://${host}${avatarUrl}`;
		}

		return avatarUrl;
	}

	async getCurrentUser(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const userRepo = AppDataSource.getRepository(User);
			const user = await userRepo.findOne({
				where: { id: req.user.sub },
				relations: ['providers'],
			});

			if (!user) {
				return res.status(404).json({ message: 'User not found' });
			}

			let avatarUrl = user.avatar_url;
			if (avatarUrl && !avatarUrl.includes('?')) {
				// Add cache busting for browser
				avatarUrl = `${avatarUrl}?t=${user.updated_at?.getTime() || Date.now()}`;
			}

			const response = {
				id: user.id,
				email: user.email,
				full_name: user.full_name,
				avatar_url: this.buildAvatarUrl(req, avatarUrl),
				role: user.role,
				is_active: user.is_active,
				created_at: user.created_at,
				providers: (user.providers || []).map(p => ({
					provider: p.provider,
					provider_id: p.provider_id,
					provider_email: p.provider_email,
				})),
			};

			return res.status(200).json(response);
		} catch (error) {
			console.error('Get current user error:', error);
			return res.status(500).json({ message: 'Failed to get user info' });
		}
	}

	async getUserProfileById(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const viewerUserId = req.user.sub;
			const targetUserId = Number(req.params.id);
			const limit = parseInt(req.query.limit as string) || 20;

			if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
				return res.status(400).json({ message: 'Invalid user id' });
			}

			const result = await userService.getUserProfileForViewer(viewerUserId, targetUserId, limit);

			return res.status(200).json({
				user: {
					...result.user,
					avatar_url: this.buildAvatarUrl(req, result.user.avatar_url),
				},
				joined_projects: result.joined_projects,
				activities: result.activities,
			});
		} catch (error) {
			if (error instanceof Error) {
				if (error.message === 'USER_NOT_FOUND') {
					return res.status(404).json({ message: 'User not found' });
				}
				if (error.message === 'FORBIDDEN_PROFILE_ACCESS') {
					return res.status(403).json({ message: 'You do not have permission to view this profile' });
				}
			}

			console.error('Get user profile by id error:', error);
			return res.status(500).json({ message: 'Failed to get user profile' });
		}
	}

	async getUserActivities(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const userId = req.user.sub;
			const limit = parseInt(req.query.limit as string) || 50;

			const activities = await userService.getUserActivities(userId, limit);

			return res.status(200).json(activities);
		} catch (error) {
			console.error('Get user activities error:', error);
			return res.status(500).json({ message: 'Failed to get user activities' });
		}
	}

	async updateProfile(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const userId = req.user.sub;
			const { full_name } = req.body;

			if (!full_name) {
				return res.status(400).json({ message: 'Full name is required' });
			}

			const userRepo = AppDataSource.getRepository(User);
			const user = await userRepo.findOne({ where: { id: userId } });

			if (!user) {
				return res.status(404).json({ message: 'User not found' });
			}

			user.full_name = full_name;
			await userRepo.save(user);

			return res.status(200).json({
				message: 'Profile updated successfully',
				user: {
					id: user.id,
					full_name: user.full_name,
					avatar_url: user.avatar_url,
				}
			});
		} catch (error) {
			console.error('Update profile error:', error);
			return res.status(500).json({ message: 'Failed to update profile' });
		}
	}

	async uploadAvatar(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const userId = req.user.sub;

			if (!req.file) {
				return res.status(400).json({ message: 'No file uploaded' });
			}

			console.log('Uploading avatar for user:', userId);
			console.log('File info:', req.file);

			// Delete old avatars (except the one we just uploaded)
			FileUploadService.deleteOldAvatar(userId, req.file.filename);

			// Update user avatar_url
			const avatarUrl = `/uploads/avatars/${req.file.filename}`;
			const userRepo = AppDataSource.getRepository(User);
			const user = await userRepo.findOne({ where: { id: userId } });

			if (!user) {
				return res.status(404).json({ message: 'User not found' });
			}

			user.avatar_url = avatarUrl;
			await userRepo.save(user);

			console.log('Avatar saved successfully:', avatarUrl);

			// Add cache busting timestamp
			const urlWithCacheBust = `${avatarUrl}?t=${Date.now()}`;

			return res.status(200).json({
				message: 'Avatar uploaded successfully',
				avatar_url: this.buildAvatarUrl(req, urlWithCacheBust)
			});
		} catch (error) {
			console.error('Upload avatar error:', error);
			return res.status(500).json({ message: 'Failed to upload avatar' });
		}
	}

	async searchUsers(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const query = String(req.query.query || '').trim();
			if (query.length < 2) {
				return res.status(400).json({ message: 'Query must be at least 2 characters.' });
			}

			const rawLimit = Number(req.query.limit ?? 8);
			const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 20) : 8;

			const userRepo = AppDataSource.getRepository(User);
			const users = await userRepo.find({
				where: [
					{ full_name: ILike(`%${query}%`), role: UserRole.MEMBER, is_active: true },
					{ email: ILike(`%${query}%`), role: UserRole.MEMBER, is_active: true },
				],
				order: { full_name: 'ASC' },
				take: limit,
			});

			return res.status(200).json(
				users.map((user) => ({
					id: user.id,
					email: user.email,
					full_name: user.full_name,
					avatar_url: this.buildAvatarUrl(req, user.avatar_url),
				})),
			);
		} catch (error) {
			console.error('Search users error:', error);
			return res.status(500).json({ message: 'Failed to search users' });
		}
	}

	async getUsersForAdmin(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const query = typeof req.query.query === 'string' ? req.query.query : undefined;
			const parsedLimit = Number(req.query.limit ?? 100);
			const limit = Number.isFinite(parsedLimit) ? parsedLimit : 100;

			const users = await userService.getUsersForAdmin({ query, limit });
			return res.status(200).json(users);
		} catch (error) {
			console.error('Get users for admin error:', error);
			return res.status(500).json({ message: 'Failed to get users' });
		}
	}

	async updateUserRoleForAdmin(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const targetUserId = Number(req.params.id);
			if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
				return res.status(400).json({ message: 'Invalid user id' });
			}

			const roleValue = typeof req.body?.role === 'string' ? req.body.role.trim().toLowerCase() : '';
			if (!Object.values(UserRole).includes(roleValue as UserRole)) {
				return res.status(400).json({ message: 'Invalid role value' });
			}

			const user = await userService.updateUserRoleForAdmin(
				targetUserId,
				roleValue as UserRole,
				req.user.sub,
			);

			return res.status(200).json({
				message: 'User role updated successfully',
				user: {
					id: user.id,
					email: user.email,
					full_name: user.full_name,
					role: user.role,
					is_active: user.is_active,
					updated_at: user.updated_at,
				},
			});
		} catch (error) {
			if (error instanceof Error) {
				if (error.message === 'USER_NOT_FOUND') {
					return res.status(404).json({ message: 'User not found' });
				}
				if (error.message === 'LAST_ADMIN_ROLE_CHANGE_FORBIDDEN') {
					return res.status(400).json({ message: 'Cannot remove the last admin role' });
				}
				if (error.message === 'SELF_ADMIN_ROLE_CHANGE_FORBIDDEN') {
					return res.status(400).json({ message: 'Cannot change your own admin role' });
				}
			}

			console.error('Update user role for admin error:', error);
			return res.status(500).json({ message: 'Failed to update user role' });
		}
	}

	async updateUserStatusForAdmin(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const targetUserId = Number(req.params.id);
			if (!Number.isInteger(targetUserId) || targetUserId <= 0) {
				return res.status(400).json({ message: 'Invalid user id' });
			}

			if (typeof req.body?.is_active !== 'boolean') {
				return res.status(400).json({ message: 'is_active must be a boolean' });
			}

			const user = await userService.updateUserStatusForAdmin(
				targetUserId,
				req.body.is_active,
				req.user.sub,
			);

			return res.status(200).json({
				message: 'User status updated successfully',
				user: {
					id: user.id,
					email: user.email,
					full_name: user.full_name,
					role: user.role,
					is_active: user.is_active,
					updated_at: user.updated_at,
				},
			});
		} catch (error) {
			if (error instanceof Error) {
				if (error.message === 'USER_NOT_FOUND') {
					return res.status(404).json({ message: 'User not found' });
				}
				if (error.message === 'LAST_ACTIVE_ADMIN_STATUS_CHANGE_FORBIDDEN') {
					return res.status(400).json({ message: 'Cannot deactivate the last active admin' });
				}
				if (error.message === 'SELF_DEACTIVATION_FORBIDDEN') {
					return res.status(400).json({ message: 'Cannot deactivate your own account' });
				}
			}

			console.error('Update user status for admin error:', error);
			return res.status(500).json({ message: 'Failed to update user status' });
		}
	}

	async getAllUsers(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const limit = Math.min(parseInt(req.query.limit as string) || 100, 500);
			const userRepo = AppDataSource.getRepository(User);
			
			const users = await userRepo.find({
				where: { is_active: true, role: UserRole.MEMBER },
				order: { full_name: 'ASC' },
				take: limit,
			});

			return res.status(200).json(
				users.map((user) => ({
					id: user.id,
					email: user.email,
					full_name: user.full_name,
					avatar_url: this.buildAvatarUrl(req, user.avatar_url),
				})),
			);
		} catch (error) {
			console.error('Get all users error:', error);
			return res.status(500).json({ message: 'Failed to get users' });
		}
	}
}

export const userController = new UserController();