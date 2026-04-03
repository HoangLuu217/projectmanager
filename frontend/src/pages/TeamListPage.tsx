import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { projectService } from '../services/project.service';
import { userService } from '../services/user.service';
import { teamService, type Team } from '../services/team.service';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeProjectRealtime,
} from '../services/team-realtime-socket.service';
import '../styles/team.css';

export const TeamListPage = () => {
  const { projectId } = useParams();
  const { accessToken } = useAuth();
  const parsedProjectId = Number(projectId);

  const [teams, setTeams] = useState<Team[]>([]);
  const [teamName, setTeamName] = useState('');
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [createNotice, setCreateNotice] = useState<string | null>(null);
  const [createToastMessage, setCreateToastMessage] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [canManageTeam, setCanManageTeam] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadData();
  }, [parsedProjectId]);

  useEffect(() => {
    if (Number.isNaN(parsedProjectId) || !accessToken) {
      return;
    }

    connectTeamRealtimeSocket(accessToken);

    const off = subscribeProjectRealtime(parsedProjectId, async (event) => {
      if (event.source !== 'team' || event.project_id !== parsedProjectId) {
        return;
      }

      try {
        const teamList = await teamService.getTeamsByProject(parsedProjectId);
        setTeams(teamList);
      } catch (err) {
        console.error('Failed to refresh team list from realtime event:', err);
      }
    });

    return () => {
      off();
      disconnectTeamRealtimeSocket();
    };
  }, [accessToken, parsedProjectId]);

  useEffect(() => {
    if (!createToastMessage) {
      return;
    }

    const timeoutId = window.setTimeout(() => {
      setCreateToastMessage(null);
    }, 2500);

    return () => window.clearTimeout(timeoutId);
  }, [createToastMessage]);

  const loadData = async () => {
    try {
      if (Number.isNaN(parsedProjectId)) {
        setError('Invalid project id.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      const [currentUser, teamList, projectMembers] = await Promise.all([
        userService.getCurrentUser(),
        teamService.getTeamsByProject(parsedProjectId),
        projectService.getProjectMembers(parsedProjectId),
      ]);

      const manager = projectMembers.some(
        (projectMember) =>
          projectMember.userId === currentUser.id &&
          ['owner', 'mentor'].includes(String(projectMember.role || '').toLowerCase()),
      );

      setCanManageTeam(manager);
      setTeams(teamList);
    } catch (err) {
      console.error('Failed to load team list:', err);
      setError('Unable to load teams in this project.');
    } finally {
      setLoading(false);
    }
  };

  const getCreateTeamErrorMessage = (err: any): string => {
    const message = String(err?.response?.data?.error || err?.message || '').trim();
    const normalized = message.toLowerCase();

    if (!message) {
      return 'Không thể tạo team. Vui lòng thử lại.';
    }

    if (normalized.includes('team name is required')) {
      return 'Tên team là bắt buộc.';
    }

    if (normalized.includes('only project owner or mentor can create teams')) {
      return 'Chỉ owner hoặc mentor của project mới được tạo team.';
    }

    return message;
  };

  const handleCreateTeam = async () => {
    try {
      if (!canManageTeam) {
        setCreateNotice('Chỉ owner hoặc mentor của project mới được tạo team.');
        return;
      }

      if (Number.isNaN(parsedProjectId)) {
        setCreateNotice('Project ID không hợp lệ.');
        return;
      }

      const name = teamName.trim();
      if (!name) {
        setCreateNotice('Vui lòng nhập tên team.');
        return;
      }

      setCreatingTeam(true);
      setCreateNotice(null);
      const createdTeam = await teamService.createTeam(parsedProjectId, name);
      setTeams((prev) => {
        if (prev.some((team) => team.id === createdTeam.id)) {
          return prev;
        }

        return [createdTeam, ...prev];
      });
      setTeamName('');
      setCreateToastMessage('Tạo team thành công.');
      setIsCreateModalOpen(false);
    } catch (err) {
      console.error('Failed to create team:', err);
      setCreateNotice(getCreateTeamErrorMessage(err));
    } finally {
      setCreatingTeam(false);
    }
  };

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading teams...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-shell">
        <p className="error-text">{error}</p>
        <button type="button" className="btn btn-secondary" onClick={loadData}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      <section className="dashboard-section team-list-page">
        <div className="team-list-hero">
          <div className="section-header team-list-header">
            <h2>Team List</h2>
            <p>Project #{parsedProjectId} has {teams.length} team(s).</p>
          </div>

          {canManageTeam ? (
            <div className="team-list-toolbar">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setCreateNotice(null);
                  setTeamName('');
                  setIsCreateModalOpen(true);
                }}
              >
                Create Team
              </button>
            </div>
          ) : null}
        </div>

        {teams.length === 0 ? (
          <div className="empty-card team-list-empty">
            <div className="team-list-empty__icon" aria-hidden="true">
              <i className="bi bi-people" />
            </div>
            <h3>No teams yet</h3>
            <p>This project is ready. Create your first team to start assigning members and tracking work.</p>
            {canManageTeam ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setCreateNotice(null);
                  setTeamName('');
                  setIsCreateModalOpen(true);
                }}
              >
                Create First Team
              </button>
            ) : (
              <p className="team-list-empty__hint">Ask an owner or mentor to create a team for this project.</p>
            )}
          </div>
        ) : (
          <div className="project-grid project-grid--modern team-list-grid">
            {teams.map((team) => (
              <article key={team.id} className="project-card project-card--modern team-card">
                <div className="project-card__header project-card__header--modern team-card__header">
                  <h3>{team.name}</h3>
                  <span className="project-chip">Team #{team.id}</span>
                </div>

                <p className="project-description team-card__meta">Created {new Date(team.created_at).toLocaleDateString()}</p>

                <div className="project-actions team-card__actions">
                  <Link className="btn btn-primary" to={`/projects/${parsedProjectId}/teams/${team.id}`}>
                    View Details
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {isCreateModalOpen && canManageTeam && (
        <div className="modal-overlay" onClick={() => setIsCreateModalOpen(false)}>
          <div className="notification-modal create-project-modal" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Create Team</h3>
            </div>

            <input
              type="text"
              className="role-select"
              placeholder="Team name"
              value={teamName}
              onChange={(event) => setTeamName(event.target.value)}
              maxLength={255}
              autoFocus
            />

            {createNotice && (
              <p className="muted">{createNotice}</p>
            )}

            <div className="project-actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsCreateModalOpen(false)}
                disabled={creatingTeam}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleCreateTeam()}
                disabled={creatingTeam}
              >
                {creatingTeam ? 'Creating...' : 'Create Team'}
              </button>
            </div>
          </div>
        </div>
      )}

      {createToastMessage && (
        <div className="app-toast app-toast--success" role="status" aria-live="polite">
          <i className="bi bi-check-circle-fill" aria-hidden="true" />
          <span>{createToastMessage}</span>
        </div>
      )}
    </>
  );
};
