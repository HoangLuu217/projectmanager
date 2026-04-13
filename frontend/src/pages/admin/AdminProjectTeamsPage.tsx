import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { projectService, type Project } from '../../services/project.service';
import { resolveAvatarUrl } from '../../utils/avatar';
import {
  teamService,
  type AdminProjectMember,
  type Team,
  type TeamMember,
} from '../../services/team.service';

type TeamMembersMap = Record<number, TeamMember[]>;
type TeamFilter = 'all' | 'active' | 'inactive';

const getErrorMessage = (error: unknown, fallback: string): string => {
  const message = (error as any)?.response?.data?.error || (error as any)?.message;
  return String(message || fallback);
};

const getDisplayName = (member?: AdminProjectMember): string => {
  if (!member) return 'Unknown user';
  return member.user?.full_name || member.user?.email || `User #${member.userId}`;
};

const getTeamMemberDisplayName = (member: TeamMember): string => {
  return member.user?.full_name || member.user?.email || `User #${member.user_id}`;
};

const getInitials = (name: string): string => {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'NA';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0].charAt(0)}${words[1].charAt(0)}`.toUpperCase();
};

const DEFAULT_AVATAR_DATA_URI =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="%23e5e7eb"/><circle cx="32" cy="24" r="12" fill="%2394a3b8"/><path d="M12 56c2-10 10-16 20-16s18 6 20 16" fill="%2394a3b8"/></svg>';

export const AdminProjectTeamsPage = () => {
  const { projectId } = useParams();
  const numericProjectId = Number(projectId);

  const [project, setProject] = useState<Project | null>(null);
  const [projectMembers, setProjectMembers] = useState<AdminProjectMember[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamMembersMap, setTeamMembersMap] = useState<TeamMembersMap>({});
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [teamQuery, setTeamQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState<TeamFilter>('all');

  const loadTeamMembers = async (targetTeamId: number) => {
    const members = await teamService.getAdminTeamMembers(numericProjectId, targetTeamId);
    setTeamMembersMap((prev) => ({
      ...prev,
      [targetTeamId]: members,
    }));
  };

  const loadData = async () => {
    if (!Number.isFinite(numericProjectId)) {
      setError('Invalid project id.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const [projectData, membersData, teamsData] = await Promise.all([
        projectService.getProjectById(numericProjectId),
        teamService.getAdminProjectMembers(numericProjectId),
        teamService.getAdminTeamsByProject(numericProjectId),
      ]);

      setProject(projectData);
      setProjectMembers(membersData);
      setTeams(teamsData);

      if (teamsData.length > 0) {
        const defaultTeamId = selectedTeamId && teamsData.some((item) => item.id === selectedTeamId)
          ? selectedTeamId
          : teamsData[0].id;
        setSelectedTeamId(defaultTeamId);

        await Promise.all(
          teamsData.map(async (team) => {
            const members = await teamService.getAdminTeamMembers(numericProjectId, team.id);
            return [team.id, members] as const;
          }),
        ).then((entries) => {
          setTeamMembersMap(Object.fromEntries(entries));
        });
      } else {
        setSelectedTeamId(null);
        setTeamMembersMap({});
      }
    } catch (loadError: unknown) {
      setError(getErrorMessage(loadError, 'Unable to load admin team management data.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [numericProjectId]);

  useEffect(() => {
    if (!selectedTeamId && teams.length > 0) {
      setSelectedTeamId(teams[0].id);
      return;
    }

    if (selectedTeamId && !teams.some((team) => team.id === selectedTeamId)) {
      setSelectedTeamId(teams.length > 0 ? teams[0].id : null);
    }
  }, [teams, selectedTeamId]);

  const selectedTeam = useMemo(() => teams.find((team) => team.id === selectedTeamId) || null, [teams, selectedTeamId]);

  const selectedTeamMembers = useMemo(() => {
    if (!selectedTeamId) {
      return [];
    }
    return teamMembersMap[selectedTeamId] || [];
  }, [selectedTeamId, teamMembersMap]);

  const projectRoleByUserId = useMemo(() => {
    const map = new Map<number, string>();
    projectMembers.forEach((member) => map.set(member.userId, member.role));
    return map;
  }, [projectMembers]);

  const getTeamMemberCount = (teamId: number) => (teamMembersMap[teamId] || []).length;

  const filteredTeams = useMemo(() => {
    const normalizedQuery = teamQuery.trim().toLowerCase();
    return teams.filter((team) => {
      const memberCount = getTeamMemberCount(team.id);
      const isActive = memberCount > 0;
      const matchesFilter =
        teamFilter === 'all' ||
        (teamFilter === 'active' && isActive) ||
        (teamFilter === 'inactive' && !isActive);

      if (!matchesFilter) {
        return false;
      }

      if (!normalizedQuery) {
        return true;
      }

      return team.name.toLowerCase().includes(normalizedQuery);
    });
  }, [teams, teamQuery, teamFilter, teamMembersMap]);

  const activeTeamCount = useMemo(() => teams.filter((team) => getTeamMemberCount(team.id) > 0).length, [teams, teamMembersMap]);
  const inactiveTeamCount = Math.max(teams.length - activeTeamCount, 0);

  return (
    <section className="admin-section-page admin-project-teams-page">
      <header className="admin-project-teams-header">
        <div className="admin-project-teams-header__copy">
          <p className="admin-project-teams-breadcrumb">
            <Link to="/admin/projects">Projects</Link>
            <span> / </span>
            <strong>Team Management</strong>
          </p>
          <h2>Admin Team Management</h2>
          <p>{project?.name || `Project #${numericProjectId}`}</p>
        </div>
        <div className="admin-project-teams-header__stats" aria-label="Team stats">
          <span className="admin-project-teams-chip">{teams.length} teams</span>
          <span className="admin-project-teams-chip is-active">{activeTeamCount} active</span>
          <span className="admin-project-teams-chip is-inactive">{inactiveTeamCount} inactive</span>
        </div>
      </header>

      {error ? <div className="admin-project-teams-alert is-error">{error}</div> : null}

      <div className="admin-project-teams-toolbar">
        <label className="admin-project-teams-search" aria-label="Search teams">
          <i className="bi bi-search" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search team"
            value={teamQuery}
            onChange={(event) => setTeamQuery(event.target.value)}
          />
        </label>
        <select
          className="admin-project-teams-filter"
          value={teamFilter}
          onChange={(event) => setTeamFilter(event.target.value as TeamFilter)}
          aria-label="Filter teams"
        >
          <option value="all">All status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div className="admin-project-teams-workbench">
        <aside className="admin-project-teams-left">
          <div className="admin-project-teams-list">
            <h3>Teams ({teams.length})</h3>
            {loading ? (
              <div className="admin-project-teams-list-skeleton" aria-hidden="true">
                <span />
                <span />
                <span />
              </div>
            ) : null}
            {!loading && filteredTeams.length === 0 ? <p className="admin-project-teams-list-empty">No teams found.</p> : null}
            <ul>
              {filteredTeams.map((team) => {
                const memberCount = getTeamMemberCount(team.id);
                const isActive = memberCount > 0;
                return (
                  <li key={team.id} className={selectedTeamId === team.id ? 'is-active' : ''}>
                    <button type="button" className="admin-project-teams-select" onClick={() => setSelectedTeamId(team.id)}>
                      <strong>{team.name}</strong>
                      <span>{memberCount} members</span>
                      <span className={`admin-project-teams-status ${isActive ? 'is-active' : 'is-inactive'}`}>
                        {isActive ? 'Active' : 'Inactive'}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        <section className="admin-project-teams-right">
          {selectedTeam ? (
            <>
              <div className="admin-project-teams-panel-head">
                <h3>{selectedTeam.name}</h3>
                <span>{selectedTeamMembers.length} active members</span>
              </div>

              <div className="admin-project-teams-members">
                {selectedTeamMembers.length === 0 ? (
                  <div className="admin-project-teams-empty-state">
                    <i className="bi bi-people" aria-hidden="true" />
                    <p>No active members</p>
                    <small>Add members from project list to start tracking this team.</small>
                  </div>
                ) : (
                  <div className="admin-project-teams-member-list">
                    {selectedTeamMembers.map((member) => {
                      const displayName = getTeamMemberDisplayName(member);
                      const avatarSrc = resolveAvatarUrl(member.user?.avatar_url || null);
                      const role = (projectRoleByUserId.get(member.user_id) || 'developer').toLowerCase();
                      const roleClass = role === 'mentor' || role === 'owner'
                        ? 'is-mentor'
                        : role === 'viewer'
                          ? 'is-viewer'
                          : 'is-developer';

                      return (
                        <article key={member.id} className="admin-project-teams-member-card">
                          <div className="admin-project-teams-member-main">
                            <span className="admin-project-teams-member-avatar" aria-hidden="true">
                              {avatarSrc ? (
                                <img
                                  src={avatarSrc}
                                  alt={displayName}
                                  onError={(event) => {
                                    event.currentTarget.src = DEFAULT_AVATAR_DATA_URI;
                                  }}
                                />
                              ) : (
                                getInitials(displayName)
                              )}
                            </span>
                            <div>
                              <h4>{displayName}</h4>
                              <p>{member.user?.email || 'No email'}</p>
                            </div>
                          </div>

                          <div className="admin-project-teams-member-meta">
                            <span className={`admin-project-teams-role ${roleClass}`}>{role}</span>
                            <span className="admin-project-teams-member-state">Active</span>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="admin-project-teams-empty">
              <p>Select a team from the left to manage members.</p>
            </div>
          )}
        </section>
      </div>
    </section>
  );
};
