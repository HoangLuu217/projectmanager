import type { UserInfo } from '../../services/user.service';

type ProfileInfoProps = {
  user: UserInfo;
  gitlabUsername?: string | null;
};

export const ProfileInfo = ({ user, gitlabUsername }: ProfileInfoProps) => {
  return (
    <section className="dashboard-section">
      <div className="section-header">
        <h2>Profile Information</h2>
      </div>
      <div className="info-grid">
        <div>
          <p className="label">Display name</p>
          <p>{user.full_name}</p>
        </div>
        <div>
          <p className="label">Email</p>
          <p>{user.email}</p>
        </div>
        <div>
          <p className="label">GitLab username</p>
          <p>{gitlabUsername || 'Not connected'}</p>
        </div>
        <div>
          <p className="label">Account status</p>
          <p>{user.is_active ? 'Active' : 'Inactive'}</p>
        </div>
      </div>
    </section>
  );
};
