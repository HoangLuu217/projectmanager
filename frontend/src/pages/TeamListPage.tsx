import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { projectService, type ProjectMember } from '../services/project.service';
import { userService } from '../services/user.service';
import { teamService, type Team, type TeamMember } from '../services/team.service';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeProjectRealtime,
} from '../services/team-realtime-socket.service';
import '../styles/team.css';

type TeamStatus = 'active' | 'idle' | 'no-mentor';

type TeamCardView = {
  team: Team;
  members: TeamMember[];
  status: TeamStatus;
  mentorName: string;
  initials: string;
};

const STATUS_LABEL: Record<TeamStatus, string> = {
  active: 'Active',
  idle: 'Inactive',
  'no-mentor': 'No mentor',
};

function getInitials(name?: string): string {
  const safeName = String(name || '').trim();
  if (!safeName) return 'NA';
  const words = safeName.split(/\s+/).filter(Boolean);
  const first = words[0]?.[0] || '';
  const second = words.length > 1 ? words[1][0] : words[0]?.[1] || '';
  return `${first}${second}`.toUpperCase();
}

function formatMentorName(name: string): string {
  const normalized = String(name || '').trim().toLowerCase();
  if (normalized === 'phuc le') {
    return 'Phúc Lê';
  }
  return name;
}

