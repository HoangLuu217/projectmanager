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
  const [newTeamName, setNewTeamName] = useState('');
  const [selectedUserId, setSelectedUserId] = useState<number | ''>('');
  const [loading, setLoading] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [teamQuery, setTeamQuery] = useState('');
  const [teamFilter, setTeamFilter] = useState<TeamFilter>('all');
  const [teamPendingDelete, setTeamPendingDelete] = useState<Team | null>(null);
  const [editingTeamId, setEditingTeamId] = useState<number | null>(null);
  const [editingTeamName, setEditingTeamName] = useState('');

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

  const availableMembers = useMemo(() => {
    if (!selectedTeamId) {
      return [];
    }

    const activeIds = new Set(selectedTeamMembers.map((member) => member.user_id));
    return projectMembers.filter((member) => !activeIds.has(member.userId));
  }, [projectMembers, selectedTeamId, selectedTeamMembers]);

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

  const handleCreateTeam = async () => {
    const name = newTeamName.trim();
    if (!name) {
      setNotice('Please enter team name.');
      return;
    }

    try {
      setActionBusy(true);
      setNotice(null);
      const created = await teamService.createAdminTeam(numericProjectId, name);
      setTeams((prev) => [created, ...prev]);
      setTeamMembersMap((prev) => ({ ...prev, [created.id]: [] }));
      setSelectedTeamId(created.id);
      setNewTeamName('');
      setNotice('Team created successfully.');
    } catch (actionError: unknown) {
      setNotice(getErrorMessage(actionError, 'Unable to create team.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteTeam = async (team: Team) => {
    try {
      setActionBusy(true);
      setNotice(null);
      await teamService.deleteAdminTeam(numericProjectId, team.id);
      setTeams((prev) => prev.filter((item) => item.id !== team.id));
      setTeamMembersMap((prev) => {
        const next = { ...prev };
        delete next[team.id];
        return next;
      });
      setSelectedTeamId((prev) => (prev === team.id ? null : prev));
      setTeamPendingDelete(null);
      setNotice('Team deleted.');
    } catch (actionError: unknown) {
      setNotice(getErrorMessage(actionError, 'Unable to delete team.'));
    } finally {
      setActionBusy(false);
    }
  };

  const startRenameTeam = (team: Team) => {
    setEditingTeamId(team.id);
    setEditingTeamName(team.name);
  };

  const cancelRenameTeam = () => {
    setEditingTeamId(null);
    setEditingTeamName('');
  };

  const saveRenameTeam = async (team: Team) => {
    const nextName = editingTeamName.trim();

    if (!nextName) {
      setNotice('Team name cannot be empty.');
      return;
    }

    if (nextName === team.name) {
      cancelRenameTeam();
      return;
    }

    try {
      setActionBusy(true);
      setNotice(null);
      const updated = await teamService.updateAdminTeam(numericProjectId, team.id, nextName);
      setTeams((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      cancelRenameTeam();
      setNotice('Team renamed successfully.');
    } catch (actionError: unknown) {
      setNotice(getErrorMessage(actionError, 'Unable to rename team.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleAddMember = async () => {
    if (!selectedTeamId || !selectedUserId) {
      setNotice('Please select a user to add.');
      return;
    }

    try {
      setActionBusy(true);
      setNotice(null);
      await teamService.addAdminTeamMember(numericProjectId, selectedTeamId, Number(selectedUserId));
      await loadTeamMembers(selectedTeamId);
      setSelectedUserId('');
      setNotice('Member added successfully.');
    } catch (actionError: unknown) {
      setNotice(getErrorMessage(actionError, 'Unable to add member.'));
    } finally {
      setActionBusy(false);
    }
  };

  const handleRemoveMember = async (userId: number) => {
    if (!selectedTeamId) {
      return;
    }

    try {
      setActionBusy(true);
      setNotice(null);
      await teamService.removeAdminTeamMember(numericProjectId, selectedTeamId, userId);
      await loadTeamMembers(selectedTeamId);
      setNotice('Member removed.');
    } catch (actionError: unknown) {
      setNotice(getErrorMessage(actionError, 'Unable to remove member.'));
    } finally {
      setActionBusy(false);
    }
  };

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
      {notice ? <div className="admin-project-teams-alert is-notice">{notice}</div> : null}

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
          <div className="admin-project-teams-create">
            <h3>Create Team</h3>
            <div className="admin-project-teams-create-row">
              <input
                value={newTeamName}
                onChange={(event) => setNewTeamName(event.target.value)}
                placeholder="New team name"
                disabled={actionBusy || loading}
              />
              <button type="button" onClick={() => void handleCreateTeam()} disabled={actionBusy || loading}>
                Add
              </button>
            </div>
          </div>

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
                const canDelete = memberCount === 0;
                const isEditing = editingTeamId === team.id;
                return (
                  <li key={team.id} className={selectedTeamId === team.id ? 'is-active' : ''}>
                    {isEditing ? (
                      <div className="admin-project-teams-rename-row">
                        <input
                          value={editingTeamName}
                          onChange={(event) => setEditingTeamName(event.target.value)}
                          className="admin-project-teams-rename-input"
                          disabled={actionBusy}
                          autoFocus
                          onKeyDown={(event) => {
                            if (event.key === 'Enter') {
                              event.preventDefault();
                              void saveRenameTeam(team);
                            }
                            if (event.key === 'Escape') {
                              event.preventDefault();
                              cancelRenameTeam();
                            }
                          }}
                        />
                        <div className="admin-project-teams-rename-actions">
                          <button
                            type="button"
                            className="admin-project-teams-rename-save"
                            onClick={() => void saveRenameTeam(team)}
                            disabled={actionBusy}
                          >
                            <i className="bi bi-check-lg" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            className="admin-project-teams-rename-cancel"
                            onClick={cancelRenameTeam}
                            disabled={actionBusy}
                          >
                            <i className="bi bi-x-lg" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button type="button" className="admin-project-teams-select" onClick={() => setSelectedTeamId(team.id)}>
                        <strong>{team.name}</strong>
                        <span>{memberCount} members</span>
                        <span className={`admin-project-teams-status ${isActive ? 'is-active' : 'is-inactive'}`}>
                          {isActive ? 'Active' : 'Inactive'}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      className="admin-project-teams-edit"
                      onClick={() => startRenameTeam(team)}
                      disabled={actionBusy || loading || isEditing}
                      title="Rename team"
                    >
                      <i className="bi bi-pencil" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="admin-project-teams-delete"
                      onClick={() => setTeamPendingDelete(team)}
                      disabled={actionBusy || loading || !canDelete || isEditing}
                      title={canDelete ? 'Delete team' : 'Only empty team can be deleted'}
                    >
                      <i className="bi bi-trash" aria-hidden="true" />
                      <span>Delete</span>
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

              <div className="admin-project-teams-add-member">
                <select
                  value={selectedUserId}
                  onChange={(event) => setSelectedUserId(event.target.value ? Number(event.target.value) : '')}
                  disabled={actionBusy || loading || availableMembers.length === 0}
                >
                  <option value="">Select project member</option>
                  {availableMembers.map((member) => (
                    <option key={member.userId} value={member.userId}>
                      {getDisplayName(member)} ({member.role})
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => void handleAddMember()}
                  disabled={actionBusy || loading || !selectedUserId}
                >
                  Add member
                </button>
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

                          <button
                            type="button"
                            className="btn btn-outline-danger btn-sm admin-project-teams-member-remove"
                            onClick={() => void handleRemoveMember(member.user_id)}
                            disabled={actionBusy || loading}
                          >
                            <i className="bi bi-person-dash" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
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

      {teamPendingDelete ? (
        <div className="admin-project-teams-modal-backdrop" role="dialog" aria-modal="true" aria-label="Delete team confirmation">
          <div className="admin-project-teams-modal">
            <h3>Delete team?</h3>
            <p>
              Are you sure you want to delete <strong>{teamPendingDelete.name}</strong>? This action cannot be undone.
            </p>
            <div className="admin-project-teams-modal-actions">
              <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setTeamPendingDelete(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={actionBusy}
                onClick={() => void handleDeleteTeam(teamPendingDelete)}
              >
                Delete team
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
