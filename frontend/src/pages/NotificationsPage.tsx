import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useAuth } from '../auth/AuthContext';
import { userService, type UserInfo } from '../services/user.service';
import { notificationService, type NotificationItem } from '../services/notification.service';
import { connectNotificationSocket, onNotificationNew } from '../services/notification-socket.service';

export const NotificationsPage = () => {
  const { accessToken } = useAuth();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [userReady, setUserReady] = useState(false);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [expandedNotificationId, setExpandedNotificationId] = useState<number | null>(null);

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

    return () => {
      offNew();
    };
  }, [user?.id, accessToken]);

  const unreadCount = useMemo(() => items.filter((item) => !item.is_read).length, [items]);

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
      <div className="notification-popover__list notifications-page-panel__list">
        {items.map((item) => (
          <article
            key={item.id}
            className={`notification-row${item.is_read ? '' : ' unread'}${expandedNotificationId === item.id ? ' active' : ''}`}
            role="button"
            tabIndex={0}
            aria-expanded={expandedNotificationId === item.id}
            onClick={() => void handleOpenDetail(item)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                void handleOpenDetail(item);
              }
            }}
          >
            <div className="notification-row__content">
              <strong>{item.title}</strong>
              <span>{new Date(item.created_at).toLocaleString()}</span>
            </div>
            {!item.is_read && <span className="notification-unread-dot" aria-hidden="true" />}
            {expandedNotificationId === item.id && (
              <div className="notification-detail">
                <p>{item.content}</p>
              </div>
            )}
          </article>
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
