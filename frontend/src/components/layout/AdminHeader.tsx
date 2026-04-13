import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { userService, type UserInfo } from '../../services/user.service';

type AdminHeaderProps = {
  sidebarExpanded: boolean;
  isMobile: boolean;
  onToggleSidebar: () => void;
};

export const AdminHeader = ({ sidebarExpanded, isMobile, onToggleSidebar }: AdminHeaderProps) => {
  const { logout } = useAuth();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [liveAvatarUrl, setLiveAvatarUrl] = useState<string | null>(null);
  const menuWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;
    void userService
      .getCurrentUser()
      .then((current) => {
        if (isMounted) {
          setUser(current);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  useEffect(() => {
    setLiveAvatarUrl(user?.avatar_url ?? null);
  }, [user?.avatar_url]);

  useEffect(() => {
    const handleProfileUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<{ full_name?: string; avatar_url?: string | null }>;
      const nextName = customEvent.detail?.full_name;
      const nextAvatarUrl = customEvent.detail?.avatar_url;

      setUser((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          full_name: nextName || prev.full_name,
          avatar_url: typeof nextAvatarUrl === 'string' ? nextAvatarUrl : prev.avatar_url,
        };
      });
      void userService
        .getCurrentUser()
        .then(setUser)
        .catch(() => {});
    };

    window.addEventListener('user:profile-updated', handleProfileUpdated);
    return () => window.removeEventListener('user:profile-updated', handleProfileUpdated);
  }, []);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (menuWrapRef.current && !menuWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

  const displayName = useMemo(() => user?.full_name?.trim() || 'User', [user?.full_name]);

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
    <header className="admin-shell__topbar">
      <div className="admin-shell__topbar-leading">
        {isMobile ? (
          <button
            type="button"
            className="admin-shell__mobile-menu-btn"
            onClick={onToggleSidebar}
            aria-label={sidebarExpanded ? 'Close admin menu' : 'Open admin menu'}
            aria-expanded={sidebarExpanded}
            aria-controls="admin-sidebar"
          >
            <i className={`bi ${sidebarExpanded ? 'bi-x-lg' : 'bi-list'}`} aria-hidden="true" />
          </button>
        ) : null}

        <div
          className={`admin-shell__welcome${sidebarExpanded ? '' : ' admin-shell__welcome--sidebar-collapsed'}`}
        >
          {sidebarExpanded ? (
            <span className="admin-shell__welcome-label">Welcome,</span>
          ) : (
            <span className="admin-shell__welcome-label admin-shell__welcome-label--with-tag">
              <span className="admin-shell__welcome-rail-tag">Admin</span>
              <span className="admin-shell__welcome-rail-sep" aria-hidden="true">
                ·
              </span>
              <span>Welcome,</span>
            </span>
          )}
          <strong className="admin-shell__welcome-name">{displayName}</strong>
        </div>
      </div>

      <div className="admin-shell__user-menu-wrap" ref={menuWrapRef}>
        <button
          type="button"
          className="admin-shell__avatar-btn"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label="Open account menu"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {liveAvatarUrl ? <img src={liveAvatarUrl} alt="" /> : <span>{initials}</span>}
        </button>
        {menuOpen ? (
          <div className="admin-shell__user-dropdown" role="menu">
            <Link
              className="admin-shell__user-dropdown-item"
              role="menuitem"
              to="/admin/profile"
              onClick={() => setMenuOpen(false)}
            >
              <i className="bi bi-person" aria-hidden="true" />
              Profile
            </Link>
            <button
              type="button"
              className="admin-shell__user-dropdown-item"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                void logout();
              }}
            >
              <i className="bi bi-box-arrow-right" aria-hidden="true" />
              Log out
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
};
