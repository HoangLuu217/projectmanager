import axios from 'axios';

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
};
