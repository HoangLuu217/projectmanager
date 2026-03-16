import { useAuth } from '../auth/AuthContext';

export const Dashboard = () => {
  const { logout } = useAuth();

  return (
    <div style={{ padding: 24 }}>
      <h2>Login success</h2>
      <button type="button" onClick={() => void logout()}>
        Logout
      </button>
    </div>
  );
};
