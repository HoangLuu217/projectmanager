import { ProjectRole } from '../models/project-member.model';

/**
 * Create an invitation for a user to join a project.
 * Only OWNER or users with MANAGE_MEMBER permission can invite.
 */
export interface CreateInvitationDto {
  email: string;
  role: ProjectRole;
}

/**
 * Accept an invitation via token.
 * If user is not registered yet, requires redirect to registration first.
 */
export interface AcceptInvitationDto {
  token: string;
}

/**
 * List invitations for a project.
 * Returns pending and accepted invitations.
 */
export interface InvitationListItem {
  id: number;
  email: string | null;
  role: ProjectRole;
  status: 'PENDING' | 'ACCEPTED' | 'REJECTED';
  created_by: number | null;
  created_at: Date;
  expired_at: Date | null;
  accepted_at?: Date | null;
}
