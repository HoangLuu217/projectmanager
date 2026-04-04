import { Server } from "socket.io";
import jwt from "jsonwebtoken";
import type { Notification } from "../models/notification.model";

type JwtUserPayload = {
  sub: number;
  email: string;
  role: string;
};

let io: Server | null = null;

const getTokenFromHandshake = (socket: any): string | null => {
  const authToken = socket.handshake?.auth?.token;
  if (typeof authToken === "string" && authToken.trim()) {
    return authToken.trim();
  }

  const header = socket.handshake?.headers?.authorization;
  if (typeof header === "string" && header.startsWith("Bearer ")) {
    return header.slice("Bearer ".length).trim();
  }

  return null;
};

const verifyToken = (token: string): JwtUserPayload | null => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) return null;

  try {
    const payload = jwt.verify(token, jwtSecret) as unknown;
    if (!payload || typeof payload !== "object") return null;
    const parsed = payload as Record<string, unknown>;
    if (typeof parsed.sub !== "number") return null;
    if (typeof parsed.email !== "string") return null;
    if (typeof parsed.role !== "string") return null;

    const userPayload: JwtUserPayload = {
      sub: parsed.sub,
      email: parsed.email,
      role: parsed.role,
    };
    return userPayload;
  } catch {
    return null;
  }
};

export const initNotificationSocket = (socketServer: Server) => {
  io = socketServer;

  io.use((socket, next) => {
    const token = getTokenFromHandshake(socket);
    if (!token) {
      return next(new Error("Unauthorized"));
    }

    const payload = verifyToken(token);
    if (!payload) {
      return next(new Error("Unauthorized"));
    }

    (socket.data as { userId?: number }).userId = payload.sub;
    next();
  });

  io.on("connection", (socket) => {
    const userId = (socket.data as { userId?: number }).userId;
    if (!userId) {
      socket.disconnect(true);
      return;
    }

    socket.join(`user:${userId}`);
  });
};

export const emitNotificationCreated = (notification: Notification) => {
  if (!io) return;
  io.to(`user:${notification.user_id}`).emit("notification:new", notification);
};

export const emitNotificationDeleted = (userId: number, notificationIds: number[]) => {
  if (!io || notificationIds.length === 0) return;
  io.to(`user:${userId}`).emit("notification:deleted", { ids: notificationIds });
};

