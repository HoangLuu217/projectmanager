import axios from 'axios';
import api from '../api/axiosInstance';

const authClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:3000/api',
  timeout: 15000,
  withCredentials: true,
});

const mapTimeoutError = (error: unknown, fallbackMessage: string): never => {
  if (axios.isAxiosError(error) && error.code === 'ECONNABORTED') {
    throw new Error(fallbackMessage);
  }

  throw error;
};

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
    try {
      const response = await authClient.post<{ expires_at: string }>(
        '/auth/otp/request',
        {
          email,
          captcha_token: captchaToken,
        },
      );

      return response.data;
    } catch (error) {
      return mapTimeoutError(error, 'Yeu cau gui OTP bi timeout. Vui long thu lai.');
    }
  },
  async verifyOtp(email: string, otp: string): Promise<{ access_token: string; refresh_token: string }> {
    try {
      const response = await authClient.post<{ access_token: string; refresh_token: string }>(
        '/auth/otp/verify',
        {
          email,
          otp,
        },
      );

      return response.data;
    } catch (error) {
      return mapTimeoutError(error, 'Yeu cau xac thuc OTP bi timeout. Vui long thu lai.');
    }
  },

  async getGitlabConnectUrl(): Promise<string> {
    const response = await api.get<{ authorization_url: string }>('/auth/connect/gitlab');
    return response.data.authorization_url;
  },

  async disconnectGitlab(): Promise<void> {
    await api.delete('/auth/connect/gitlab');
  },
};
