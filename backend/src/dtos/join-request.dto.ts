import { ProjectRole } from '../models/project-member.model';

export interface CreateJoinRequestDto {
  requested_role: ProjectRole;
  message?: string | null;
}
