import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { userService, type UserInfo } from '../services/user.service';
import { projectService, type Project, type ProjectMember } from '../services/project.service';
import { notificationService, type NotificationItem } from '../services/notification.service';
import { useAuth } from '../auth/AuthContext';
import { connectNotificationSocket, onNotificationNew } from '../services/notification-socket.service';
import { Modal } from '../components/ui/Modal';

export const HomePage = () => {
  const navigate = useNavigate();
  const { accessToken } = useAuth();
  const [user, setUser] = useState<UserInfo | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [membersByProject, setMembersByProject] = useState<Record<number, ProjectMember[]>>({});
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    void loadDashboard();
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

  const loadDashboard = async () => {
    try {
      setLoading(true);
      setError(null);

      const currentUser = await userService.getCurrentUser();
      setUser(currentUser);

      const projectList = await projectService.getProjects();
      setProjects(projectList);

      const membersEntries = await Promise.all(
        projectList.map(async (project) => {
          try {
            const members = await projectService.getProjectMembers(project.id);
            return [project.id, members] as const;
          } catch {
            return [project.id, []] as const;
          }
        }),
      );

      setMembersByProject(Object.fromEntries(membersEntries));

      const userNotifications = await notificationService.getByUser(currentUser.id);
      setNotifications(userNotifications);
    } catch (err) {
      console.error('Failed to load dashboard:', err);
      setError('Unable to load dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  const currentMemberByProject = useMemo(() => {
    if (!user) {
      return {} as Record<number, ProjectMember | null>;
    }

    const entries = Object.entries(membersByProject).map(([projectId, members]) => {
      const match = members.find((member) => member.userId === user.id) ?? null;
      return [Number(projectId), match] as const;
    });
    return Object.fromEntries(entries);
  }, [membersByProject, user]);

  const myProjects = useMemo(() => {
    return projects.filter((project) => currentMemberByProject[project.id]);
  }, [projects, currentMemberByProject]);

  const pendingRequestCount = useMemo(() => {
    return notifications.filter((n) => n.type === 'JOIN_REQUEST' && !n.is_read).length;
  }, [notifications]);

  const handleViewJoinRequest = (notification: NotificationItem) => {
    if (notification.type !== 'JOIN_REQUEST') {
      return;
    }

    // If no ref_id, show alert
    if (!notification.ref_id) {
      setModal({
        title: 'Missing data',
        message: 'This notification is missing reference data. Please ask the user to request again.',
      });
      return;
    }

    // Parse ref_id format: "projectId:token"
    const parts = notification.ref_id.split(':');
    if (parts.length !== 2) {
      console.error('Invalid ref_id format:', notification.ref_id);
      setModal({
        title: 'Invalid format',
        message: 'This notification format is outdated. Please ask the user to request again.',
      });
      return;
    }

    const [projectId, token] = parts;
    navigate(`/projects/${projectId}/join-requests?token=${token}`);
  };


  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading dashboard...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-shell">
        <p className="error-text">{error}</p>
        <button type="button" className="btn btn-secondary" onClick={loadDashboard}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      {modal && (
        <Modal
          title={modal.title}
          message={modal.message}
          onClose={() => setModal(null)}
        />
      )}
      <section className="hero-card">
        <div>
          <p className="eyebrow">Welcome back</p>
          <h1>Ready to build with your team, {user?.full_name?.split(' ')[0] ?? 'there'}?</h1>
          <p className="muted">
            Track active workspaces, review join requests, and keep tabs on the latest approvals.
          </p>
        </div>
        <div className="stats-grid">
          <div className="stat-card">
            <span className="stat-label">Joined projects</span>
            <strong>{myProjects.length}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Pending requests</span>
            <strong>{pendingRequestCount}</strong>
          </div>
          <div className="stat-card">
            <span className="stat-label">Notifications</span>
            <strong>{notifications.length}</strong>
          </div>
        </div>
      </section>

      <section className="dashboard-section">
        <div className="section-header">
          <div>
            <h2>Notifications</h2>
            <p>Latest updates from your projects and membership requests.</p>
          </div>
        </div>

        {notifications.length === 0 ? (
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
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <span>{new Date(notification.created_at).toLocaleDateString()}</span>
                  {notification.type === 'JOIN_REQUEST' && (
                    <button 
                      type="button" 
                      className="btn btn-primary"
                      style={{ fontSize: '13px', padding: '6px 12px' }}
                      onClick={() => handleViewJoinRequest(notification)}
                    >
                      View
                    </button>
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