import { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { AppDataSource } from '../config/database';
import { User, UserRole } from '../models/user.model';

export type AuthenticatedRequest = Request & {
	user: {
		sub: number;
		email: string;
		role: string;
	};
};

const isAuthenticatedUser = (
	value: unknown,
): value is AuthenticatedRequest['user'] => {
	if (!value || typeof value !== 'object') {
		return false;
	}

	const payload = value as Record<string, unknown>;
	return (
		typeof payload.sub === 'number' &&
		typeof payload.email === 'string' &&
		typeof payload.role === 'string'
	);
};

export const authenticateAccessToken = async (
	req: Request,
	res: Response,
	next: NextFunction,
): Promise<Response | void> => {
	const authHeader = req.headers.authorization;
	if (!authHeader?.startsWith('Bearer ')) {
		return res.status(401).json({ message: 'Unauthorized' });
	}

	const token = authHeader.slice('Bearer '.length).trim();
	const jwtSecret = process.env.JWT_SECRET;
	if (!jwtSecret) {
		return res.status(500).json({ message: 'JWT_SECRET is not configured' });
	}

	try {
		const payload = jwt.verify(
			token,
			jwtSecret,
		) as unknown as AuthenticatedRequest['user'];
		if (!isAuthenticatedUser(payload)) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		const userRepo = AppDataSource.getRepository(User);
		const user = await userRepo.findOne({ where: { id: payload.sub } });
		if (!user || !user.is_active) {
			return res.status(403).json({ message: 'Account is inactive' });
		}

		payload.role = user.role;
		payload.email = user.email;

		(req as AuthenticatedRequest).user = payload;
		return next();
	} catch {
		return res.status(401).json({ message: 'Unauthorized' });
	}
};

export const requireUserRole = (roles: UserRole[]) => {
	return (
		req: Request,
		res: Response,
		next: NextFunction,
	): Response | void => {
		const user = (req as AuthenticatedRequest).user;
		if (!user) {
			return res.status(401).json({ message: 'Unauthorized' });
		}

		if (!roles.includes(user.role as UserRole)) {
			return res.status(403).json({ message: 'Forbidden' });
		}

		return next();
	};
};

export const requireAdminRole = requireUserRole([UserRole.ADMIN]);
