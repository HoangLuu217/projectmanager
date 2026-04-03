import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { projectService, type ProjectMember } from '../services/project.service';
import { userService, type UserInfo } from '../services/user.service';
import { useAuth } from '../auth/AuthContext';
import { notificationService } from '../services/notification.service';
import {
  teamService,
  type Team,
  type TeamInternPerformance,
  type TeamMember,
  type TrendBy,
} from '../services/team.service';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeTeamRealtime,
} from '../services/team-realtime-socket.service';
import '../styles/team.css';

type TeamDetailTab = 'members' | 'intern-tracking';

const ROLE_TONE: Record<string, 'owner' | 'mentor' | 'developer' | 'viewer' | 'default'> = {
  owner: 'owner',
  mentor: 'mentor',
  developer: 'developer',
  viewer: 'viewer',
};

const getMemberInitials = (fullName?: string, email?: string, userId?: number): string => {
  const source = (fullName || email || `User ${userId || ''}`).trim();
  const words = source.split(/\s+/).filter(Boolean);
  const first = words[0]?.charAt(0) || 'U';
  const second = words.length > 1 ? words[1].charAt(0) : words[0]?.charAt(1) || '';
  return `${first}${second}`.toUpperCase();
};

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
  const [internPerformance, setInternPerformance] = useState<TeamInternPerformance | null>(null);
  const [internLoading, setInternLoading] = useState(false);
  const [internError, setInternError] = useState<string | null>(null);
  const [removingUserId, setRemovingUserId] = useState<number | null>(null);
  const [confirmRemoveUserId, setConfirmRemoveUserId] = useState<number | null>(null);
  const [confirmDeleteTeam, setConfirmDeleteTeam] = useState(false);
  const [deletingTeam, setDeletingTeam] = useState(false);
  const [isRenameTeamModalOpen, setIsRenameTeamModalOpen] = useState(false);
  const [renamingTeam, setRenamingTeam] = useState(false);
  const [renameTeamValue, setRenameTeamValue] = useState('');
  const [addMemberNotice, setAddMemberNotice] = useState<string | null>(null);
  const [isAddMemberModalOpen, setIsAddMemberModalOpen] = useState(false);
  const [memberSearchQuery, setMemberSearchQuery] = useState('');
  const [selectedProjectMember, setSelectedProjectMember] = useState<ProjectMember | null>(null);
  const [addingMember, setAddingMember] = useState(false);
  const [warningUserId, setWarningUserId] = useState<number | null>(null);
  const [activeTab, setActiveTab] = useState<TeamDetailTab>('members');
  const [trendBy, setTrendBy] = useState<TrendBy>('week');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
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

  const getDefaultInternPeriod = () => {
    const to = new Date();
    const from = new Date(to);
    from.setDate(from.getDate() - 30);

    return {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
    };
  };

  useEffect(() => {
    if (fromDate && toDate) {
      return;
    }

    const defaults = getDefaultInternPeriod();
    if (!fromDate) {
      setFromDate(defaults.from);
    }

    if (!toDate) {
      setToDate(defaults.to);
    }
  }, [fromDate, toDate]);

  useEffect(() => {
    setLoading(true);
    setError(null);
    setTeam(null);
    setMembers([]);
    setProjectMembers([]);
    setInternPerformance(null);
    setInternError(null);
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
      const internQuery = {
        from: fromDate || undefined,
        to: toDate || undefined,
        trendBy,
      };

      const tasks = [
        teamService.getTeamMembers(parsedProjectId, parsedTeamId).then((data) => setMembers(data)),
      ];

      if (canManageTeam) {
        tasks.push(
          teamService
            .getTeamInternPerformance(parsedTeamId, internQuery)
            .then((data) => {
              setInternPerformance(data);
              setInternError(null);
            })
            .catch(() => undefined),
        );
      }

      void Promise.all(tasks);
    });

    return () => {
      off();
      disconnectTeamRealtimeSocket();
    };
  }, [accessToken, canManageTeam, parsedProjectId, parsedTeamId, fromDate, toDate, trendBy]);

  const loadInternTracking = async (canView = canManageTeam) => {
    if (Number.isNaN(parsedTeamId) || !canView) {
      setInternPerformance(null);
      setInternError(null);
      return;
    }

    try {
      setInternLoading(true);
      setInternError(null);
      const data = await teamService.getTeamInternPerformance(parsedTeamId, {
        from: fromDate || undefined,
        to: toDate || undefined,
        trendBy,
      });
      setInternPerformance(data);
    } catch (err) {
      console.error('Failed to load intern tracking:', err);
      setInternPerformance(null);
      setInternError('Unable to load intern tracking data.');
    } finally {
      setInternLoading(false);
    }
  };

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
      setInternPerformance(null);
      setInternError(null);

      const [currentUser, teams, teamMembers, membersOfProject] = await Promise.all([
        userService.getCurrentUser(),
        teamService.getTeamsByProject(parsedProjectId),
        teamService.getTeamMembers(parsedProjectId, parsedTeamId),
        projectService.getProjectMembers(parsedProjectId),
      ]);

      if (requestSeq !== loadRequestSeqRef.current) {
        return;
      }

      const requesterCanManage = membersOfProject.some(
        (projectMember) =>
          projectMember.userId === currentUser.id &&
          ['owner', 'mentor'].includes(String(projectMember.role || '').toLowerCase()),
      );

      setUser(currentUser);
      setTeam(teams.find((item) => item.id === parsedTeamId) ?? null);
      setMembers(teamMembers);
      setProjectMembers(membersOfProject);

      // Load intern tracking in background so Team Detail content can appear immediately.
      void loadInternTracking(requesterCanManage);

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
    return projectMember.user?.avatar_url || projectMember.avatar_url || null;
  };

  const availableProjectMembers = useMemo(() => {
    const currentTeamUserIds = new Set(members.map((member) => member.user_id));
    const query = memberSearchQuery.trim().toLowerCase();

    const candidates = projectMembers.filter((projectMember) => !currentTeamUserIds.has(projectMember.userId));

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
  }, [memberSearchQuery, members, projectMembers]);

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

  const timelineRows = useMemo(() => {
    if (!internPerformance) {
      return [];
    }

    return internPerformance.leaderboard
      .flatMap((item) =>
        item.activity_timeline.map((timeline) => ({
          user_id: item.user_id,
          intern_name: item.intern.full_name || item.intern.email || `User #${item.user_id}`,
          ...timeline,
        })),
      )
      .sort((a, b) => (a.changed_at > b.changed_at ? -1 : 1))
      .slice(0, 30);
  }, [internPerformance]);

  const redAlertRows = useMemo(() => {
    if (!internPerformance) {
      return [];
    }

    return internPerformance.leaderboard
      .map((row) => ({
        ...row,
        criticalAlerts: row.alerts.filter((alert) => getAlertLevel(alert) === 'high'),
      }))
      .filter((row) => row.criticalAlerts.length > 0)
      .sort((a, b) => b.criticalAlerts.length - a.criticalAlerts.length);
  }, [internPerformance]);

  function getAlertLevel(alert: string): 'high' | 'medium' | 'low' {
    const normalized = alert.toLowerCase();
    const noUpdateMatch = normalized.match(/no update in\s+(\d+)\s+day\(s\)/);
    const noUpdateDays = noUpdateMatch ? Number(noUpdateMatch[1]) : null;

    if (noUpdateDays !== null && Number.isFinite(noUpdateDays) && noUpdateDays >= 14) {
      return 'high';
    }

    if (
      normalized.includes('overdue') ||
      normalized.includes('stuck') ||
      normalized.includes('backtrack')
    ) {
      return 'high';
    }

    if (
      normalized.includes('no update') ||
      normalized.includes('no activity') ||
      normalized.includes('low contribution')
    ) {
      return 'medium';
    }

    return 'low';
  }

  const handleSendInternWarning = async (row: (typeof redAlertRows)[number]) => {
    try {
      if (!canManageTeam) {
        setAddMemberNotice('Only the project owner or mentor can send warnings.');
        return;
      }

      setWarningUserId(row.user_id);
      const internName = row.intern.full_name || row.intern.email || `User #${row.user_id}`;
      const warningContent = `You are currently at red alert level in team ${team?.name ?? parsedTeamId}.\nPlease pay attention to: ${row.criticalAlerts.join(', ')}.`;

      await notificationService.create({
        user_id: row.user_id,
        type: 'SPRINT_DEADLINE',
        title: 'Team performance warning',
        content: warningContent,
        ref_id: String(parsedTeamId),
      });

      setAddMemberNotice(`Warning sent to ${internName}.`);
    } catch (err) {
      console.error('Failed to send intern warning:', err);
      setAddMemberNotice('Unable to send warning. Please try again.');
    } finally {
      setWarningUserId(null);
    }
  };

  useEffect(() => {
    if (!canManageTeam && activeTab === 'intern-tracking') {
      setActiveTab('members');
    }
  }, [activeTab, canManageTeam]);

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
        <p className="team-detail-breadcrumb">
          Project Hub / Projects / Teams / <strong>Team</strong>
        </p>

        <motion.div
          className="panel-card team-detail-top"
          initial={fadeInUp.initial}
          animate={fadeInUp.animate}
          transition={sectionTransition}
        >
          <div className="section-header">
            <h2>{team?.name ?? `Team #${parsedTeamId}`}</h2>
          </div>

          <div className="project-actions team-detail-actions">
            <Link className="btn btn-secondary" to={`/projects/${parsedProjectId}/teams`}>
              Back to Team List
            </Link>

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
                  <button
                    type="button"
                    className={`team-hamburger__item ${activeTab === 'members' ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTab('members');
                      setIsActionMenuOpen(false);
                    }}
                  >
                    Members
                  </button>

                  <button
                    type="button"
                    className={`team-hamburger__item ${activeTab === 'intern-tracking' ? 'active' : ''}`}
                    onClick={() => {
                      setActiveTab('intern-tracking');
                      setIsActionMenuOpen(false);
                    }}
                    disabled={!canManageTeam}
                    title={!canManageTeam ? 'Only owner/mentor can view intern tracking.' : undefined}
                  >
                    Intern Tracking
                  </button>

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
                    Update Team Name
                  </button>

                  <button
                    type="button"
                    className="team-hamburger__item team-hamburger__item--danger"
                    onClick={() => {
                      setConfirmDeleteTeam(true);
                      setIsActionMenuOpen(false);
                    }}
                    disabled={!canManageTeam || deletingTeam}
                    title={!canManageTeam ? 'Only owner/mentor can delete team.' : undefined}
                  >
                    {deletingTeam ? 'Deleting...' : 'Delete Team'}
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </motion.div>

        <AnimatePresence mode="wait">
          {activeTab === 'members' && (
            <motion.div
              key="members-tab"
              className="panel-card team-members-panel"
              initial={fadeInUp.initial}
              animate={fadeInUp.animate}
              exit={fadeInUp.exit}
              transition={sectionTransition}
            >
            {canManageTeam ? (
              <div className="project-actions team-members-actions">
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    setMemberSearchQuery('');
                    setSelectedProjectMember(null);
                    setIsAddMemberModalOpen(true);
                  }}
                >
                  Add User
                </button>
              </div>
            ) : null}

            {members.length === 0 ? (
              <p className="muted">No members found in this team.</p>
            ) : (
              <div className="team-members-table-wrap">
                <table className="simple-table team-members-table">
                  <thead>
                    <tr>
                      <th>STT</th>
                      <th>Name</th>
                      <th>Status</th>
                      <th>Joined At</th>
                      {canManageTeam ? <th>Action</th> : null}
                    </tr>
                  </thead>
                  <tbody>
                    {members.map((member, index) => {
                      const roleKey = String(memberRoleByUserId.get(member.user_id) || '').toLowerCase();
                      const roleTone = ROLE_TONE[roleKey] || 'default';
                      const roleLabel = roleKey || 'member';
                      const isCurrentUser = user?.id === member.user_id;
                      return (
                        <tr key={member.id}>
                          <td>{index + 1}</td>
                          <td>
                            <div className="team-member-name-cell">
                              <span className="team-member-avatar" aria-hidden="true">
                                {getMemberInitials(member.user?.full_name, member.user?.email, member.user_id)}
                              </span>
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
                                  disabled={removingUserId === member.user_id}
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
          )}

          {activeTab === 'intern-tracking' && (
            <motion.div
              key="intern-tracking-tab"
              className="team-detail-stack"
              initial={fadeInUp.initial}
              animate={fadeInUp.animate}
              exit={fadeInUp.exit}
              transition={sectionTransition}
            >
            {internError && (
              <div className="panel-card">
                <p className="muted">{internError}</p>
                <div className="project-actions" style={{ marginTop: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void loadInternTracking()}
                    disabled={internLoading}
                  >
                    {internLoading ? 'Loading...' : 'Retry'}
                  </button>
                </div>
              </div>
            )}

            {!internPerformance && !internError && !internLoading && (
              <div className="panel-card">
                <p className="muted">No intern data.</p>
              </div>
            )}

            {internLoading && !internPerformance && !internError && (
              <>
                <div className="panel-card team-tracking-filter-card team-detail-skeleton">
                  <div className="team-skeleton-line team-skeleton-line--title" />
                  <div className="team-tracking-filters">
                    <div className="team-skeleton-line team-skeleton-line--buttons" />
                    <div className="team-skeleton-line team-skeleton-line--buttons" />
                    <div className="team-skeleton-line team-skeleton-line--buttons" />
                    <div className="team-skeleton-line team-skeleton-line--buttons" />
                  </div>
                </div>

                <div className="stats-grid intern-kpi-grid">
                  {[...Array(9)].map((_, index) => (
                    <motion.div
                      key={`intern-kpi-skeleton-${index}`}
                      className="stat-card intern-kpi-card team-detail-skeleton"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: index * 0.03 }}
                    >
                      <div className="team-skeleton-line team-skeleton-line--meta" />
                      <div className="team-skeleton-line team-skeleton-line--title" />
                    </motion.div>
                  ))}
                </div>
              </>
            )}

            {internPerformance && (
              <>
                <div className="panel-card team-tracking-filter-card">
                  <h3 className="panel-title">Tracking Filters</h3>
                  <div className="team-tracking-filters">
                    <input
                      type="date"
                      className="role-select"
                      value={fromDate}
                      onChange={(event) => setFromDate(event.target.value)}
                    />
                    <input
                      type="date"
                      className="role-select"
                      value={toDate}
                      onChange={(event) => setToDate(event.target.value)}
                    />
                    <select
                      className="role-select"
                      value={trendBy}
                      onChange={(event) => setTrendBy(event.target.value as TrendBy)}
                    >
                      <option value="week">Week</option>
                      <option value="month">Month</option>
                    </select>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => void loadInternTracking()}
                      disabled={internLoading || Boolean(fromDate && toDate && fromDate > toDate)}
                    >
                      {internLoading ? 'Loading...' : 'Apply'}
                    </button>
                  </div>
                  {fromDate && toDate && fromDate > toDate && (
                    <p className="muted" style={{ marginTop: '8px' }}>
                      From date must be less than or equal to To date.
                    </p>
                  )}
                </div>

                <div className="stats-grid intern-kpi-grid">
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">Active Interns</span>
                    <strong>{internPerformance.summary.active_interns}</strong>
                  </motion.div>
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">Assigned Tasks</span>
                    <strong>{internPerformance.summary.assigned_task_count}</strong>
                  </motion.div>
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">Done Tasks</span>
                    <strong>{internPerformance.summary.done_task_count}</strong>
                  </motion.div>
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">In Progress</span>
                    <strong>{internPerformance.summary.in_progress_task_count}</strong>
                  </motion.div>
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">Overdue</span>
                    <strong>{internPerformance.summary.delayed_task_count}</strong>
                  </motion.div>
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">Updates</span>
                    <strong>{internPerformance.summary.update_count}</strong>
                  </motion.div>
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">Status Changes</span>
                    <strong>{internPerformance.summary.status_change_count}</strong>
                  </motion.div>
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">Done Transitions</span>
                    <strong>{internPerformance.summary.done_transition_count}</strong>
                  </motion.div>
                  <motion.div className="stat-card intern-kpi-card" whileHover={{ y: -4 }} transition={{ duration: 0.18 }}>
                    <span className="muted">Avg Completion (h)</span>
                    <strong>{internPerformance.summary.avg_completion_time_hours}</strong>
                  </motion.div>
                </div>

                <div className="panel-card">
                  <h3 className="panel-title">Team Mentors</h3>
                  {internPerformance.mentors.length === 0 ? (
                    <p className="muted">No mentor/owner found in project members.</p>
                  ) : (
                    <table className="simple-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Role</th>
                        </tr>
                      </thead>
                      <tbody>
                        {internPerformance.mentors.map((mentor) => (
                          <tr key={`${mentor.id}-${mentor.role}`}>
                            <td>{mentor.full_name}</td>
                            <td>{mentor.email}</td>
                            <td>{mentor.role}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="panel-card">
                  <h3 className="panel-title">Team Member Movements</h3>
                  {internPerformance.member_movements.length === 0 ? (
                    <p className="muted">No join/leave records.</p>
                  ) : (
                    <table className="simple-table">
                      <thead>
                        <tr>
                          <th>User</th>
                          <th>Action</th>
                          <th>Date Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {internPerformance.member_movements.map((movement, index) => (
                          <tr key={`${movement.user_id}-${movement.action}-${movement.occurred_at}-${index}`}>
                            <td>{movement.full_name || movement.email || `User #${movement.user_id}`}</td>
                            <td>
                              <span
                                className={`movement-action ${movement.action === 'JOIN' ? 'join' : 'leave'}`}
                              >
                                {movement.action === 'JOIN' ? 'Joined team' : 'Left team'}
                              </span>
                            </td>
                            <td>{new Date(movement.occurred_at).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="panel-card">
                  <h3 className="panel-title">Team Alerts</h3>
                  {internPerformance.team_alerts.length === 0 ? (
                    <p className="muted">No alert at the moment.</p>
                  ) : (
                    <div className="team-alert-list">
                      {internPerformance.team_alerts.map((alert) => (
                        <div key={alert} className="team-alert-item">
                          <span className="team-alert-dot" aria-hidden="true" />
                          <span className={`team-alert-badge ${getAlertLevel(alert)}`}>
                            {getAlertLevel(alert).toUpperCase()}
                          </span>
                          <span className="team-alert-text">{alert}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="panel-card">
                  <h3 className="panel-title">Intern Leaderboard</h3>
                  {internPerformance.leaderboard.length === 0 ? (
                    <p className="muted">No activity in selected period.</p>
                  ) : (
                    <table className="simple-table">
                      <thead>
                        <tr>
                          <th>Intern</th>
                          <th>Assigned</th>
                          <th>Done</th>
                          <th>In Progress</th>
                          <th>Overdue</th>
                          <th>On-time %</th>
                          <th>Updates</th>
                          <th>Status Changes</th>
                          <th>Done Events</th>
                          <th>Stuck</th>
                          <th>No Update (day)</th>
                          <th>Avg Completion (h)</th>
                          <th>Contribution</th>
                          <th>Alerts</th>
                        </tr>
                      </thead>
                      <tbody>
                        {internPerformance.leaderboard.map((row) => (
                          <tr key={row.user_id}>
                            <td>{row.intern.full_name || row.intern.email || `User #${row.user_id}`}</td>
                            <td>{row.metrics.assigned_task_count}</td>
                            <td>{row.metrics.done_task_count}</td>
                            <td>{row.metrics.in_progress_task_count}</td>
                            <td>{row.metrics.delayed_task_count}</td>
                            <td>{row.metrics.on_time_completion_rate_percent}%</td>
                            <td>{row.metrics.update_count}</td>
                            <td>{row.metrics.status_change_count}</td>
                            <td>{row.metrics.done_transition_count}</td>
                            <td>{row.metrics.stuck_task_count}</td>
                            <td>{row.metrics.no_update_days}</td>
                            <td>{row.metrics.avg_completion_time_hours}</td>
                            <td>{row.metrics.contribution_rate_percent}%</td>
                            <td>{row.alerts.join(', ') || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="panel-card">
                  <h3 className="panel-title">Team Trend ({internPerformance.period.trend_by})</h3>
                  {internPerformance.trend.length === 0 ? (
                    <p className="muted">No trend data.</p>
                  ) : (
                    <table className="simple-table">
                      <thead>
                        <tr>
                          <th>Period Start</th>
                          <th>Updates</th>
                          <th>Status Changes</th>
                          <th>Done</th>
                          <th>Contributors</th>
                        </tr>
                      </thead>
                      <tbody>
                        {internPerformance.trend.map((point) => (
                          <tr key={point.period_start}>
                            <td>{point.period_start}</td>
                            <td>{point.updates}</td>
                            <td>{point.status_changes}</td>
                            <td>{point.done_transitions}</td>
                            <td>{point.unique_contributors}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="panel-card">
                  <h3 className="panel-title">Activity Timeline</h3>
                  {timelineRows.length === 0 ? (
                    <p className="muted">No activity timeline in selected period.</p>
                  ) : (
                    <table className="simple-table">
                      <thead>
                        <tr>
                          <th>Time</th>
                          <th>Intern</th>
                          <th>Task</th>
                          <th>Field</th>
                          <th>Old</th>
                          <th>New</th>
                        </tr>
                      </thead>
                      <tbody>
                        {timelineRows.map((row, index) => (
                          <tr key={`${row.user_id}-${row.task_id}-${row.changed_at}-${index}`}>
                            <td>{new Date(row.changed_at).toLocaleString()}</td>
                            <td>{row.intern_name}</td>
                            <td>{row.task_title}</td>
                            <td>{row.field_name}</td>
                            <td>{row.old_value ?? '-'}</td>
                            <td>{row.new_value ?? '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>

                <div className="panel-card">
                  <h3 className="panel-title">Red Alert List</h3>
                  {redAlertRows.length === 0 ? (
                    <p className="muted">No intern is currently at red alert level.</p>
                  ) : (
                    <table className="simple-table">
                      <thead>
                        <tr>
                          <th>Intern</th>
                          <th>Risk Signals</th>
                          <th>No Update (day)</th>
                          <th>Overdue</th>
                          <th>Stuck</th>
                          {canManageTeam ? <th>Action</th> : null}
                        </tr>
                      </thead>
                      <tbody>
                        {redAlertRows.map((row) => (
                          <tr key={`red-alert-${row.user_id}`}>
                            <td>{row.intern.full_name || row.intern.email || `User #${row.user_id}`}</td>
                            <td>{row.criticalAlerts.join(', ')}</td>
                            <td>{row.metrics.no_update_days}</td>
                            <td>{row.metrics.delayed_task_count}</td>
                            <td>{row.metrics.stuck_task_count}</td>
                            {canManageTeam ? (
                              <td>
                                <button
                                  type="button"
                                  className="btn btn-secondary"
                                  onClick={() => void handleSendInternWarning(row)}
                                  disabled={warningUserId === row.user_id}
                                >
                                  {warningUserId === row.user_id ? 'Sending...' : 'Send Warning'}
                                </button>
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              </>
            )}
            </motion.div>
          )}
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
                          />
                        ) : (
                          <span className="project-member-avatar">
                            {getProjectMemberName(projectMember).trim().charAt(0).toUpperCase() || '?'}
                          </span>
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
