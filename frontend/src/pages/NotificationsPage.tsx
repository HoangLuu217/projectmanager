import { useEffect, useState } from 'react';
import { userService } from '../services/user.service';
import { notificationService, type NotificationItem } from '../services/notification.service';

export const NotificationsPage = () => {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadNotifications();
  }, []);

  const loadNotifications = async () => {
    try {
      setLoading(true);
      setError(null);

      const currentUser = await userService.getCurrentUser();

      const userNotifications = await notificationService.getByUser(currentUser.id);
      setNotifications(userNotifications);
    } catch (err) {
      console.error('Failed to load notifications:', err);
      setError('Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading notifications...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-shell">
        <p className="error-text">{error}</p>
        <button type="button" className="btn btn-secondary" onClick={loadNotifications}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Notifications</h2>
            <p>All updates from your projects and membership requests.</p>
          </div>
        </div>

        {notifications.length === 0 ? (
          <div className="empty-card">
            <p>No notifications yet.</p>
          </div>
        ) : (
          <div className="notification-list">
            {notifications.map((notification) => (
              <article key={notification.id} className="notification-card">
                <div>
                  <h4>{notification.title}</h4>
                  <p>{notification.content}</p>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span>{new Date(notification.created_at).toLocaleString()}</span>
                  {!notification.is_read && (
                    <span className="badge-unread">
                      Unread
                    </span>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
};

