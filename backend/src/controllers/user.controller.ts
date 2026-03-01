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
				select: ['id', 'email', 'full_name', 'avatar_url', 'phone', 'role', 'provider', 'is_active', 'created_at'],


			});

			if (!user) {
				return res.status(404).json({ message: 'User not found' });
			}

			return res.status(200).json(user);
		} catch (error) {
			console.error('Get current user error:', error);
			return res.status(500).json({ message: 'Failed to get user info' });
		}
	}
}

export const userController = new UserController();