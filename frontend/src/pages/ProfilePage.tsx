import { useEffect, useMemo, useState } from 'react';
import { ProfileHeader } from '../components/profile/ProfileHeader';
import { ProfileInfo } from '../components/profile/ProfileInfo';
import { ProfileEditForm } from '../components/profile/ProfileEditForm';
import { ActivityTable } from '../components/profile/ActivityTable';
import { userService, type UserInfo, type UserActivity } from '../services/user.service';

type ProfileCache = {
  user: UserInfo | null;
  activities: UserActivity[];
  savedAt: number;
};

let profileCache: ProfileCache | null = null;

export const ProfilePage = () => {
  const [user, setUser] = useState<UserInfo | null>(profileCache?.user ?? null);
  const [activities, setActivities] = useState<UserActivity[]>(profileCache?.activities ?? []);
  const [loading, setLoading] = useState(!profileCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadProfile(Boolean(profileCache));
  }, []);

  const loadProfile = async (background = false) => {
    try {
      if (background) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setError(null);

      const [currentUser, userActivities] = await Promise.all([
        userService.getCurrentUser(),
        userService.getUserActivities(50),
      ]);

      setUser(currentUser);
      setActivities(userActivities);

      profileCache = {
        user: currentUser,
        activities: userActivities,
        savedAt: Date.now(),
      };
    } catch (err) {
      console.error('Failed to load profile:', err);
      setError('Unable to load profile.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const gitlabProvider = useMemo(() => {
    return user?.providers?.find((provider) => provider.provider === 'gitlab') ?? null;
  }, [user]);

  if (error && !user) {
    return (
      <div className="page-shell">
        <p className="error-text">{error ?? 'User not found.'}</p>
        <button type="button" className="btn btn-secondary" onClick={() => loadProfile()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      {user ? (
        <ProfileHeader user={user} joinedLabel={new Date(user.created_at).toLocaleDateString()} />
      ) : (
        <section className="profile-hero">
          <div>
            <h1>Loading profile...</h1>
          </div>
        </section>
      )}

      {user ? <ProfileInfo user={user} gitlabUsername={gitlabProvider?.provider_email ?? gitlabProvider?.provider_id ?? null} /> : null}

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

      {user ? <ProfileEditForm initialName={user.full_name} onProfileUpdated={loadProfile} /> : null}

      {loading ? (
        <section className="dashboard-section">
          <div className="empty-card">
            <p>Loading recent activity...</p>
          </div>
        </section>
      ) : (
        <ActivityTable activities={activities} />
      )}

      {refreshing ? <div className="helper-text">Refreshing profile...</div> : null}
    </>
  );
};
