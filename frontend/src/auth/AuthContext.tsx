import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { setAuthHandlers } from '../api/axiosInstance';
import { authService } from './authService';

type AuthContextValue = {
  isAuthenticated: boolean;
  accessToken: string | null;
  login: (token: string, refreshToken?: string | null) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [refreshToken, setRefreshToken] = useState<string | null>(null);
  const navigate = useNavigate();

  const login = useCallback((token: string, nextRefreshToken?: string | null) => {
    setAccessToken(token);
    if (typeof nextRefreshToken !== 'undefined') {
      setRefreshToken(nextRefreshToken ?? null);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout(accessToken);
    } finally {
      setAccessToken(null);
      setRefreshToken(null);
      navigate('/login');
    }
  }, [accessToken, navigate]);

  const refreshAccessToken = useCallback(async (): Promise<string | null> => {
    try {
      const newToken = await authService.refresh(refreshToken);
      if (!newToken) {
        return null;
      }
      setAccessToken(newToken);
      return newToken;
    } catch {
      return null;
    }
  }, [refreshToken]);

  useMemo(() => {
    setAuthHandlers({
      getAccessToken: () => accessToken,
      setAccessToken: (token) => setAccessToken(token),
      logout: () => {
        void logout();
      },
      refreshAccessToken,
    });
  }, [accessToken, logout, refreshAccessToken]);

  const value = useMemo(
    () => ({
      isAuthenticated: Boolean(accessToken),
      accessToken,
      login,
      logout,
    }),
    [accessToken, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
