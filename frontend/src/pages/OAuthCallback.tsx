import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export const OAuthCallback = () => {
  const [searchParams] = useSearchParams();
  const { login } = useAuth();
  const navigate = useNavigate();
  const [status, setStatus] = useState<'processing' | 'success' | 'error'>('processing');
  const [message, setMessage] = useState('Đang xử lý đăng nhập...');
  const hasHandledRef = useRef(false);

  useEffect(() => {
    if (hasHandledRef.current) {
      return;
    }
    hasHandledRef.current = true;

    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const token = hashParams.get('token') || searchParams.get('token');
    const refreshToken = hashParams.get('refresh_token') || searchParams.get('refresh_token');
    const error = hashParams.get('error') || searchParams.get('error');
    const provider = hashParams.get('provider') || searchParams.get('provider') || 'gitlab';

    if (error) {
      setStatus('error');
      setMessage(`Đăng nhập thất bại: ${error}`);
      setTimeout(() => {
        navigate('/login');
      }, 3000);
      return;
    }

    if (!token) {
      setStatus('error');
      setMessage('Token không hợp lệ');
      setTimeout(() => {
        navigate('/login');
      }, 3000);
      return;
    }

    try {
      if (window.location.hash) {
        window.history.replaceState({}, '', window.location.pathname + window.location.search);
      }
      // Persist tokens for OAuth logins
      login(token, refreshToken, true, provider);
      
      setStatus('success');
      setMessage('Đăng nhập thành công! Đang chuyển hướng...');
      
      // Redirect về home sau 1 giây
      setTimeout(() => {
        navigate('/home');
      }, 1000);
    } catch (err) {
      console.error('OAuth callback error:', err);
      setStatus('error');
      setMessage('Có lỗi xảy ra khi xử lý đăng nhập');
      setTimeout(() => {
        navigate('/login');
      }, 3000);
    }
  }, [searchParams, login, navigate]);

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '100vh',
      backgroundColor: '#f5f5f5'
    }}>
      <div style={{
        backgroundColor: 'white',
        padding: '40px',
        borderRadius: '8px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
        minWidth: '400px',
        textAlign: 'center'
      }}>
        {status === 'processing' && (
          <>
            <div style={{
              width: '40px',
              height: '40px',
              border: '4px solid #f3f3f3',
              borderTop: '4px solid #3498db',
              borderRadius: '50%',
              animation: 'spin 1s linear infinite',
              margin: '0 auto 20px'
            }} />
            <p style={{ color: '#666' }}>{message}</p>
          </>
        )}

        {status === 'success' && (
          <>
            <div style={{
              width: '60px',
              height: '60px',
              borderRadius: '50%',
              backgroundColor: '#4CAF50',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px'
            }}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </div>
            <p style={{ color: '#4CAF50', fontSize: '18px', fontWeight: '500' }}>{message}</p>
          </>
        )}

        {status === 'error' && (
          <>
            <div style={{
              width: '60px',
              height: '60px',
              borderRadius: '50%',
              backgroundColor: '#f44336',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 20px'
            }}>
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </div>
            <p style={{ color: '#f44336', fontSize: '16px' }}>{message}</p>
            <p style={{ color: '#999', fontSize: '14px', marginTop: '10px' }}>
              Đang chuyển về trang đăng nhập...
            </p>
          </>
        )}
      </div>

      <style>{`
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
};
