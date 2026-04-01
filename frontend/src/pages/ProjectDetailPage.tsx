
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { projectService, type Project, type ProjectMember } from '../services/project.service';
import { sprintService } from '../services/sprint.service';
import { taskService } from '../services/task.service';
import { permissionService } from '../services/permission.service';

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
	const [tokenMessage, setTokenMessage] = useState<string | null>(null);
	const [tokenMessageType, setTokenMessageType] = useState<'success' | 'error'>('success');
	const [tokenScopes, setTokenScopes] = useState('api');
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

	// Sprint CRUD states
	const [editingId, setEditingId] = useState<number | null>(null);
	const [editData, setEditData] = useState<any>({});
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
			const sprintList = await sprintService.getByProject(projectId);
			setSprints(sprintList.data || []);

			// Load task counts per sprint
			const counts = await Promise.all(
				(sprintList.data || []).map(async (s: any) => {
					try {
						const tRes = await taskService.getBySprint(s.id);
						const taskArray = Array.isArray(tRes) ? tRes : Array.isArray(tRes.data) ? tRes.data : [];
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

			const parsedScopes = tokenScopes
				.split(',')
				.map((scope) => scope.trim())
				.filter(Boolean);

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
				setTokenMessage('Expires days must be empty or a number >= 0.');
				return;
			}

			const result = await projectService.rotateGitlabAccessToken(projectId, {
				scopes: parsedScopes.length > 0 ? parsedScopes : undefined,
				access_level: parsedAccessLevel,
				expires_days: parsedExpiresDays,
			});

			const expiresAtText = result.token_expires_at ? new Date(result.token_expires_at).toLocaleDateString() : 'no expiry';
			setTokenMessageType('success');
			setTokenMessage(`${result.message}. Expires: ${expiresAtText}`);
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Failed to rotate GitLab access token.';
			setTokenMessageType('error');
			setTokenMessage(message);
		} finally {
			setTokenLoading(false);
		}
	};

	const openModal = (modal: 'token' | 'repository' | 'edit' | 'delete') => {
		if (!project) return;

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

	useEffect(() => {
		if (!project) {
			return;
		}

		const params = new URLSearchParams(location.search);
		const requested = params.get('settings');
		if (requested === 'token' || requested === 'repository' || requested === 'edit' || requested === 'delete') {
			openModal(requested);
		} else {
			setActiveModal(null);
		}
	}, [location.search, project]);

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
			setProject(updated);
			setActiveModal(null);
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Failed to update project.';
			setEditMessage(message);
		} finally {
			setEditLoading(false);
		}
	};

	const handleDeleteProject = async () => {
		if (!project) return;
		if (deleteConfirmText.trim() !== project.name.trim()) {
			setDeleteMessage('Please type the exact project name to confirm deletion.');
			return;
		}

		try {
			setDeleteLoading(true);
			setDeleteMessage(null);
			await projectService.deleteProject(projectId);
			navigate('/my-projects');
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Failed to delete project.';
			setDeleteMessage(message);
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
	const creatorLabel = `U-${project.created_by}`;
	const modalTitle =
		activeModal === 'token'
			? 'Project Access Token'
			: activeModal === 'repository'
				? 'Repository'
				: activeModal === 'edit'
					? 'Edit Project'
					: 'Delete Project';
	const sprintTotal = sprints.length;
	const totalTasks = Object.values(taskCountBySprint).reduce((sum, count) => sum + count, 0);
	const avgTasksPerSprint = sprintTotal > 0 ? Math.round((totalTasks / sprintTotal) * 10) / 10 : 0;
	const activeSprintCount = sprints.filter((item) => String(item?.status || '').toUpperCase() === 'ACTIVE').length;
	const completedSprintCount = sprints.filter((item) => String(item?.status || '').toUpperCase() === 'DONE').length;
	const planningSprintCount = sprints.filter((item) => String(item?.status || '').toUpperCase() === 'PLANNING').length;
	const ownerCount = members.filter((item) => String(item.role || '').toLowerCase() === 'owner').length;
	const canManageWorkspace =
		permissions.includes('MANAGE_MEMBER') || permissions.includes('MANAGE_PERMISSIONS') || permissions.includes('MANAGE_PROJECT');
	const permissionLabel = loadingPermissions
		? 'Checking workspace access...'
		: canManageWorkspace
			? 'Manager access'
			: 'Member access';
	const topSprints = filteredSprints.slice(0, 5);

	return (
		<section className="project-detail-shell project-overview-page">
			<header className="project-detail-hero">
				<div className="project-detail-hero__content">
					<div className="project-detail-hero__title-row">
						<div className="project-detail-hero__title">
							<p className="project-detail-hero__eyebrow">Project workspace</p>
							<h1>{project.name}</h1>
						</div>
						<div className="project-detail-hero__actions">
							<Link className="btn btn-primary" to={`/projects/${projectId}/sprints`}>
								Plan sprint
							</Link>
							<Link className="btn btn-secondary" to={`/projects/${projectId}/gitlab/issues`}>
								GitLab Issues
							</Link>
							<Link className="btn btn-secondary" to={`/projects/${projectId}/gitlab`}>
								DevOps & Security
							</Link>
							<Link className="btn btn-secondary" to={`/projects/${projectId}/teams`}>
								Manage teams
							</Link>
						</div>
					</div>
					<p className="project-detail-hero__description">{project.description || 'No description available for this project yet.'}</p>
					<div className="project-detail-hero__chips">
						<span className={`project-status-badge ${statusClassName(project.status)}`}>{statusLabel(project.status)}</span>
						<span className={`project-signal ${isGitlabLinked ? 'is-linked' : ''}`}>
							{isGitlabLinked ? 'GitLab linked' : 'GitLab not linked'}
						</span>
						<span className="project-detail-chip">Project ID #{project.id}</span>
						<span className="project-detail-chip">Owner {creatorLabel}</span>
					</div>
				</div>
			</header>

			<section className="project-overview-kpi-grid">
				<article className="project-overview-kpi-card">
					<p>Total sprints</p>
					<strong>{sprintTotal}</strong>
					<small>{planningSprintCount} planning</small>
				</article>
				<article className="project-overview-kpi-card">
					<p>Total tasks</p>
					<strong>{totalTasks}</strong>
					<small>{avgTasksPerSprint} avg / sprint</small>
				</article>
				<article className="project-overview-kpi-card">
					<p>Execution</p>
					<strong>{activeSprintCount}</strong>
					<small>active sprints</small>
				</article>
				<article className="project-overview-kpi-card">
					<p>Completed</p>
					<strong>{completedSprintCount}</strong>
					<small>sprints done</small>
				</article>
			</section>

			<section className="project-overview-grid">
				<article className="project-detail-panel project-overview-panel">
					<div className="project-detail-panel__header">
						<h2>Sprint pipeline</h2>
						<p>Current delivery rhythm across this project.</p>
					</div>

					{topSprints.length === 0 ? (
						<div className="empty-card">
							<p>No sprint data yet.</p>
						</div>
					) : (
						<div className="project-overview-sprint-list">
							{topSprints.map((sprint) => {
								const normalizedStatus = String(sprint.status || 'PLANNING').toLowerCase();
								const sprintId = Number(sprint.id);
								const taskCount = Number.isFinite(sprintId) ? taskCountBySprint[sprintId] || 0 : 0;
								const startDate = sprint.start_date ? new Date(sprint.start_date).toLocaleDateString() : '-';
								const endDate = sprint.end_date ? new Date(sprint.end_date).toLocaleDateString() : '-';

								return (
									<div className="project-overview-sprint-row" key={sprint.id}>
										<div>
											<strong>{sprint.name || `Sprint #${sprint.id}`}</strong>
											<p>{startDate} - {endDate}</p>
										</div>
										<div className="project-overview-sprint-meta">
											<span className={`project-status-badge ${statusClassName(normalizedStatus)}`}>
												{String(sprint.status || 'PLANNING').replace('_', ' ')}
											</span>
											<span>{taskCount} tasks</span>
										</div>
									</div>
								);
							})}
						</div>
					)}
				</article>

				<article className="project-detail-panel project-overview-panel">
					<div className="project-detail-panel__header">
						<h2>Workspace health</h2>
						<p>Quick signals for delivery and collaboration.</p>
					</div>

					<div className="project-overview-health-list">
						<div className="project-overview-health-item">
							<span>Access level</span>
							<strong>{permissionLabel}</strong>
						</div>
						<div className="project-overview-health-item">
							<span>GitLab integration</span>
							<strong>{isGitlabLinked ? 'Connected' : 'Not connected'}</strong>
						</div>
						<div className="project-overview-health-item">
							<span>Team size</span>
							<strong>{members.length} members</strong>
						</div>
						<div className="project-overview-health-item">
							<span>Owners</span>
							<strong>{ownerCount}</strong>
						</div>
					</div>
				</article>
			</section>

			<section id="project-settings" className="project-detail-panel project-overview-settings-panel">
				<div className="project-detail-panel__header">
					<h2>Workspace settings</h2>
					<p>Manage integration, repository access, and project configuration.</p>
				</div>
				<div className="project-overview-settings-actions">
					<button type="button" className="project-settings-option" onClick={() => openModal('token')}>
						Project Access Token
					</button>
					<button type="button" className="project-settings-option" onClick={() => openModal('repository')}>
						Repository
					</button>
					<button type="button" className="project-settings-option" onClick={() => openModal('edit')}>
						Edit project
					</button>
					<button type="button" className="project-settings-option danger" onClick={() => openModal('delete')}>
						Delete project
					</button>
				</div>
			</section>

			{activeModal ? (
				<div className="modal-overlay" onClick={() => setActiveModal(null)}>
					<div className="project-setting-modal" onClick={(event) => event.stopPropagation()}>
						<div className="project-setting-modal__header">
							<h2>{modalTitle}</h2>
							<button type="button" className="icon-button project-setting-modal__close" onClick={() => setActiveModal(null)}>
								<i className="bi bi-x-lg" aria-hidden="true" />
							</button>
						</div>

						{activeModal === 'token' ? (
							<>
								<p className="muted">Generate or rotate GitLab token for automation pipelines and integrations.</p>
								{tokenMessage ? (
									<div className={`project-detail-inline-message ${tokenMessageType === 'error' ? 'project-detail-inline-message--danger' : ''}`}>
										{tokenMessage}
									</div>
								) : null}

								<div className="token-options-form token-options-form--modern">
									<label className="form-field">
										<span>Scopes (comma separated)</span>
										<input
											type="text"
											value={tokenScopes}
											onChange={(event) => setTokenScopes(event.target.value)}
											placeholder="api, read_repository"
										/>
									</label>

									<label className="form-field">
										<span>Access level</span>
										<select value={tokenAccessLevel} onChange={(event) => setTokenAccessLevel(event.target.value)}>
											<option value="10">Guest (10)</option>
											<option value="20">Reporter (20)</option>
											<option value="30">Developer (30)</option>
											<option value="40">Maintainer (40)</option>
											<option value="50">Owner (50)</option>
										</select>
									</label>

									<label className="form-field">
										<span>Expires in days (empty for no expiry)</span>
										<input
											type="number"
											min={0}
											value={tokenExpiresDays}
											onChange={(event) => setTokenExpiresDays(event.target.value)}
											placeholder="90"
										/>
									</label>

									<div className="project-detail-token-actions">
										<button type="button" className="btn btn-primary" onClick={() => void handleRotateToken()} disabled={tokenLoading}>
											{tokenLoading ? 'Creating token...' : 'Create Project Access Token'}
										</button>
									</div>
								</div>
							</>
						) : activeModal === 'repository' ? (
							<div className="project-setting-modal__content">
								<p className="muted">Track source code integration and open repository quickly.</p>
								<div className="project-detail-repo-status">
									<span className={`project-signal ${isGitlabLinked ? 'is-linked' : ''}`}>
										{isGitlabLinked ? 'Connected to GitLab' : 'No GitLab repository linked'}
									</span>
								</div>
								{project.gitlabProjectUrl ? (
									<a className="btn btn-secondary" href={project.gitlabProjectUrl} target="_blank" rel="noreferrer">
										Open repository
									</a>
								) : (
									<p className="muted">Link this project with GitLab to enable CI, merge request checks, and security insights.</p>
								)}
							</div>
						) : activeModal === 'edit' ? (
							<div className="project-setting-modal__content">
								<p className="muted">Update project information and status.</p>
								{editMessage ? <div className="project-detail-inline-message">{editMessage}</div> : null}
								<div className="token-options-form token-options-form--modern">
									<label className="form-field">
										<span>Project name</span>
										<input type="text" value={editName} onChange={(event) => setEditName(event.target.value)} placeholder="Project name" />
									</label>
									<label className="form-field">
										<span>Status</span>
										<select value={editStatus} onChange={(event) => setEditStatus(event.target.value as typeof editStatus)}>
											<option value="planning">Planning</option>
											<option value="active">Active</option>
											<option value="on_hold">On hold</option>
											<option value="completed">Completed</option>
											<option value="cancelled">Cancelled</option>
										</select>
									</label>
									<label className="form-field">
										<span>Description</span>
										<textarea value={editDescription} onChange={(event) => setEditDescription(event.target.value)} rows={4} placeholder="Project description" />
									</label>
									<div className="project-detail-token-actions">
										<button type="button" className="btn btn-primary" onClick={() => void handleUpdateProject()} disabled={editLoading}>
											{editLoading ? 'Saving...' : 'Save changes'}
										</button>
									</div>
								</div>
							</div>
						) : (
							<div className="project-setting-modal__content">
								<p className="muted">This action cannot be undone. Type project name to confirm.</p>
								{deleteMessage ? <div className="project-detail-inline-message project-detail-inline-message--danger">{deleteMessage}</div> : null}
								<label className="form-field">
									<span>Type: {project.name}</span>
									<input
										type="text"
										value={deleteConfirmText}
										onChange={(event) => setDeleteConfirmText(event.target.value)}
										placeholder="Enter project name"
									/>
								</label>
								<div className="project-detail-token-actions">
									<button type="button" className="btn btn-secondary" onClick={() => setActiveModal(null)} disabled={deleteLoading}>
										Cancel
									</button>
									<button type="button" className="btn btn-danger" onClick={() => void handleDeleteProject()} disabled={deleteLoading}>
										{deleteLoading ? 'Deleting...' : 'Delete project'}
									</button>
								</div>
							</div>
						)}
					</div>
				</div>
			) : null}

			<section id="project-members" className="project-detail-panel project-detail-members">
				<div className="project-detail-panel__header">
					<h2>People directory</h2>
					<p>{members.length} people currently assigned to this project.</p>
				</div>

				{members.length === 0 ? (
					<div className="empty-card">
						<p>No members found.</p>
					</div>
				) : (
					<div className="project-member-list">
						<div className="project-member-list__header">
							<span>Member</span>
							<span>Role</span>
							<span>Joined</span>
						</div>
						{members.map((member) => (
							<div className="project-member-row" key={member.id}>
								<div className="project-member-cell project-member-cell--identity">
									<span className="project-member-avatar">{String(member.userId).slice(-2)}</span>
									<div>
										<strong>User {member.userId}</strong>
										<p>ID #{member.userId}</p>
									</div>
								</div>
								<span className="role-pill">{member.role}</span>
								<span>{new Date(member.joinedAt).toLocaleString()}</span>
							</div>
						))}
					</div>
				)}
			</section>
		</section>
	);
};
