import { useEffect, useMemo, useState } from 'react';
import { AppLayout } from '../components/layout/AppLayout';
import { ProfileHeader } from '../components/profile/ProfileHeader';
import { ProfileInfo } from '../components/profile/ProfileInfo';
import { ProfileEditForm } from '../components/profile/ProfileEditForm';
import { ActivityTable } from '../components/profile/ActivityTable';
import { userService, type UserInfo, type UserActivity } from '../services/user.service';

export const ProfilePage = () => {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [activities, setActivities] = useState<UserActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadProfile();
  }, []);

  const loadProfile = async () => {
    try {
      setLoading(true);
      setError(null);

      const currentUser = await userService.getCurrentUser();
      setUser(currentUser);

      const userActivities = await userService.getUserActivities(50);
      setActivities(userActivities);
    } catch (err) {
      console.error('Failed to load profile:', err);
      setError('Unable to load profile.');
    } finally {
      setLoading(false);
    }
  };

  const gitlabProvider = useMemo(() => {
    return user?.providers?.find((provider) => provider.provider === 'gitlab') ?? null;
  }, [user]);

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading profile...</p>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="page-shell">
        <p className="error-text">{error ?? 'User not found.'}</p>
        <button type="button" className="btn btn-secondary" onClick={loadProfile}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <AppLayout user={user} notifications={0}>
      <ProfileHeader user={user} joinedLabel={new Date(user.created_at).toLocaleDateString()} />

      <ProfileInfo user={user} gitlabUsername={gitlabProvider?.provider_email ?? gitlabProvider?.provider_id ?? null} />

      <section className="dashboard-section">
        <div className="section-header">
          <h2>GitLab Integration</h2>
        </div>
        <div className="gitlab-card">
          <div>
            <p className="label">Status</p>
            <p>{gitlabProvider ? 'Connected' : 'Not connected'}</p>
          </div>
          <div>
            <p className="label">GitLab username</p>
            <p>{gitlabProvider?.provider_email ?? 'No GitLab account linked.'}</p>
          </div>
          <div>
            <a className="btn btn-primary" href={`${import.meta.env.VITE_API_URL || 'http://localhost:3000/api'}/auth/gitlab/login`}>
              {gitlabProvider ? 'Reconnect GitLab' : 'Connect GitLab'}
            </a>
          </div>
        </div>
      </section>

      <ProfileEditForm initialName={user.full_name} onProfileUpdated={loadProfile} />

      <ActivityTable activities={activities} />
    </AppLayout>
  );
};