export const TeamListPage = () => {
  const { projectId } = useParams();
  const navigate = useNavigate();
  const { accessToken } = useAuth();
  const parsedProjectId = Number(projectId);

  const [teams, setTeams] = useState<Team[]>([]);
  const [teamName, setTeamName] = useState('');
  const [selectedMentorUserId, setSelectedMentorUserId] = useState<number | null>(null);
  const [creatingTeam, setCreatingTeam] = useState(false);
  const [createNotice, setCreateNotice] = useState<string | null>(null);
  const [createToastMessage, setCreateToastMessage] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [canManageTeam, setCanManageTeam] = useState(false);
  const [currentUserProjectRole, setCurrentUserProjectRole] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'no-mentor'>('all');
  const [teamMembersMap, setTeamMembersMap] = useState<Record<number, TeamMember[]>>({});
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);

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
        void loadTeamMembers(teamList);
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

      const currentMembership = projectMembers.find((projectMember) => projectMember.userId === currentUser.id);
      const currentRole = String(currentMembership?.role || '').toLowerCase();

      if (currentRole && currentRole !== 'owner' && teamList.length > 0) {
        navigate(`/projects/${parsedProjectId}/teams/${teamList[0].id}`, { replace: true });
        return;
      }

      setCanManageTeam(manager);
      setCurrentUserProjectRole(currentRole);
      setTeams(teamList);
      setProjectMembers(projectMembers);
      await loadTeamMembers(teamList);
    } catch (err) {
      console.error('Failed to load team list:', err);
      setError('Unable to load teams in this project.');
    } finally {
      setLoading(false);
    }
  };

  const loadTeamMembers = async (teamList: Team[]) => {
    if (Number.isNaN(parsedProjectId)) {
      return;
    }

    if (teamList.length === 0) {
      setTeamMembersMap({});
      return;
    }

    const entries = await Promise.all(
      teamList.map(async (team) => {
        try {
          const members = await teamService.getTeamMembers(parsedProjectId, team.id);
          return [team.id, members] as const;
        } catch {
          return [team.id, []] as const;
        }
      }),
    );

    setTeamMembersMap(Object.fromEntries(entries));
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

    if (normalized.includes('owner must select a mentor')) {
      return 'Owner phải chọn mentor khi tạo team.';
    }

    if (normalized.includes('selected user must be a mentor')) {
      return 'Người được chọn phải là mentor trong project.';
    }

    if (normalized.includes('selected mentor is already an active member')) {
      return 'Mentor này đã ở team khác trong project.';
    }

    return message;
  };

  const availableMentorCandidates = useMemo(() => {
    const activeUserIdsInAnyTeam = new Set<number>();

    Object.values(teamMembersMap).forEach((members) => {
      members.forEach((member) => {
        activeUserIdsInAnyTeam.add(member.user_id);
      });
    });

    return projectMembers
      .filter((projectMember) => String(projectMember.role || '').toLowerCase() === 'mentor')
      .filter((projectMember) => !activeUserIdsInAnyTeam.has(projectMember.userId))
      .map((projectMember) => ({
        userId: projectMember.userId,
        label:
          projectMember.user?.full_name ||
          projectMember.userName ||
          projectMember.user?.email ||
          projectMember.email ||
          `User #${projectMember.userId}`,
        email: projectMember.user?.email || projectMember.email || '',
      }));
  }, [projectMembers, teamMembersMap]);

  const handleCreateTeam = async () => {
    try {
      if (!canManageTeam) {
        setCreateNotice('Chỉ owner hoặc mentor của project mới được tạo team.');
        return;
      }

      if (currentUserProjectRole === 'mentor' && teams.length > 0) {
        setCreateNotice('Mentor đã tham gia team thì không thể tạo team mới.');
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

      if (currentUserProjectRole === 'owner' && !selectedMentorUserId) {
        setCreateNotice('Owner phải chọn mentor khi tạo team.');
        return;
      }

      setCreatingTeam(true);
      setCreateNotice(null);
      const createdTeam = await teamService.createTeam(
        parsedProjectId,
        name,
        currentUserProjectRole === 'owner' ? selectedMentorUserId || undefined : undefined,
      );
      setTeams((prev) => {
        if (prev.some((team) => team.id === createdTeam.id)) {
          return prev;
        }

        return [createdTeam, ...prev];
      });
      setTeamName('');
      setSelectedMentorUserId(null);
      setCreateToastMessage('Tạo team thành công.');
      setIsCreateModalOpen(false);
    } catch (err) {
      console.error('Failed to create team:', err);
      setCreateNotice(getCreateTeamErrorMessage(err));
    } finally {
      setCreatingTeam(false);
    }
  };

  const teamCards = useMemo<TeamCardView[]>(() => {
    const projectRoleByUserId = new Map<number, string>();
    const projectDisplayNameByUserId = new Map<number, string>();

    projectMembers.forEach((item) => {
      projectRoleByUserId.set(item.userId, String(item.role || '').toLowerCase());
      projectDisplayNameByUserId.set(
        item.userId,
        item.user?.full_name || item.userName || item.user?.email || item.email || `User #${item.userId}`,
      );
    });

    return teams.map((team) => {
      const members = teamMembersMap[team.id] || [];

      const mentorMember = members.find((member) => {
        const role = projectRoleByUserId.get(member.user_id);
        return role === 'mentor';
      });

      const ownerMember = members.find((member) => {
        const role = projectRoleByUserId.get(member.user_id);
        return role === 'owner';
      });

      const status: TeamStatus = mentorMember ? 'active' : ownerMember ? 'no-mentor' : 'idle';

      const mentorName = mentorMember
        ? mentorMember.user?.full_name || mentorMember.user?.email || projectDisplayNameByUserId.get(mentorMember.user_id) || `User #${mentorMember.user_id}`
        : 'Unassigned';

      const initialsSource = team.name || mentorName;

      return {
        team,
        members,
        status,
        mentorName: formatMentorName(mentorName),
        initials: getInitials(initialsSource),
      };
    });
  }, [teams, teamMembersMap, projectMembers]);

  const filteredCards = useMemo(() => {
    const normalizedQuery = searchQuery.trim().toLowerCase();

    return teamCards
      .filter((card) => {
        const matchesName = !normalizedQuery || card.team.name.toLowerCase().includes(normalizedQuery);
        const matchesStatus =
          statusFilter === 'all' ||
          (statusFilter === 'active' && card.status === 'active') ||
          (statusFilter === 'inactive' && card.status === 'idle') ||
          (statusFilter === 'no-mentor' && card.status === 'no-mentor');
        return matchesName && matchesStatus;
      })
      .sort((a, b) => {
        const rankA = a.status === 'no-mentor' ? 0 : a.status === 'active' ? 1 : 2;
        const rankB = b.status === 'no-mentor' ? 0 : b.status === 'active' ? 1 : 2;
        if (rankA !== rankB) {
          return rankA - rankB;
        }

        return a.team.name.localeCompare(b.team.name);
      });
  }, [teamCards, searchQuery, statusFilter]);

  const canCreateTeam =
    canManageTeam && (currentUserProjectRole === 'owner' || (currentUserProjectRole === 'mentor' && teams.length === 0));

  return (
    <>
      <section className="dashboard-section team-list-page">
        <p className="team-list-breadcrumb">
          <Link to="/home" className="team-breadcrumb-link">Project Hub</Link>
          <span className="team-breadcrumb-separator"> / </span>
          <Link to="/my-projects" className="team-breadcrumb-link">Projects</Link>
          <span className="team-breadcrumb-separator"> / </span>
          <strong>Teams</strong>
        </p>

        <div className="team-list-hero">
          <div className="team-list-topbar">
            <div className="team-list-controls">
              <label className="team-list-search" aria-label="Search teams">
                <i className="bi bi-search" aria-hidden="true" />
                <input
                  type="text"
                  placeholder="Search teams..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                />
              </label>

              <label className="team-list-filter" aria-label="Filter teams by status">
                <i className="bi bi-activity" aria-hidden="true" />
                <select
                  value={statusFilter}
                  onChange={(event) => setStatusFilter(event.target.value as 'all' | 'active' | 'inactive' | 'no-mentor')}
                >
                  <option value="all">All status</option>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                  <option value="no-mentor">No mentor</option>
                </select>
              </label>

              {canCreateTeam ? (
                <button
                  type="button"
                  className="btn btn-primary team-list-create-btn"
                  onClick={() => {
                    setCreateNotice(null);
                    setTeamName('');
                    setSelectedMentorUserId(null);
                    setIsCreateModalOpen(true);
                  }}
                >
                  <span>Create Team</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {loading ? (
          <div className="team-list-grid team-list-grid--skeleton">
            {[...Array(6)].map((_, index) => (
              <article key={`team-row-skeleton-${index}`} className="team-list-row team-list-row--skeleton" aria-hidden="true">
                <div className="team-skeleton-line team-skeleton-line--title" />
                <div className="team-skeleton-line team-skeleton-line--meta" />
              </article>
            ))}
          </div>
        ) : null}

        {!loading && error ? (
          <div className="empty-card team-list-empty">
            <div className="team-list-empty__icon" aria-hidden="true">
              <i className="bi bi-exclamation-triangle" />
            </div>
            <h3>Unable to load teams</h3>
            <p>{error}</p>
            <button type="button" className="btn btn-secondary" onClick={loadData}>
              Try again
            </button>
          </div>
        ) : null}

        {!loading && !error && filteredCards.length === 0 ? (
          <div className="empty-card team-list-empty">
            <div className="team-list-empty__icon" aria-hidden="true">
              <i className="bi bi-people" />
            </div>
            <h3>{teams.length === 0 ? 'No teams yet' : 'No matching teams found'}</h3>
            <p>
              {teams.length === 0
                ? 'This project is ready. Create your first team to start assigning members and tracking work.'
                : 'Try adjusting search keywords or filters to find the team you need.'}
            </p>
            {teams.length === 0 && canCreateTeam ? (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setCreateNotice(null);
                  setTeamName('');
                  setSelectedMentorUserId(null);
                  setIsCreateModalOpen(true);
                }}
              >
                Create First Team
              </button>
            ) : (
              <p className="team-list-empty__hint">
                {canManageTeam
                  ? 'Use broader filters to see more teams.'
                  : 'Ask an owner or mentor to create a team for this project.'}
              </p>
            )}
          </div>
        ) : (
          !loading && !error && (
            <div className="team-list-grid">
              {filteredCards.map((card) => {
                const isActive = card.status === 'active';
                const isNoMentor = card.status === 'no-mentor';
                return (
                  <Link
                    key={card.team.id}
                    className="team-list-row"
                    to={`/projects/${parsedProjectId}/teams/${card.team.id}`}
                  >
                    <div className="team-list-row__main">
                      <span className="team-list-row__avatar" aria-hidden="true">{card.initials}</span>
                      <div className="team-list-row__info">
                        <div className="team-list-row__name-wrap">
                          <h3>{card.team.name}</h3>
                        </div>
                      </div>
                    </div>

                    <div className="team-list-row__meta">
                      <span className="team-list-row__member-count">{card.members.length} members</span>
                      <span className={`team-list-row__status ${isNoMentor ? 'no-mentor' : isActive ? 'active' : 'inactive'}`}>
                        <span className="team-list-row__status-dot" aria-hidden="true" />
                        {STATUS_LABEL[card.status]}
                      </span>
                      <span className="team-list-row__mentor-badge">Mentor: {card.mentorName}</span>
                      <span className="team-list-row__chevron" aria-hidden="true">
                        <i className="bi bi-chevron-right" />
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          )
        )}
      </section>

      {isCreateModalOpen && canCreateTeam && (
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

            {currentUserProjectRole === 'owner' ? (
              <select
                className="role-select"
                value={selectedMentorUserId ?? ''}
                onChange={(event) => {
                  const nextValue = Number(event.target.value);
                  setSelectedMentorUserId(Number.isNaN(nextValue) ? null : nextValue);
                }}
                disabled={creatingTeam}
              >
                <option value="">Select mentor</option>
                {availableMentorCandidates.map((mentor) => (
                  <option key={mentor.userId} value={mentor.userId}>
                    {mentor.label}{mentor.email ? ` (${mentor.email})` : ''}
                  </option>
                ))}
              </select>
            ) : null}

            {createNotice && (
              <p className="muted">{createNotice}</p>
            )}

            <div className="project-actions" style={{ justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setSelectedMentorUserId(null);
                }}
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
