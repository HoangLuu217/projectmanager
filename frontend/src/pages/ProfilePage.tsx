import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ProfileHeader } from '../components/profile/ProfileHeader';
import { ProfileInfo } from '../components/profile/ProfileInfo';
import { ProfileEditForm } from '../components/profile/ProfileEditForm';
import { ActivityTable } from '../components/profile/ActivityTable';
import { userService, type UserInfo, type UserActivity } from '../services/user.service';
import { authService } from '../auth/authService';
import { Modal } from '../components/ui/Modal';

type ProfileCache = {
  user: UserInfo | null;
  activities: UserActivity[];
  savedAt: number;
};

let profileCache: ProfileCache | null = null;

export const ProfilePage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState<UserInfo | null>(profileCache?.user ?? null);
  const [activities, setActivities] = useState<UserActivity[]>(profileCache?.activities ?? []);
  const [loading, setLoading] = useState(!profileCache);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectLoading, setConnectLoading] = useState(false);
  const [connectModal, setConnectModal] = useState<{ title: string; message: string } | null>(null);

  useEffect(() => {
    void loadProfile(Boolean(profileCache));
  }, []);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const status = params.get('gitlab');
    const gitlabUsername = params.get('gitlab_username');
    const rawError = params.get('gitlab_error');

    if (!status && !rawError) {
      return;
    }

    if (status === 'connected') {
      const suffix = gitlabUsername ? ` (${gitlabUsername})` : '';
      setConnectModal({
        title: 'GitLab Connected',
        message: `GitLab connected successfully${suffix}.`,
      });

      if (gitlabUsername) {
        setUser((prev) => {
          if (!prev) {
            return prev;
          }

          const hasGitlabProvider = prev.providers.some((provider) => provider.provider === 'gitlab');
          const nextProviders = hasGitlabProvider
            ? prev.providers.map((provider) =>
                provider.provider === 'gitlab'
                  ? { ...provider, provider_email: gitlabUsername }
                  : provider
              )
            : [
                ...prev.providers,
                {
                  provider: 'gitlab',
                  provider_id: null,
                  provider_email: gitlabUsername,
                },
              ];

          return {
            ...prev,
            providers: nextProviders,
          };
        });
      }

      void loadProfile(true);
    }

    if (rawError) {
      const errorMap: Record<string, string> = {
        GITLAB_ACCOUNT_ALREADY_LINKED: 'This GitLab account is already linked to another user.',
      };
      setConnectModal({
        title: 'GitLab Connection Failed',
        message: errorMap[rawError] ?? rawError,
      });
    }

    navigate('/profile', { replace: true });
  }, [location.search, navigate]);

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

  const handleConnectGitlab = async () => {
    try {
      setConnectLoading(true);
      const authorizationUrl = await authService.getGitlabConnectUrl();
      window.location.href = authorizationUrl;
    } catch (err) {
      console.error('Failed to start GitLab connect flow:', err);
      setConnectModal({
        title: 'GitLab Connection Failed',
        message: 'Unable to connect GitLab right now. Please try again.',
      });
      setConnectLoading(false);
    }
  };

  const handleDisconnectGitlab = async () => {
    try {
      setConnectLoading(true);
      await authService.disconnectGitlab();

      setUser((prev) => {
        if (!prev) {
          return prev;
        }

        return {
          ...prev,
          providers: prev.providers.filter((provider) => provider.provider !== 'gitlab'),
        };
      });

      setConnectModal({
        title: 'GitLab Disconnected',
        message: 'GitLab has been disconnected from your account.',
      });

      void loadProfile(true);
    } catch (err) {
      console.error('Failed to disconnect GitLab:', err);
      setConnectModal({
        title: 'GitLab Disconnect Failed',
        message: 'Unable to disconnect GitLab right now. Please try again.',
      });
    } finally {
      setConnectLoading(false);
    }
  };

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
            {gitlabProvider ? (
              <div style={{ display: 'flex', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void handleConnectGitlab()}
                  disabled={connectLoading}
                >
                  Reconnect GitLab
                </button>
                <button
                  type="button"
                  className="btn btn-danger"
                  onClick={() => void handleDisconnectGitlab()}
                  disabled={connectLoading}
                >
                  Disconnect GitLab
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleConnectGitlab()}
                disabled={connectLoading}
              >
                Connect GitLab
              </button>
            )}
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

      {connectModal ? (
        <Modal
          title={connectModal.title}
          message={connectModal.message}
          onClose={() => setConnectModal(null)}
        />
      ) : null}
    </>
  );
};
