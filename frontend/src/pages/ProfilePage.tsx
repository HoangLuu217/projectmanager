import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ProfileHeader } from '../components/profile/ProfileHeader';
import { ProfileInfo } from '../components/profile/ProfileInfo';
import { ProfileEditForm } from '../components/profile/ProfileEditForm';
import { userService, type UserInfo, type UserActivity } from '../services/user.service';
import { projectService, type Project } from '../services/project.service';
import { authService } from '../auth/authService';
import { Modal } from '../components/ui/Modal';

type ProfileCache = {
  user: UserInfo | null;
  activities: UserActivity[];
  joinedProjects: Project[];
  gitlabRepositoryCount: number;
  savedAt: number;
};

let profileCache: ProfileCache | null = null;

export const ProfilePage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState<UserInfo | null>(profileCache?.user ?? null);
  const [, setActivities] = useState<UserActivity[]>(profileCache?.activities ?? []);
  const [joinedProjects, setJoinedProjects] = useState<Project[]>(profileCache?.joinedProjects ?? []);
  const [gitlabRepositoryCount, setGitlabRepositoryCount] = useState<number>(profileCache?.gitlabRepositoryCount ?? 0);
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(profileCache?.savedAt ?? null);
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

    const profileBase = location.pathname.startsWith('/admin') ? '/admin/profile' : '/profile';
    navigate(profileBase, { replace: true });
  }, [location.pathname, location.search, navigate]);

  const loadProfile = async (background = false) => {
    try {
      if (background) {
        setRefreshing(true);
      } else {
        // The global hero loading state is handled by `user === null` below.
      }
      setError(null);
      const [currentUser, userActivities, projects] = await Promise.all([
        userService.getCurrentUser(),
        userService.getUserActivities(50),
        projectService.getProjects(),
      ]);

      const uniqueGitlabRepositoryIds = new Set(
        projects
          .map((project) => project.gitlabProjectId)
          .filter((gitlabProjectId): gitlabProjectId is string => Boolean(gitlabProjectId))
      );

      setUser(currentUser);
      setActivities(userActivities);
      setJoinedProjects(projects);
      setGitlabRepositoryCount(uniqueGitlabRepositoryIds.size);
      setLastSyncedAt(Date.now());

      profileCache = {
        user: currentUser,
        activities: userActivities,
        joinedProjects: projects,
        gitlabRepositoryCount: uniqueGitlabRepositoryIds.size,
        savedAt: Date.now(),
      };
    } catch (err) {
      console.error('Failed to load profile:', err);
      setError('Unable to load profile.');
    } finally {
      setRefreshing(false);
    }
  };

  const gitlabProvider = useMemo(() => {
    return user?.providers?.find((provider) => provider.provider === 'gitlab') ?? null;
  }, [user]);

  const syncRepositoryCount = useMemo(() => {
    return gitlabProvider ? gitlabRepositoryCount : 0;
  }, [gitlabProvider, gitlabRepositoryCount]);

  const lastSyncLabel = useMemo(() => {
    if (!lastSyncedAt) {
      return 'Never';
    }

    const minutes = Math.floor((Date.now() - lastSyncedAt) / 60000);
    if (minutes <= 0) {
      return 'just now';
    }
    if (minutes === 1) {
      return '1 minute ago';
    }
    return `${minutes} minutes ago`;
  }, [lastSyncedAt, refreshing]);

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
      <div className="page-shell profile-page">
        <p className="error-text">{error ?? 'User not found.'}</p>
        <button type="button" className="btn btn-secondary" onClick={() => loadProfile()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="profile-page">
      {user ? (
        <>
          <ProfileHeader
            user={user}
            joinedLabel={new Date(user.created_at).toLocaleDateString()}
            isEditing={isEditingProfile}
            onToggleEdit={() => setIsEditingProfile((prev) => !prev)}
          />
          {isEditingProfile ? (
            <div className="profile-edit-inline">
              <ProfileEditForm
                initialName={user.full_name}
                onProfileUpdated={() => {
                  void loadProfile(true);
                }}
              />
            </div>
          ) : null}
        </>
      ) : (
        <section className="profile-hero">
          <div>
            <h1>Loading profile...</h1>
          </div>
        </section>
      )}

      {!isEditingProfile ? (
        <>
          {user ? <ProfileInfo user={user} gitlabUsername={gitlabProvider?.provider_email ?? gitlabProvider?.provider_id ?? null} /> : null}

          <section className="dashboard-section profile-section profile-section--gitlab">
            <div className="section-header gitlab-section-header">
              <div>
                <h2>GitLab Integration</h2>
                <p>Keep your project sync and account connection in one place.</p>
              </div>
              <div className="gitlab-summary-actions gitlab-summary-actions--header">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void loadProfile(true)}
                  disabled={refreshing || connectLoading}
                >
                  {refreshing ? 'Syncing...' : 'Sync Now'}
                </button>
                {gitlabProvider ? (
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => void handleDisconnectGitlab()}
                    disabled={connectLoading}
                  >
                    Disconnect
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void handleConnectGitlab()}
                    disabled={connectLoading}
                  >
                    Connect GitLab
                  </button>
                )}
              </div>
            </div>

            <div className="gitlab-card">
              <div className="gitlab-overview-tile">
                <p className="label">Connection overview</p>
                <p className="gitlab-meta-value">
                  {gitlabProvider ? 'Linked and ready' : 'Not connected'}
                </p>
                <p className="helper-text">
                  {gitlabProvider ? 'Your GitLab account is linked and ready to sync.' : 'Link your GitLab account to start syncing repositories.'}
                </p>
              </div>

              <div className="gitlab-meta-tile gitlab-meta-tile--status">
                <p className="label">Status</p>
                <p className="gitlab-meta-value">{gitlabProvider ? 'Connected' : 'Not connected'}</p>
              </div>

              <div className="gitlab-meta-tile gitlab-meta-tile--username">
                <p className="label">GitLab username</p>
                <p className="gitlab-meta-value">{gitlabProvider?.provider_email ?? 'No GitLab account linked.'}</p>
              </div>

              <div className="gitlab-meta-tile gitlab-meta-tile--sync">
                <p className="label">Sync summary</p>
                <p className="gitlab-meta-value">{syncRepositoryCount} repositories</p>
                <p className="helper-text">Last sync: {lastSyncLabel}</p>
              </div>

            </div>
          </section>

          <section className="dashboard-section profile-section profile-section--joined-projects">
            <div className="section-header">
              <div>
                <h2>Joined Projects</h2>
                <p>Projects you are currently participating in.</p>
              </div>
            </div>

            {joinedProjects.length === 0 ? (
              <div className="empty-card profile-joined-projects-empty">
                <p>You have not joined any project yet.</p>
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
        </>
      ) : null}

      {refreshing ? <div className="helper-text">Refreshing profile...</div> : null}

      {connectModal ? (
        <Modal
          title={connectModal.title}
          message={connectModal.message}
          onClose={() => setConnectModal(null)}
        />
      ) : null}
    </div>
  );
};
