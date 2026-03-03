import { type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';

export type AuthenticatedRequest = Request & {
	user: {
		sub: number;
		email: string;
		role: string;
		provider: string;
	};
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
		const payload = jwt.verify(token, jwtSecret)  as unknown as AuthenticatedRequest['user'];
		(req as AuthenticatedRequest).user = payload;
		return next();
	} catch {
		return res.status(401).json({ message: 'Unauthorized' });
	}
};
