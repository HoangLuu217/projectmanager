import { useEffect, useState } from 'react';
import { useParams, useSearchParams, useNavigate } from 'react-router-dom';
import { AppLayout } from '../components/layout/AppLayout';
import { userService, type UserInfo } from '../services/user.service';
import { joinRequestService, type JoinRequestWithDetails, JoinRequestStatus } from '../services/join-request.service';
import { projectService, type Project } from '../services/project.service';

export const ProjectJoinRequestsPage = () => {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token');
  
  const [user, setUser] = useState<UserInfo | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [requests, setRequests] = useState<JoinRequestWithDetails[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState<number | null>(null);

  useEffect(() => {
    void loadData();
  }, [id]);

  const loadData = async () => {
    if (!id) return;
    
    try {
      setLoading(true);
      setError(null);

      const currentUser = await userService.getCurrentUser();
      setUser(currentUser);

      const allProjects = await projectService.getProjects();
      const foundProject = allProjects.find(p => p.id === Number(id));
      
      if (!foundProject) {
        setError('Project not found');
        return;
      }
      
      setProject(foundProject);

      // If no token provided, fetch all join requests for the project
      if (!token) {
        const joinRequests = await joinRequestService.getProjectJoinRequests(Number(id));
        setRequests(joinRequests);
      }
      
    } catch (err) {
      console.error('Failed to load join requests:', err);
      setError('Unable to load join requests.');
    } finally {
      setLoading(false);
    }
  };

  const handleApprove = async (requestToken: string) => {
    try {
      setProcessing(1);
      await joinRequestService.approveByToken(requestToken);
      alert('Join request approved successfully!');
      navigate(`/projects/${id}`);
    } catch (err: any) {
      console.error('Failed to approve:', err);
      alert(err.response?.data?.message || 'Failed to approve request');
    } finally {
      setProcessing(null);
    }
  };

  const handleReject = async (requestToken: string) => {
    try {
      setProcessing(2);
      await joinRequestService.rejectByToken(requestToken);
      alert('Join request rejected.');
      navigate(`/projects/${id}`);
    } catch (err: any) {
      console.error('Failed to reject:', err);
      alert(err.response?.data?.message || 'Failed to reject request');
    } finally {
      setProcessing(null);
    }
  };

  const handleApproveById = async (requestId: number) => {
    if (!id) return;
    try {
      setProcessing(requestId);
      await joinRequestService.approveById(Number(id), requestId);
      alert('Join request approved successfully!');
      void loadData(); // Reload list
    } catch (err: any) {
      console.error('Failed to approve:', err);
      alert(err.response?.data?.message || 'Failed to approve request');
    } finally {
      setProcessing(null);
    }
  };

  const handleRejectById = async (requestId: number) => {
    if (!id) return;
    try {
      setProcessing(-requestId);
      await joinRequestService.rejectById(Number(id), requestId);
      alert('Join request rejected.');
      void loadData(); // Reload list
    } catch (err: any) {
      console.error('Failed to reject:', err);
      alert(err.response?.data?.message || 'Failed to reject request');
    } finally {
      setProcessing(null);
    }
  };

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading...</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="page-shell">
        <p className="error-text">{error || 'Project not found'}</p>
        <button type="button" className="btn btn-secondary" onClick={() => navigate('/projects')}>
          Back to Projects
        </button>
      </div>
    );
  }

  // If token is provided, show approve/reject UI
  if (token) {
    return (
      <AppLayout user={user} notifications={0}>
        <section className="dashboard-section">
          <div className="section-header">
            <h2>Review Join Request</h2>
            <p>Project: {project.name}</p>
          </div>

          <div style={{ 
            maxWidth: '600px', 
            margin: '0 auto', 
            padding: '32px', 
            background: '#fff', 
            borderRadius: '12px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
          }}>
            <h3 style={{ marginBottom: '16px' }}>A user has requested to join this project</h3>
            <p style={{ marginBottom: '24px' }}>Click below to approve or reject this request.</p>
            
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
              <button 
                type="button" 
                className="btn btn-primary"
                onClick={() => handleApprove(token)}
                disabled={processing !== null}
              >
                {processing === 1 ? 'Approving...' : 'Approve'}
              </button>
              <button 
                type="button" 
                className="btn btn-secondary"
                onClick={() => handleReject(token)}
                disabled={processing !== null}
              >
                {processing === 2 ? 'Rejecting...' : 'Reject'}
              </button>
            </div>
          </div>
        </section>
      </AppLayout>
    );
  }

  // Otherwise show list of all join requests (requires backend endpoint)
  return (
    <AppLayout user={user} notifications={0}>
      <section className="dashboard-section">
        <div className="section-header">
          <h2>Join Requests</h2>
          <p>Project: {project.name}</p>
        </div>

        {requests.length === 0 ? (
          <div className="empty-card">
            <p>No join requests found.</p>
          </div>
        ) : (
          <div style={{ maxWidth: '800px', margin: '0 auto' }}>
            {requests.map(request => (
              <div 
                key={request.id} 
                style={{ 
                  background: '#fff', 
                  padding: '16px', 
                  marginBottom: '12px', 
                  borderRadius: '8px',
                  boxShadow: '0 1px 3px rgba(0,0,0,0.1)',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center'
                }}
              >
                <div>
                  <h4 style={{ margin: '0 0 4px 0' }}>{request.user?.fullName || 'Unknown User'}</h4>
                  <p style={{ margin: '0 0 4px 0', fontSize: '14px', color: '#666' }}>
                    {request.user?.email}
                  </p>
                  <p style={{ margin: '0', fontSize: '14px' }}>
                    <strong>Requested Role:</strong> {request.requestedRole}
                  </p>
                  {request.message && (
                    <p style={{ margin: '8px 0 0 0', fontSize: '14px', color: '#666' }}>
                      <strong>Message:</strong> {request.message}
                    </p>
                  )}
                  <p style={{ margin: '4px 0 0 0', fontSize: '12px', color: '#999' }}>
                    Status: <span style={{ 
                      color: request.status === JoinRequestStatus.PENDING ? '#007aff' : 
                             request.status === JoinRequestStatus.APPROVED ? '#28a745' : '#dc3545'
                    }}>
                      {request.status}
                    </span>
                  </p>
                </div>
                {request.status === JoinRequestStatus.PENDING && (
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button 
                      type="button" 
                      className="btn btn-primary"
                      style={{ fontSize: '14px', padding: '8px 16px' }}
                      onClick={() => handleApproveById(request.id)}
                      disabled={processing !== null}
                    >
                      {processing === request.id ? 'Approving...' : 'Approve'}
                    </button>
                    <button 
                      type="button" 
                      className="btn btn-secondary"
                      style={{ fontSize: '14px', padding: '8px 16px' }}
                      onClick={() => handleRejectById(request.id)}
                      disabled={processing !== null}
                    >
                      {processing === -request.id ? 'Rejecting...' : 'Reject'}
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </AppLayout>
  );
};
