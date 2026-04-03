import axiosInstance from '../api/axiosInstance';

export interface UserProvider {
  provider: string;
  provider_id: string | null;
  provider_email: string | null;
}

export interface UserInfo {
  id: number;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: string;
  is_active: boolean;
  created_at: string;
  providers: UserProvider[];
}

export interface UserActivity {
  id: string;
  type: string;
  source?: 'INTERNAL' | 'GITLAB';
  description: string;
  project_id?: number | null;
  project_gitlab_url?: string | null;
  entity_type: string;
  entity_id: string;
  entity_name?: string;
  project_name?: string;
  timestamp: string;
  actor?: {
    name?: string | null;
    username?: string | null;
    avatar_url?: string | null;
  };
}

export interface UserSearchResult {
  id: number;
  email: string;
  full_name: string;
  avatar_url: string | null;
}

class UserService {
  async getCurrentUser(): Promise<UserInfo> {
    const response = await axiosInstance.get<UserInfo>('/users/me');
    return response.data;
  }

  async getUserActivities(limit: number = 50): Promise<UserActivity[]> {
    const response = await axiosInstance.get<UserActivity[]>('/users/me/activities', {
      params: { limit },
    });
    return response.data;
  }

  async updateProfile(full_name: string): Promise<void> {
    await axiosInstance.put('/users/me/profile', { full_name });
  }

  async uploadAvatar(file: File): Promise<{ avatar_url: string }> {
    const formData = new FormData();
    formData.append('avatar', file);

    const response = await axiosInstance.post<{ avatar_url: string }>(
      '/users/me/avatar',
      formData,
    );

    return response.data;
  }

  async searchUsers(query: string, limit: number = 8): Promise<UserSearchResult[]> {
    const response = await axiosInstance.get<UserSearchResult[]>('/users/search', {
      params: { query, limit },
    });
    return response.data;
  }
}

export const userService = new UserService();