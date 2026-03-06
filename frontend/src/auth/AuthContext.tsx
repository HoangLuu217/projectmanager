import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { setAuthHandlers } from '../api/axiosInstance';
import { authService } from './authService';

declare global {
  interface Window {
    google?: {
      accounts: {
        id: {
          initialize: (config: any) => void;
          renderButton: (element: HTMLElement, config: any) => void;
          prompt: () => void;
          disableAutoSelect: () => void;
        };
      };
    };
  }
}

type AuthContextValue = {
  isAuthenticated: boolean;
  accessToken: string | null;
  login: (token: string, refreshToken?: string | null, shouldPersist?: boolean, provider?: string) => void;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const ACCESS_TOKEN_KEY = 'access_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const PROVIDER_KEY = 'auth_provider';

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [accessToken, setAccessToken] = useState<string | null>(() => {
    // Only restore from localStorage (GitLab sessions)
    return localStorage.getItem(ACCESS_TOKEN_KEY);
  });
  const [refreshToken, setRefreshToken] = useState<string | null>(() => {
    return localStorage.getItem(REFRESH_TOKEN_KEY);
  });
  const [authProvider, setAuthProvider] = useState<string | null>(() => {
    return localStorage.getItem(PROVIDER_KEY);
  });
  const [shouldPersist, setShouldPersist] = useState<boolean>(() => {
    // Check if we have persisted tokens (GitLab login)
    return !!localStorage.getItem(ACCESS_TOKEN_KEY);
  });
  const navigate = useNavigate();

  // Only persist to localStorage for GitLab login
  useEffect(() => {
    if (shouldPersist) {
      if (accessToken) {
        localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
      } else {
        localStorage.removeItem(ACCESS_TOKEN_KEY);
      }
    }
  }, [accessToken, shouldPersist]);

  useEffect(() => {
    if (shouldPersist) {
      if (refreshToken) {
        localStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
      } else {
        localStorage.removeItem(REFRESH_TOKEN_KEY);
      }
    }
  }, [refreshToken, shouldPersist]);

  useEffect(() => {
    if (authProvider) {
      localStorage.setItem(PROVIDER_KEY, authProvider);
    } else {
      localStorage.removeItem(PROVIDER_KEY);
    }
  }, [authProvider]);

  const login = useCallback((
    token: string,
    nextRefreshToken?: string | null,
    persist: boolean = false,
    provider?: string,
  ) => {
    setAccessToken(token);
    setShouldPersist(persist);
    if (provider) {
      setAuthProvider(provider);
    }
    if (typeof nextRefreshToken !== 'undefined') {
      setRefreshToken(nextRefreshToken ?? null);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await authService.logout(accessToken);
    } finally {
      const provider = authProvider ?? localStorage.getItem(PROVIDER_KEY);
      // Clear tokens from state
      setAccessToken(null);
      setRefreshToken(null);
      setAuthProvider(null);
      setShouldPersist(false);
      
      // Clear GitLab tokens from localStorage (if any)
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
      localStorage.removeItem(PROVIDER_KEY);
      
      // Google sessions are not persisted, just disable auto-select
      if (window.google?.accounts?.id) {
        window.google.accounts.id.disableAutoSelect();
      }

      navigate('/login');
    }
  }, [accessToken, authProvider, navigate]);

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
