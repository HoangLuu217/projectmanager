import api from '../api/axiosInstance';

export type NotificationItem = {
  id: number;
  user_id: number;
  type: string;
  title: string;
  content: string;
  is_read: boolean;
  ref_id?: string | null;
  ref_table?: string | null;
  created_at: string;
};

/** New join notifications use `inv:{invitationId}`; older rows may store plain numeric project id. */
/** `invite:{token}` or `invite:{token}:{projectId}` from email-based project invitations */
export type InvitationReceivedRef = { token: string; projectId?: number };

export function parseInvitationReceivedRef(
  refId: string | null | undefined
): InvitationReceivedRef | null {
  if (refId == null || refId === '') return null;
  const trimmed = refId.trim();
  if (!trimmed.startsWith('invite:')) return null;
  const rest = trimmed.slice(7);
  if (!rest) return null;

  const withProject = /^([a-f0-9]{64}):(\d+)$/i.exec(rest);
  if (withProject) {
    const projectId = Number(withProject[2]);
    const token = withProject[1].toLowerCase();
    if (Number.isFinite(projectId) && projectId > 0) {
      return { token, projectId };
    }
  }

  if (/^[a-f0-9]{64}$/i.test(rest)) {
    return { token: rest.toLowerCase() };
  }

  return null;
}

export function parseJoinRequestRef(
  refId: string | null | undefined
): { invitationId: number } | { projectId: number } | null {
  if (refId == null || refId === '') return null;
  const trimmed = refId.trim();
  if (trimmed.startsWith('inv:')) {
    const id = Number(trimmed.slice(4));
    return Number.isFinite(id) && id > 0 ? { invitationId: id } : null;
  }
  const n = Number(trimmed);
  return Number.isFinite(n) && n > 0 ? { projectId: n } : null;
}

export const NOTIFICATION_SECTION_ORDER = [
  'join',
  'task',
  'review',
  'security',
  'sprint',
  'build',
  'account',
  'other',
] as const;

export type NotificationSectionKey = (typeof NOTIFICATION_SECTION_ORDER)[number];

export function notificationSectionForType(type: string): NotificationSectionKey {
  switch (type) {
    case 'JOIN_REQUEST':
    case 'JOIN_REQUEST_APPROVED':
    case 'JOIN_REQUEST_REJECTED':
    case 'INVITATION_RECEIVED':
      return 'join';
    case 'TASK_ASSIGNED':
    case 'TASK_COMMENTED':
      return 'task';
    case 'MR_REVIEW':
      return 'review';
    case 'VULNERABILITY_FOUND':
    case 'VULNERABILITY_OVERDUE':
      return 'security';
    case 'SPRINT_DEADLINE':
      return 'sprint';
    case 'BUILD_FAILED':
      return 'build';
    case 'OTP_LOGIN':
      return 'account';
    default:
      return 'other';
  }
}

export const NOTIFICATION_SECTION_LABELS: Record<NotificationSectionKey, string> = {
  join: 'Join & invitations',
  task: 'Tasks',
  review: 'Merge requests',
  security: 'Security',
  sprint: 'Sprints',
  build: 'Builds',
  account: 'Account',
  other: 'Other',
};

export type CreateNotificationPayload = {
  user_id: number;
  type: string;
  title: string;
  content: string;
  ref_id?: string | null;
  ref_table?: string | null;
};

class NotificationService {
  async create(payload: CreateNotificationPayload): Promise<NotificationItem> {
    const response = await api.post<{ data: NotificationItem }>('/notifications', payload);
    return response.data.data;
  }

  async getByUser(userId: number): Promise<NotificationItem[]> {
    const response = await api.get<{ data: NotificationItem[] }>(`/notifications`, {
      params: { user_id: String(userId) },
    });

    return response.data.data;
  }

  async markAsRead(id: number, isRead: boolean = true): Promise<NotificationItem> {
    const response = await api.patch<{ data: NotificationItem }>(`/notifications/${id}/is-read`, {
      is_read: isRead,
    });
    return response.data.data;
  }

  async markAllAsRead(userId: number): Promise<number> {
    const response = await api.patch<{ data: { affected: number } }>(
      `/notifications/mark-all-read?user_id=${encodeURIComponent(String(userId))}`,
      {}
    );
    return response.data.data.affected ?? 0;
  }

  async deleteOne(id: number, userId: number): Promise<number> {
    const response = await api.delete<{ data: { affected: number } }>(`/notifications/${id}`, {
      params: { user_id: String(userId) },
    });
    return response.data.data.affected ?? 0;
  }

  async deleteMany(ids: number[], userId: number): Promise<number> {
    const response = await api.delete<{ data: { affected: number } }>('/notifications', {
      data: { ids, user_id: userId },
    });
    return response.data.data.affected ?? 0;
  }
}

export const notificationService = new NotificationService();
