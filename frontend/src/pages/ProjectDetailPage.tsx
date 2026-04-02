
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { projectService, type GitlabRepositorySummary, type Project, type ProjectMember } from '../services/project.service';
import { sprintService } from '../services/sprint.service';
import { taskService } from '../services/task.service';
import { permissionService } from '../services/permission.service';
import { formatVietnamDate } from '../utils/datetime';

const tokenScopeOptions = [
	{ value: 'api', label: 'api', description: 'Read and write access to project APIs.' },
	{ value: 'read_api', label: 'read_api', description: 'Read-only access to project APIs.' },
	{ value: 'read_repository', label: 'read_repository', description: 'Read access to repository source code.' },
	{ value: 'write_repository', label: 'write_repository', description: 'Write access to repository source code.' },
	{ value: 'read_registry', label: 'read_registry', description: 'Read access to container registry images.' },
	{ value: 'write_registry', label: 'write_registry', description: 'Write access to container registry images.' },
] as const;

const tokenExpiryDayOptions = [
	{ value: '7', label: '7 days' },
	{ value: '30', label: '30 days' },
	{ value: '60', label: '60 days' },
	{ value: '90', label: '90 days' },
	{ value: '180', label: '180 days' },
	{ value: '365', label: '365 days' },
	{ value: '', label: 'No expiry' },
] as const;

