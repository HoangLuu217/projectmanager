import { useEffect, useMemo, useState, type KeyboardEvent } from 'react';
import { useParams } from 'react-router-dom';
import { projectService, type Project, type ProjectMember } from '../services/project.service';
import {
  invitationService,
  InvitationStatus,
  type InvitationItem,
} from '../services/invitation.service';
import type { ProjectRole } from '../types/project';
import { userService, type UserSearchResult } from '../services/user.service';

type MemberMessageType = 'info' | 'success' | 'error';
type MembersTab = 'members' | 'invitations';
type InviteTarget = {
  email: string;
  full_name?: string;
  avatar_url?: string | null;
};

const getApiOrigin = (): string => {
  const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
  return apiBase.replace(/\/api\/?$/, '');
};

const resolveAvatarUrl = (avatarUrl?: string | null): string | null => {
  if (!avatarUrl) {
    return null;
  }

  if (/^(https?:)?\/\//i.test(avatarUrl) || avatarUrl.startsWith('data:') || avatarUrl.startsWith('blob:')) {
    return avatarUrl;
  }

  const apiOrigin = getApiOrigin();
  if (avatarUrl.startsWith('/')) {
    return `${apiOrigin}${avatarUrl}`;
  }

  return `${apiOrigin}/${avatarUrl}`;
};

const roleOptions: ProjectRole[] = ['viewer', 'developer', 'mentor', 'owner'];
const inviteRoleOptions: ProjectRole[] = ['viewer', 'developer', 'mentor'];

const buildRoleDraftMap = (memberData: ProjectMember[]): Record<number, ProjectRole> => {
  const draftMap: Record<number, ProjectRole> = {};
  memberData.forEach((member) => {
    draftMap[member.userId] = member.role;
  });
  return draftMap;
};

const isOwnerRole = (role: string | null | undefined): boolean => String(role || '').toLowerCase() === 'owner';

const formatRole = (role: string): string => role.charAt(0).toUpperCase() + role.slice(1);
const isValidEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const isActionableInvitation = (status: InvitationStatus): boolean =>
  status === InvitationStatus.PENDING || status === InvitationStatus.REQUESTED;

const maskEmail = (email: string): string => {
  const normalized = email.trim();
  const atIndex = normalized.indexOf('@');
  if (atIndex <= 1) {
    return normalized;
  }

  const local = normalized.slice(0, atIndex);
  const domain = normalized.slice(atIndex + 1);
  const [domainName, ...domainTail] = domain.split('.');
  const maskedLocal = `${local.slice(0, 2)}${'*'.repeat(Math.max(local.length - 2, 1))}`;
  const maskedDomain = domainName.length > 1 ? `${domainName[0]}${'*'.repeat(Math.max(domainName.length - 1, 1))}` : domainName;
  const suffix = domainTail.length ? `.${domainTail.join('.')}` : '';
  return `${maskedLocal}@${maskedDomain}${suffix}`;
};

