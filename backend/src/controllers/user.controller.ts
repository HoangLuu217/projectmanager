import { type Response } from 'express';
import { type AuthenticatedRequest } from '../middlewares/auth.middleware';
import { AppDataSource } from '../config/database';
import { User } from '../models/user.model';

class UserController {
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

			// Map providers để chỉ trả về thông tin cần thiết
			const response = {
				id: user.id,
				email: user.email,
				full_name: user.full_name,
				avatar_url: user.avatar_url,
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
}

export const userController = new UserController();