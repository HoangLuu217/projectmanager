import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../auth/AuthContext';
import { userService, type UserInfo } from '../../services/user.service';
import { notificationService, type NotificationItem } from '../../services/notification.service';

type AdminHeaderProps = {
  sidebarExpanded: boolean;
  isMobile: boolean;
  onToggleSidebar: () => void;
};

export const AdminHeader = ({ sidebarExpanded, isMobile, onToggleSidebar }: AdminHeaderProps) => {
  const { logout } = useAuth();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isNotificationLoading, setIsNotificationLoading] = useState(false);
  const [liveAvatarUrl, setLiveAvatarUrl] = useState<string | null>(null);
  const actionWrapRef = useRef<HTMLDivElement>(null);

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.is_read).length,
    [notifications],
  );

  const loadNotifications = async (targetUserId: number) => {
    try {
      setIsNotificationLoading(true);
      const items = await notificationService.getByUser(targetUserId);
      setNotifications(items);
    } finally {
      setIsNotificationLoading(false);
    }
  };

  useEffect(() => {
    let isMounted = true;
    void userService
      .getCurrentUser()
      .then((current) => {
        if (isMounted) {
          setUser(current);
          void loadNotifications(current.id);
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
    if (!menuOpen && !isNotificationOpen) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (actionWrapRef.current && !actionWrapRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
        setIsNotificationOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setIsNotificationOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen, isNotificationOpen]);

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

  const handleToggleNotification = async () => {
    const next = !isNotificationOpen;
    setIsNotificationOpen(next);
    setMenuOpen(false);
    if (next && user?.id) {
      await loadNotifications(user.id);
    }
  };

  const handleActivateNotification = async (item: NotificationItem) => {
    if (item.is_read) {
      return;
    }

    setNotifications((prev) =>
      prev.map((current) => (current.id === item.id ? { ...current, is_read: true } : current))
    );

    try {
      await notificationService.markAsRead(item.id, true);
    } catch {
      if (user?.id) {
        await loadNotifications(user.id);
      }
    }
  };

  const handleMarkAllAsRead = async () => {
    if (!user?.id || notifications.length === 0) {
      return;
    }

    const prev = notifications;
    setNotifications((current) => current.map((item) => ({ ...item, is_read: true })));
    try {
      await notificationService.markAllAsRead(user.id);
    } catch {
      setNotifications(prev);
    }
  };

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

      <div className="admin-shell__topbar-actions" ref={actionWrapRef}>
        <div className="admin-shell__notify-wrap">
          <button
            type="button"
            className={`admin-shell__notify-btn${isNotificationOpen ? ' is-open' : ''}${unreadCount > 0 ? ' has-unread' : ''}`}
            aria-expanded={isNotificationOpen}
            aria-haspopup="dialog"
            aria-label="Open notifications"
            onClick={() => void handleToggleNotification()}
          >
            <i className="bi bi-bell-fill" aria-hidden="true" />
            {unreadCount > 0 ? <span className="admin-shell__notify-badge">{unreadCount}</span> : null}
          </button>

          {isNotificationOpen ? (
            <div className="admin-shell__notify-popover" role="dialog" aria-label="Notifications">
              <div className="admin-shell__notify-head">
                <strong>Notifications</strong>
                <button
                  type="button"
                  className="admin-shell__notify-read-all"
                  onClick={() => void handleMarkAllAsRead()}
                  disabled={unreadCount === 0}
                >
                  Read all
                </button>
              </div>

              {isNotificationLoading ? (
                <p className="admin-shell__notify-empty">Loading...</p>
              ) : notifications.length === 0 ? (
                <p className="admin-shell__notify-empty">No notifications yet.</p>
              ) : (
                <div className="admin-shell__notify-list">
                  {notifications.slice(0, 8).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`admin-shell__notify-item${item.is_read ? '' : ' unread'}`}
                      onClick={() => void handleActivateNotification(item)}
                    >
                      <span className="admin-shell__notify-item-title">{item.title}</span>
                      <span className="admin-shell__notify-item-time">
                        {new Date(item.created_at).toLocaleString()}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>

        <div className="admin-shell__user-menu-wrap">
        <button
          type="button"
          className="admin-shell__avatar-btn"
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          aria-label="Open account menu"
          onClick={() => {
            setMenuOpen((open) => !open);
            setIsNotificationOpen(false);
          }}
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
      </div>
    </header>
  );
};
