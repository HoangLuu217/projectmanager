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
