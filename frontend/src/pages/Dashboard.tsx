import { useAuth } from '../auth/AuthContext';

export const Dashboard = () => {
  const { logout } = useAuth();

  const summaryCards = [
    { label: 'Active projects', value: '12', trend: '+2 this week' },
    { label: 'Pending reviews', value: '5', trend: '2 overdue' },
    { label: 'Security alerts', value: '3', trend: '1 critical' },
  ];

  const quickActions = [
    { title: 'Create workspace', detail: 'Spin up a new project space' },
    { title: 'Invite mentors', detail: 'Send admin invites in bulk' },
    { title: 'Review access', detail: 'Audit role changes this week' },
    { title: 'Sync GitLab', detail: 'Refresh security insights' },
  ];

  const adminSignals = [
    { label: 'Queue health', value: 92 },
    { label: 'OTP success rate', value: 98 },
    { label: 'Webhook uptime', value: 96 },
  ];

  const recentActivity = [
    'Approved join request for project Atlas',
    'Updated role to mentor for tran.ngo@fpt.edu.vn',
    'Rotated GitLab token for project Polaris',
    'Resolved 2 security alerts in pipeline 04',
  ];

  return (
    <div className="admin-dashboard">
      <header className="admin-hero admin-fade-in">
        <div>
          <span className="admin-badge">Admin Command</span>
          <h1 className="admin-hero-title">Mission Control Dashboard</h1>
          <p className="admin-hero-subtitle">
            Theo doi tinh trang he thong, tai khoan, va cac quyet dinh quan tri trong mot tam nhin.
          </p>
        </div>
        <div className="admin-hero-actions">
          <button className="btn btn-secondary" type="button">Xem audit log</button>
          <button className="btn btn-primary" type="button" onClick={() => void logout()}>
            Dang xuat
          </button>
        </div>
      </header>

      <section className="admin-summary admin-fade-in">
        {summaryCards.map((card) => (
          <article key={card.label} className="admin-card">
            <p className="admin-card-label">{card.label}</p>
            <div className="admin-card-value">{card.value}</div>
            <p className="admin-card-trend">{card.trend}</p>
          </article>
        ))}
      </section>

      <section className="admin-grid admin-fade-in">
        <article className="admin-panel">
          <div className="admin-panel-header">
            <h2>Quick actions</h2>
            <span className="admin-panel-tag">Today</span>
          </div>
          <div className="admin-action-list">
            {quickActions.map((action) => (
              <div key={action.title} className="admin-action">
                <div>
                  <h3>{action.title}</h3>
                  <p>{action.detail}</p>
                </div>
                <button className="btn btn-secondary" type="button">Open</button>
              </div>
            ))}
          </div>
        </article>

        <article className="admin-panel">
          <div className="admin-panel-header">
            <h2>System health</h2>
            <span className="admin-panel-tag">Live</span>
          </div>
          <div className="admin-meters">
            {adminSignals.map((signal) => (
              <div key={signal.label} className="admin-meter">
                <div className="admin-meter-header">
                  <span>{signal.label}</span>
                  <strong>{signal.value}%</strong>
                </div>
                <div className="admin-meter-bar">
                  <span style={{ width: `${signal.value}%` }} />
                </div>
              </div>
            ))}
          </div>
        </article>
      </section>

      <section className="admin-grid admin-fade-in">
        <article className="admin-panel admin-panel-accent">
          <div className="admin-panel-header">
            <h2>Access control</h2>
            <span className="admin-panel-tag">Policy</span>
          </div>
          <div className="admin-access">
            <div>
              <h3>Admin approvals</h3>
              <p>Moi thay doi role can xac nhan cua admin.</p>
            </div>
            <button className="btn btn-primary" type="button">Review</button>
          </div>
          <div className="admin-access">
            <div>
              <h3>Security reports</h3>
              <p>3 muc can xem lai trong vong 24 gio.</p>
            </div>
            <button className="btn btn-secondary" type="button">Open</button>
          </div>
        </article>

        <article className="admin-panel">
          <div className="admin-panel-header">
            <h2>Recent admin activity</h2>
            <span className="admin-panel-tag">Last 24h</span>
          </div>
          <ul className="admin-activity">
            {recentActivity.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </article>
      </section>
    </div>
  );
};
