import api from '../api/axiosInstance';
import type { ProjectRole } from '../types/project';

export enum InvitationStatus {
  PENDING = 'PENDING',
  REQUESTED = 'REQUESTED',
  ACCEPTED = 'ACCEPTED',
  EXPIRED = 'EXPIRED',
}

export type InvitationItem = {
  id: number;
  email: string;
  role: ProjectRole;
  status: InvitationStatus;
  created_by: number;
  created_at: string;
  expired_at: string;
  token?: string;
  invite_link?: string;
};

export type CreateInvitationPayload = {
  email: string;
  role: ProjectRole;
};

export type InvitationTokenDetails = {
  id: number;
  project_id: number;
  project_name: string;
  email: string;
  role: ProjectRole;
  status: InvitationStatus;
  expired_at: string;
};

export type JoinLinkDetails = {
  project_id: number;
  project_name: string;
  role: ProjectRole;
  expires_at: string;
};

export type CreatedJoinLink = {
  token: string;
  link: string;
  project_id: number;
  project_name: string;
  role: ProjectRole;
  expires_at: string;
};

class InvitationService {
  async createProjectJoinLink(projectId: number, role: ProjectRole): Promise<CreatedJoinLink> {
    const response = await api.post<CreatedJoinLink>(`/projects/${projectId}/join-links`, { role });
    return response.data;
  }

  async getJoinLinkDetails(token: string): Promise<JoinLinkDetails> {
    const response = await api.get<JoinLinkDetails>(`/join-links/${token}`);
    return response.data;
  }

  async requestJoinByToken(token: string): Promise<void> {
    await api.post(`/join-links/${token}/request`);
  }

  async requestJoinByProjectLink(projectId: number, role: ProjectRole): Promise<void> {
    await api.post(`/projects/${projectId}/join-link/request`, { role });
  }

  async inviteMember(projectId: number, payload: CreateInvitationPayload): Promise<InvitationItem> {
    const response = await api.post<InvitationItem>(`/projects/${projectId}/invite`, payload);
    return response.data;
  }

  async getProjectInvitations(projectId: number): Promise<InvitationItem[]> {
    const response = await api.get<InvitationItem[]>(`/projects/${projectId}/invitations`);
    return response.data;
  }

  async getInvitationByToken(token: string): Promise<InvitationTokenDetails> {
    const response = await api.get<InvitationTokenDetails>(`/invite/${token}`);
    return response.data;
  }

  async acceptInvitation(token: string): Promise<void> {
    await api.post(`/invite/${token}/accept`);
  }

  async cancelInvitation(invitationId: number): Promise<void> {
    await api.delete(`/invitations/${invitationId}`);
  }

  async resendInvitation(invitationId: number): Promise<void> {
    await api.post(`/invitations/${invitationId}/resend`);
  }

  async approveInvitation(invitationId: number): Promise<void> {
    await api.post(`/invitations/${invitationId}/approve`);
  }

  async rejectInvitation(invitationId: number): Promise<void> {
    await api.post(`/invitations/${invitationId}/reject`);
  }
}

export const invitationService = new InvitationService();
