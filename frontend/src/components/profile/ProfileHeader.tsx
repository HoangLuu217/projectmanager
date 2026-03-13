import type { UserInfo } from '../../services/user.service';

type ProfileHeaderProps = {
  user: UserInfo;
  joinedLabel: string;
};

export const ProfileHeader = ({ user, joinedLabel }: ProfileHeaderProps) => {
  return (
    <section className="profile-hero">
      <div className="profile-hero__avatar">
        {user.avatar_url ? (
          <img src={user.avatar_url} alt={user.full_name} />
        ) : (
          <span>{user.full_name.slice(0, 2).toUpperCase()}</span>
        )}
      </div>
      <div>
        <h1>{user.full_name}</h1>
        <p>{user.email}</p>
        <span className="status-chip">Joined {joinedLabel}</span>
      </div>
    </section>
  );
};
