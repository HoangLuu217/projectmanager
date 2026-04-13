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

const readStoredValue = (key: string): string | null => {
  const localValue = localStorage.getItem(key);
  if (localValue) {
    return localValue;
  }
  return sessionStorage.getItem(key);
};

const writeStoredValue = (key: string, value: string | null, persist: boolean): void => {
  if (persist) {
    if (value) {
      localStorage.setItem(key, value);
    } else {
      localStorage.removeItem(key);
    }
    sessionStorage.removeItem(key);
    return;
  }

  if (value) {
    sessionStorage.setItem(key, value);
  } else {
    sessionStorage.removeItem(key);
  }
  localStorage.removeItem(key);
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [accessToken, setAccessToken] = useState<string | null>(() => {
    return readStoredValue(ACCESS_TOKEN_KEY);
  });
  const [refreshToken, setRefreshToken] = useState<string | null>(() => {
    return readStoredValue(REFRESH_TOKEN_KEY);
  });
  const [authProvider, setAuthProvider] = useState<string | null>(() => {
    return readStoredValue(PROVIDER_KEY);
  });
  const [shouldPersist, setShouldPersist] = useState<boolean>(() => {
    // Persist only when token came from localStorage (OAuth/GitLab remember-me style).
    return !!localStorage.getItem(ACCESS_TOKEN_KEY);
  });
  const navigate = useNavigate();

  useEffect(() => {
    writeStoredValue(ACCESS_TOKEN_KEY, accessToken, shouldPersist);
  }, [accessToken, shouldPersist]);

  useEffect(() => {
    writeStoredValue(REFRESH_TOKEN_KEY, refreshToken, shouldPersist);
  }, [refreshToken, shouldPersist]);

  useEffect(() => {
    writeStoredValue(PROVIDER_KEY, authProvider, shouldPersist);
  }, [authProvider, shouldPersist]);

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
      // Clear tokens from state
      setAccessToken(null);
      setRefreshToken(null);
      setAuthProvider(null);
      setShouldPersist(false);
      
      // Clear GitLab tokens from localStorage (if any)
      localStorage.removeItem(ACCESS_TOKEN_KEY);
      localStorage.removeItem(REFRESH_TOKEN_KEY);
      localStorage.removeItem(PROVIDER_KEY);
      sessionStorage.removeItem(ACCESS_TOKEN_KEY);
      sessionStorage.removeItem(REFRESH_TOKEN_KEY);
      sessionStorage.removeItem(PROVIDER_KEY);
      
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

  useEffect(() => {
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
