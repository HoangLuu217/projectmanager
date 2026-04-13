import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { invitationService } from '../services/invitation.service';
import type { JoinLinkDetails } from '../services/invitation.service';

export const ProjectJoinByLinkPage = () => {
  const { token } = useParams();
  const navigate = useNavigate();

  const [details, setDetails] = useState<JoinLinkDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageType, setMessageType] = useState<'success' | 'error'>('success');

  useEffect(() => {
    const loadDetails = async () => {
      if (!token) {
        setMessageType('error');
        setMessage('Invalid join link.');
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setMessage(null);
        const data = await invitationService.getJoinLinkDetails(token);
        setDetails(data);
      } catch (err: any) {
        const errorMessage = err?.response?.data?.message || 'Unable to load join link details.';
        setMessageType('error');
        setMessage(errorMessage);
      } finally {
        setLoading(false);
      }
    };

    void loadDetails();
  }, [token]);

  const handleSubmitJoinRequest = async () => {
    if (!token) {
      return;
    }

    try {
      setSubmitting(true);
      setMessage(null);
      await invitationService.requestJoinByToken(token);
      setMessageType('success');
      setMessage('Join request submitted. Please wait for project owner approval.');
    } catch (err: any) {
      if (err?.response?.status === 401) {
        navigate(`/login?redirect=${encodeURIComponent(`/join/${token}`)}`);
        return;
      }

      const errorMessage = err?.response?.data?.message || 'Unable to submit join request.';
      setMessageType('error');
      setMessage(errorMessage);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="page-shell">
      <div className="project-detail-panel" style={{ maxWidth: 680, margin: '0 auto' }}>
        <div className="project-detail-panel__header">
          <h2>Join Project</h2>
          <p>Click the button below to send a join request to project owner.</p>
        </div>

        {loading ? <p>Loading join link...</p> : null}

        <div className="project-overview-sprint-list">
          <div className="project-member-row">
            <span className="helper-text">Project</span>
            <strong>{details?.project_name || '-'}</strong>
          </div>
          <div className="project-member-row">
            <span className="helper-text">Requested role</span>
            <strong>{details?.role || '-'}</strong>
          </div>
          <div className="project-member-row">
            <span className="helper-text">Expires</span>
            <strong>{details?.expires_at ? new Date(details.expires_at).toLocaleString() : '-'}</strong>
          </div>
        </div>

        {message ? <div className={messageType === 'error' ? 'error-banner' : 'info-banner'}>{message}</div> : null}

        <div className="project-detail-token-actions" style={{ marginTop: 16 }}>
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/home')}>
            Back to home
          </button>
          <button type="button" className="btn btn-primary" onClick={() => void handleSubmitJoinRequest()} disabled={submitting || !token || loading || !details}>
            {submitting ? 'Submitting...' : 'Send join request'}
          </button>
        </div>
      </div>
    </section>
  );
};
