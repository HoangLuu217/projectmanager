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

class UserService {
  async getCurrentUser(): Promise<UserInfo> {
    const response = await axiosInstance.get<UserInfo>('/users/me');
    return response.data;
  }
}

export const userService = new UserService();