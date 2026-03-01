import axiosInstance from '../api/axiosInstance';

export interface UserInfo {
  id: number;
  email: string;
  full_name: string;
  avatar_url: string | null;
  phone: string | null;
  role: string;
  provider: string;
  is_active: boolean;
  created_at: string;
}

class UserService {
  async getCurrentUser(): Promise<UserInfo> {
    const response = await axiosInstance.get<UserInfo>('/users/me');
    return response.data;
  }
}

export const userService = new UserService();