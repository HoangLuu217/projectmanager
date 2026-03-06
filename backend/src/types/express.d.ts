import "express";

declare global {
  namespace Express {
    interface Request {
      user?: {
        sub: number;
        email: string;
        role: string;
        provider: string;
      };
    }
  }
}

export {};