import { Server, type Namespace } from 'socket.io';
import jwt from 'jsonwebtoken';
import { AppDataSource } from '../config/database';
import { Team } from '../models/team.model';
import { TeamMember, TeamMemberStatus } from '../models/team-member.model';
import { ProjectMember } from '../models/project-member.model';

type JwtUserPayload = {
  sub: number;
  email: string;
  role: string;
};

type TeamRealtimeEventPayload = {
  type: 'created' | 'updated' | 'deleted' | 'added' | 'removed' | 'changed';
  team_id: number;
  project_id?: number;
  source: 'team' | 'team-member' | 'task-history' | 'intern-tracking' | 'gitlab-activity';
  occurred_at: string;
  data?: Record<string, unknown>;
};

let teamNamespace: Namespace | null = null;

const teamRepository = AppDataSource.getRepository(Team);
const teamMemberRepository = AppDataSource.getRepository(TeamMember);
const projectMemberRepository = AppDataSource.getRepository(ProjectMember);

const roomByTeam = (teamId: number) => `team:${teamId}`;
const roomByProject = (projectId: number) => `project:${projectId}`;

const getTokenFromHandshake = (socket: any): string | null => {
  const authToken = socket.handshake?.auth?.token;
  if (typeof authToken === 'string' && authToken.trim()) {
    return authToken.trim();
  }

  const header = socket.handshake?.headers?.authorization;
  if (typeof header === 'string' && header.startsWith('Bearer ')) {
    return header.slice('Bearer '.length).trim();
  }

  return null;
};

const verifyToken = (token: string): JwtUserPayload | null => {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    return null;
  }

  try {
    const payload = jwt.verify(token, jwtSecret) as unknown;
    if (!payload || typeof payload !== 'object') {
      return null;
    }

    const parsed = payload as Record<string, unknown>;
    if (typeof parsed.sub !== 'number') {
      return null;
    }

    if (typeof parsed.email !== 'string' || typeof parsed.role !== 'string') {
      return null;
    }

    return {
      sub: parsed.sub,
      email: parsed.email,
      role: parsed.role,
    };
  } catch {
    return null;
  }
};

const canAccessTeamRoom = async (userId: number, teamId: number): Promise<boolean> => {
  const team = await teamRepository.findOne({ where: { id: teamId } });
  if (!team) {
    return false;
  }

  const [isTeamMember, isProjectMember] = await Promise.all([
    teamMemberRepository.findOne({
      where: {
        team_id: teamId,
        user_id: userId,
        status: TeamMemberStatus.ACTIVE,
      },
    }),
    projectMemberRepository.findOne({
      where: {
        projectId: team.project_id,
        userId,
      },
    }),
  ]);

  return Boolean(isTeamMember || isProjectMember);
};

const canAccessProjectRoom = async (userId: number, projectId: number): Promise<boolean> => {
  const projectMember = await projectMemberRepository.findOne({
    where: {
      projectId,
      userId,
    },
  });

  return Boolean(projectMember);
};

const emitTeamRealtimeEvent = (event: string, payload: TeamRealtimeEventPayload) => {
  if (!teamNamespace) {
    return;
  }

  teamNamespace.to(roomByTeam(payload.team_id)).emit(event, payload);

  if (payload.project_id) {
    teamNamespace.to(roomByProject(payload.project_id)).emit(event, payload);
  }
};

export const initTeamRealtimeSocket = (socketServer: Server) => {
  teamNamespace = socketServer.of('/team-realtime');

  teamNamespace.use((socket, next) => {
    const token = getTokenFromHandshake(socket);
    if (!token) {
      return next(new Error('Unauthorized'));
    }

    const payload = verifyToken(token);
    if (!payload) {
      return next(new Error('Unauthorized'));
    }

    (socket.data as { userId?: number }).userId = payload.sub;
    next();
  });

  teamNamespace.on('connection', (socket) => {
    const userId = (socket.data as { userId?: number }).userId;

    if (!userId) {
      socket.disconnect(true);
      return;
    }

    socket.on('team:subscribe', async (payload: { teamId?: number }) => {
      const teamId = Number(payload?.teamId);

      if (Number.isNaN(teamId) || teamId <= 0) {
        socket.emit('team:error', { message: 'Invalid team id' });
        return;
      }

      const allowed = await canAccessTeamRoom(userId, teamId);
      if (!allowed) {
        socket.emit('team:error', { message: 'Forbidden' });
        return;
      }

      socket.join(roomByTeam(teamId));
      socket.emit('team:subscribed', { teamId });
    });

    socket.on('team:unsubscribe', (payload: { teamId?: number }) => {
      const teamId = Number(payload?.teamId);

      if (Number.isNaN(teamId) || teamId <= 0) {
        return;
      }

      socket.leave(roomByTeam(teamId));
      socket.emit('team:unsubscribed', { teamId });
    });

    socket.on('project:subscribe', async (payload: { projectId?: number }) => {
      const projectId = Number(payload?.projectId);

      if (Number.isNaN(projectId) || projectId <= 0) {
        socket.emit('team:error', { message: 'Invalid project id' });
        return;
      }

      const allowed = await canAccessProjectRoom(userId, projectId);
      if (!allowed) {
        socket.emit('team:error', { message: 'Forbidden' });
        return;
      }

      socket.join(roomByProject(projectId));
      socket.emit('project:subscribed', { projectId });
    });

    socket.on('project:unsubscribe', (payload: { projectId?: number }) => {
      const projectId = Number(payload?.projectId);

      if (Number.isNaN(projectId) || projectId <= 0) {
        return;
      }

      socket.leave(roomByProject(projectId));
      socket.emit('project:unsubscribed', { projectId });
    });
  });
};

export const emitTeamUpdated = (payload: TeamRealtimeEventPayload) => {
  emitTeamRealtimeEvent('team:updated', payload);
};

export const emitTeamMemberUpdated = (payload: TeamRealtimeEventPayload) => {
  emitTeamRealtimeEvent('team-member:updated', payload);
};

export const emitTaskHistoryChanged = (payload: TeamRealtimeEventPayload) => {
  emitTeamRealtimeEvent('task-history:changed', payload);
};

export const emitInternTrackingChanged = (payload: TeamRealtimeEventPayload) => {
  emitTeamRealtimeEvent('intern-tracking:changed', payload);
};

export const emitProjectActivityChanged = (payload: TeamRealtimeEventPayload) => {
  emitTeamRealtimeEvent('project-activity:changed', payload);
};
