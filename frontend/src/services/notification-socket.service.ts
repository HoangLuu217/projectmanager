import { io, type Socket } from 'socket.io-client';
import type { NotificationItem } from './notification.service';

let socket: Socket | null = null;

const getSocketBaseUrl = () => {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL as string;
  }

  const apiUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3000/api';
  return apiUrl.replace(/\/api\/?$/, '');
};

export const connectNotificationSocket = (token: string) => {
  if (socket?.connected) {
    const currentToken = socket.auth && typeof socket.auth === 'object' ? (socket.auth as { token?: string }).token : undefined;
    if (currentToken === token) {
      return socket;
    }
    socket.disconnect();
  }

  socket = io(getSocketBaseUrl(), {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  return socket;
};

export const onNotificationNew = (handler: (notification: NotificationItem) => void) => {
  if (!socket) return () => undefined;
  socket.on('notification:new', handler);
  return () => {
    socket?.off('notification:new', handler);
  };
};

export const onNotificationDeleted = (handler: (ids: number[]) => void) => {
  if (!socket) return () => undefined;
  const listener = (payload: { ids: number[] }) => {
    if (payload?.ids?.length) {
      handler(payload.ids);
    }
  };
  socket.on('notification:deleted', listener);
  return () => {
    socket?.off('notification:deleted', listener);
  };
};

export const disconnectNotificationSocket = () => {
  if (!socket) return;
  socket.disconnect();
  socket = null;
};

