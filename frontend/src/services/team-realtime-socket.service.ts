import { io, type Socket } from 'socket.io-client';

type TeamRealtimeEventType =
  | 'team:updated'
  | 'team-member:updated'
  | 'task-history:changed'
  | 'intern-tracking:changed'
  | 'project-activity:changed';

export type TeamRealtimeEventPayload = {
  type: 'created' | 'updated' | 'deleted' | 'added' | 'removed' | 'changed';
  team_id: number;
  project_id?: number;
  source: 'team' | 'team-member' | 'task-history' | 'intern-tracking' | 'gitlab-activity' | 'internal-project';
  occurred_at: string;
  data?: Record<string, unknown>;
};

let socket: Socket | null = null;

const getSocketBaseUrl = () => {
  if (import.meta.env.VITE_SOCKET_URL) {
    return import.meta.env.VITE_SOCKET_URL as string;
  }

  const apiUrl = (import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:3000/api';
  return apiUrl.replace(/\/api\/?$/, '');
};

export const connectTeamRealtimeSocket = (token: string) => {
  if (socket?.connected) {
    const currentToken =
      socket.auth && typeof socket.auth === 'object'
        ? (socket.auth as { token?: string }).token
        : undefined;

    if (currentToken === token) {
      return socket;
    }

    socket.disconnect();
  }

  socket = io(`${getSocketBaseUrl()}/team-realtime`, {
    auth: { token },
    transports: ['websocket', 'polling'],
  });

  return socket;
};

export const subscribeTeamRealtime = (
  teamId: number,
  handler: (event: TeamRealtimeEventPayload) => void,
) => {
  if (!socket) {
    return () => undefined;
  }

  const events: TeamRealtimeEventType[] = [
    'team:updated',
    'team-member:updated',
    'task-history:changed',
    'intern-tracking:changed',
  ];

  const wrappedHandler = (payload: TeamRealtimeEventPayload) => {
    handler(payload);
  };

  socket.emit('team:subscribe', { teamId });
  for (const eventName of events) {
    socket.on(eventName, wrappedHandler);
  }

  return () => {
    for (const eventName of events) {
      socket?.off(eventName, wrappedHandler);
    }
    socket?.emit('team:unsubscribe', { teamId });
  };
};

export const subscribeProjectRealtime = (
  projectId: number,
  handler: (event: TeamRealtimeEventPayload) => void,
) => {
  if (!socket) {
    return () => undefined;
  }

  const events: TeamRealtimeEventType[] = ['team:updated', 'project-activity:changed'];

  const wrappedHandler = (payload: TeamRealtimeEventPayload) => {
    handler(payload);
  };

  socket.emit('project:subscribe', { projectId });
  for (const eventName of events) {
    socket.on(eventName, wrappedHandler);
  }

  return () => {
    for (const eventName of events) {
      socket?.off(eventName, wrappedHandler);
    }
    socket?.emit('project:unsubscribe', { projectId });
  };
};

export const disconnectTeamRealtimeSocket = () => {
  if (!socket) {
    return;
  }

  socket.disconnect();
  socket = null;
};