export const ProjectMembersPage = () => {
  const { projectId } = useParams();
  const parsedProjectId = Number(projectId);

  const [project, setProject] = useState<Project | null>(null);
  const [members, setMembers] = useState<ProjectMember[]>([]);
  const [invitations, setInvitations] = useState<InvitationItem[]>([]);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingPermissions, setLoadingPermissions] = useState(true);
  const [loadingInvitations, setLoadingInvitations] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [memberMessage, setMemberMessage] = useState<string | null>(null);
  const [memberMessageType, setMemberMessageType] = useState<MemberMessageType>('info');
  const [activeTab, setActiveTab] = useState<MembersTab>('members');

  const [pendingRemovalMember, setPendingRemovalMember] = useState<ProjectMember | null>(null);
  const [pendingCancelInvitation, setPendingCancelInvitation] = useState<InvitationItem | null>(null);

  const [memberSearchQuery, setMemberSearchQuery] = useState('');

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newMemberQuery, setNewMemberQuery] = useState('');
  const [newMemberSearchResults, setNewMemberSearchResults] = useState<UserSearchResult[]>([]);
  const [newMemberSearchLoading, setNewMemberSearchLoading] = useState(false);
  const [selectedNewMember, setSelectedNewMember] = useState<UserSearchResult | null>(null);
  const [newMemberRole, setNewMemberRole] = useState<ProjectRole>('viewer');

  const [isInviteModalOpen, setIsInviteModalOpen] = useState(false);
  const [inviteQuery, setInviteQuery] = useState('');
  const [inviteRole, setInviteRole] = useState<ProjectRole>('developer');
  const [inviteSearchResults, setInviteSearchResults] = useState<UserSearchResult[]>([]);
  const [inviteSearchLoading, setInviteSearchLoading] = useState(false);
  const [selectedInvitees, setSelectedInvitees] = useState<InviteTarget[]>([]);

  const [addingMember, setAddingMember] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
  const [resendingInvitationId, setResendingInvitationId] = useState<number | null>(null);
  const [cancellingInvitationId, setCancellingInvitationId] = useState<number | null>(null);
  const [approvingInvitationId, setApprovingInvitationId] = useState<number | null>(null);
  const [rejectingInvitationId, setRejectingInvitationId] = useState<number | null>(null);
  const [copyingInviteLinks, setCopyingInviteLinks] = useState(false);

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

  useEffect(() => {
    const query = inviteQuery.trim();
    if (!isInviteModalOpen || query.length < 2) {
      setInviteSearchResults([]);
      setInviteSearchLoading(false);
      return;
    }

    let isMounted = true;
    const timer = window.setTimeout(async () => {
      try {
        setInviteSearchLoading(true);
        const users = await userService.searchUsers(query, 8);
        if (!isMounted) {
          return;
        }

        const existingMemberEmails = new Set(
          members
            .map((member) => (member.user?.email || member.email || '').trim().toLowerCase())
            .filter(Boolean),
        );
        const pendingInvitationEmails = new Set(
          invitations
            .filter((invitation) => isActionableInvitation(invitation.status))
            .map((invitation) => invitation.email.trim().toLowerCase()),
        );
        const selectedEmails = new Set(selectedInvitees.map((item) => item.email.trim().toLowerCase()));

        setInviteSearchResults(
          users.filter((user) => {
            const email = user.email.trim().toLowerCase();
            return !existingMemberEmails.has(email) && !pendingInvitationEmails.has(email) && !selectedEmails.has(email);
          }),
        );
      } catch {
        if (isMounted) {
          setInviteSearchResults([]);
        }
      } finally {
        if (isMounted) {
          setInviteSearchLoading(false);
        }
      }
    }, 250);

    return () => {
      isMounted = false;
      window.clearTimeout(timer);
    };
  }, [isInviteModalOpen, inviteQuery, members, invitations, selectedInvitees]);

  const addInvitee = (input: InviteTarget) => {
    const email = input.email.trim().toLowerCase();
    if (!isValidEmail(email)) {
      showMemberMessage('Invalid email format.', 'error');
      return;
    }

    const memberEmails = new Set(
      members
        .map((member) => (member.user?.email || member.email || '').trim().toLowerCase())
        .filter(Boolean),
    );
    if (memberEmails.has(email)) {
      showMemberMessage('This user is already a member.', 'error');
      return;
    }

    const pendingEmails = new Set(
      invitations
        .filter((invitation) => isActionableInvitation(invitation.status))
        .map((invitation) => invitation.email.trim().toLowerCase()),
    );
    if (pendingEmails.has(email)) {
      showMemberMessage('A pending invitation already exists for this email.', 'error');
      return;
    }

    setSelectedInvitees((prev) => {
      if (prev.some((item) => item.email.toLowerCase() === email)) {
        return prev;
      }
      return [...prev, { ...input, email }];
    });
    setInviteQuery('');
    setInviteSearchResults([]);
  };

  const removeInvitee = (email: string) => {
    const target = email.trim().toLowerCase();
    setSelectedInvitees((prev) => prev.filter((item) => item.email.toLowerCase() !== target));
  };

  const handleInviteInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Backspace' && !inviteQuery.trim() && selectedInvitees.length > 0) {
      event.preventDefault();
      const last = selectedInvitees[selectedInvitees.length - 1];
      if (last) {
        removeInvitee(last.email);
      }
      return;
    }

    if ((event.key === 'Enter' || event.key === ',') && inviteQuery.trim()) {
      event.preventDefault();
      if (inviteSearchResults.length > 0) {
        const first = inviteSearchResults[0];
        addInvitee({ email: first.email, full_name: first.full_name, avatar_url: first.avatar_url });
        return;
      }

      const token = inviteQuery.replace(',', '').trim();
      if (token) {
        addInvitee({ email: token });
      }
    }
  };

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

      const [projectData, memberData, permissionData, invitationData] = await Promise.all([
        projectService.getProjectById(parsedProjectId),
        projectService.getProjectMembers(parsedProjectId),
        projectService.getMyPermissions(parsedProjectId).catch(() => []),
        invitationService.getProjectInvitations(parsedProjectId).catch(() => []),
      ]);

      setProject(projectData);
      setMembers(memberData);
      setPermissions(permissionData);
      setInvitations(invitationData);
      setRoleDraftByUserId(buildRoleDraftMap(memberData));
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to load project members.';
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

  const resolveInvitationLink = (invitation: InvitationItem): string => {
    if (invitation.token) {
      return `${window.location.origin}/invite/${invitation.token}`;
    }
    if (invitation.invite_link) {
      return invitation.invite_link;
    }
    return '';
  };

  const copyTextToClipboard = async (text: string) => {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }

    const textArea = document.createElement('textarea');
    textArea.value = text;
    textArea.setAttribute('readonly', 'true');
    textArea.style.position = 'absolute';
    textArea.style.left = '-9999px';
    document.body.appendChild(textArea);
    textArea.select();
    document.execCommand('copy');
    document.body.removeChild(textArea);
  };

  const getMemberName = (member: ProjectMember) => {
    return member.user?.full_name || member.userName || member.user?.email || member.email || 'Unknown member';
  };

  const getMemberEmail = (member: ProjectMember) => {
    return member.user?.email || member.email || null;
  };

  const getMemberAvatar = (member: ProjectMember) => {
    return resolveAvatarUrl(member.user?.avatar_url || member.avatar_url || null);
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

  const refreshInvitations = async () => {
    try {
      setLoadingInvitations(true);
      const invitationData = await invitationService.getProjectInvitations(parsedProjectId);
      setInvitations(invitationData);
    } finally {
      setLoadingInvitations(false);
    }
  };

  const refreshRealtimeData = async () => {
    if (!Number.isFinite(parsedProjectId)) {
      return;
    }

    try {
      const [memberData, invitationData] = await Promise.all([
        projectService.getProjectMembers(parsedProjectId),
        invitationService.getProjectInvitations(parsedProjectId),
      ]);

      setMembers(memberData);
      setInvitations(invitationData);
      setRoleDraftByUserId((prev) => {
        const next: Record<number, ProjectRole> = {};
        memberData.forEach((member) => {
          next[member.userId] = prev[member.userId] ?? member.role;
        });
        return next;
      });
    } catch {
      // Silent refresh should not interrupt user flow.
    }
  };

  useEffect(() => {
    if (!canManageMembers || loading) {
      return;
    }

    const refreshOnFocus = () => {
      void refreshRealtimeData();
    };

    const refreshOnVisible = () => {
      if (document.visibilityState === 'visible') {
        void refreshRealtimeData();
      }
    };

    const intervalId = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        return;
      }
      void refreshRealtimeData();
    }, 6000);

    window.addEventListener('focus', refreshOnFocus);
    document.addEventListener('visibilitychange', refreshOnVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', refreshOnFocus);
      document.removeEventListener('visibilitychange', refreshOnVisible);
    };
  }, [canManageMembers, loading, parsedProjectId]);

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
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to add member.';
      showMemberMessage(message, 'error');
    } finally {
      setAddingMember(false);
    }
  };

  const handleSendInvite = async () => {
    if (selectedInvitees.length === 0) {
      showMemberMessage('Please select at least one user.', 'error');
      return;
    }

    try {
      setSendingInvite(true);
      clearMemberMessage();
      let successCount = 0;
      let failedCount = 0;

      for (const invitee of selectedInvitees) {
        try {
          await invitationService.inviteMember(parsedProjectId, {
            email: invitee.email,
            role: inviteRole,
          });
          successCount += 1;
        } catch {
          failedCount += 1;
        }
      }

      setInviteQuery('');
      setInviteSearchResults([]);
      setSelectedInvitees([]);
      setInviteRole('developer');
      setIsInviteModalOpen(false);
      await refreshInvitations();

      if (failedCount === 0) {
        showMemberMessage(`Sent ${successCount} invitation(s) successfully.`, 'success');
      } else {
        showMemberMessage(`Sent ${successCount} invitation(s), ${failedCount} failed.`, 'info');
      }
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to send invitation.';
      showMemberMessage(message, 'error');
    } finally {
      setSendingInvite(false);
    }
  };

  const handleCopyInviteLinkOnly = async () => {
    try {
      setCopyingInviteLinks(true);
      clearMemberMessage();
      const created = await invitationService.createProjectJoinLink(parsedProjectId, inviteRole);
      const link = created.link;
      await copyTextToClipboard(link);
      showMemberMessage('Copied project join link to clipboard.', 'success');
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to create/copy invite link.';
      showMemberMessage(message, 'error');
    } finally {
      setCopyingInviteLinks(false);
    }
  };

  const handleCopyInvitationLink = async (invitation: InvitationItem) => {
    try {
      const link = resolveInvitationLink(invitation);
      if (!link) {
        showMemberMessage('Invite link is unavailable for this invitation.', 'error');
        return;
      }

      await copyTextToClipboard(link);
      showMemberMessage('Invite link copied.', 'success');
    } catch {
      showMemberMessage('Unable to copy invite link.', 'error');
    }
  };

  const handleApproveInvitation = async (invitationId: number) => {
    try {
      setApprovingInvitationId(invitationId);
      clearMemberMessage();
      await invitationService.approveInvitation(invitationId);
      await Promise.all([refreshInvitations(), refreshMembers()]);
      showMemberMessage('Join request approved.', 'success');
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to approve join request.';
      showMemberMessage(message, 'error');
    } finally {
      setApprovingInvitationId(null);
    }
  };

  const handleRejectInvitation = async (invitationId: number) => {
    try {
      setRejectingInvitationId(invitationId);
      clearMemberMessage();
      await invitationService.rejectInvitation(invitationId);
      await refreshInvitations();
      showMemberMessage('Join request rejected.', 'success');
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to reject join request.';
      showMemberMessage(message, 'error');
    } finally {
      setRejectingInvitationId(null);
    }
  };

  const handleResendInvitation = async (invitationId: number) => {
    try {
      setResendingInvitationId(invitationId);
      clearMemberMessage();
      await invitationService.resendInvitation(invitationId);
      await refreshInvitations();
      showMemberMessage('Invitation resent.', 'success');
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to resend invitation.';
      showMemberMessage(message, 'error');
    } finally {
      setResendingInvitationId(null);
    }
  };

  const confirmCancelInvitation = async () => {
    if (!pendingCancelInvitation) {
      return;
    }

    try {
      setCancellingInvitationId(pendingCancelInvitation.id);
      clearMemberMessage();
      await invitationService.cancelInvitation(pendingCancelInvitation.id);
      await refreshInvitations();
      setPendingCancelInvitation(null);
      showMemberMessage('Invitation cancelled.', 'success');
    } catch (err: any) {
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to cancel invitation.';
      showMemberMessage(message, 'error');
    } finally {
      setCancellingInvitationId(null);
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
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to update member role.';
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
      const message = err?.response?.data?.error || err?.response?.data?.message || 'Unable to remove member.';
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
                <>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setIsAddModalOpen(true)}
                    disabled={loadingPermissions}
                  >
                    Add member
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => setIsInviteModalOpen(true)}
                    disabled={loadingPermissions}
                  >
                    Invite member
                  </button>
                </>
              ) : null}
            </div>
          </div>
          <p className="project-detail-hero__description">
            {project.name} currently has {members.length} member(s). Owners: {ownerCount}.
          </p>
        </div>
      </header>

      <section id="project-members" className="project-detail-panel project-detail-members">
        <div className="project-members-header" style={{ alignItems: 'flex-end' }}>
          <div className="project-detail-panel__header">
            <h2>People directory</h2>
            <p>Manage direct members and invitations for this project.</p>
          </div>

          <div className="project-members-search" style={{ display: 'flex', gap: 8, marginLeft: 'auto', width: 'auto', justifyContent: 'flex-end' }}>
            <button
              type="button"
              className={activeTab === 'members' ? 'btn btn-primary' : 'btn btn-secondary'}
              onClick={() => setActiveTab('members')}
            >
              Members
            </button>
            <button
              type="button"
              className={activeTab === 'invitations' ? 'btn btn-primary' : 'btn btn-secondary'}
              onClick={() => {
                setActiveTab('invitations');
                void refreshInvitations();
              }}
            >
              Invitations
            </button>
          </div>
        </div>

        {activeTab === 'members' ? (
          <>
            <div className="project-members-search" style={{ marginTop: 16 }}>
              <input
                type="text"
                className="input-field"
                placeholder="Search member by name, email, or role"
                value={memberSearchQuery}
                onChange={(event) => setMemberSearchQuery(event.target.value)}
              />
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
          </>
        ) : (
          <>
            {loadingInvitations ? <p>Loading invitations...</p> : null}
            {!loadingInvitations && invitations.length === 0 ? (
              <div className="empty-card">
                <p>No invitations yet.</p>
              </div>
            ) : null}
            {!loadingInvitations && invitations.length > 0 ? (
              <div className="project-member-list project-member-list--crud">
                <div className="project-member-list__header">
                  <span>Email</span>
                  <span>Role</span>
                  <span>Status</span>
                  <span>Actions</span>
                </div>
                {invitations.map((invitation) => (
                  <div className="project-member-row" key={invitation.id}>
                    <div className="project-member-cell project-member-cell--identity">
                      <div>
                        <strong>{maskEmail(invitation.email)}</strong>
                        <p>Created {new Date(invitation.created_at).toLocaleString()}</p>
                      </div>
                    </div>
                    <span className="role-pill">{formatRole(invitation.role)}</span>
                    <span className="role-pill">{invitation.status}</span>
                    <div className="project-member-row__actions project-member-row__actions--compact">
                      {invitation.status === InvitationStatus.PENDING ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-secondary"
                            onClick={() => void handleResendInvitation(invitation.id)}
                            disabled={resendingInvitationId === invitation.id}
                          >
                            {resendingInvitationId === invitation.id ? 'Resending...' : 'Resend'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => setPendingCancelInvitation(invitation)}
                            disabled={cancellingInvitationId === invitation.id}
                          >
                            {cancellingInvitationId === invitation.id ? 'Cancelling...' : 'Cancel'}
                          </button>
                        </>
                      ) : invitation.status === InvitationStatus.REQUESTED ? (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={() => void handleApproveInvitation(invitation.id)}
                            disabled={approvingInvitationId === invitation.id}
                          >
                            {approvingInvitationId === invitation.id ? 'Approving...' : 'Approve'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-danger"
                            onClick={() => void handleRejectInvitation(invitation.id)}
                            disabled={rejectingInvitationId === invitation.id}
                          >
                            {rejectingInvitationId === invitation.id ? 'Rejecting...' : 'Reject'}
                          </button>
                        </>
                      ) : (
                        <span className="helper-text">No actions</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : null}
          </>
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
                        {resolveAvatarUrl(user.avatar_url) ? (
                          <img src={resolveAvatarUrl(user.avatar_url) || ''} alt={user.full_name || user.email} className="project-member-avatar" />
                        ) : (
                          <span className="project-member-avatar">
                            {(user.full_name || user.email).trim().charAt(0).toUpperCase() || '?'}
                          </span>
                        )}
                        <span>
                          <strong>{user.full_name || user.email}</strong>
                          <small>{maskEmail(user.email)}</small>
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

      {isInviteModalOpen ? (
        <div className="modal-overlay" onClick={() => setIsInviteModalOpen(false)}>
          <div className="project-setting-modal project-setting-modal--invite" onClick={(event) => event.stopPropagation()}>
            <div className="project-setting-modal__header">
              <h2>Invite member</h2>
              <button type="button" className="icon-button project-setting-modal__close" onClick={() => setIsInviteModalOpen(false)}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>

            <div className="project-setting-modal__content project-setting-modal__content--invite">
              <p className="project-setting-modal__lead">Invite teammates by email or share a secure join link.</p>

              <div className="project-setting-section project-member-search-modal">
                <label className="form-field">
                  <span>Email</span>
                  <div className="invite-chip-input-wrap input-field">
                    {selectedInvitees.map((invitee) => (
                      <span key={invitee.email} className="invite-chip">
                        {resolveAvatarUrl(invitee.avatar_url) ? (
                          <img src={resolveAvatarUrl(invitee.avatar_url) || ''} alt={invitee.full_name || invitee.email} className="project-member-avatar" />
                        ) : (
                          <span className="project-member-avatar">{(invitee.full_name || invitee.email).trim().charAt(0).toUpperCase() || '?'}</span>
                        )}
                        <span>{invitee.full_name || maskEmail(invitee.email)}</span>
                        <button type="button" onClick={() => removeInvitee(invitee.email)} aria-label="Remove invitee">
                          <i className="bi bi-x" aria-hidden="true" />
                        </button>
                      </span>
                    ))}
                    <input
                      type="email"
                      className="invite-chip-input"
                      placeholder={selectedInvitees.length ? 'Add more people...' : 'Search name or type email'}
                      value={inviteQuery}
                      onChange={(event) => setInviteQuery(event.target.value)}
                      onKeyDown={handleInviteInputKeyDown}
                    />
                  </div>
                </label>

                {inviteSearchLoading ? <p className="helper-text">Searching users...</p> : null}

                {inviteSearchResults.length > 0 ? (
                  <div className="project-member-search-modal__results">
                    {inviteSearchResults.map((user) => (
                      <button
                        type="button"
                        key={user.id}
                        className="project-member-search-modal__item"
                        onClick={() => {
                          addInvitee({ email: user.email, full_name: user.full_name, avatar_url: user.avatar_url });
                        }}
                      >
                        {resolveAvatarUrl(user.avatar_url) ? (
                          <img src={resolveAvatarUrl(user.avatar_url) || ''} alt={user.full_name || user.email} className="project-member-avatar" />
                        ) : (
                          <span className="project-member-avatar">
                            {(user.full_name || user.email).trim().charAt(0).toUpperCase() || '?'}
                          </span>
                        )}
                        <span>
                          <strong>{user.full_name || user.email}</strong>
                          <small>{maskEmail(user.email)}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : null}

                {selectedInvitees.length > 0 ? <p className="helper-text">Selected {selectedInvitees.length} invitee(s).</p> : null}
              </div>

              <div className="project-setting-section">
                <label className="form-field">
                  <span>Role</span>
                  <select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as ProjectRole)}>
                    {inviteRoleOptions.map((role) => (
                      <option key={role} value={role}>
                        {formatRole(role)}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="helper-text">Selected role applies to invited users and join requests from copied link.</p>
              </div>

              <div className="project-detail-token-actions project-detail-token-actions--invite">
                <div className="project-detail-token-actions__left">
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void handleCopyInviteLinkOnly()}
                    disabled={copyingInviteLinks || sendingInvite}
                  >
                    {copyingInviteLinks ? 'Copying...' : 'Copy link'}
                  </button>
                </div>
                <div className="project-detail-token-actions__right">
                  <button type="button" className="btn btn-secondary" onClick={() => setIsInviteModalOpen(false)} disabled={sendingInvite}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void handleSendInvite()}
                    disabled={sendingInvite || selectedInvitees.length === 0}
                  >
                    {sendingInvite ? 'Sending...' : 'Send invites'}
                  </button>
                </div>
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

            <p className="notification-modal__content">Remove {getMemberName(pendingRemovalMember)} from this project?</p>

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

      {pendingCancelInvitation ? (
        <div className="modal-overlay" onClick={() => setPendingCancelInvitation(null)}>
          <div className="notification-modal notification-modal--simple" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Cancel invitation</h3>
              <button type="button" className="icon-button" onClick={() => setPendingCancelInvitation(null)}>
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>

            <p className="notification-modal__content">Cancel invitation for {maskEmail(pendingCancelInvitation.email)}?</p>

            <div className="notification-modal__actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setPendingCancelInvitation(null)}
                disabled={cancellingInvitationId === pendingCancelInvitation.id}
              >
                Keep
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => void confirmCancelInvitation()}
                disabled={cancellingInvitationId === pendingCancelInvitation.id}
              >
                {cancellingInvitationId === pendingCancelInvitation.id ? 'Cancelling...' : 'Cancel invite'}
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
