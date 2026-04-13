import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { getPostLoginPath } from '../auth/authUtils';

export const AuthCallback = () => {
  const navigate = useNavigate();
  const { login } = useAuth();

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');

    if (accessToken) {
      login(accessToken, refreshToken, true, 'oauth');
      navigate(getPostLoginPath(accessToken), { replace: true });
      return;
    }

    navigate('/login', { replace: true });
  }, [login, navigate]);

  return (
    <div style={{ padding: 24 }}>
      <p>Signing you in...</p>
    </div>
  );
};
