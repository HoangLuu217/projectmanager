import { useEffect } from 'react';

export const Login = () => {

  useEffect(() => {
    // Kiểm tra error từ OAuth callback
    const params = new URLSearchParams(window.location.search);
    const error = params.get('error');
    if (error) {
      alert(`Đăng nhập thất bại: ${error}`);
      // Clear error từ URL
      window.history.replaceState({}, '', '/login');
    }
  }, []);

  const handleGoogleLogin = () => {
    const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
    window.location.href = `${apiBaseUrl}/auth/google/login`;
  };

  const handleGitlabLogin = () => {
    const apiBaseUrl = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
    window.location.href = `${apiBaseUrl}/auth/gitlab/login`;
  };

  return (
    <div style={{ 
      display: 'flex', 
      flexDirection: 'column', 
      alignItems: 'center', 
      justifyContent: 'center',
      minHeight: '100vh',
      gap: '20px',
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
        <h1 style={{ marginBottom: '10px', color: '#333' }}>Project Management Platform</h1>
        <h2 style={{ marginBottom: '30px', color: '#666', fontWeight: 'normal' }}>Đăng nhập</h2>
        
        <button
          type="button"
          onClick={handleGoogleLogin}
          style={{
            width: '100%',
            padding: '12px 20px',
            backgroundColor: '#4285F4',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            fontSize: '16px',
            fontWeight: '500',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px'
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M21.35 11.1H12v2.9h5.31c-.23 1.38-1.6 4.05-5.31 4.05-3.2 0-5.81-2.64-5.81-5.9s2.61-5.9 5.81-5.9c1.82 0 3.04.78 3.74 1.45l2.55-2.47C16.94 3.54 14.78 2.5 12 2.5 6.98 2.5 2.9 6.63 2.9 11.65S6.98 20.8 12 20.8c6.9 0 8.58-4.88 8.58-7.41 0-.5-.05-.88-.12-1.29Z" />
          </svg>
          Đăng nhập với Google
        </button>
        
        <div style={{ margin: '20px 0', color: '#999' }}>hoặc</div>
        
        <button
          type="button"
          onClick={handleGitlabLogin}
          style={{
            width: '100%',
            padding: '12px 20px',
            backgroundColor: '#FC6D26',
            color: 'white',
            border: 'none',
            borderRadius: '4px',
            fontSize: '16px',
            fontWeight: '500',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px'
          }}
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
            <path d="M23.546 10.93L13.067.452c-.604-.603-1.582-.603-2.188 0L8.708 2.627l2.76 2.76c.645-.215 1.379-.07 1.889.441.516.515.658 1.258.428 1.9l2.658 2.66c.645-.23 1.387-.096 1.9.428.718.718.718 1.88 0 2.598-.719.718-1.881.718-2.6 0-.539-.541-.674-1.337-.404-1.996L12.86 8.955v6.525c.176.086.342.203.488.348.713.721.713 1.883 0 2.592-.719.719-1.881.719-2.6 0-.719-.719-.719-1.879 0-2.598.177-.177.384-.317.6-.406v-6.6c-.217-.09-.424-.23-.6-.407-.545-.545-.676-1.342-.396-2.009L7.636 3.7.45 10.88c-.6.605-.6 1.584 0 2.189l10.48 10.477c.604.604 1.582.604 2.186 0l10.43-10.43c.605-.603.605-1.582 0-2.187"/>
          </svg>
          Đăng nhập với GitLab
        </button>
      </div>
    </div>
  );
};
