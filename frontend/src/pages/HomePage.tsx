import { useEffect, useState } from 'react';
import { useAuth } from '../auth/AuthContext';
import { userService, type UserInfo, type UserProvider } from '../services/user.service';

export const HomePage = () => {
  const { logout } = useAuth();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadUserInfo();
  }, []);

  const loadUserInfo = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await userService.getCurrentUser();
      setUser(data);
    } catch (err) {
      console.error('Failed to load user info:', err);
      setError('Không thể tải thông tin người dùng');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: 24 }}>
        <p>Đang tải...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div style={{ padding: 24 }}>
        <p style={{ color: 'red' }}>{error}</p>
        <button type="button" onClick={loadUserInfo}>Thử lại</button>
      </div>
    );
  }

  return (
    <div style={{ padding: 24, maxWidth: 800, margin: '0 auto' }}>
      <h1>Trang chủ</h1>
      
      <div style={{ 
        border: '1px solid #ddd', 
        borderRadius: 8, 
        padding: 20, 
        marginTop: 20,
        backgroundColor: '#f9f9f9'
      }}>
        <h2>Thông tin người dùng</h2>
        
        {user?.avatar_url && (
          <img 
            src={user.avatar_url} 
            alt="Avatar" 
            style={{ width: 80, height: 80, borderRadius: '50%', marginBottom: 16 }}
          />
        )}
        
        <div style={{ marginTop: 16 }}>
          <p><strong>Họ và tên:</strong> {user?.full_name}</p>
          <p><strong>Email:</strong> {user?.email}</p>
          <p><strong>Vai trò:</strong> {user?.role}</p>
          <p><strong>Trạng thái:</strong> {user?.is_active ? 'Hoạt động' : 'Không hoạt động'}</p>
          <p><strong>Ngày tạo:</strong> {user?.created_at ? new Date(user.created_at).toLocaleString('vi-VN') : 'N/A'}</p>
          
          {user?.providers && user.providers.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <p><strong>Phương thức đăng nhập:</strong></p>
              <ul style={{ marginLeft: 20 }}>
                {user.providers.map((p: UserProvider, idx: number) => (
                  <li key={idx}>
                    {p.provider.toUpperCase()} 
                    {p.provider_email && ` (${p.provider_email})`}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      <div style={{ marginTop: 24 }}>
        <button 
          type="button" 
          onClick={() => void logout()}
          style={{
            padding: '10px 20px',
            backgroundColor: '#dc3545',
            color: 'white',
            border: 'none',
            borderRadius: 4,
            cursor: 'pointer'
          }}
        >
          Đăng xuất
        </button>
      </div>
    </div>
  );
};