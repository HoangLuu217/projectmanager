import { useEffect, useMemo, useState } from 'react';
import { userService, type UserInfo } from '../services/user.service';
import { projectService, type Project } from '../services/project.service';
import { notificationService, type NotificationItem } from '../services/notification.service';
import { useAuth } from '../auth/AuthContext';
import { connectNotificationSocket, onNotificationNew } from '../services/notification-socket.service';

type HomeCache = {
  user: UserInfo | null;
  projects: Project[];
  notifications: NotificationItem[];
  savedAt: number;
};

let homeCache: HomeCache | null = null;

export const HomePage = () => {
  const { accessToken } = useAuth();
  const [user, setUser] = useState<UserInfo | null>(homeCache?.user ?? null);
  const [projects, setProjects] = useState<Project[]>(homeCache?.projects ?? []);
  const [notifications, setNotifications] = useState<NotificationItem[]>(homeCache?.notifications ?? []);
  const [loading, setLoading] = useState(!homeCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadDashboard(Boolean(homeCache));
  }, []);

  useEffect(() => {
    if (!user?.id || !accessToken) return;

    connectNotificationSocket(accessToken);
    const offNew = onNotificationNew((notification) => {
      if (notification.user_id !== user.id) return;
      setNotifications((prev) => {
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

  const loadDashboard = async (background = false) => {
    try {
      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const currentUser = await userService.getCurrentUser();
      setUser(currentUser);

      const [projectList, userNotifications] = await Promise.all([
        projectService.getProjects(),
        notificationService.getByUser(currentUser.id),
      ]);

      setProjects(projectList);
      setNotifications(userNotifications);

      homeCache = {
        user: currentUser,
        projects: projectList,
        notifications: userNotifications,
        savedAt: Date.now(),
      };
    } catch (err) {
      console.error('Failed to load dashboard:', err);
      setError('Unable to load dashboard data.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const myProjects = useMemo(() => {
    return projects;
  }, [projects]);

  const unreadNotificationCount = useMemo(() => {
    return notifications.filter((n) => !n.is_read).length;
  }, [notifications]);


  if (error) {
    return (
      <div className="page-shell">
        <p className="error-text">{error}</p>
        <button type="button" className="btn btn-secondary" onClick={() => void loadDashboard(false)}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      <section className="hero-card">
        <div>
          <p className="eyebrow">Welcome back</p>
          <h1>Ready to build with your team, {user?.full_name?.split(' ')[0] ?? 'there'}?</h1>
          <p className="muted">
            Track active workspaces and keep tabs on the latest updates from your team.
          </p>
        </div>
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Joined projects</span>
            <strong>{myProjects.length}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Unread notifications</span>
            <strong>{unreadNotificationCount}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Notifications</span>
            <strong>{notifications.length}</strong>
          </div>
        </div>
      </section>

      {refreshing ? (
        <div className="helper-text" style={{ marginTop: '8px' }}>
          Refreshing dashboard...
        </div>
      ) : null}

      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Notifications</h2>
            <p>Latest updates from your projects.</p>
          </div>
        </div>

        {loading ? (
          <div className="empty-card">
            <p>Loading dashboard data...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="empty-card">
            <p>No notifications yet.</p>
          </div>
        ) : (
          <div className="notification-list">
            {notifications.slice(0, 6).map((notification) => (
              <article key={notification.id} className="notification-card">
                <div>
                  <h4>{notification.title}</h4>
                  <p>{notification.content}</p>
                </div>
                <div>
                  <span>{new Date(notification.created_at).toLocaleDateString()}</span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
};