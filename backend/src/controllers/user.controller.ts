import { type Response } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { AppDataSource } from '../config/database';
import { User } from '../models/user.model';
import { userService } from '../services/user.service';
import { FileUploadService } from '../services/file-upload.service';
import { internTrackingService } from '../services/intern-tracking.service';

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

	async getInternReport(req: AuthenticatedRequest, res: Response): Promise<Response> {
		try {
			const userId = parseInt(req.params.id as string);
			const projectId = req.query.projectId ? parseInt(req.query.projectId as string) : undefined;

			if (Number.isNaN(userId)) {
				return res.status(400).json({ message: 'Invalid user id' });
			}

			if (typeof projectId !== 'undefined' && Number.isNaN(projectId)) {
				return res.status(400).json({ message: 'Invalid projectId' });
			}

			const report = await internTrackingService.getInternReport(userId, projectId);
			return res.status(200).json(report);
		} catch (error: any) {
			if (error.message === 'User not found') {
				return res.status(404).json({ message: error.message });
			}

			console.error('Get intern report error:', error);
			return res.status(500).json({ message: 'Failed to get intern report' });
		}
	}

	async streamInternReport(req: AuthenticatedRequest, res: Response): Promise<Response | void> {
		const userId = parseInt(req.params.id as string);
		const projectId = req.query.projectId ? parseInt(req.query.projectId as string) : undefined;
		const intervalMsRaw = parseInt(req.query.intervalMs as string);
		const intervalMs = Number.isNaN(intervalMsRaw)
			? 5000
			: Math.min(Math.max(intervalMsRaw, 1000), 60000);

		if (Number.isNaN(userId)) {
			return res.status(400).json({ message: 'Invalid user id' });
		}

		if (typeof projectId !== 'undefined' && Number.isNaN(projectId)) {
			return res.status(400).json({ message: 'Invalid projectId' });
		}

		res.setHeader('Content-Type', 'text/event-stream');
		res.setHeader('Cache-Control', 'no-cache');
		res.setHeader('Connection', 'keep-alive');
		res.flushHeaders();

		const sendReport = async () => {
			try {
				const report = await internTrackingService.getInternReport(userId, projectId);
				res.write(`data: ${JSON.stringify(report)}\n\n`);
			} catch (error: any) {
				res.write(`event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`);
			}
		};

		await sendReport();

		const timer = setInterval(() => {
			void sendReport();
		}, intervalMs);

		req.on('close', () => {
			clearInterval(timer);
			res.end();
		});
	}
}

export const userController = new UserController();