export const ProjectDetailPage = () => {
	const navigate = useNavigate();
	const location = useLocation();
	const { id } = useParams();
	const projectId = Number(id);

	const [project, setProject] = useState<Project | null>(null);
	const [members, setMembers] = useState<ProjectMember[]>([]);
	const [sprints, setSprints] = useState<any[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [tokenLoading, setTokenLoading] = useState(false);
	const [tokenInfoLoading, setTokenInfoLoading] = useState(false);
	const [tokenMessage, setTokenMessage] = useState<string | null>(null);
	const [tokenMessageType, setTokenMessageType] = useState<'success' | 'error'>('success');
	const [currentAccessToken, setCurrentAccessToken] = useState<string | null>(null);
	const [currentTokenExpiresAt, setCurrentTokenExpiresAt] = useState<string | null>(null);
	const [currentTokenRepoId, setCurrentTokenRepoId] = useState<string | null>(null);
	const [tokenScopes, setTokenScopes] = useState<string[]>(['api']);
	const [tokenAccessLevel, setTokenAccessLevel] = useState('40');
	const [tokenExpiresDays, setTokenExpiresDays] = useState('90');
	const [activeModal, setActiveModal] = useState<'token' | 'repository' | 'edit' | 'delete' | null>(null);
	const [editName, setEditName] = useState('');
	const [editDescription, setEditDescription] = useState('');
	const [editStatus, setEditStatus] = useState<'planning' | 'active' | 'on_hold' | 'completed' | 'cancelled'>('planning');
	const [editMessage, setEditMessage] = useState<string | null>(null);
	const [editLoading, setEditLoading] = useState(false);
	const [deleteConfirmText, setDeleteConfirmText] = useState('');
	const [deleteMessage, setDeleteMessage] = useState<string | null>(null);
	const [deleteLoading, setDeleteLoading] = useState(false);
	const [repoOptions, setRepoOptions] = useState<GitlabRepositorySummary[]>([]);
	const [linkedRepository, setLinkedRepository] = useState<GitlabRepositorySummary | null>(null);
	const [repoLoading, setRepoLoading] = useState(false);
	const [repoLinking, setRepoLinking] = useState(false);
	const [linkedRepoLoading, setLinkedRepoLoading] = useState(false);
	const [repoMessage, setRepoMessage] = useState<string | null>(null);
	const [selectedRepoId, setSelectedRepoId] = useState('');
	const statusClassName = (status?: string) => {
		switch (status) {
			case 'active':
				return 'is-active';
			case 'planning':
				return 'is-planning';
			case 'on_hold':
				return 'is-on-hold';
			case 'completed':
				return 'is-completed';
			case 'cancelled':
				return 'is-cancelled';
			default:
				return 'is-planning';
		}
	};

	const statusLabel = (status?: string) => {
		if (!status) return 'n/a';
		return status.replace(/_/g, ' ');
	};

	const [statusFilter, setStatusFilter] = useState<'ALL' | 'PLANNING' | 'ACTIVE' | 'DONE'>('ALL');
	const [searchTerm, setSearchTerm] = useState('');
	const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
	const [confirmDialog, setConfirmDialog] = useState<{ open: boolean; message: string; onConfirm: () => void } | null>(null);

	const [permissions, setPermissions] = useState<string[]>([]);
	const [loadingPermissions, setLoadingPermissions] = useState(true);
	const [taskCountBySprint, setTaskCountBySprint] = useState<Record<number, number>>({});

	const defaultSprintForm = {
		name: '',
		goal: '',
		start_date: '',
		end_date: '',
	};
	const [sprintForm, setSprintForm] = useState(defaultSprintForm);

	const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
		setToast({ message, type });
		window.setTimeout(() => setToast(null), 3000);
	};

	const getApiErrorMessage = (err: any, fallback: string) => {
		return err?.response?.data?.error || err?.response?.data?.message || err?.message || fallback;
	};

	const setTokenInfoState = (tokenInfo: { access_token: string | null; token_expires_at: string | null; repo_id: string | null } | null) => {
		setCurrentAccessToken(tokenInfo?.access_token ?? null);
		setCurrentTokenExpiresAt(tokenInfo?.token_expires_at ?? null);
		setCurrentTokenRepoId(tokenInfo?.repo_id ?? null);
	};

	const loadCurrentTokenInfo = async () => {
		const tokenInfo = await projectService.getGitlabAccessToken(projectId);
		setTokenInfoState(tokenInfo);
	};

	const showConfirm = (message: string, onConfirm: () => void) => {
		setConfirmDialog({ open: true, message, onConfirm });
	};

	const filteredSprints = useMemo(() => {
		let list = [...sprints];
		if (statusFilter !== 'ALL') {
			list = list.filter((s) => s.status === statusFilter);
		}
		if (searchTerm.trim()) {
			const lower = searchTerm.trim().toLowerCase();
			list = list.filter((s) =>
				s.name.toLowerCase().includes(lower) ||
				(s.goal || '').toLowerCase().includes(lower)
			);
		}
		return list.sort((a, b) => new Date(a.start_date).getTime() - new Date(b.start_date).getTime());
	}, [sprints, statusFilter, searchTerm]);

	useEffect(() => {
		void loadProject();
		void loadSprints();
		void loadPermissions();
	}, [projectId]);

	const loadPermissions = async () => {
		try {
			setLoadingPermissions(true);
			const perms = await permissionService.getMyPermissions(projectId);
			setPermissions(perms);
		} catch (err) {
			console.error('Failed to load permissions:', err);
			setPermissions([]);
		} finally {
			setLoadingPermissions(false);
		}
	};

	const loadSprints = async () => {
		if (!Number.isFinite(projectId)) {
			return;
		}

		try {
			const sprintList = await sprintService.getByProject(projectId) as any;
			setSprints(sprintList?.data || []);

			// Load task counts per sprint
			const counts = await Promise.all(
				(sprintList?.data || []).map(async (s: any) => {
					try {
						const tRes = await taskService.getBySprint(s.id) as any;
						const taskArray = Array.isArray(tRes) ? tRes : Array.isArray(tRes?.data) ? tRes.data : [];
						return { sprintId: s.id, count: taskArray.length, tasks: taskArray };
					} catch (err) {
						console.error(`Failed to load tasks for sprint ${s.id}:`, err);
						return { sprintId: s.id, count: 0, tasks: [] };
					}
				})
			);
			
			const countMap: Record<number, number> = {};
			const sprintTasksMap: Record<number, any[]> = {};
			
			counts.forEach((item) => {
				countMap[item.sprintId] = item.count;
				sprintTasksMap[item.sprintId] = item.tasks;
			});
			
			setTaskCountBySprint(countMap);
			// Store sprint tasks for delete confirmation dialog
			(window as any).sprintTasksMap = sprintTasksMap;
		} catch (err: any) {
			console.error('Failed to load sprints:', err);
		}
	};

	const loadProject = async () => {
		if (!Number.isFinite(projectId)) {
			setError('Invalid project id.');
			setLoading(false);
			return;
		}

		try {
			setLoading(true);
			setError(null);

			const [projectData, memberData] = await Promise.all([
				projectService.getProjectById(projectId),
				projectService.getProjectMembers(projectId),
			]);

			setProject(projectData);
			setMembers(memberData);
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Unable to load project details.';
			setError(message);
		} finally {
			setLoading(false);
		}
	};

	const handleRotateToken = async () => {
		try {
			setTokenLoading(true);
			setTokenMessage(null);
			setTokenMessageType('success');

			const parsedScopes = tokenScopes.map((scope) => scope.trim()).filter(Boolean);
			if (parsedScopes.length === 0) {
				setTokenMessageType('error');
				setTokenMessage('Please select at least one scope.');
				return;
			}

			const parsedAccessLevel = Number(tokenAccessLevel);
			if (!Number.isFinite(parsedAccessLevel)) {
				setTokenMessageType('error');
				setTokenMessage('Access level must be a valid number.');
				return;
			}

			const expiresInput = tokenExpiresDays.trim();
			const parsedExpiresDays = expiresInput === '' ? null : Number(expiresInput);
			if (parsedExpiresDays !== null && (!Number.isFinite(parsedExpiresDays) || parsedExpiresDays < 0)) {
				setTokenMessageType('error');
				setTokenMessage('Please choose a valid expiration option.');
				return;
			}

			const result = await projectService.rotateGitlabAccessToken(projectId, {
				scopes: parsedScopes.length > 0 ? parsedScopes : undefined,
				access_level: parsedAccessLevel,
				expires_days: parsedExpiresDays,
			});
			await loadCurrentTokenInfo();

			const expiresAtText = result.token_expires_at ? formatVietnamDate(result.token_expires_at) : 'no expiry';
			setTokenMessageType('success');
			setTokenMessage(`${result.message}. Expires: ${expiresAtText}`);
			showToast('Project access token updated successfully.', 'success');
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Failed to rotate GitLab access token.';
			setTokenMessageType('error');
			setTokenMessage(message);
		} finally {
			setTokenLoading(false);
		}
	};

	const handleCopyCurrentToken = async () => {
		if (!currentAccessToken) {
			return;
		}

		try {
			await navigator.clipboard.writeText(currentAccessToken);
			showToast('Access token copied to clipboard.', 'success');
		} catch {
			showToast('Unable to copy token. Please copy manually.', 'error');
		}
	};

	const toggleTokenScope = (scope: string) => {
		setTokenScopes((prev) => {
			if (prev.includes(scope)) {
				return prev.filter((item) => item !== scope);
			}
			return [...prev, scope];
		});
	};

	const openModal = (modal: 'token' | 'repository' | 'edit' | 'delete') => {
		if (!project) return;
		setTokenMessage(null);

		if (modal === 'edit') {
			setEditName(project.name ?? '');
			setEditDescription(project.description ?? '');
			setEditStatus((project.status as typeof editStatus) ?? 'planning');
			setEditMessage(null);
		}

		if (modal === 'delete') {
			setDeleteConfirmText('');
			setDeleteMessage(null);
		}

		setActiveModal(modal);
	};

	const closeModal = () => {
		setActiveModal(null);
		setRepoMessage(null);
		setLinkedRepository(null);
		const params = new URLSearchParams(location.search);
		if (!params.has('settings')) {
			return;
		}
		params.delete('settings');
		const nextSearch = params.toString();
		navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ''}${location.hash}`, { replace: true });
	};

	useEffect(() => {
		if (!project) {
			return;
		}

		const params = new URLSearchParams(location.search);
		const requested = params.get('settings');
		if (requested === 'token' || requested === 'repository' || requested === 'edit' || requested === 'delete') {
			openModal(requested);
			params.delete('settings');
			const nextSearch = params.toString();
			navigate(`${location.pathname}${nextSearch ? `?${nextSearch}` : ''}${location.hash}`, { replace: true });
		}
	}, [location.search, location.pathname, location.hash, project]);

	useEffect(() => {
		if (activeModal !== 'token' || !Number.isFinite(projectId)) {
			return;
		}

		void (async () => {
			try {
				setTokenInfoLoading(true);
				await loadCurrentTokenInfo();
			} catch {
				setTokenInfoState(null);
			} finally {
				setTokenInfoLoading(false);
			}
		})();
	}, [activeModal, projectId]);

	useEffect(() => {
		if (activeModal !== 'repository' || !Number.isFinite(projectId)) {
			return;
		}

		void (async () => {
			try {
				setLinkedRepoLoading(true);
				const repository = await projectService.getLinkedGitlabRepository(projectId);
				setLinkedRepository(repository);
			} catch {
				setLinkedRepository(null);
			} finally {
				setLinkedRepoLoading(false);
			}
		})();

		const canManageRepositoryLink = permissions.includes('MANAGE_PERMISSIONS');
		if (!canManageRepositoryLink) {
			setRepoMessage(null);
			setRepoOptions([]);
			setSelectedRepoId(project?.gitlabProjectId ? String(project.gitlabProjectId) : '');
			return;
		}

		void (async () => {
			try {
				setRepoLoading(true);
				setRepoMessage(null);
				const repositories = await projectService.getGitlabRepositories(projectId);
				setRepoOptions(repositories);
				const currentRepoId = project?.gitlabProjectId ?? '';
				const hasCurrent = repositories.some((repo) => String(repo.id) === String(currentRepoId));
				if (hasCurrent) {
					setSelectedRepoId(String(currentRepoId));
					return;
				}
				setSelectedRepoId(repositories.length > 0 ? String(repositories[0].id) : '');
			} catch (err: any) {
				const message = getApiErrorMessage(err, 'Failed to load GitLab repositories.');
				setRepoMessage(message);
				setRepoOptions([]);
				setSelectedRepoId('');
			} finally {
				setRepoLoading(false);
			}
		})();
	}, [activeModal, projectId, project?.gitlabProjectId, permissions]);

	const handleLinkRepository = async () => {
		if (!selectedRepoId) {
			setRepoMessage('Please choose a repository.');
			return;
		}

		try {
			setRepoLinking(true);
			setRepoMessage(null);
			const updatedProject = await projectService.linkGitlabRepository(projectId, selectedRepoId);
			setProject(updatedProject);
			closeModal();
			showToast('Repository linked successfully.', 'success');
		} catch (err: any) {
			const message = getApiErrorMessage(err, 'Failed to link repository.');
			setRepoMessage(message);
		} finally {
			setRepoLinking(false);
		}
	};

	useEffect(() => {
		if (!location.hash) {
			return;
		}
		const idFromHash = location.hash.slice(1);
		if (!idFromHash) {
			return;
		}
		const target = document.getElementById(idFromHash);
		if (target) {
			target.scrollIntoView({ behavior: 'smooth', block: 'start' });
		}
	}, [location.hash, project]);

	const handleUpdateProject = async () => {
		if (!project) return;
		if (!canEditProjectSettings) {
			setEditMessage('You have read-only access. Ask project owner to update this setting.');
			return;
		}
		if (!editName.trim()) {
			setEditMessage('Project name is required.');
			return;
		}

		try {
			setEditLoading(true);
			setEditMessage(null);
			const updated = await projectService.updateProject(projectId, {
				name: editName.trim(),
				description: editDescription.trim(),
				status: editStatus,
			});
			closeModal();
			setProject(updated);
			showToast('Project updated successfully.', 'success');
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Failed to update project.';
			setEditMessage(message);
		} finally {
			setEditLoading(false);
		}
	};

	const handleDeleteProject = async () => {
		if (!project) return;
		if (!canEditProjectSettings) {
			setDeleteMessage('You have read-only access. Ask project owner to update this setting.');
			return;
		}
		if (deleteConfirmText.trim() !== project.name.trim()) {
			setDeleteMessage('Please type the exact project name to confirm deletion.');
			return;
		}

		try {
			setDeleteLoading(true);
			setDeleteMessage(null);
			await projectService.deleteProject(projectId);
			closeModal();
			showToast('Project deleted successfully.', 'success');
			window.setTimeout(() => {
				navigate('/my-projects');
			}, 900);
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Failed to delete project.';
			setDeleteMessage(message);
			showToast(message, 'error');
		} finally {
			setDeleteLoading(false);
		}
	};

	if (loading) {
		return (
			<div className="page-shell">
				<p>Loading project details...</p>
			</div>
		);
	}

	if (error || !project) {
		return (
			<div className="page-shell">
				<p className="error-text">{error ?? 'Project not found.'}</p>
				<button type="button" className="btn btn-secondary" onClick={() => void loadProject()}>
					Try again
				</button>
			</div>
		);
	}

	const isGitlabLinked = Boolean(project.gitlabProjectId || project.gitlabProjectUrl);
	const selectedRepository = repoOptions.find((repo) => String(repo.id) === selectedRepoId) ?? null;
	const creatorLabel = `U-${project.created_by}`;
	const modalTitle =
		activeModal === 'token'
			? 'Project Access Token'
			: activeModal === 'repository'
				? 'Repository'
				: activeModal === 'edit'
					? 'Edit Project'
					: 'Delete Project';
	const modalClassName = activeModal === 'token' ? 'project-setting-modal project-setting-modal--token' : 'project-setting-modal';
	const sprintTotal = sprints.length;
	const totalTasks = Object.values(taskCountBySprint).reduce((sum, count) => sum + count, 0);
	const avgTasksPerSprint = sprintTotal > 0 ? Math.round((totalTasks / sprintTotal) * 10) / 10 : 0;
	const activeSprintCount = sprints.filter((item) => String(item?.status || '').toUpperCase() === 'ACTIVE').length;
	const completedSprintCount = sprints.filter((item) => String(item?.status || '').toUpperCase() === 'DONE').length;
	const planningSprintCount = sprints.filter((item) => String(item?.status || '').toUpperCase() === 'PLANNING').length;
	const ownerCount = members.filter((item) => String(item.role || '').toLowerCase() === 'owner').length;
	const overdueSprintCount = sprints.filter((item) => {
		const status = String(item?.status || '').toUpperCase();
		if (status === 'DONE') {
			return false;
		}
		if (!item?.end_date) {
			return false;
		}
		return new Date(item.end_date).getTime() < Date.now();
	}).length;
	const canManageWorkspace =
		permissions.includes('MANAGE_MEMBER') || permissions.includes('MANAGE_PERMISSIONS') || permissions.includes('MANAGE_PROJECT');
	const canManageRepositoryLink = permissions.includes('MANAGE_PERMISSIONS');
	const canEditProjectSettings = canManageWorkspace;
	const shouldShowSelectedRepositoryPreview = Boolean(
		canManageRepositoryLink &&
		selectedRepository &&
		(!linkedRepository || String(selectedRepository.id) !== String(linkedRepository.id)),
	);
	const permissionLabel = loadingPermissions
		? 'Checking workspace access...'
		: canManageWorkspace
			? 'Manager access'
			: 'Member access';
	const completionRate = sprintTotal > 0 ? Math.round((completedSprintCount / sprintTotal) * 100) : 0;
	const governanceItems = [
		{
			label: 'Project status',
			value: statusLabel(project.status),
			hint: `Sprint completion progress: ${completionRate}%`,
		},
		{
			label: 'Your access level',
			value: permissionLabel,
			hint: canManageWorkspace ? 'Can manage members and permissions' : 'Member-level access only',
		},
		{
			label: 'GitLab connection',
			value: isGitlabLinked ? 'Connected' : 'Not connected',
			hint: isGitlabLinked ? 'Repository and pipeline tracking are available' : 'Connect GitLab to manage code workflow',
		},
		{
			label: 'Workload density',
			value: `${avgTasksPerSprint} tasks / sprint`,
			hint: `${totalTasks} tasks across ${sprintTotal} sprints`,
		},
	];
	const topSprints = filteredSprints.slice(0, 5);
	const memberPreview = members.slice(0, 3);
	const upcomingSprints = [...sprints]
		.filter((item) => item?.end_date)
		.sort((a, b) => new Date(a.end_date).getTime() - new Date(b.end_date).getTime())
		.slice(0, 4);
	const maxSprintTaskCount = Math.max(1, ...topSprints.map((item) => {
		const sprintId = Number(item.id);
		return Number.isFinite(sprintId) ? taskCountBySprint[sprintId] || 0 : 0;
	}));
	const manageTasksHref = (() => {
		const normalizedSprints = sprints
			.map((sprint) => ({
				id: Number(sprint?.id),
				status: String(sprint?.status || '').toUpperCase(),
				startAt: sprint?.start_date ? new Date(sprint.start_date).getTime() : Number.MAX_SAFE_INTEGER,
			}))
			.filter((sprint) => Number.isFinite(sprint.id));

		if (normalizedSprints.length === 0) {
			return `/projects/${projectId}/sprint`;
		}

		const activeSprint = normalizedSprints.find((sprint) => sprint.status === 'ACTIVE');
		const planningSprint = normalizedSprints.find((sprint) => sprint.status === 'PLANNING');
		const fallbackSprint = [...normalizedSprints].sort((a, b) => a.startAt - b.startAt)[0];
		const preferredSprint = activeSprint ?? planningSprint ?? fallbackSprint;

		if (!preferredSprint) {
			return `/projects/${projectId}/sprint`;
		}

		return `/projects/${projectId}/sprint/${preferredSprint.id}/task`;
	})();

	return (
		<section className="project-detail-shell pm-overview-page">
			<header className="project-detail-hero">
				<div className="project-detail-hero__content">
					<div className="project-detail-hero__title-row">
						<div className="project-detail-hero__title">
							<p className="project-detail-hero__eyebrow">Project management workspace</p>
							<h1>{project.name}</h1>
						</div>
						<div className="project-detail-hero__actions">
							<Link className="btn btn-primary" to={`/projects/${projectId}/sprint`}>
								Manage sprints
							</Link>
							<Link className="btn btn-secondary" to={manageTasksHref}>
								Manage tasks
							</Link>
							<Link className="btn btn-secondary" to={`/projects/${projectId}/gitlab/issues`}>
								GitLab Issues
							</Link>
							<Link className="btn btn-secondary" to={`/projects/${projectId}/gitlab`}>
								GitLab hub
							</Link>
							<Link className="btn btn-secondary" to={`/projects/${projectId}/teams`}>
								Manage teams
							</Link>
						</div>
					</div>
					<p className="project-detail-hero__description">{project.description || 'This project has no description yet. You can update it in project settings.'}</p>
					<div className="project-detail-hero__chips">
						<span className={`project-status-badge ${statusClassName(project.status)}`}>{statusLabel(project.status)}</span>
						<span className={`project-signal ${isGitlabLinked ? 'is-linked' : ''}`}>
							{isGitlabLinked ? 'GitLab linked' : 'GitLab unlinked'}
						</span>
						<span className="project-detail-chip">Project #{project.id}</span>
						<span className="project-detail-chip">Owner {creatorLabel}</span>
					</div>
				</div>
			</header>

			<section className="pm-kpi-grid">
				<article className="pm-kpi-card">
					<p>Total sprints</p>
					<strong>{sprintTotal}</strong>
					<small>{planningSprintCount} sprints in planning</small>
				</article>
				<article className="pm-kpi-card">
					<p>Active sprints</p>
					<strong>{activeSprintCount}</strong>
					<small>{completedSprintCount} sprints completed</small>
				</article>
				<article className="pm-kpi-card">
					<p>Overdue sprints</p>
					<strong>{overdueSprintCount}</strong>
					<small>{overdueSprintCount === 0 ? 'No overdue sprints' : 'Schedule adjustment required'}</small>
				</article>
				<article className="pm-kpi-card">
					<p>Members</p>
					<strong>{members.length}</strong>
					<small>{ownerCount} owners assigned</small>
				</article>
			</section>

			<section className="pm-grid-main">
				<article className="project-detail-panel pm-panel pm-panel--wide">
					<div className="project-detail-panel__header">
						<h2>Sprint control board</h2>
						<p>Track sprint timeline, deadlines, and workload distribution.</p>
					</div>

					{topSprints.length === 0 ? (
						<div className="empty-card">
							<p>No sprint data yet.</p>
						</div>
					) : (
						<div className="pm-sprint-list">
							{topSprints.map((sprint) => {
								const normalizedStatus = String(sprint.status || 'PLANNING').toLowerCase();
								const sprintId = Number(sprint.id);
								const taskCount = Number.isFinite(sprintId) ? taskCountBySprint[sprintId] || 0 : 0;
								const loadRatio = Math.min(100, Math.round((taskCount / maxSprintTaskCount) * 100));
								const startDate = sprint.start_date ? new Date(sprint.start_date).toLocaleDateString() : '-';
								const endDate = sprint.end_date ? new Date(sprint.end_date).toLocaleDateString() : '-';

								return (
									<div className="pm-sprint-row" key={sprint.id}>
										<div>
											<strong>{sprint.name || `Sprint #${sprint.id}`}</strong>
											<p>{startDate} - {endDate}</p>
											<div className="pm-sprint-load">
												<span style={{ width: `${loadRatio}%` }} />
											</div>
										</div>
										<div className="pm-sprint-meta">
											<span className={`project-status-badge ${statusClassName(normalizedStatus)}`}>
												{String(sprint.status || 'PLANNING').replace('_', ' ')}
											</span>
											<span>{taskCount} tasks • {loadRatio}% load</span>
										</div>
									</div>
								);
							})}
						</div>
					)}
				</article>

				<article className="project-detail-panel pm-panel">
					<div className="project-detail-panel__header">
						<h2>Governance and control</h2>
						<p>Operational indicators for management decisions.</p>
					</div>

					<div className="pm-govern-list">
						{governanceItems.map((item) => (
							<div className="pm-govern-item" key={item.label}>
								<div>
									<span>{item.label}</span>
									<p>{item.hint}</p>
								</div>
								<strong>{item.value}</strong>
							</div>
						))}
					</div>
				</article>
			</section>

			<section className="pm-grid-secondary">
				<article id="project-members" className="project-detail-panel pm-panel">
					<div className="project-detail-panel__header">
						<h2>Upcoming milestones</h2>
						<p>Nearest sprint deadlines to support priority planning.</p>
					</div>

					{upcomingSprints.length === 0 ? (
						<div className="empty-card">
							<p>No upcoming sprint deadlines.</p>
						</div>
					) : (
						<div className="pm-milestone-list">
							{upcomingSprints.map((sprint) => {
								const sprintId = Number(sprint.id);
								const sprintTasks = Number.isFinite(sprintId) ? taskCountBySprint[sprintId] || 0 : 0;
								const dueDate = new Date(sprint.end_date).toLocaleDateString();
								const status = String(sprint.status || 'PLANNING').toLowerCase();
								return (
									<div className="pm-milestone-row" key={sprint.id}>
										<div className="project-member-cell project-member-cell--identity">
											<span className="project-member-avatar">{String(sprint.name || `S${sprint.id}`).charAt(0).toUpperCase()}</span>
											<div>
												<strong>{sprint.name || `Sprint #${sprint.id}`}</strong>
												<p>Due: {dueDate} • {sprintTasks} tasks</p>
											</div>
										</div>
										<span className={`project-status-badge ${statusClassName(status)}`}>{String(sprint.status || 'PLANNING').replace('_', ' ')}</span>
									</div>
								);
							})}
							<Link className="pm-inline-link" to={`/projects/${projectId}/sprints`}>
								Open sprint workspace
							</Link>
						</div>
					)}
				</article>

				<article className="project-detail-panel pm-panel">
					<div className="project-detail-panel__header">
						<h2>Project team</h2>
						<p>Current assignees and role ownership.</p>
					</div>
					{memberPreview.length === 0 ? (
						<div className="empty-card">
							<p>No members yet.</p>
						</div>
					) : (
						<div className="pm-member-list">
							{memberPreview.map((member) => {
								const memberName = member.user?.full_name || member.user?.email || `User ${member.userId}`;
								const memberSub = member.user?.email || `ID #${member.userId}`;
								const memberAvatar = memberName.trim().charAt(0).toUpperCase() || '?';
								return (
									<div className="pm-member-row" key={member.id}>
										<div className="project-member-cell project-member-cell--identity">
											<span className="project-member-avatar">{memberAvatar}</span>
											<div>
												<strong>{memberName}</strong>
												<p>{memberSub}</p>
											</div>
										</div>
										<span className="role-pill">{member.role}</span>
									</div>
								);
							})}
							<Link className="pm-inline-link" to={`/projects/${projectId}/members`}>
								Open full member directory
							</Link>
						</div>
					)}
				</article>

				<section id="project-settings" className="project-detail-panel pm-panel">
					<div className="project-detail-panel__header">
						<h2>Management tools</h2>
						<p>Quick access to core project administration actions.</p>
					</div>
					<div className="pm-actions-grid">
						<Link className="project-settings-option" to={`/projects/${projectId}/members`}>
							<i className="bi bi-people" aria-hidden="true" />
							<span>Member directory</span>
						</Link>
						<Link className="project-settings-option" to={`/projects/${projectId}/teams`}>
							<i className="bi bi-diagram-3" aria-hidden="true" />
							<span>Manage teams</span>
						</Link>
						<Link className="project-settings-option" to={`/projects/${projectId}/sprints`}>
							<i className="bi bi-kanban" aria-hidden="true" />
							<span>Manage sprints</span>
						</Link>
						<Link className="project-settings-option" to={manageTasksHref}>
							<i className="bi bi-list-task" aria-hidden="true" />
							<span>Manage tasks</span>
						</Link>
						<Link className="project-settings-option" to={`/projects/${projectId}/gitlab`}>
							<i className="bi bi-git" aria-hidden="true" />
							<span>GitLab hub</span>
						</Link>
						<button type="button" className="project-settings-option" onClick={() => openModal('token')}>
							<i className="bi bi-key" aria-hidden="true" />
							<span>Project access token</span>
						</button>
						<button
							type="button"
							className="project-settings-option"
							onClick={() => openModal('edit')}
							disabled={!canEditProjectSettings}
							title={!canEditProjectSettings ? 'Read-only access' : undefined}
						>
							<i className="bi bi-pencil-square" aria-hidden="true" />
							<span>Edit project</span>
						</button>
						<button type="button" className="project-settings-option" onClick={() => openModal('repository')}>
							<i className="bi bi-journal-code" aria-hidden="true" />
							<span>Repository details</span>
						</button>
						<button
							type="button"
							className="project-settings-option danger"
							onClick={() => openModal('delete')}
							disabled={!canEditProjectSettings}
							title={!canEditProjectSettings ? 'Read-only access' : undefined}
						>
							<i className="bi bi-trash" aria-hidden="true" />
							<span>Delete project</span>
						</button>
					</div>
				</section>
			</section>

			<section className="pm-footnote">
				<span>Project ID #{project.id}</span>
				<span>Owner {creatorLabel}</span>
				<span>{completionRate}% sprint completion</span>
				<span>{isGitlabLinked ? 'GitLab connected' : 'GitLab not connected'}</span>
			</section>

			{toast ? (
				<div className={`toast-box toast-${toast.type}`} role="status" aria-live="polite">
					{toast.message}
				</div>
			) : null}

			{activeModal ? (
				<div className="modal-overlay" onClick={closeModal}>
					<div className={modalClassName} onClick={(event) => event.stopPropagation()}>
						<div className="project-setting-modal__header">
							<h2>{modalTitle}</h2>
							<button type="button" className="icon-button project-setting-modal__close" onClick={closeModal}>
								<i className="bi bi-x-lg" aria-hidden="true" />
							</button>
						</div>

						{activeModal === 'token' ? (
							<>
								<p className="muted">Generate or rotate GitLab token for automation pipelines and integrations.</p>
								<div className="project-token-modal">
									{tokenInfoLoading ? <p className="muted">Loading current access token...</p> : null}
									{!tokenInfoLoading && currentAccessToken ? (
										<section className="project-token-current-card">
											<div className="project-token-current-card__header">
												<div>
													<p className="project-token-current-card__label">Current token</p>
													<strong>Project Access Token is active</strong>
												</div>
												<button type="button" className="btn btn-secondary" onClick={() => void handleCopyCurrentToken()}>
													Copy token
												</button>
											</div>
											<label className="form-field project-token-current-field">
												<span>Token value</span>
												<div className="project-token-current-value">{currentAccessToken}</div>
											</label>
											<div className="project-token-current-meta">
												<span>Expires: {currentTokenExpiresAt ? new Date(currentTokenExpiresAt).toLocaleDateString() : 'No expiry'}</span>
												{currentTokenRepoId ? <span>Repository ID: {currentTokenRepoId}</span> : null}
											</div>
										</section>
									) : null}
									{!tokenInfoLoading && !currentAccessToken ? (
										<section className="project-token-empty-card">
											<strong>No active project token</strong>
											<p>Create one below to enable CI automation and integration actions for this project.</p>
										</section>
									) : null}

									<section className="project-token-create-card">
										<p className="project-token-create-card__title">Create or rotate token</p>
								{tokenMessage ? (
									<div className={`project-detail-inline-message ${tokenMessageType === 'error' ? 'project-detail-inline-message--danger' : ''}`}>
										{tokenMessage}
									</div>
								) : null}

								<div className="token-options-form token-options-form--modern">
									<div className="form-field">
										<span>Select scopes</span>
										<div className="project-scope-picker" role="group" aria-label="Token scopes">
											{tokenScopeOptions.map((scopeOption) => (
												<label key={scopeOption.value} className="project-scope-option">
													<input
														type="checkbox"
														checked={tokenScopes.includes(scopeOption.value)}
														onChange={() => toggleTokenScope(scopeOption.value)}
													/>
													<div>
														<strong>{scopeOption.label}</strong>
														<p>{scopeOption.description}</p>
													</div>
												</label>
											))}
										</div>
									</div>

									<label className="form-field">
										<span>Access level</span>
										<select value={tokenAccessLevel} onChange={(event) => setTokenAccessLevel(event.target.value)}>
											<option value="10">Guest</option>
											<option value="20">Reporter</option>
											<option value="30">Developer</option>
											<option value="40">Maintainer</option>
											<option value="50">Owner</option>
										</select>
									</label>

									<label className="form-field">
										<span>Expires in days</span>
										<select value={tokenExpiresDays} onChange={(event) => setTokenExpiresDays(event.target.value)}>
											{tokenExpiryDayOptions.map((option) => (
												<option key={option.label} value={option.value}>
													{option.label}
												</option>
											))}
										</select>
									</label>

									<div className="project-detail-token-actions">
										<button type="button" className="btn btn-primary" onClick={() => void handleRotateToken()} disabled={tokenLoading}>
											{tokenLoading ? 'Creating token...' : 'Create Project Access Token'}
										</button>
									</div>
								</div>
									</section>
								</div>
							</>
						) : activeModal === 'repository' ? (
							<div className="project-setting-modal__content project-repository-modal">
								<p className="muted">Select one GitLab repository to map code, pipelines, and merge requests to this workspace.</p>
								{repoMessage ? <div className="project-detail-inline-message project-detail-inline-message--danger">{repoMessage}</div> : null}
								{!canManageRepositoryLink ? (
									<div className="project-detail-inline-message">
										You have read-only access for repository settings. Ask a project manager to relink repository.
									</div>
								) : null}
								<div className="project-repository-hero">
									<div>
										<p className="project-repository-hero__label">Integration status</p>
										<strong>{isGitlabLinked ? 'GitLab connected' : 'GitLab not linked yet'}</strong>
										<p className="muted">
											{isGitlabLinked
												? 'Your project is currently linked. Selecting another repository will replace the current link.'
												: 'Link a repository to unlock pipeline metrics, merge request checks, and security sync.'}
										</p>
									</div>
									<span className={`project-signal ${isGitlabLinked ? 'is-linked' : ''}`}>
										{isGitlabLinked ? 'Connected to GitLab' : 'No GitLab repository linked'}
									</span>
								</div>
								<div className="project-repository-preview project-repository-preview--summary">
									{linkedRepoLoading ? (
										<div className="project-repository-preview__loading">Loading linked repository...</div>
									) : linkedRepository ? (
										<>
											<div>
												<span>Name</span>
												<strong>{linkedRepository.name}</strong>
											</div>
											<div>
												<span>Path</span>
												<strong>{linkedRepository.path_with_namespace}</strong>
											</div>
											<div>
												<span>Visibility</span>
												<strong>{linkedRepository.visibility ?? 'private'}</strong>
											</div>
										</>
									) : (
										<div className="project-repository-preview__loading">No linked repository found.</div>
									)}
								</div>
								<div className="project-repository-picker">
									<label className="form-field">
										<span>{canManageRepositoryLink ? 'Select repository to relink' : 'Repository'}</span>
										<select
											value={selectedRepoId}
											onChange={(event) => setSelectedRepoId(event.target.value)}
											disabled={!canManageRepositoryLink || repoLoading || repoOptions.length === 0 || repoLinking}
										>
											{!canManageRepositoryLink ? (
												<option value="">Read-only mode</option>
											) : null}
											{repoLoading ? <option value="">Loading repositories...</option> : null}
											{canManageRepositoryLink && !repoLoading && repoOptions.length === 0 ? <option value="">No repositories found</option> : null}
											{repoOptions.map((repo) => (
												<option key={repo.id} value={String(repo.id)}>
													{repo.path_with_namespace}
												</option>
											))}
										</select>
									</label>
									{shouldShowSelectedRepositoryPreview ? (
										<div className="project-repository-preview">
											<div>
												<span>Name</span>
												<strong>{selectedRepository?.name}</strong>
											</div>
											<div>
												<span>Path</span>
												<strong>{selectedRepository?.path_with_namespace}</strong>
											</div>
											<div>
												<span>Visibility</span>
												<strong>{selectedRepository?.visibility ?? 'private'}</strong>
											</div>
										</div>
									) : null}
									{canManageRepositoryLink && selectedRepository && !shouldShowSelectedRepositoryPreview ? (
										<p className="muted project-repository-selection-note">Selected repository is currently linked.</p>
									) : null}
									<div className="project-detail-token-actions project-repository-actions">
										<button
											type="button"
											className="btn btn-primary"
											onClick={() => void handleLinkRepository()}
											disabled={!canManageRepositoryLink || repoLoading || repoOptions.length === 0 || repoLinking || !selectedRepoId}
										>
											{!canManageRepositoryLink ? 'Manager permission required' : repoLinking ? 'Linking...' : 'Link repository'}
										</button>
										{project.gitlabProjectUrl ? (
											<a className="btn btn-secondary" href={project.gitlabProjectUrl} target="_blank" rel="noreferrer">
												Open linked repository
											</a>
										) : (
											<button type="button" className="btn btn-secondary" disabled>
												Open linked repository
											</button>
										)}
									</div>
								</div>
								<p className="muted project-repository-tip">Tip: keep one repository linked per project for cleaner activity and metrics history.</p>
							</div>
						) : activeModal === 'edit' ? (
							<div className="project-setting-modal__content">
								<p className="muted">Update project information and status.</p>
								{!canEditProjectSettings ? <div className="project-detail-inline-message">You have read-only access. Ask project owner to update this setting.</div> : null}
								{editMessage ? <div className="project-detail-inline-message">{editMessage}</div> : null}
								<div className="token-options-form token-options-form--modern token-options-form--edit">
									<label className="form-field">
										<span>Project name</span>
										<input type="text" value={editName} onChange={(event) => setEditName(event.target.value)} placeholder="Project name" disabled={!canEditProjectSettings} />
									</label>
									<label className="form-field">
										<span>Status</span>
										<select value={editStatus} onChange={(event) => setEditStatus(event.target.value as typeof editStatus)} disabled={!canEditProjectSettings}>
											<option value="planning">Planning</option>
											<option value="active">Active</option>
											<option value="on_hold">On hold</option>
											<option value="completed">Completed</option>
											<option value="cancelled">Cancelled</option>
										</select>
									</label>
									<label className="form-field form-field--description">
										<span>Description</span>
										<textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={4} placeholder="Project description" disabled={!canEditProjectSettings} />
									</label>
									<div className="project-detail-token-actions">
										<button type="button" className="btn btn-primary" onClick={() => void handleUpdateProject()} disabled={editLoading || !canEditProjectSettings}>
											{editLoading ? 'Saving...' : 'Save changes'}
										</button>
									</div>
								</div>
							</div>
						) : (
							<div className="project-setting-modal__content">
								<p className="muted">This action cannot be undone. Type project name to confirm.</p>
								{!canEditProjectSettings ? <div className="project-detail-inline-message">You have read-only access. Ask project owner to update this setting.</div> : null}
								{deleteMessage ? <div className="project-detail-inline-message project-detail-inline-message--danger">{deleteMessage}</div> : null}
								<label className="form-field">
									<span>Type: {project.name}</span>
									<input
										type="text"
										value={deleteConfirmText}
										onChange={(event) => setDeleteConfirmText(event.target.value)}
										placeholder="Enter project name"
										disabled={!canEditProjectSettings}
									/>
								</label>
								<div className="project-detail-token-actions">
									<button type="button" className="btn btn-secondary" onClick={closeModal} disabled={deleteLoading}>
										Cancel
									</button>
									<button type="button" className="btn btn-danger" onClick={() => void handleDeleteProject()} disabled={deleteLoading || !canEditProjectSettings}>
										{deleteLoading ? 'Deleting...' : 'Delete project'}
									</button>
								</div>
							</div>
						)}
					</div>
				</div>
			) : null}

		</section>
	);
};
