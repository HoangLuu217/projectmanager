import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ActivityTable } from '../components/profile/ActivityTable';
import { userService, type UserActivity, type UserPublicProfile } from '../services/user.service';

export const UserProfileViewPage = () => {
  const { userId } = useParams();
  const location = useLocation();
  const parsedUserId = Number(userId);

  const [profile, setProfile] = useState<UserPublicProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const user = profile?.user ?? null;
  const joinedProjects = profile?.joined_projects ?? [];
  const activities: UserActivity[] = profile?.activities ?? [];

  useEffect(() => {
    void loadProfile();
  }, [parsedUserId]);

  const loadProfile = async () => {
    if (!Number.isFinite(parsedUserId) || parsedUserId <= 0) {
      setError('Invalid user id.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const response = await userService.getUserProfileById(parsedUserId, 20);
      setProfile(response);
    } catch (err: any) {
      const message = err?.response?.data?.message || 'Unable to load user profile.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const joinedLabel = useMemo(() => {
    if (!user?.created_at) {
      return '-';
    }
    return new Date(user.created_at).toLocaleDateString();
  }, [user?.created_at]);

  const isAdminView = location.pathname.startsWith('/admin/');

  if (loading) {
    return (
      <div className="profile-page">
        <section className="profile-hero">
          <div>
            <h1>Loading profile...</h1>
          </div>
        </section>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="page-shell profile-page">
        <p className="error-text">{error ?? 'User not found.'}</p>
        <button type="button" className="btn btn-secondary" onClick={() => void loadProfile()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="profile-page">
      {isAdminView ? (
        <div>
          <Link to="/admin/users" className="btn btn-secondary profile-back-button">
            Back to users list
          </Link>
        </div>
      ) : null}

      <section className="profile-hero">
        <div className="profile-hero__avatar">
          {user.avatar_url ? (
            <img src={user.avatar_url} alt={user.full_name} />
          ) : (
            <span>{user.full_name.slice(0, 2).toUpperCase()}</span>
          )}
        </div>
        <div className="profile-hero__identity">
          <div className="profile-hero__name-row">
            <h1>{user.full_name}</h1>
            <p className="profile-hero__email">{user.email}</p>
          </div>
          <div className="profile-hero__meta">
            <span className="status-chip">Joined {joinedLabel}</span>
            <span className="profile-hero__meta-item">Public profile view</span>
          </div>
        </div>
      </section>

      <section className="dashboard-section profile-section">
        <div className="section-header">
          <h2>Profile Information</h2>
          <p>Quick account details and identity summary.</p>
        </div>
        <div className="info-grid info-grid--profile">
          <article className="info-tile">
            <p className="label">Display name</p>
            <p className="info-tile__value">{user.full_name}</p>
          </article>
          <article className="info-tile">
            <p className="label">Email</p>
            <p className="info-tile__value">{user.email}</p>
          </article>
          <article className="info-tile">
            <p className="label">GitLab username</p>
            <p className="info-tile__value">{user.gitlab_username || 'Not connected'}</p>
          </article>
          <article className="info-tile">
            <p className="label">Account status</p>
            <p className="info-tile__value">{user.is_active ? 'Active' : 'Inactive'}</p>
          </article>
        </div>
      </section>

      <section className="dashboard-section profile-section profile-section--joined-projects">
        <div className="section-header">
          <div>
            <h2>Joined Projects</h2>
            <p>Projects this user is currently participating in.</p>
          </div>
        </div>

        {joinedProjects.length === 0 ? (
          <div className="empty-card profile-joined-projects-empty">
            <p>This user has not joined any project yet.</p>
          </div>
        ) : (
          <div className="profile-joined-projects-grid">
            {joinedProjects.map((project) => (
              <Link
                key={project.id}
                to={`/projects/${project.id}`}
                state={{ project }}
                className="profile-joined-project-card"
              >
                <p className="profile-joined-project-card__name">{project.name}</p>
                <p className="profile-joined-project-card__meta">Role: {project.memberRole ?? 'Member'}</p>
                <span
                  className={`profile-joined-project-card__gitlab-badge${project.gitlabProjectId || project.gitlabProjectUrl ? ' is-linked' : ' is-unlinked'}`}
                >
                  {project.gitlabProjectId || project.gitlabProjectUrl ? 'GitLab linked' : 'No GitLab'}
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="dashboard-section profile-section profile-section--activity">
        <div className="section-header">
          <div>
            <h2>Activity</h2>
            <p>Recent activity from this user.</p>
          </div>
        </div>

        <div className="profile-activity-table-shell">
        <ActivityTable
          activities={activities}
          loading={false}
          error={null}
          onRetry={() => void loadProfile()}
        />
        </div>
      </section>
    </div>
  );
};
