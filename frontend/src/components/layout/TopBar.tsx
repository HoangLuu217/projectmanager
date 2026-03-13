import { useMemo, useState } from 'react';
import type { UserInfo } from '../../services/user.service';
import { useAuth } from '../../auth/AuthContext';

type TopBarProps = {
  user?: UserInfo | null;
  notifications?: number;
};

export const TopBar = ({ user, notifications = 0 }: TopBarProps) => {
  const { logout } = useAuth();
  const [open, setOpen] = useState(false);

  const initials = useMemo(() => {
    const name = user?.full_name?.trim();
    if (!name) return 'U';
    return name
      .split(' ')
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }, [user?.full_name]);

  return (
    <header className="topbar">
      <div className="topbar-left">
        <input className="search-input" placeholder="Search projects, people, or tickets" />
      </div>
      <div className="topbar-actions">
        <button type="button" className="btn btn-primary">Create</button>
        <button type="button" className="avatar-button" onClick={() => setOpen((prev) => !prev)}>
          {user?.avatar_url ? <img src={user.avatar_url} alt={user?.full_name} /> : <span>{initials}</span>}
        </button>
        {open && (
          <div className="dropdown-menu">
            <button type="button">Profile</button>
            <button type="button" onClick={() => void logout()}>
              Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
};
