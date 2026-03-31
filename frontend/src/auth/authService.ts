import axios from 'axios';
import api from '../api/axiosInstance';

const authClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
});

export const authService = {
  async refresh(refreshToken: string | null): Promise<string | null> {
    if (!refreshToken) {
      return null;
    }

    const response = await authClient.post<{ access_token: string }>('/auth/refresh', {
      refresh_token: refreshToken,
    });

    return response.data.access_token;
  },

  async logout(accessToken: string | null): Promise<void> {
    if (!accessToken) {
      return;
    }

    await authClient.post(
      '/auth/logout',
      {},
      {
        headers: {
          Authorization: `Bearer ${accessToken}`,
        },
      },
    );
  },
  async requestOtp(email: string, captchaToken: string): Promise<{ expires_at: string }> {
    const response = await authClient.post<{ expires_at: string }>(
      '/auth/otp/request',
      {
        email,
        captcha_token: captchaToken,
      },
    );

    return response.data;
  },
  async verifyOtp(email: string, otp: string): Promise<{ access_token: string; refresh_token: string }> {
    const response = await authClient.post<{ access_token: string; refresh_token: string }>(
      '/auth/otp/verify',
      {
        email,
        otp,
      },
    );

    return response.data;
  },

  async getGitlabConnectUrl(): Promise<string> {
    const response = await api.get<{ authorization_url: string }>('/auth/connect/gitlab');
    return response.data.authorization_url;
  },
};
