import type { UserActivity } from '../../services/user.service';

type ActivityTableProps = {
  activities: UserActivity[];
};

export const ActivityTable = ({ activities }: ActivityTableProps) => {
  return (
    <section className="dashboard-section">
      <div className="section-header">
        <h2>Recent Activity</h2>
      </div>
      {activities.length === 0 ? (
        <div className="empty-card">
          <p>No recent activity.</p>
        </div>
      ) : (
        <div className="table-shell">
          <div className="table-header">
            <span>Action</span>
            <span>Description</span>
            <span>Entity</span>
            <span>Time</span>
          </div>
          {activities.map((activity) => (
            <div key={activity.id} className="table-row">
              <span className="role-pill">{activity.type}</span>
              <span>{activity.description}</span>
              <span>{activity.entity_name || activity.project_name || activity.entity_id}</span>
              <span>{new Date(activity.timestamp).toLocaleString()}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
