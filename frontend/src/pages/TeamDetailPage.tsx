import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { AxiosError } from 'axios';
import { projectService, type ProjectMember } from '../services/project.service';
import { userService, type UserInfo } from '../services/user.service';
import {
  teamService,
  type Team,
  type TeamInternPerformance,
  type TeamMember,
} from '../services/team.service';

type TeamDetailTab = 'members' | 'permissions' | 'intern-tracking';

export const TeamDetailPage = () => {
  const { projectId, teamId } = useParams();
  const parsedProjectId = Number(projectId);
  const parsedTeamId = Number(teamId);

  const [user, setUser] = useState<UserInfo | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [internPerformance, setInternPerformance] = useState<TeamInternPerformance | null>(null);
  const [internError, setInternError] = useState<string | null>(null);
  const [removingUserId, setRemovingUserId] = useState<number | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<number | null>(null);
  const [newMemberUserId, setNewMemberUserId] = useState('');
  const [addingMember, setAddingMember] = useState(false);
  const [activeTab, setActiveTab] = useState<TeamDetailTab>('members');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadData();
  }, [parsedProjectId, parsedTeamId]);

  useEffect(() => {
    if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
      return;
    }

    let isSyncing = false;

    const syncLiveData = async () => {
      if (isSyncing) {
        return;
      }

      isSyncing = true;
      try {
        const [teamMembers, internResult] = await Promise.all([
          teamService.getTeamMembers(parsedProjectId, parsedTeamId),
          teamService.getTeamInternPerformance(parsedTeamId).catch(() => null),
        ]);

        setMembers(teamMembers);
        if (internResult) {
          setInternPerformance(internResult);
          setInternError(null);
        }
      } catch {
      } finally {
        isSyncing = false;
      }
    };

    const timer = setInterval(() => {
      void syncLiveData();
    }, 3000);

    return () => {
      clearInterval(timer);
    };
  }, [parsedProjectId, parsedTeamId]);

  const loadData = async () => {
    try {
      if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
        setError('Invalid project/team id.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setInternError(null);

      const [currentUser, teams, teamMembers, membersOfProject] = await Promise.all([
        userService.getCurrentUser(),
        teamService.getTeamsByProject(parsedProjectId),
        teamService.getTeamMembers(parsedProjectId, parsedTeamId),
        projectService.getProjectMembers(parsedProjectId),
      ]);

      setUser(currentUser);
      setTeam(teams.find((item) => item.id === parsedTeamId) ?? null);
      setMembers(teamMembers);
      setProjectMembers(membersOfProject);

      const [internResult] = await Promise.allSettled([
        teamService.getTeamInternPerformance(parsedTeamId),
      ]);

      if (internResult.status === 'fulfilled') {
        setInternPerformance(internResult.value);
      } else {
        setInternPerformance(null);
        const err = internResult.reason as AxiosError;
        if (err?.response?.status === 403) {
          setInternError('You do not have permission to view intern tracking.');
        } else {
          setInternError('Unable to load intern tracking data.');
        }
      }
    } catch (err) {
      console.error('Failed to load team detail:', err);
      setError('Unable to load team details.');
    } finally {
      setLoading(false);
    }
  };

  const handleRemoveMember = async (userId: number) => {
    if (user?.id === userId) {
      window.alert('Bạn không thể tự remove chính mình khỏi team.');
      return;
    }

    setConfirmRemoveUserId(userId);
  };

  const handleConfirmRemoveMember = async () => {
    try {
      if (confirmRemoveUserId === null) {
        return;
      }

      if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
        return;
      }

      setRemovingUserId(confirmRemoveUserId);
      await teamService.removeTeamMember(parsedProjectId, parsedTeamId, confirmRemoveUserId);
      setConfirmRemoveUserId(null);
      await loadData();
    } catch (err) {
      console.error('Failed to remove team member:', err);
      window.alert('Unable to remove member.');
    } finally {
      setRemovingUserId(null);
    }
  };

  const handleAddMember = async () => {
    try {
      if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
        return;
      }

      const parsedUserId = Number(newMemberUserId);
      if (Number.isNaN(parsedUserId) || parsedUserId <= 0) {
        window.alert('Vui lòng nhập user id hợp lệ.');
        return;
      }

      if (members.some((member) => member.user_id === parsedUserId)) {
        window.alert('User đã có trong team.');
        return;
      }

      setAddingMember(true);
      await teamService.addTeamMember(parsedProjectId, parsedTeamId, parsedUserId);
      setNewMemberUserId('');
      await loadData();
    } catch (err) {
      console.error('Failed to add team member:', err);
      window.alert('Không thể thêm user vào team. Hãy kiểm tra user đã là member của project chưa.');
    } finally {
      setAddingMember(false);
    }
  };

  const permissionByRole: Record<string, string[]> = {
    owner: [
      'VIEW_PROJECT',
      'VIEW_MEMBERS',
      'MANAGE_PERMISSIONS',
      'VIEW_TASK',
      'CREATE_TASK',
      'UPDATE_TASK',
      'DELETE_TASK',
      'CREATE_SPRINT',
      'UPDATE_SPRINT',
      'DELETE_SPRINT',
      'REVIEW_MR',
      'MERGE_MR',
      'VIEW_QUALITY_SCORE',
      'VIEW_SECURITY',
    ],
    mentor: [
      'VIEW_PROJECT',
      'VIEW_MEMBERS',
      'VIEW_TASK',
      'CREATE_TASK',
      'UPDATE_TASK',
      'DELETE_TASK',
      'REVIEW_MR',
      'MERGE_MR',
      'VIEW_QUALITY_SCORE',
      'VIEW_SECURITY',
    ],
    developer: ['VIEW_PROJECT', 'VIEW_MEMBERS', 'VIEW_TASK', 'UPDATE_TASK', 'VIEW_QUALITY_SCORE'],
    viewer: ['VIEW_PROJECT', 'VIEW_TASK', 'VIEW_QUALITY_SCORE'],
  };

  const permissionRows = useMemo(() => {
    const memberIdSet = new Set(members.map((member) => member.user_id));

    return projectMembers
      .filter((projectMember) => memberIdSet.has(projectMember.userId))
      .map((projectMember) => {
        const role = String(projectMember.role || '').toLowerCase();
        return {
          user_id: projectMember.userId,
          role,
          permissions: permissionByRole[role] ?? [],
        };
      });
  }, [members, projectMembers]);

  const internRows = internPerformance?.interns ?? [];

  const maxTaskDone = Math.max(1, ...internRows.map((row) => row.metrics.completed_tasks));
  const totalCommits = internRows.reduce((sum, row) => sum + row.metrics.commits, 0);
  const totalMrReviews = internRows.reduce((sum, row) => sum + row.metrics.mr_reviews, 0);
  const avgBuildFailRate =
    internRows.length > 0
      ? Number(
          (
            internRows.reduce((sum, row) => sum + row.metrics.build_fail_rate, 0) /
            internRows.length
          ).toFixed(2),
        )
      : 0;
  const avgQualityScore =
    internRows.length > 0
      ? Number(
          (
            internRows.reduce((sum, row) => sum + (row.weekly_quality_scores[0]?.total_score ?? 0), 0) /
            internRows.length
          ).toFixed(2),
        )
      : 0;

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading team details...</p>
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
      <section className="dashboard-section">
        <div className="section-header">
          <h2>{team?.name ?? `Team #${parsedTeamId}`}</h2>
          <p>
            Project #{parsedProjectId} · Team #{parsedTeamId}
          </p>
        </div>

        <div className="project-actions" style={{ marginBottom: '8px' }}>
          <Link className="btn btn-secondary" to={`/projects/${parsedProjectId}/teams`}>
            Back to Team List
          </Link>
        </div>

        <div className="team-tabs">
          <button
            type="button"
            className={`team-tab ${activeTab === 'members' ? 'active' : ''}`}
            onClick={() => setActiveTab('members')}
          >
            Members
          </button>
          <button
            type="button"
            className={`team-tab ${activeTab === 'permissions' ? 'active' : ''}`}
            onClick={() => setActiveTab('permissions')}
          >
            Permissions
          </button>
          <button
            type="button"
            className={`team-tab ${activeTab === 'intern-tracking' ? 'active' : ''}`}
            onClick={() => setActiveTab('intern-tracking')}
          >
            Intern Tracking
          </button>
        </div>

        {activeTab === 'members' && (
          <div className="panel-card">
            <div className="project-actions" style={{ marginBottom: '12px' }}>
              <input
                type="number"
                className="role-select"
                placeholder="User ID"
                value={newMemberUserId}
                onChange={(event) => setNewMemberUserId(event.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleAddMember()}
                disabled={addingMember}
              >
                {addingMember ? 'Adding...' : 'Add User'}
              </button>
            </div>

            {members.length === 0 ? (
              <p className="muted">No members found in this team.</p>
            ) : (
              <table className="simple-table">
                <thead>
                  <tr>
                    <th>User ID</th>
                    <th>Name</th>
                    <th>Status</th>
                    <th>Joined At</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {members.map((member) => (
                    <tr key={member.id}>
                      <td>{member.user_id}</td>
                      <td>{member.user?.full_name || member.user?.email || `User #${member.user_id}`}</td>
                      <td>{member.status}</td>
                      <td>{new Date(member.joined_at).toLocaleString()}</td>
                      <td>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => void handleRemoveMember(member.user_id)}
                          disabled={removingUserId === member.user_id || user?.id === member.user_id}
                        >
                          {user?.id === member.user_id
                            ? 'Current User'
                            : removingUserId === member.user_id
                              ? 'Removing...'
                              : 'Remove'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'permissions' && (
          <div className="panel-card">
            {permissionRows.length === 0 ? (
              <p className="muted">No permissions mapped to current team members.</p>
            ) : (
              <table className="simple-table">
                <thead>
                  <tr>
                    <th>User ID</th>
                    <th>Role</th>
                    <th>Permissions</th>
                  </tr>
                </thead>
                <tbody>
                  {permissionRows.map((row) => (
                      <tr key={row.user_id}>
                      <td>{row.user_id}</td>
                      <td>{row.role}</td>
                      <td>{row.permissions.join(', ') || 'No permissions'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'intern-tracking' && (
          <div className="dashboard-section">
            {internError && (
              <div className="panel-card">
                <p className="muted">{internError}</p>
              </div>
            )}
            <div className="stats-grid stats-grid--five">
              <div className="stat-card">
                <span className="stat-label">Task Done</span>
                <strong>{internRows.reduce((sum, row) => sum + row.metrics.completed_tasks, 0)}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">Commits</span>
                <strong>{totalCommits}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">MR Reviews</span>
                <strong>{totalMrReviews}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">Quality Score</span>
                <strong>{avgQualityScore}</strong>
              </div>
              <div className="stat-card">
                <span className="stat-label">Build Fail</span>
                <strong>{avgBuildFailRate}%</strong>
              </div>
            </div>

            <div className="panel-card">
              <h3 className="panel-title">Task Done Chart</h3>
              {internRows.length === 0 ? (
                <p className="muted">No intern metrics available.</p>
              ) : (
                <div className="task-chart">
                  {internRows.map((row) => {
                    const width = `${(row.metrics.completed_tasks / maxTaskDone) * 100}%`;
                    return (
                      <div key={row.user_id} className="task-chart-row">
                        <div className="task-chart-label">{row.intern.full_name || `User #${row.user_id}`}</div>
                        <div className="task-chart-track">
                          <div className="task-chart-bar" style={{ width }} />
                        </div>
                        <div className="task-chart-value">{row.metrics.completed_tasks}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="panel-card">
              <h3 className="panel-title">Intern Metrics</h3>
              {internRows.length === 0 ? (
                <p className="muted">No intern data.</p>
              ) : (
                <table className="simple-table">
                  <thead>
                    <tr>
                      <th>Intern</th>
                      <th>Task Done</th>
                      <th>Commits</th>
                      <th>MR Reviews</th>
                      <th>Quality Score</th>
                      <th>Build Fail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {internRows.map((row) => (
                      <tr key={row.user_id}>
                        <td>{row.intern.full_name || row.intern.email || `User #${row.user_id}`}</td>
                        <td>{row.metrics.completed_tasks}</td>
                        <td>{row.metrics.commits}</td>
                        <td>{row.metrics.mr_reviews}</td>
                        <td>{row.weekly_quality_scores[0]?.total_score ?? 0}</td>
                        <td>{row.metrics.build_fail_rate}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        )}
      </section>

      {confirmRemoveUserId !== null && (
        <div className="modal-overlay" onClick={() => setConfirmRemoveUserId(null)}>
          <div className="notification-modal" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Confirm Remove Member</h3>
            </div>
            <p className="notification-modal__content">
              Remove user #{confirmRemoveUserId} from this team?
            </p>
            <div className="project-actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmRemoveUserId(null)}
                disabled={removingUserId === confirmRemoveUserId}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleConfirmRemoveMember()}
                disabled={removingUserId === confirmRemoveUserId}
              >
                {removingUserId === confirmRemoveUserId ? 'Removing...' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
