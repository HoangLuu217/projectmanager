import { type NextFunction, type Request, type Response } from 'express';
import { refreshTokenSchema } from '../dtos/auth.dto';

export const validateRefreshToken = (
  req: Request,
  res: Response,
  next: NextFunction,
): Response | void => {
  const parsed = refreshTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    return res.status(400).json({
      message: 'Invalid request body',
      errors: parsed.error.flatten(),
    });
  }

  return next();
};
