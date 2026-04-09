import { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';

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

export const authenticateAccessToken = (
	req: Request,
	res: Response,
	next: NextFunction,
): Response | void => {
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

		(req as AuthenticatedRequest).user = payload;
		return next();
	} catch {
		return res.status(401).json({ message: 'Unauthorized' });
	}
};

export const requireAdmin = (
	req: Request,
	res: Response,
	next: NextFunction,
): Response | void => {
	const user = (req as AuthenticatedRequest).user;
	if (!user) {
		return res.status(401).json({ message: 'Unauthorized' });
	}

	if (String(user.role || '').toLowerCase() !== 'admin') {
		return res.status(403).json({ message: 'Forbidden' });
	}

	return next();
};
