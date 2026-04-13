import type { UserInfo } from '../../services/user.service';

type ProfileHeaderProps = {
  user: UserInfo;
  joinedLabel: string;
  isEditing: boolean;
  onToggleEdit: () => void;
};

export const ProfileHeader = ({ user, joinedLabel, isEditing, onToggleEdit }: ProfileHeaderProps) => {
  return (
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
          <span className="profile-hero__meta-item">Profile ready</span>
        </div>
      </div>
      <div className="profile-hero__actions">
        <button type="button" className="btn btn-secondary" onClick={onToggleEdit}>
          {isEditing ? 'Close editing' : 'Edit profile'}
        </button>
      </div>
    </section>
  );
};
