import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { projectService, type ProjectMember } from '../services/project.service';
import { userService, type UserInfo } from '../services/user.service';
import { useAuth } from '../auth/AuthContext';
import {
  teamService,
  type Team,
  type TeamMember,
} from '../services/team.service';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeTeamRealtime,
} from '../services/team-realtime-socket.service';
import { resolveAvatarUrl } from '../utils/avatar';
import '../styles/team.css';

const ROLE_TONE: Record<string, 'owner' | 'mentor' | 'developer' | 'viewer' | 'default'> = {
  owner: 'owner',
  mentor: 'mentor',
  developer: 'developer',
  viewer: 'viewer',
};

const DEFAULT_AVATAR_DATA_URI =
  'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="%23e5e7eb"/><circle cx="32" cy="24" r="12" fill="%2394a3b8"/><path d="M12 56c2-10 10-16 20-16s18 6 20 16" fill="%2394a3b8"/></svg>';

const fadeInUp = {
  initial: { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -10 },
};

const sectionTransition = {
  duration: 0.24,
  ease: 'easeOut' as const,
};

export const TeamDetailPage = () => {
  const { projectId, teamId } = useParams();
  const navigate = useNavigate();
  const { accessToken } = useAuth();
  const parsedProjectId = Number(projectId);
  const parsedTeamId = Number(teamId);

  const [user, setUser] = useState<UserInfo | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [projectMembers, setProjectMembers] = useState<ProjectMember[]>([]);
  const [occupiedMemberUserIds, setOccupiedMemberUserIds] = useState<number[]>([]);
  const [removingUserId, setRemovingUserId] = useState<number | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<number | null>(null);
  const [confirmDeleteTeam, setConfirmDeleteTeam] = useState(false);
  const [confirmLeaveTeam, setConfirmLeaveTeam] = useState(false);
  const [leaveSuccessorUserId, setLeaveSuccessorUserId] = useState<number | null>(null);
  const [deletingTeam, setDeletingTeam] = useState(false);
  const [leavingTeam, setLeavingTeam] = useState(false);
  const [isRenameTeamModalOpen, setIsRenameTeamModalOpen] = useState(false);
  const [renamingTeam, setRenamingTeam] = useState(false);
  const [renameTeamValue, setRenameTeamValue] = useState('');
  const [addMemberNotice, setAddMemberNotice] = useState<string | null>(null);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [memberTableSearchQuery, setMemberTableSearchQuery] = useState('');
  const [addMemberRoleFilter, setAddMemberRoleFilter] = useState<'all' | 'mentor' | 'developer' | 'viewer'>('all');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'all' | 'owner' | 'mentor' | 'developer' | 'viewer'>('all');
  const [selectedProjectMember, setSelectedProjectMember] = useState<ProjectMember | null>(null);
  const [addingMember, setAddingMember] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loadRequestSeqRef = useRef(0);
  const actionMenuRef = useRef<HTMLDivElement | null>(null);
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);

  const canManageTeam = useMemo(() => {
    if (!user) {
      return false;
    }

    return projectMembers.some(
      (projectMember) =>
        projectMember.userId === user.id &&
        ['owner', 'mentor'].includes(String(projectMember.role || '').toLowerCase()),
    );
  }, [projectMembers, user]);

  const currentUserProjectRole = useMemo(() => {
    if (!user) {
      return '';
    }

    const membership = projectMembers.find((projectMember) => projectMember.userId === user.id);
    return String(membership?.role || '').toLowerCase();
  }, [projectMembers, user]);

  const canDeleteTeam = currentUserProjectRole === 'owner';
  const isOwnerProject = currentUserProjectRole === 'owner';

  const isCurrentUserInTeam = useMemo(() => {
    if (!user) {
      return false;
    }

    return members.some((member) => member.user_id === user.id);
  }, [members, user]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setTeam(null);
    setMembers([]);
    setProjectMembers([]);
    setOccupiedMemberUserIds([]);
    loadRequestSeqRef.current += 1;
  }, [parsedProjectId, parsedTeamId]);

  useEffect(() => {
    void loadData();
  }, [parsedProjectId, parsedTeamId]);

  useEffect(() => {
    if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId) || !accessToken) {
      return;
    }

    connectTeamRealtimeSocket(accessToken);

    const off = subscribeTeamRealtime(parsedTeamId, () => {
      void teamService.getTeamMembers(parsedProjectId, parsedTeamId).then((data) => setMembers(data));
    });

    return () => {
      off();
      disconnectTeamRealtimeSocket();
    };
  }, [accessToken, parsedProjectId, parsedTeamId]);

  const loadData = async () => {
    const requestSeq = ++loadRequestSeqRef.current;

    try {
      if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
        setError('Invalid project/team id.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      const [currentUser, teams, teamMembers, membersOfProject] = await Promise.all([
        userService.getCurrentUser(),
        teamService.getTeamsByProject(parsedProjectId),
        teamService.getTeamMembers(parsedProjectId, parsedTeamId),
        projectService.getProjectMembers(parsedProjectId),
      ]);

      if (requestSeq !== loadRequestSeqRef.current) {
        return;
      }

      setUser(currentUser);
      const currentTeam = teams.find((item) => item.id === parsedTeamId) ?? null;
      setTeam(currentTeam);
      setMembers(teamMembers);
      setProjectMembers(membersOfProject);
      
      // Store current team context for sprint creation
      if (currentTeam) {
        sessionStorage.setItem(`currentTeam-project-${parsedProjectId}`, JSON.stringify({
          id: parsedTeamId,
          name: currentTeam.name,
          timestamp: Date.now()
        }));
      }

      const requesterCanManage = membersOfProject.some(
        (projectMember) =>
          projectMember.userId === currentUser.id &&
          ['owner', 'mentor'].includes(String(projectMember.role || '').toLowerCase()),
      );

      if (requesterCanManage) {
        try {
          const occupiedUserIds = await teamService.getOccupiedMemberUserIds(parsedProjectId, parsedTeamId);

          if (requestSeq !== loadRequestSeqRef.current) {
            return;
          }

          setOccupiedMemberUserIds(occupiedUserIds);
        } catch {
          if (requestSeq !== loadRequestSeqRef.current) {
            return;
          }

          setOccupiedMemberUserIds([]);
        }
      } else {
        setOccupiedMemberUserIds([]);
      }

      if (requestSeq !== loadRequestSeqRef.current) {
        return;
      }
    } catch (err) {
      if (requestSeq !== loadRequestSeqRef.current) {
        return;
      }

      console.error('Failed to load team detail:', err);
      setError('Unable to load team details.');
    } finally {
      if (requestSeq === loadRequestSeqRef.current) {
        setLoading(false);
      }
    }
  };

  const getTeamMemberErrorNotice = (err: any, fallback: string) => {
    const apiMessage = String(err?.response?.data?.error || err?.message || '').trim();
    const normalized = apiMessage.toLowerCase();

    if (!apiMessage) {
      return fallback;
    }

    if (normalized.includes('only project owner or mentor')) {
      return 'Only the project owner or mentor can perform this action.';
    }

    if (normalized.includes('must be a project member')) {
      return 'Cannot add user to team because the user is not a project member yet.';
    }

    if (normalized.includes('already an active member of another team')) {
      return 'This user is already in another team.';
    }

    if (normalized.includes('already an active member of this team') || normalized.includes('already a member')) {
      return 'This user is already in this team.';
    }

    if (normalized.includes('team does not belong to this project')) {
      return 'This team does not belong to the current project.';
    }

    if (normalized.includes('team not found')) {
      return 'Team not found.';
    }

    if (normalized.includes('active team member not found') || normalized.includes('team member not found')) {
      return 'Active team member not found.';
    }

    return apiMessage;
  };

  const getProjectMemberName = (projectMember: ProjectMember) => {
    return (
      projectMember.user?.full_name ||
      projectMember.userName ||
      projectMember.user?.email ||
      projectMember.email ||
      `User #${projectMember.userId}`
    );
  };

  const getProjectMemberEmail = (projectMember: ProjectMember) => {
    return projectMember.user?.email || projectMember.email || null;
  };

  const getProjectMemberAvatar = (projectMember: ProjectMember) => {
    return resolveAvatarUrl(projectMember.user?.avatar_url || projectMember.avatar_url || null);
  };

  const memberRoleByUserId = useMemo(() => {
    const map = new Map<number, string>();
    const currentProjectId = team?.project_id ?? parsedProjectId;

    projectMembers.forEach((projectMember) => {
      if (projectMember.projectId === currentProjectId) {
        map.set(projectMember.userId, String(projectMember.role || '').toLowerCase());
      }
    });

    return map;
  }, [parsedProjectId, projectMembers, team?.project_id]);

  const hasActiveMentor = useMemo(() => {
    return members.some((member) => {
      const role = String(memberRoleByUserId.get(member.user_id) || '').toLowerCase();
      return role === 'mentor';
    });
  }, [memberRoleByUserId, members]);

  const isCurrentUserMentor = currentUserProjectRole === 'mentor';

  const mentorCountInTeam = useMemo(() => {
    return members.filter((member) => {
      const role = String(memberRoleByUserId.get(member.user_id) || '').toLowerCase();
      return role === 'mentor';
    }).length;
  }, [memberRoleByUserId, members]);

  const requiresMentorTransferBeforeLeave = isCurrentUserMentor && mentorCountInTeam <= 1;

  const mentorTransferCandidates = useMemo(() => {
    return members
      .filter((member) => {
        if (!user || member.user_id === user.id) {
          return false;
        }

        const role = String(memberRoleByUserId.get(member.user_id) || '').toLowerCase();
        return role !== 'owner';
      })
      .map((member) => ({
        userId: member.user_id,
        role: String(memberRoleByUserId.get(member.user_id) || '').toLowerCase(),
        label: member.user?.full_name || member.user?.email || `User #${member.user_id}`,
      }));
  }, [memberRoleByUserId, members, user]);

  const availableProjectMembers = useMemo(() => {
    const currentTeamUserIds = new Set(members.map((member) => member.user_id));
    const occupiedUserIds = new Set(occupiedMemberUserIds);
    const query = memberSearchQuery.trim().toLowerCase();

    const candidates = projectMembers.filter(
      (projectMember) => {
        const role = String(projectMember.role || '').toLowerCase();

        // Owner joins team via the dedicated Join Team action.
        if (role === 'owner') {
          return false;
        }

        if (!hasActiveMentor && role !== 'mentor') {
          return false;
        }

        if (addMemberRoleFilter !== 'all' && role !== addMemberRoleFilter) {
          return false;
        }

        if (currentTeamUserIds.has(projectMember.userId)) {
          return false;
        }

        if (occupiedUserIds.has(projectMember.userId)) {
          return false;
        }

        return true;
      },
    );

    if (!query) {
      return candidates.slice(0, 8);
    }

    return candidates
      .filter((projectMember) => {
        const name = getProjectMemberName(projectMember).toLowerCase();
        const email = (getProjectMemberEmail(projectMember) || '').toLowerCase();
        return name.includes(query) || email.includes(query) || String(projectMember.userId).includes(query);
      })
      .slice(0, 8);
  }, [addMemberRoleFilter, hasActiveMentor, memberSearchQuery, members, occupiedMemberUserIds, projectMembers]);

  const confirmRemoveUserName = useMemo(() => {
    if (confirmRemoveUserId === null) {
      return '';
    }

    const targetMember = members.find((member) => member.user_id === confirmRemoveUserId);
    return targetMember?.user?.full_name || targetMember?.user?.email || `User #${confirmRemoveUserId}`;
  }, [confirmRemoveUserId, members]);

  const handleRemoveMember = async (userId: number) => {
    if (!canManageTeam) {
      setAddMemberNotice('Only the project owner or mentor can remove members from this team.');
      return;
    }

    if (user?.id === userId) {
      setAddMemberNotice('You cannot remove yourself from the team.');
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

      const targetMember = members.find((member) => member.user_id === confirmRemoveUserId);
      const removedMemberName = targetMember?.user?.full_name || targetMember?.user?.email || `User #${confirmRemoveUserId}`;

      setRemovingUserId(confirmRemoveUserId);
      await teamService.removeTeamMember(parsedProjectId, parsedTeamId, confirmRemoveUserId);
      setMembers((prev) => prev.filter((member) => member.user_id !== confirmRemoveUserId));
      setConfirmRemoveUserId(null);
      setAddMemberNotice(`${removedMemberName} removed from team successfully.`);
    } catch (err) {
      console.error('Failed to remove team member:', err);
      setAddMemberNotice(getTeamMemberErrorNotice(err, 'Unable to remove team member from this team.'));
    } finally {
      setRemovingUserId(null);
    }
  };

  const handleAddMember = async (targetUserId?: number) => {
    try {
      if (!canManageTeam) {
        setAddMemberNotice('Only the project owner or mentor can add members to this team.');
        return;
      }

      if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
        return;
      }

      const parsedUserId = Number(targetUserId ?? selectedProjectMember?.userId);
      if (Number.isNaN(parsedUserId) || parsedUserId <= 0) {
        setAddMemberNotice('Please select a valid user to add to the team.');
        return;
      }

      if (members.some((member) => member.user_id === parsedUserId)) {
        setAddMemberNotice('This user is already in this team.');
        return;
      }

      const selectedProjectRole = String(
        projectMembers.find((projectMember) => projectMember.userId === parsedUserId)?.role || '',
      ).toLowerCase();

      if (!hasActiveMentor && selectedProjectRole !== 'mentor') {
        setAddMemberNotice('This team has no mentor. Please assign a mentor first.');
        return;
      }

      if (selectedProjectRole !== 'owner' && occupiedMemberUserIds.includes(parsedUserId)) {
        setAddMemberNotice('This user is already in another team in this project.');
        return;
      }

      const targetProjectMember = projectMembers.find((projectMember) => projectMember.userId === parsedUserId);
      const addedMemberName = targetProjectMember
        ? getProjectMemberName(targetProjectMember)
        : selectedProjectMember?.user?.full_name ||
          selectedProjectMember?.userName ||
          selectedProjectMember?.user?.email ||
          selectedProjectMember?.email ||
          `User #${parsedUserId}`;

      setAddingMember(true);
      const createdMember = await teamService.addTeamMember(parsedProjectId, parsedTeamId, parsedUserId);
      setMembers((prev) => {
        if (prev.some((member) => member.user_id === createdMember.user_id)) {
          return prev;
        }

        return [...prev, createdMember];
      });
      setMemberSearchQuery('');
      setSelectedProjectMember(null);
      setIsAddMemberModalOpen(false);
      setAddMemberNotice(`${addedMemberName} added to team successfully.`);
    } catch (err) {
      console.error('Failed to add team member:', err);
      setAddMemberNotice(getTeamMemberErrorNotice(err, 'Unable to add user to this team.'));
    } finally {
      setAddingMember(false);
    }
  };

  const getDeleteTeamErrorNotice = (err: any) => {
    const apiMessage = String(err?.response?.data?.error || err?.message || '').trim();
    const normalized = apiMessage.toLowerCase();

    if (!apiMessage) {
      return 'Unable to delete team. Please try again.';
    }

    if (normalized.includes('only project owner')) {
      return 'Only the project owner can delete this team.';
    }

    if (normalized.includes('team not found')) {
      return 'Team to delete was not found.';
    }

    if (normalized.includes('team does not belong to this project')) {
      return 'This team does not belong to the current project.';
    }

    return apiMessage;
  };

  const handleDeleteTeam = async () => {
    try {
      if (!canManageTeam) {
        setAddMemberNotice('Only the project owner or mentor can delete this team.');
        return;
      }

      if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
        return;
      }

      setDeletingTeam(true);
      await teamService.deleteTeam(parsedProjectId, parsedTeamId);
      setConfirmDeleteTeam(false);
      navigate(`/projects/${parsedProjectId}/teams`);
    } catch (err) {
      console.error('Failed to delete team:', err);
      setConfirmDeleteTeam(false);
      setAddMemberNotice(getDeleteTeamErrorNotice(err));
    } finally {
      setDeletingTeam(false);
    }
  };

  const handleUpdateTeamName = async () => {
    try {
      if (!canManageTeam) {
        setAddMemberNotice('Only the project owner or mentor can update team name.');
        return;
      }

      if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
        return;
      }

      const nextName = renameTeamValue.trim();
      if (!nextName) {
        setAddMemberNotice('Team name is required.');
        return;
      }

      setRenamingTeam(true);
      const updatedTeam = await teamService.updateTeam(parsedProjectId, parsedTeamId, nextName);
      setTeam((prev) => (prev ? { ...prev, name: updatedTeam.name, updated_at: updatedTeam.updated_at } : updatedTeam));
      setIsRenameTeamModalOpen(false);
      setAddMemberNotice('Team name updated successfully.');
    } catch (err: any) {
      const message = String(err?.response?.data?.error || err?.message || '').trim();
      setAddMemberNotice(message || 'Unable to update team name.');
    } finally {
      setRenamingTeam(false);
    }
  };

  const handleLeaveTeam = async () => {
    try {
      if (Number.isNaN(parsedProjectId) || Number.isNaN(parsedTeamId)) {
        return;
      }

      if (requiresMentorTransferBeforeLeave) {
        if (!leaveSuccessorUserId) {
          setAddMemberNotice('Please select a successor mentor before leaving team.');
          return;
        }
      }

      setLeavingTeam(true);
      await teamService.leaveTeam(parsedProjectId, parsedTeamId, leaveSuccessorUserId || undefined);
      setConfirmLeaveTeam(false);
      setLeaveSuccessorUserId(null);
      navigate(`/projects/${parsedProjectId}/teams`);
    } catch (err) {
      console.error('Failed to leave team:', err);
      setConfirmLeaveTeam(false);
      setLeaveSuccessorUserId(null);
      setAddMemberNotice(getTeamMemberErrorNotice(err, 'Unable to leave this team.'));
    } finally {
      setLeavingTeam(false);
    }
  };

  const canManageMembers = canManageTeam && (hasActiveMentor || isOwnerProject);

  const filteredMembers = useMemo(() => {
    const normalizedQuery = memberTableSearchQuery.trim().toLowerCase();

    return members.filter((member) => {
      const fullName = String(member.user?.full_name || '').toLowerCase();
      const email = String(member.user?.email || '').toLowerCase();
      const roleKey = String(memberRoleByUserId.get(member.user_id) || '').toLowerCase();
      const roleLabel = roleKey || '';

      const matchesQuery =
        !normalizedQuery ||
        fullName.includes(normalizedQuery) ||
        email.includes(normalizedQuery) ||
        roleLabel.includes(normalizedQuery) ||
        String(member.user_id).includes(normalizedQuery);

      if (!matchesQuery) {
        return false;
      }

      if (memberRoleFilter === 'all') {
        return true;
      }

      return roleKey === memberRoleFilter;
    });
  }, [memberRoleFilter, memberRoleByUserId, memberTableSearchQuery, members]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!actionMenuRef.current) {
        return;
      }

      if (!actionMenuRef.current.contains(event.target as Node)) {
        setIsActionMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  if (loading) {
    return (
      <section className="dashboard-section team-detail-layout">
        <div className="panel-card team-detail-top team-detail-skeleton">
          <div className="team-skeleton-line team-skeleton-line--title" />
          <div className="team-skeleton-line team-skeleton-line--meta" />
          <div className="team-detail-skeleton__actions">
            <div className="team-skeleton-line team-skeleton-line--buttons" />
            <div className="team-skeleton-line team-skeleton-line--buttons" />
          </div>
          <div className="team-detail-skeleton__tabs">
            <div className="team-skeleton-line team-skeleton-line--buttons" />
            <div className="team-skeleton-line team-skeleton-line--buttons" />
          </div>
        </div>

        <div className="panel-card team-members-panel team-detail-skeleton">
          <div className="team-skeleton-line team-skeleton-line--buttons" />
          <div className="team-members-table-wrap">
            <div className="team-table-skeleton-row" />
            <div className="team-table-skeleton-row" />
            <div className="team-table-skeleton-row" />
            <div className="team-table-skeleton-row" />
          </div>
        </div>
      </section>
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
      <section className="dashboard-section team-detail-layout">

        <AnimatePresence mode="wait">
          <motion.div
            key="members-tab"
            className="panel-card team-members-panel"
            initial={fadeInUp.initial}
            animate={fadeInUp.animate}
            exit={fadeInUp.exit}
            transition={sectionTransition}
          >
            <p className="team-detail-breadcrumb team-detail-breadcrumb--inside">
              <Link to="/home" className="team-breadcrumb-link">Project Hub</Link>
              <span className="team-breadcrumb-separator"> / </span>
              <Link to="/my-projects" className="team-breadcrumb-link">Projects</Link>
              <span className="team-breadcrumb-separator"> / </span>
              <Link
                to={Number.isNaN(parsedProjectId) ? '/my-projects' : `/projects/${parsedProjectId}/teams`}
                className="team-breadcrumb-link"
              >
                Teams
              </Link>
              <span className="team-breadcrumb-separator"> / </span>
              <strong>Team {team?.name ?? parsedTeamId}</strong>
            </p>
            <div className="team-members-actions">
              <div className="team-members-actions__left">
                <label className="team-members-search" aria-label="Search team members">
                  <i className="bi bi-search" aria-hidden="true" />
                  <input
                    type="text"
                    placeholder="Search member..."
                    value={memberTableSearchQuery}
                    onChange={(event) => setMemberTableSearchQuery(event.target.value)}
                  />
                </label>

                <label className="team-members-filter" aria-label="Filter members by role">
                  <i className="bi bi-funnel" aria-hidden="true" />
                  <select
                    value={memberRoleFilter}
                    onChange={(event) => {
                      const nextRole = event.target.value;

                      if (nextRole === 'all' || nextRole === 'owner' || nextRole === 'mentor' || nextRole === 'developer' || nextRole === 'viewer') {
                        setMemberRoleFilter(nextRole);
                      }
                    }}
                  >
                    <option value="all">All</option>
                    <option value="owner">Owner</option>
                    <option value="mentor">Mentor</option>
                    <option value="developer">Developer</option>
                    <option value="viewer">Viewer</option>
                  </select>
                </label>

                {canManageTeam ? (
                  <>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => {
                      setMemberSearchQuery('');
                      setAddMemberRoleFilter(hasActiveMentor ? 'all' : 'mentor');
                      setSelectedProjectMember(null);
                      setIsAddMemberModalOpen(true);
                    }}
                  >
                    Add Member
                  </button>
                  </>
                ) : null}
              </div>

              <div className="team-hamburger" ref={actionMenuRef}>
                <button
                  type="button"
                  className="btn btn-secondary team-hamburger__trigger"
                  aria-haspopup="menu"
                  aria-expanded={isActionMenuOpen}
                  aria-label="Open team options"
                  title="Team options"
                  onClick={() => setIsActionMenuOpen((prev) => !prev)}
                >
                  <i className="bi bi-list" aria-hidden="true" />
                </button>

                {isActionMenuOpen ? (
                  <div className="team-hamburger__menu" role="menu" aria-label="Team actions">
                    {isOwnerProject && user && !isCurrentUserInTeam ? (
                      <button
                        type="button"
                        className="team-hamburger__item"
                        onClick={() => {
                          setIsActionMenuOpen(false);
                          void handleAddMember(user.id);
                        }}
                        disabled={addingMember}
                      >
                        {addingMember ? 'Joining...' : 'Join Team'}
                      </button>
                    ) : null}

                    <button
                      type="button"
                      className="team-hamburger__item"
                      onClick={() => {
                        setRenameTeamValue(team?.name || '');
                        setIsRenameTeamModalOpen(true);
                        setIsActionMenuOpen(false);
                      }}
                      disabled={!canManageTeam}
                      title={!canManageTeam ? 'Only owner/mentor can update team name.' : undefined}
                    >
                      Update Team
                    </button>

                    {isCurrentUserInTeam ? (
                      <button
                        type="button"
                        className="team-hamburger__item team-hamburger__item--danger"
                        onClick={() => {
                          if (requiresMentorTransferBeforeLeave) {
                            setLeaveSuccessorUserId(mentorTransferCandidates[0]?.userId ?? null);
                          } else {
                            setLeaveSuccessorUserId(null);
                          }
                          setConfirmLeaveTeam(true);
                          setIsActionMenuOpen(false);
                        }}
                        disabled={leavingTeam}
                      >
                        {leavingTeam ? 'Leaving...' : 'Leave Team'}
                      </button>
                    ) : null}

                    {canDeleteTeam ? (
                      <button
                        type="button"
                        className="team-hamburger__item team-hamburger__item--danger"
                        onClick={() => {
                          setConfirmDeleteTeam(true);
                          setIsActionMenuOpen(false);
                        }}
                        disabled={deletingTeam}
                      >
                        {deletingTeam ? 'Deleting...' : 'Delete Team'}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>

            {filteredMembers.length === 0 ? (
              <p className="muted">{members.length === 0 ? 'No members found in this team.' : 'No members match current filter.'}</p>
            ) : (
              <div className="team-members-table-wrap">
                <table className="simple-table team-members-table">
                  <thead>
                    <tr>
                      <th>No.</th>
                      <th>Name</th>
                      <th>Status</th>
                      <th>Joined At</th>
                      {canManageTeam ? <th>Action</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMembers.map((member, index) => {
                      const roleKey = String(memberRoleByUserId.get(member.user_id) || '').toLowerCase();
                      const roleTone = ROLE_TONE[roleKey] || 'default';
                      const roleLabel = roleKey || 'member';
                      const isCurrentUser = user?.id === member.user_id;
                      return (
                        <tr key={member.id}>
                          <td>{index + 1}</td>
                          <td>
                            <div className="team-member-name-cell">
                              {member.user?.avatar_url ? (
                                <img
                                  src={resolveAvatarUrl(member.user.avatar_url) || DEFAULT_AVATAR_DATA_URI}
                                  alt={member.user?.full_name || member.user?.email || `User #${member.user_id}`}
                                  className="team-member-photo"
                                  onError={(event) => {
                                    event.currentTarget.src = DEFAULT_AVATAR_DATA_URI;
                                  }}
                                />
                              ) : (
                                <img
                                  src={DEFAULT_AVATAR_DATA_URI}
                                  alt={member.user?.full_name || member.user?.email || `User #${member.user_id}`}
                                  className="team-member-photo"
                                />
                              )}
                              <span className="team-member-name">{member.user?.full_name || member.user?.email || `User #${member.user_id}`}</span>
                              <span className={`role-pill role-pill--${roleTone}`}>{roleLabel}</span>
                            </div>
                          </td>
                          <td>
                            <span className="team-member-status">
                              <span className="team-member-status-dot" aria-hidden="true" />
                              Active
                            </span>
                          </td>
                          <td className="team-joined-at">{new Date(member.joined_at).toLocaleString()}</td>
                          {canManageTeam ? (
                            <td>
                              {isCurrentUser ? (
                                <span className="team-current-user-badge">Current User</span>
                              ) : (
                                <button
                                  type="button"
                                  className="team-remove-btn"
                                  onClick={() => void handleRemoveMember(member.user_id)}
                                  disabled={removingUserId === member.user_id || !canManageMembers}
                                  title={!canManageMembers ? 'This team has no mentor. Only owner can manage members.' : undefined}
                                >
                                  {removingUserId === member.user_id ? 'Removing...' : 'Remove'}
                                </button>
                              )}
                            </td>
                          ) : null}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </motion.div>
        </AnimatePresence>
      </section>

      {isAddMemberModalOpen && (
        <div className="modal-overlay" onClick={() => !addingMember && setIsAddMemberModalOpen(false)}>
          <div className="project-setting-modal" onClick={(event) => event.stopPropagation()}>
            <div className="project-setting-modal__header">
              <h2>Add team member</h2>
              <button
                type="button"
                className="icon-button project-setting-modal__close"
                onClick={() => !addingMember && setIsAddMemberModalOpen(false)}
                disabled={addingMember}
              >
                <i className="bi bi-x-lg" aria-hidden="true" />
              </button>
            </div>

            <div className="project-setting-modal__content">
              <p className="muted">Enter name, email, or user id, then choose a project member to add into this team.</p>

              {!hasActiveMentor ? (
                <p className="helper-text" style={{ color: '#b91c1c', fontWeight: 600 }}>
                  This team has no mentor. Please assign a mentor first.
                </p>
              ) : null}

              <div className="project-member-search-modal" style={{ marginBottom: 12 }}>
                <select
                  className="role-select"
                  value={hasActiveMentor ? addMemberRoleFilter : 'mentor'}
                  onChange={(event) => setAddMemberRoleFilter(event.target.value as 'all' | 'mentor' | 'developer' | 'viewer')}
                >
                  <option value="all" disabled={!hasActiveMentor}>All roles</option>
                  <option value="mentor">Mentor</option>
                  <option value="developer" disabled={!hasActiveMentor}>Developer</option>
                  <option value="viewer" disabled={!hasActiveMentor}>Viewer</option>
                </select>
              </div>

              <div className="project-member-search-modal">
                <input
                  type="text"
                  className="input-field"
                  placeholder="Search by name, email, or user id"
                  value={memberSearchQuery}
                  onChange={(event) => {
                    setMemberSearchQuery(event.target.value);
                    setSelectedProjectMember(null);
                  }}
                />

                {availableProjectMembers.length > 0 ? (
                  <div className="project-member-search-modal__results">
                    {availableProjectMembers.map((projectMember) => (
                      <button
                        type="button"
                        key={`${projectMember.id}-${projectMember.userId}`}
                        className="project-member-search-modal__item"
                        onClick={() => {
                          setSelectedProjectMember(projectMember);
                          const memberName = getProjectMemberName(projectMember);
                          const memberEmail = getProjectMemberEmail(projectMember);
                          setMemberSearchQuery(memberEmail ? `${memberName} (${memberEmail})` : memberName);
                        }}
                      >
                        {getProjectMemberAvatar(projectMember) ? (
                          <img
                            src={getProjectMemberAvatar(projectMember) || ''}
                            alt={getProjectMemberName(projectMember)}
                            className="project-member-avatar"
                            onError={(event) => {
                              event.currentTarget.src = DEFAULT_AVATAR_DATA_URI;
                            }}
                          />
                        ) : (
                          <img
                            src={DEFAULT_AVATAR_DATA_URI}
                            alt={getProjectMemberName(projectMember)}
                            className="project-member-avatar"
                          />
                        )}
                        <span>
                          <strong>{getProjectMemberName(projectMember)}</strong>
                          <small>{getProjectMemberEmail(projectMember) || `User ID: ${projectMember.userId}`}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="helper-text">No available project members found.</p>
                )}
              </div>

              <div className="project-detail-token-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setIsAddMemberModalOpen(false)}
                  disabled={addingMember}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void handleAddMember()}
                  disabled={addingMember || !selectedProjectMember}
                >
                  {addingMember ? 'Adding...' : 'Add member'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {confirmRemoveUserId !== null && (
        <div className="modal-overlay" onClick={() => setConfirmRemoveUserId(null)}>
          <div className="notification-modal" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Confirm Remove Member</h3>
            </div>
            <p className="notification-modal__content">
              Remove {confirmRemoveUserName} from this team?
            </p>
            <div className="notification-modal__actions">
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

      {addMemberNotice !== null && (
        <div className="modal-overlay" onClick={() => setAddMemberNotice(null)}>
          <div className="notification-modal" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Notification</h3>
            </div>
            <p className="notification-modal__content">{addMemberNotice}</p>
            <div className="notification-modal__actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setAddMemberNotice(null)}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDeleteTeam && (
        <div className="modal-overlay" onClick={() => !deletingTeam && setConfirmDeleteTeam(false)}>
          <div className="notification-modal" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Confirm Team Deletion</h3>
            </div>
            <p className="notification-modal__content">
              Are you sure you want to delete this team? This action cannot be undone.
            </p>
            <div className="notification-modal__actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmDeleteTeam(false)}
                disabled={deletingTeam}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleDeleteTeam()}
                disabled={deletingTeam}
              >
                {deletingTeam ? 'Deleting...' : 'Delete Team'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmLeaveTeam && (
        <div className="modal-overlay" onClick={() => !leavingTeam && setConfirmLeaveTeam(false)}>
          <div className="notification-modal" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Confirm Leave Team</h3>
            </div>
            <p className="notification-modal__content">
              Are you sure you want to leave this team?
            </p>
            {requiresMentorTransferBeforeLeave ? (
              <div className="notification-modal__content">
                <p className="helper-text" style={{ marginBottom: 8 }}>
                  Select a successor mentor before you leave.
                </p>
                {mentorTransferCandidates.length > 0 ? (
                  <select
                    className="role-select"
                    value={leaveSuccessorUserId ?? ''}
                    onChange={(event) => {
                      const nextValue = Number(event.target.value);
                      setLeaveSuccessorUserId(Number.isNaN(nextValue) ? null : nextValue);
                    }}
                    disabled={leavingTeam}
                  >
                    {mentorTransferCandidates.map((candidate) => (
                      <option key={candidate.userId} value={candidate.userId}>
                        {candidate.label} ({candidate.role || 'member'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="helper-text" style={{ color: '#b91c1c', fontWeight: 600 }}>
                    No eligible member to transfer mentor role. Add a developer/viewer first.
                  </p>
                )}
              </div>
            ) : null}
            <div className="notification-modal__actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setConfirmLeaveTeam(false);
                  setLeaveSuccessorUserId(null);
                }}
                disabled={leavingTeam}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleLeaveTeam()}
                disabled={leavingTeam || (requiresMentorTransferBeforeLeave && mentorTransferCandidates.length === 0)}
              >
                {leavingTeam ? 'Leaving...' : 'Leave Team'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isRenameTeamModalOpen && (
        <div className="modal-overlay" onClick={() => !renamingTeam && setIsRenameTeamModalOpen(false)}>
          <div className="notification-modal" onClick={(event) => event.stopPropagation()}>
            <div className="notification-modal__header">
              <h3>Update Team Name</h3>
            </div>
            <div className="notification-modal__content">
              <input
                type="text"
                className="role-select"
                placeholder="Team name"
                value={renameTeamValue}
                onChange={(event) => setRenameTeamValue(event.target.value)}
                maxLength={255}
                autoFocus
                disabled={renamingTeam}
              />
            </div>
            <div className="notification-modal__actions">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setIsRenameTeamModalOpen(false)}
                disabled={renamingTeam}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void handleUpdateTeamName()}
                disabled={renamingTeam}
              >
                {renamingTeam ? 'Updating...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
