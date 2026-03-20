import api from '../api/axiosInstance';
import type { ProjectRole } from '../types/project';

export enum JoinRequestStatus {
  PENDING = 'PENDING',
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED'
}

export type JoinRequest = {
  id: number;
  projectId: number;
  userId: number;
  requestedRole: ProjectRole;
  message?: string | null;
  status: JoinRequestStatus;
  approvalToken?: string | null;
  tokenExpiredAt?: string | null;
  reviewedBy?: number | null;
  reviewedAt?: string | null;
  createdAt: string;
  updatedAt?: string;
};

export type JoinRequestWithDetails = JoinRequest & {
  user?: {
    id: number;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
  };
  reviewer?: {
    id: number;
    fullName: string;
    email: string;
  };
  project?: {
    id: number;
    name: string;
  };
};

export type JoinRequestListItem = {
  id: number;
  username: string;
  requested_role: ProjectRole;
  status: JoinRequestStatus;
  created_at: string;
};

export type JoinRequestTokenDetails = {
  id: number;
  status: JoinRequestStatus;
  requested_role: ProjectRole;
  created_at: string;
  user: {
    id: number;
    full_name: string;
    email: string;
    avatar_url?: string | null;
  } | null;
  project: {
    id: number;
    name: string;
  } | null;
};

class JoinRequestService {
  async getProjectJoinRequests(projectId: number): Promise<JoinRequestListItem[]> {
    const response = await api.get<JoinRequestListItem[]>(`/projects/${projectId}/join-requests`);
    return response.data;
  }

  async approveByToken(token: string): Promise<void> {
    await api.get(`/join-request/approve?token=${token}`);
  }

  async rejectByToken(token: string): Promise<void> {
    await api.get(`/join-request/reject?token=${token}`);
  }

  async getJoinRequestByToken(token: string): Promise<JoinRequestTokenDetails> {
    const response = await api.get<JoinRequestTokenDetails>(`/join-request/by-token?token=${token}`);
    return response.data;
  }

  async approveById(projectId: number, requestId: number): Promise<void> {
    await api.post(`/projects/${projectId}/join-requests/${requestId}/approve`);
  }

  async rejectById(projectId: number, requestId: number): Promise<void> {
    await api.post(`/projects/${projectId}/join-requests/${requestId}/reject`);
  }
}

export const joinRequestService = new JoinRequestService();
