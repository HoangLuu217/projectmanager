import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  invitationService,
  type InvitationTokenDetails,
} from '../services/invitation.service';

export const InviteAcceptancePage = () => {
  const { token } = useParams();

  const [invitation, setInvitation] = useState<InvitationTokenDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');

  useEffect(() => {
    void loadInvitation();
  }, [token]);

  const loadInvitation = async () => {
    if (!token) {
      setMessageType('error');
      setMessage('Invalid invitation token.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setMessage(null);
      const details = await invitationService.getInvitationByToken(token);
      setInvitation(details);
    } catch (err: any) {
      const errorMessage = err?.response?.data?.message || 'Unable to load invitation details.';
      setMessageType('error');
      setMessage(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="page-shell">
      <div className="project-detail-panel" style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="project-detail-panel__header">
          <h2>Project Invitation</h2>
          <p>Review invitation details before accepting.</p>
        </div>

        {loading ? <p>Loading invitation...</p> : null}

        {!loading && invitation ? (
          <div className="project-overview-sprint-list">
            <div className="project-member-row">
              <span className="helper-text">Project</span>
              <strong>{invitation.project_name}</strong>
            </div>
            <div className="project-member-row">
              <span className="helper-text">Role</span>
              <strong>{invitation.role}</strong>
            </div>
            <div className="project-member-row">
              <span className="helper-text">Status</span>
              <span className="role-pill">{invitation.status}</span>
            </div>
            <div className="project-member-row">
              <span className="helper-text">Expires</span>
              <strong>{new Date(invitation.expired_at).toLocaleString()}</strong>
            </div>
          </div>
        ) : null}

        {message ? <div className={messageType === 'error' ? 'error-banner' : 'info-banner'}>{message}</div> : null}

        <div className="project-detail-token-actions" style={{ marginTop: 16 }}>
          <Link to="/home" className="btn btn-secondary">
            Back to home
          </Link>
          <Link to={invitation?.project_id ? `/projects/${invitation.project_id}/members` : '/home'} className="btn btn-primary">
            View
          </Link>
        </div>
      </div>
    </section>
  );
};
