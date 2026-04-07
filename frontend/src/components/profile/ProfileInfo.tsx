import type { UserInfo } from '../../services/user.service';

type ProfileInfoProps = {
  user: UserInfo;
  gitlabUsername?: string | null;
};

export const ProfileInfo = ({ user, gitlabUsername }: ProfileInfoProps) => {
  return (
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
          <p className="info-tile__value">{gitlabUsername || 'Not connected'}</p>
        </article>
        <article className="info-tile">
          <p className="label">Account status</p>
          <p className="info-tile__value">{user.is_active ? 'Active' : 'Inactive'}</p>
        </article>
      </div>
    </section>
  );
};
