import { ProjectRole } from '../models/project-member.model';

export interface CreateInvitationDto {
  email: string;
  role: ProjectRole;
}

export interface InvitationListItem {
  id: number;
  email: string;
  role: ProjectRole;
  status: 'PENDING' | 'REQUESTED' | 'ACCEPTED' | 'EXPIRED';
  created_by: number;
  created_at: Date;
  expired_at: Date | null;
  token?: string;
  invite_link?: string;
}

export interface InvitationTokenDetailsDto {
  id: number;
  project_id: number;
  project_name: string;
  email: string;
  role: ProjectRole;
  status: 'PENDING' | 'REQUESTED' | 'ACCEPTED' | 'EXPIRED';
  expired_at: Date;
}
