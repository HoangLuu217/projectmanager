import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  invitationService,
} from '../services/invitation.service';
import { useAuth } from '../auth/AuthContext';

export const InviteAcceptancePage = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const hasProcessedRef = useRef(false);

  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<string | null>(null);
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');

  useEffect(() => {
    if (!token) {
      setMessageType('error');
      setMessage('Invalid invitation token.');
      setLoading(false);
      return;
    }

    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(`/invite/${token}`)}`, { replace: true });
      return;
    }

    if (hasProcessedRef.current) {
      return;
    }
    hasProcessedRef.current = true;

    const processInvite = async () => {
      try {
        setLoading(true);
        setMessage(null);

        const invitation = await invitationService.getInvitationByToken(token);
        await invitationService.acceptInvitation(token);

        setMessageType('success');
        setMessage('Invitation accepted. Redirecting to project members...');

        window.setTimeout(() => {
          navigate(`/projects/${invitation.project_id}/members`, { replace: true });
        }, 600);
      } catch (err: any) {
        const errorMessage = err?.response?.data?.message || 'Unable to accept invitation.';
        setMessageType('error');
        setMessage(errorMessage);
      } finally {
        setLoading(false);
      }
    };

    void processInvite();
  }, [isAuthenticated, navigate, token]);

  return (
    <section className="page-shell">
      <div className="project-detail-panel" style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="project-detail-panel__header">
          <h2>Accept Invite</h2>
          <p>Please wait while we process your invitation.</p>
        </div>

        {loading ? <p>Processing invitation...</p> : null}

        {message ? <div className={messageType === 'error' ? 'error-banner' : 'info-banner'}>{message}</div> : null}

        {!loading && messageType === 'error' ? (
          <div className="project-detail-token-actions" style={{ marginTop: 16 }}>
            <Link to="/home" className="btn btn-secondary">
              Back to home
            </Link>
          </div>
        ) : null}
      </div>
    </section>
  );
};
