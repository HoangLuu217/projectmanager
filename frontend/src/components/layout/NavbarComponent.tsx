import { useMemo, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import type { UserInfo } from '../../services/user.service';

type NavbarProps = {
  user?: UserInfo | null;
  notifications?: number;
};

export const NavbarComponent = ({ user, notifications = 0 }: NavbarProps) => {
  const { logout } = useAuth();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const avatarInitials = useMemo(() => {
    const name = user?.full_name?.trim();
    if (!name) return 'U';
    return name
      .split(' ')
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }, [user?.full_name]);

  return (
    <header className="app-header">
      <div className="header-inner">
        <Link to="/home" className="logo">
          <span className="logo-mark">PM</span>
          <span className="logo-text">Project Hub</span>
        </Link>

        <nav className="nav-links">
          <NavLink to="/home" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Home
          </NavLink>
          <NavLink to="/projects" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Projects
          </NavLink>
          <NavLink to="/my-projects" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            My Projects
          </NavLink>
          <NavLink to="/profile" className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
            Profile
          </NavLink>
        </nav>

        <div className="header-actions">

          <button
            type="button"
            className="avatar-button"
            onClick={() => setIsMenuOpen((prev) => !prev)}
          >
            {user?.avatar_url ? (
              <img src={user.avatar_url} alt={user.full_name} />
            ) : (
              <span>{avatarInitials}</span>
            )}
          </button>

          {isMenuOpen && (
            <div className="dropdown-menu">
              <Link to="/profile">Profile</Link>
              <button type="button" onClick={() => void logout()}>
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
