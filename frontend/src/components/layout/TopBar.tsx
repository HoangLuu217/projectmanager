import { useEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { UserInfo } from '../../services/user.service';
import { userService } from '../../services/user.service';
import { useAuth } from '../../auth/AuthContext';
import { notificationService, type NotificationItem } from '../../services/notification.service';
import { invitationService } from '../../services/invitation.service';
import { NotificationItemRow } from '../notifications/NotificationItemRow';
import type { Project } from '../../services/project.service';
import { CreateProjectModal } from '../project/CreateProjectModal';
import { emitProjectsRefresh } from '../../utils/project-events';
import {
  connectNotificationSocket,
  disconnectNotificationSocket,
  onNotificationDeleted,
  onNotificationNew,
} from '../../services/notification-socket.service';
import { SearchBox } from './SearchBox';
import type { SearchResult } from '../../services/search.service';

type TopBarProps = {
  user?: UserInfo | null;
  notificationsCount?: number;
  onToggleSidebar?: () => void;
};

export const TopBar = ({ user, notificationsCount, onToggleSidebar }: TopBarProps) => {
  const navigate = useNavigate();
  const { logout, accessToken } = useAuth();
  const [isAvatarMenuOpen, setIsAvatarMenuOpen] = useState(false);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [hasLoadedNotifications, setHasLoadedNotifications] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [expandedNotificationId, setExpandedNotificationId] = useState<number | null>(null);
  const [detailModalItem, setDetailModalItem] = useState<NotificationItem | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [liveAvatarUrl, setLiveAvatarUrl] = useState<string | null>(null);
  const [notificationPopoverStyle, setNotificationPopoverStyle] = useState<CSSProperties | undefined>(undefined);
  const notificationButtonRef = useRef<HTMLButtonElement | null>(null);
  const [joinBusy, setJoinBusy] = useState<{ invitationId: number; action: 'approve' | 'reject' } | null>(
    null
  );
  const [acceptInviteBusyToken, setAcceptInviteBusyToken] = useState<string | null>(null);

  const withCacheBuster = (url: string): string => {
    const separator = url.includes('?') ? '&' : '?';
    return `${url}${separator}v=${Date.now()}`;
  };

  const initials = useMemo(() => {
    const name = user?.full_name?.trim();
    if (!name) return 'U';
    return name
      .split(' ')
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('');
  }, [user?.full_name]);

  const displayName = useMemo(() => {
    const name = user?.full_name?.trim();
    return name || 'User';
  }, [user?.full_name]);

  const isGitlabConnected = useMemo(() => {
    return Boolean(user?.providers?.some((provider) => provider.provider === 'gitlab'));
  }, [user?.providers]);

  const gitlabConnectionLabel = useMemo(() => {
    const gitlabProvider = user?.providers?.find((provider) => provider.provider === 'gitlab');
    if (!gitlabProvider) return null;

    return gitlabProvider.provider_email || gitlabProvider.provider_id || 'GitLab account';
  }, [user?.providers]);

  useEffect(() => {
    setLiveAvatarUrl(user?.avatar_url ?? null);
  }, [user?.avatar_url]);

  useEffect(() => {
    const handleProfileUpdated = (event: Event) => {
      const customEvent = event as CustomEvent<{ avatar_url?: string | null }>;
      const updatedAvatar = customEvent.detail?.avatar_url;

      if (updatedAvatar) {
        setLiveAvatarUrl(withCacheBuster(updatedAvatar));
        return;
      }

      void userService.getCurrentUser().then((currentUser) => {
        if (currentUser.avatar_url) {
          setLiveAvatarUrl(withCacheBuster(currentUser.avatar_url));
        }
      }).catch(() => {
        // no-op
      });
    };

    window.addEventListener('user:profile-updated', handleProfileUpdated);
    return () => {
      window.removeEventListener('user:profile-updated', handleProfileUpdated);
    };
  }, []);

  useEffect(() => {
    if (!user?.id) {
      setItems([]);
      setHasLoadedNotifications(false);
      setExpandedNotificationId(null);
      return;
    }
    void loadNotifications();
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id || !accessToken) {
      disconnectNotificationSocket();
      return;
    }

    connectNotificationSocket(accessToken);
    const offNew = onNotificationNew((notification) => {
      if (notification.user_id !== user.id) return;
      setItems((prev) => {
        const exists = prev.some((item) => item.id === notification.id);
        if (exists) {
          return prev.map((item) => (item.id === notification.id ? notification : item));
        }
        return [notification, ...prev];
      });
      setHasLoadedNotifications(true);
    });
    const offDeleted = onNotificationDeleted((ids) => {
      setItems((prev) => prev.filter((item) => !ids.includes(item.id)));
      setExpandedNotificationId((prev) => (prev != null && ids.includes(prev) ? null : prev));
    });

    return () => {
      offNew();
      offDeleted();
      disconnectNotificationSocket();
    };
  }, [user?.id, accessToken]);

  useEffect(() => {
    if (!toastMessage) {
      return;
    }

    const timer = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);

    return () => {
      window.clearTimeout(timer);
    };
  }, [toastMessage]);

  useEffect(() => {
    if (!isNotificationOpen) {
      setNotificationPopoverStyle(undefined);
      return;
    }

    const updateNotificationPopoverPosition = () => {
      const buttonRect = notificationButtonRef.current?.getBoundingClientRect();
      if (!buttonRect) return;

      const viewportPadding = window.innerWidth <= 560 ? 12 : 16;
      const preferredWidth = 420;
      const width = Math.min(preferredWidth, Math.max(260, window.innerWidth - viewportPadding * 2));
      const preferredLeft = buttonRect.right - width;
      const maxLeft = window.innerWidth - width - viewportPadding;
      const left = Math.max(viewportPadding, Math.min(preferredLeft, maxLeft));
      const top = buttonRect.bottom + 8;
      const maxHeight = Math.max(220, window.innerHeight - top - viewportPadding);

      setNotificationPopoverStyle({
        position: 'fixed',
        left: `${Math.round(left)}px`,
        top: `${Math.round(top)}px`,
        right: 'auto',
        width: `${Math.round(width)}px`,
        maxHeight: `${Math.round(maxHeight)}px`,
      });
    };

    const rafId = window.requestAnimationFrame(updateNotificationPopoverPosition);
    window.addEventListener('resize', updateNotificationPopoverPosition);
    window.addEventListener('scroll', updateNotificationPopoverPosition, true);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', updateNotificationPopoverPosition);
      window.removeEventListener('scroll', updateNotificationPopoverPosition, true);
    };
  }, [isNotificationOpen]);

  const loadNotifications = async () => {
    if (!user?.id) return;
    try {
      setLoading(true);
      const notifications = await notificationService.getByUser(user.id);
      setItems(notifications);
      setHasLoadedNotifications(true);
      if (expandedNotificationId) {
        const isStillExists = notifications.some((n) => n.id === expandedNotificationId);
        if (!isStillExists) {
          setExpandedNotificationId(null);
        }
      }
    } finally {
      setLoading(false);
    }
  };

  const unreadCount = useMemo(() => items.filter((item) => !item.is_read).length, [items]);
  const displayCount = hasLoadedNotifications ? unreadCount : (notificationsCount ?? 0);

  const handleOpenNotifications = async () => {
    const next = !isNotificationOpen;
    setIsNotificationOpen(next);
    if (next) {
      setIsAvatarMenuOpen(false);
      await loadNotifications();
    }
  };

  const handleOpenDetail = async (notification: NotificationItem) => {
    setExpandedNotificationId((prev) => (prev === notification.id ? null : notification.id));
    if (notification.is_read) return;

    // Optimistic UI: mark as read immediately when user clicks notification.
    setItems((prev) => prev.map((item) => (item.id === notification.id ? { ...item, is_read: true } : item)));

    try {
      await notificationService.markAsRead(notification.id, true);
    } catch (error) {
      console.error('Failed to mark notification as read:', error);
    }
  };

  const handleMarkAllAsRead = async () => {
    const currentUserId = user?.id ?? items[0]?.user_id;
    if (!currentUserId) return;

    // Optimistic update so UI changes immediately.
    const previousItems = items;
    setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));

    try {
      await notificationService.markAllAsRead(currentUserId);
      await loadNotifications();
    } catch (error) {
      setItems(previousItems);
      console.error('Failed to mark all notifications as read:', error);
    }
  };

  const handleDeleteAll = async () => {
    if (!user?.id || items.length === 0) return;
    try {
      const allIds = items.map((item) => item.id);
      await notificationService.deleteMany(allIds, user.id);
      setItems([]);
      setExpandedNotificationId(null);
    } catch (error) {
      console.error('Failed to delete all notifications:', error);
    }
  };

  const handleJoinApprove = async (notification: NotificationItem, invitationId: number) => {
    setJoinBusy({ invitationId, action: 'approve' });
    try {
      await invitationService.approveInvitation(invitationId);
      await notificationService.markAsRead(notification.id, true);
      await loadNotifications();
      setToastMessage('Join request approved.');
    } catch (error) {
      console.error('Failed to approve join request:', error);
    } finally {
      setJoinBusy(null);
    }
  };

  const handleJoinReject = async (notification: NotificationItem, invitationId: number) => {
    setJoinBusy({ invitationId, action: 'reject' });
    try {
      await invitationService.rejectInvitation(invitationId);
      await notificationService.markAsRead(notification.id, true);
      await loadNotifications();
      setToastMessage('Join request rejected.');
    } catch (error) {
      console.error('Failed to reject join request:', error);
    } finally {
      setJoinBusy(null);
    }
  };

  const handleAcceptInvite = async (notification: NotificationItem, token: string) => {
    setAcceptInviteBusyToken(token);
    try {
      const preview = await invitationService.getInvitationByToken(token);
      await invitationService.acceptInvitation(token);
      await notificationService.markAsRead(notification.id, true);
      await loadNotifications();
      setIsNotificationOpen(false);
      setToastMessage('You joined the project.');
      navigate(`/projects/${preview.project_id}/members`, { replace: true });
    } catch (error) {
      console.error('Failed to accept invitation:', error);
    } finally {
      setAcceptInviteBusyToken(null);
    }
  };

  const handleOpenCreate = () => {
    setIsCreateOpen(true);
    setIsAvatarMenuOpen(false);
    setIsNotificationOpen(false);
  };

  useEffect(() => {
    const openCreateFromAnywhere = () => {
      handleOpenCreate();
    };
    window.addEventListener('app:create-project-open', openCreateFromAnywhere);
    return () => {
      window.removeEventListener('app:create-project-open', openCreateFromAnywhere);
    };
  }, []);

  const handleRequestConnectGitlab = () => {
    setIsCreateOpen(false);
    navigate('/profile');
  };

  const handleSearchResultSelect = (result: SearchResult) => {
    if (result.type === 'project') {
      navigate(`/projects/${result.id}`);
    } else if (result.type === 'task') {
      navigate(`/projects/${result.project_id}`);
    } else if (result.type === 'team') {
      navigate(`/projects/${result.project_id}`);
    } else if (result.type === 'user') {
      navigate(`/profile`);
    }
  };

  const handleProjectCreated = (project: Project, mode: 'local' | 'gitlab') => {
    emitProjectsRefresh({ projectId: project.id, mode });
    setToastMessage(mode === 'gitlab' ? 'Project created from GitLab successfully.' : 'Project created successfully.');
    setIsCreateOpen(false);
    navigate(`/projects/${project.id}`, { state: { project } });
  };

  return (
    <header className="topbar">
      {onToggleSidebar ? (
        <button
          type="button"
          className="mobile-sidebar-toggle"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation menu"
        >
          <i className="bi bi-list" aria-hidden="true" />
        </button>
      ) : null}
      <div className="topbar-greeting">
        <span>Welcome back</span>
        <strong>{displayName}</strong>
      </div>
      <div className="topbar-center">
        <SearchBox onResultSelect={handleSearchResultSelect} />
        <button type="button" className="create-project-btn" onClick={handleOpenCreate}>
          <i className="bi bi-plus-lg" aria-hidden="true" />
          <span>Create</span>
        </button>
      </div>
      <div className="topbar-actions">
        <div className="notification-shell">
          <button
            type="button"
            className={`notification-button${isNotificationOpen ? ' active' : ''}${displayCount > 0 ? ' has-unread' : ' is-empty'}`}
            onClick={() => void handleOpenNotifications()}
            aria-label="Open notifications"
            ref={notificationButtonRef}
          >
            <i className="bi bi-bell-fill bell" aria-hidden="true" />
            {displayCount > 0 && <span className="badge">{displayCount}</span>}
          </button>
          {isNotificationOpen && (
            <div className="notification-popover" style={notificationPopoverStyle}>
              <div className="notification-popover__header">
                <p className="notification-title">Notifications</p>
                <div className="notification-popover__actions">
                  <button type="button" className="btn-link" onClick={() => void handleMarkAllAsRead()}>
                    Read all
                  </button>
                  <button type="button" className="btn-link danger" onClick={() => void handleDeleteAll()} disabled={items.length === 0}>
                    Delete all
                  </button>
                </div>
              </div>

              {loading ? (
                <p className="notification-empty">Loading...</p>
              ) : items.length === 0 ? (
                <p className="notification-empty">No notifications yet.</p>
              ) : (
                <div className="notification-popover__list">
                  {items.map((item) => (
                    <NotificationItemRow
                      key={item.id}
                      item={item}
                      expanded={expandedNotificationId === item.id}
                      onActivate={(n) => void handleOpenDetail(n)}
                      joinBusy={joinBusy}
                      onJoinApprove={(n, id) => void handleJoinApprove(n, id)}
                      onJoinReject={(n, id) => void handleJoinReject(n, id)}
                      acceptInviteBusyToken={acceptInviteBusyToken}
                      onAcceptInvite={(n, token) => void handleAcceptInvite(n, token)}
                    />
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
        <button
          type="button"
          className="avatar-button"
          onClick={() => {
            setIsAvatarMenuOpen((prev) => !prev);
            setIsNotificationOpen(false);
          }}
        >
          {liveAvatarUrl ? <img src={liveAvatarUrl} alt={user?.full_name ?? 'User avatar'} /> : <span>{initials}</span>}
        </button>
        {isAvatarMenuOpen && (
          <div className="dropdown-menu">
            <Link
              to="/profile"
              className="dropdown-menu__item"
              onClick={() => setIsAvatarMenuOpen(false)}
            >
              <i className="bi bi-person" aria-hidden="true" />
              <span>Profile</span>
            </Link>
            <button
              type="button"
              className="dropdown-menu__item"
              onClick={() => {
                setIsAvatarMenuOpen(false);
                void logout();
              }}
            >
              <i className="bi bi-box-arrow-right" aria-hidden="true" />
              <span>Log out</span>
            </button>
          </div>
        )}
      </div>
      {detailModalItem && (
        <div className="modal-overlay" onClick={() => setDetailModalItem(null)}>
          <div className="notification-modal" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>{detailModalItem?.title}</h3>
              <button type="button" className="icon-button" onClick={() => setDetailModalItem(null)} aria-label="Close modal">
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>
            <p className="notification-modal__meta">{new Date(detailModalItem?.created_at || Date.now()).toLocaleString('en-US')}</p>
            <p className="notification-modal__content">{detailModalItem?.content}</p>
          </div>
        </div>
      )}
      <CreateProjectModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreated={handleProjectCreated}
        isGitlabConnected={isGitlabConnected}
        gitlabConnectionLabel={gitlabConnectionLabel}
        onRequestConnectGitlab={handleRequestConnectGitlab}
      />
      {toastMessage && (
        <div className="app-toast app-toast--success" role="status" aria-live="polite">
          <i className="bi bi-check-circle-fill" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </header>
  );
};

