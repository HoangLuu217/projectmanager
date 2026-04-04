import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { NotificationItemRow } from '../components/notifications/NotificationItemRow';
import { userService, type UserInfo } from '../services/user.service';
import {
  notificationService,
  NOTIFICATION_SECTION_LABELS,
  NOTIFICATION_SECTION_ORDER,
  notificationSectionForType,
  type NotificationItem,
  type NotificationSectionKey,
} from '../services/notification.service';
import { invitationService } from '../services/invitation.service';
import {
  connectNotificationSocket,
  onNotificationDeleted,
  onNotificationNew,
} from '../services/notification-socket.service';

export const NotificationsPage = () => {
  const navigate = useNavigate();
  const { accessToken } = useAuth();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [userReady, setUserReady] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [expandedNotificationId, setExpandedNotificationId] = useState<number | null>(null);
  const [joinBusy, setJoinBusy] = useState<{ invitationId: number; action: 'approve' | 'reject' } | null>(
    null
  );
  const [acceptInviteBusyToken, setAcceptInviteBusyToken] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    void userService
      .getCurrentUser()
      .then((current) => {
        if (mounted) {
          setUser(current);
        }
      })
      .catch((error) => {
        console.error('Failed to load user:', error);
      })
      .finally(() => {
        if (mounted) {
          setUserReady(true);
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const loadNotifications = useCallback(async () => {
    if (!user?.id) return;
    try {
      setNotificationsLoading(true);
      const notifications = await notificationService.getByUser(user.id);
      setItems(notifications);
      setExpandedNotificationId((prev) => {
        if (prev === null) return null;
        return notifications.some((n) => n.id === prev) ? prev : null;
      });
    } finally {
      setNotificationsLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) {
      setItems([]);
      return;
    }
    void loadNotifications();
  }, [user?.id, loadNotifications]);

  useEffect(() => {
    if (!user?.id || !accessToken) {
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
    });
    const offDeleted = onNotificationDeleted((ids) => {
      setItems((prev) => prev.filter((item) => !ids.includes(item.id)));
      setExpandedNotificationId((prev) => (prev != null && ids.includes(prev) ? null : prev));
    });

    return () => {
      offNew();
      offDeleted();
    };
  }, [user?.id, accessToken]);

  const unreadCount = useMemo(() => items.filter((item) => !item.is_read).length, [items]);

  const groupedBySection = useMemo(() => {
    const buckets: Record<NotificationSectionKey, NotificationItem[]> = {
      join: [],
      task: [],
      review: [],
      security: [],
      sprint: [],
      build: [],
      account: [],
      other: [],
    };
    for (const item of items) {
      buckets[notificationSectionForType(item.type)].push(item);
    }
    return buckets;
  }, [items]);

  const sectionKeysToRender = useMemo(
    () => NOTIFICATION_SECTION_ORDER.filter((key) => groupedBySection[key].length > 0),
    [groupedBySection]
  );

  const actionsLocked = !userReady || !user?.id || notificationsLoading;

  const handleOpenDetail = async (notification: NotificationItem) => {
    setExpandedNotificationId((prev) => (prev === notification.id ? null : notification.id));
    if (notification.is_read) return;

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
      navigate(`/projects/${preview.project_id}/members`, { replace: true });
    } catch (error) {
      console.error('Failed to accept invitation:', error);
    } finally {
      setAcceptInviteBusyToken(null);
    }
  };

  let panelBody: ReactNode;
  if (!userReady) {
    panelBody = <p className="notification-empty">Loading account…</p>;
  } else if (!user?.id) {
    panelBody = <p className="notification-empty">Sign in to view notifications.</p>;
  } else if (notificationsLoading) {
    panelBody = <p className="notification-empty">Loading notifications…</p>;
  } else if (items.length === 0) {
    panelBody = <p className="notification-empty">No notifications yet.</p>;
  } else {
    panelBody = (
      <div className="notifications-page-grouped">
        {sectionKeysToRender.map((sectionKey) => (
          <div key={sectionKey} className="notification-section">
            <h3 className="notification-section__title">{NOTIFICATION_SECTION_LABELS[sectionKey]}</h3>
            <div className="notification-popover__list notifications-page-panel__list">
              {groupedBySection[sectionKey].map((item) => (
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
          </div>
        ))}
      </div>
    );
  }

  return (
    <section className="dashboard-section projects-hub">
      <div className="projects-list-header">
        <div>
          <p className="projects-list-header__crumb">
            Your work / <strong>Notifications</strong>
          </p>
          <h2>Notifications</h2>
        </div>
        <div className="projects-list-header__actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => void handleMarkAllAsRead()}
            disabled={actionsLocked || unreadCount === 0}
          >
            Mark all read
          </button>
          <button
            type="button"
            className="btn-link danger"
            onClick={() => void handleDeleteAll()}
            disabled={actionsLocked || items.length === 0}
          >
            Delete all
          </button>
        </div>
      </div>

      <div className="notifications-page-panel">{panelBody}</div>
    </section>
  );
};
