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

class NotificationService {
  async getByUser(userId: number): Promise<NotificationItem[]> {
    const response = await api.get<{ data: NotificationItem[] }>(`/notifications`, {
      params: { user_id: String(userId) },
    });

    return response.data.data;
  }
}

export const notificationService = new NotificationService();
