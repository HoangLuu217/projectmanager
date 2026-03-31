import { useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { projectService, type Project, type ProjectMember } from '../services/project.service';
import type { ProjectRole } from '../types/project';
import { userService, type UserSearchResult } from '../services/user.service';

type MemberMessageType = 'info' | 'success' | 'error';
const roleOptions: ProjectRole[] = ['viewer', 'developer', 'mentor', 'owner'];

const buildRoleDraftMap = (memberData: ProjectMember[]): Record<number, ProjectRole> => {
  const draftMap: Record<number, ProjectRole> = {};
  memberData.forEach((member) => {
    draftMap[member.userId] = member.role;
  });
  return draftMap;
};

const isOwnerRole = (role: string | null | undefined): boolean => String(role || '').toLowerCase() === 'owner';

export const ProjectMembersPage = () => {
  const { projectId } = useParams();
  const parsedProjectId = Number(projectId);

  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingPermissions, setLoadingPermissions] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [memberMessage, setMemberMessage] = useState<string | null>(null);
  const [memberMessageType, setMemberMessageType] = useState<MemberMessageType>('info');
  const [pendingRemovalMember, setPendingRemovalMember] = useState<ProjectMember | null>(null);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newMemberQuery, setNewMemberQuery] = useState('');
  const [newMemberSearchResults, setNewMemberSearchResults] = useState<UserSearchResult[]>([]);
  const [newMemberSearchLoading, setNewMemberSearchLoading] = useState(false);
  const [selectedNewMember, setSelectedNewMember] = useState<UserSearchResult | null>(null);
  const [newMemberRole, setNewMemberRole] = useState<ProjectRole>('viewer');
  const [addingMember, setAddingMember] = useState(false);
  const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);
  const [removingUserId, setRemovingUserId] = useState<number | null>(null);
  const [roleDraftByUserId, setRoleDraftByUserId] = useState<Record<number, ProjectRole>>({});

  useEffect(() => {
    void loadData();
  }, [parsedProjectId]);

  useEffect(() => {
    const query = newMemberQuery.trim();
    if (!isAddModalOpen || query.length < 2) {
      setNewMemberSearchResults([]);
      setNewMemberSearchLoading(false);
      return;
    }

    let isMounted = true;
    const timer = window.setTimeout(async () => {
      try {
        setNewMemberSearchLoading(true);
        const users = await userService.searchUsers(query, 8);
        if (!isMounted) {
          return;
        }

        const existingIds = new Set(members.map((member) => member.userId));
        setNewMemberSearchResults(users.filter((user) => !existingIds.has(user.id)));
      } catch {
        if (isMounted) {
          setNewMemberSearchResults([]);
        }
      } finally {
        if (isMounted) {
          setNewMemberSearchLoading(false);
        }
      }
    }, 250);

    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, [isAddModalOpen, newMemberQuery, members]);

  const loadData = async () => {
    try {
      if (!Number.isFinite(parsedProjectId)) {
        setError('Invalid project id.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      setMemberMessage(null);

      const [projectData, memberData, permissionData] = await Promise.all([
        projectService.getProjectById(parsedProjectId),
        projectService.getProjectMembers(parsedProjectId),
        projectService.getMyPermissions(parsedProjectId).catch(() => []),
      ]);

      setProject(projectData);
      setMembers(memberData);
      setPermissions(permissionData);
      setRoleDraftByUserId(buildRoleDraftMap(memberData));
    } catch (err: any) {
      const message = err?.response?.data?.error || 'Unable to load project members.';
      setError(message);
    } finally {
      setLoading(false);
      setLoadingPermissions(false);
    }
  };

  const ownerCount = members.filter((member) => isOwnerRole(member.role)).length;

  const showMemberMessage = (message: string, type: MemberMessageType = 'info') => {
    setMemberMessage(message);
    setMemberMessageType(type);
  };

  const clearMemberMessage = () => {
    setMemberMessage(null);
    setMemberMessageType('info');
  };

  const getMemberName = (member: ProjectMember) => {
    return member.user?.full_name || member.userName || member.user?.email || member.email || 'Unknown member';
  };

  const getMemberEmail = (member: ProjectMember) => {
    return member.user?.email || member.email || null;
  };

  const getMemberAvatar = (member: ProjectMember) => {
    return member.user?.avatar_url || member.avatar_url || null;
  };

  const canManageMembers =
    permissions.includes('MANAGE_MEMBER') || permissions.includes('MANAGE_PERMISSIONS') || permissions.includes('MANAGE_PROJECT');

  const filteredMembers = useMemo(() => {
    const query = memberSearchQuery.trim().toLowerCase();
    if (!query) {
      return members;
    }

    return members.filter((member) => {
      const name = getMemberName(member).toLowerCase();
      const email = (getMemberEmail(member) || '').toLowerCase();
      const role = String(member.role || '').toLowerCase();
      return name.includes(query) || email.includes(query) || role.includes(query);
    });
  }, [members, memberSearchQuery]);

  const refreshMembers = async () => {
    const memberData = await projectService.getProjectMembers(parsedProjectId);
    setMembers(memberData);
    setRoleDraftByUserId(buildRoleDraftMap(memberData));
  };

  const handleAddMember = async () => {
    if (!selectedNewMember) {
      showMemberMessage('Please select a user by name or email.', 'error');
      return;
    }

    try {
      setAddingMember(true);
      clearMemberMessage();
      await projectService.addProjectMember(parsedProjectId, {
        user_id: selectedNewMember.id,
        role: newMemberRole,
      });
      setNewMemberQuery('');
      setSelectedNewMember(null);
      setNewMemberSearchResults([]);
      setNewMemberRole('viewer');
      await refreshMembers();
      showMemberMessage('Member added successfully.', 'success');
      setIsAddModalOpen(false);
    } catch (err: any) {
      const message = err?.response?.data?.error || 'Unable to add member.';
      showMemberMessage(message, 'error');
    } finally {
      setAddingMember(false);
    }
  };

  const handleUpdateRole = async (member: ProjectMember) => {
    const nextRole = roleDraftByUserId[member.userId] || member.role;
    try {
      setUpdatingUserId(member.userId);
      clearMemberMessage();
      await projectService.updateProjectMemberRole(parsedProjectId, member.userId, { role: nextRole });
      await refreshMembers();
      showMemberMessage('Member role updated.', 'success');
    } catch (err: any) {
      const message = err?.response?.data?.error || 'Unable to update member role.';
      showMemberMessage(message, 'error');
    } finally {
      setUpdatingUserId(null);
    }
  };

  const handleRemoveMember = (member: ProjectMember) => {
    if (isOwnerRole(member.role)) {
      showMemberMessage('Owners cannot be removed from the project.', 'error');
      return;
    }
    setPendingRemovalMember(member);
  };

  const confirmRemoveMember = async () => {
    if (!pendingRemovalMember) {
      return;
    }

    if (isOwnerRole(pendingRemovalMember.role)) {
      showMemberMessage('Owners cannot be removed from the project.', 'error');
      setPendingRemovalMember(null);
      return;
    }

    try {
      setRemovingUserId(pendingRemovalMember.userId);
      clearMemberMessage();
      await projectService.removeProjectMember(parsedProjectId, pendingRemovalMember.userId);
      await refreshMembers();
      showMemberMessage('Member removed from project.', 'success');
      setPendingRemovalMember(null);
    } catch (err: any) {
      const message = err?.response?.data?.error || 'Unable to remove member.';
      showMemberMessage(message, 'error');
    } finally {
      setRemovingUserId(null);
    }
  };

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading project members...</p>
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="page-shell">
        <p className="error-text">{error ?? 'Project not found.'}</p>
        <button type="button" className="btn btn-secondary" onClick={() => void loadData()}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <section className="project-detail-shell project-overview-page">
      <header className="project-detail-hero">
        <div className="project-detail-hero__content">
          <div className="project-detail-hero__title-row">
            <div className="project-detail-hero__title">
              <p className="project-detail-hero__eyebrow">Project management</p>
              <h1>Members</h1>
            </div>
            <div className="project-detail-hero__actions">
              {canManageMembers ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setIsAddModalOpen(true)}
                  disabled={loadingPermissions}
                >
                  Add member
                </button>
              ) : null}
            </div>
          </div>
          <p className="project-detail-hero__description">
            {project.name} currently has {members.length} member(s). Owners: {ownerCount}.
          </p>
        </div>
      </header>

      <section id="project-members" className="project-detail-panel project-detail-members">
        <div className="project-members-header">
          <div className="project-detail-panel__header">
            <h2>People directory</h2>
            <p>{members.length} people currently assigned to this project.</p>
          </div>

          <div className="project-members-search">
            <input
              type="text"
              className="input-field"
              placeholder="Search member by name, email, or role"
              value={memberSearchQuery}
              onChange={(event) => setMemberSearchQuery(event.target.value)}
            />
          </div>
        </div>

        {members.length === 0 ? (
          <div className="empty-card">
            <p>No members found.</p>
          </div>
        ) : filteredMembers.length === 0 ? (
          <div className="empty-card">
            <p>No members match your search.</p>
          </div>
        ) : (
          <div className="project-member-list project-member-list--crud">
            <div className="project-member-list__header">
              <span>Member</span>
              <span>Role</span>
              <span>Joined</span>
              <span>Actions</span>
            </div>
            {filteredMembers.map((member) => (
              <div className="project-member-row" key={member.id}>
                <div className="project-member-cell project-member-cell--identity">
                  {getMemberAvatar(member) ? (
                    <img className="project-member-avatar" src={getMemberAvatar(member) || ''} alt={getMemberName(member)} />
                  ) : (
                    <span className="project-member-avatar">{getMemberName(member).trim().charAt(0).toUpperCase() || '?'}</span>
                  )}
                  <div>
                    <strong>{getMemberName(member)}</strong>
                    {getMemberEmail(member) ? <p>{getMemberEmail(member)}</p> : null}
                  </div>
                </div>
                <span className="role-pill">{member.role}</span>
                <span>{new Date(member.joinedAt).toLocaleString()}</span>
                <div className="project-member-row__actions">
                  {canManageMembers ? (
                    <>
                      <select
                        className="input-field"
                        value={roleDraftByUserId[member.userId] || member.role}
                        onChange={(event) =>
                          setRoleDraftByUserId((prev) => ({
                            ...prev,
                            [member.userId]: event.target.value as ProjectRole,
                          }))
                        }
                      >
                        {roleOptions.map((role) => (
                          <option key={role} value={role}>
                            {role}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => void handleUpdateRole(member)}
                        disabled={updatingUserId === member.userId}
                      >
                        {updatingUserId === member.userId ? 'Saving...' : 'Save'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger"
                        onClick={() => handleRemoveMember(member)}
                        disabled={isOwnerRole(member.role) || removingUserId === member.userId}
                        title={isOwnerRole(member.role) ? 'Owners cannot be removed' : ''}
                      >
                        {removingUserId === member.userId ? 'Removing...' : 'Remove'}
                      </button>
                    </>
                  ) : (
                    <span className="helper-text">No permission</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {isAddModalOpen ? (
        <div className="modal-overlay" onClick={() => setIsAddModalOpen(false)}>
          <div className="project-setting-modal" onClick={(event) => event.stopPropagation()}>
            <div className="project-setting-modal__header">
              <h2>Add project member</h2>
              <button type="button" className="icon-button project-setting-modal__close" onClick={() => setIsAddModalOpen(false)}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>

            <div className="project-setting-modal__content">
              <p className="muted">Enter name or email, then choose a user to add into this project.</p>

              <div className="project-member-search-modal">
                <input
                  type="text"
                  className="input-field"
                  placeholder="Search by name or email"
                  value={newMemberQuery}
                  onChange={(event) => {
                    setNewMemberQuery(event.target.value);
                    setSelectedNewMember(null);
                  }}
                />
                {newMemberSearchLoading ? <p className="helper-text">Searching users...</p> : null}

                {newMemberSearchResults.length > 0 ? (
                  <div className="project-member-search-modal__results">
                    {newMemberSearchResults.map((user) => (
                      <button
                        type="button"
                        key={user.id}
                        className="project-member-search-modal__item"
                        onClick={() => {
                          setSelectedNewMember(user);
                          setNewMemberQuery(`${user.full_name || user.email} (${user.email})`);
                          setNewMemberSearchResults([]);
                        }}
                      >
                        {user.avatar_url ? (
                          <img src={user.avatar_url} alt={user.full_name || user.email} className="project-member-avatar" />
                        ) : (
                          <span className="project-member-avatar">
                            {(user.full_name || user.email).trim().charAt(0).toUpperCase() || '?'}
                          </span>
                        )}
                        <span>
                          <strong>{user.full_name || user.email}</strong>
                          <small>{user.email}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <label className="form-field">
                <span>Role</span>
                <select value={newMemberRole} onChange={(event) => setNewMemberRole(event.target.value as ProjectRole)}>
                  {roleOptions.map((role) => (
                    <option key={role} value={role}>
                      {role}
                    </option>
                  ))}
                </select>
              </label>

              <div className="project-detail-token-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setIsAddModalOpen(false)} disabled={addingMember}>
                  Cancel
                </button>
                <button type="button" className="btn btn-primary" onClick={() => void handleAddMember()} disabled={addingMember}>
                  {addingMember ? 'Adding...' : 'Add member'}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {pendingRemovalMember ? (
        <div className="modal-overlay" onClick={() => setPendingRemovalMember(null)}>
          <div className="notification-modal notification-modal--simple" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Confirm member removal</h3>
              <button type="button" className="icon-button" onClick={() => setPendingRemovalMember(null)}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>

            <p className="notification-modal__content">
              Remove {getMemberName(pendingRemovalMember)} from this project?
            </p>

            <div className="notification-modal__actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPendingRemovalMember(null)}
                disabled={removingUserId === pendingRemovalMember.userId}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void confirmRemoveMember()}
                disabled={removingUserId === pendingRemovalMember.userId}
              >
                {removingUserId === pendingRemovalMember.userId ? 'Removing...' : 'Remove'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {memberMessage ? (
        <div className="modal-overlay" onClick={clearMemberMessage}>
          <div className="notification-modal notification-modal--simple" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>{memberMessageType === 'error' ? 'Action failed' : 'Notification'}</h3>
              <button type="button" className="icon-button" onClick={clearMemberMessage}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>

            <div className={memberMessageType === 'error' ? 'error-banner' : 'info-banner'}>{memberMessage}</div>

            <div className="notification-modal__actions">
              <button type="button" className="btn btn-primary" onClick={clearMemberMessage}>
                OK
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
};
