import { useEffect, useState, useMemo } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { projectService, type Project, type ProjectMember } from '../services/project.service';
import { sprintService } from '../services/sprint.service';
import { taskService } from '../services/task.service';
import { permissionService } from '../services/permission.service';

export const ProjectDetailPage = () => {
	const { id } = useParams();
	const projectId = Number(id);
	const navigate = useNavigate();

	const [project, setProject] = useState<Project | null>(null);
	const [members, setMembers] = useState<ProjectMember[]>([]);
	const [sprints, setSprints] = useState<any[]>([]);
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [tokenLoading, setTokenLoading] = useState(false);
	const [tokenMessage, setTokenMessage] = useState<string | null>(null);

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
			const result = await projectService.rotateGitlabAccessToken(projectId, {});
			const expiresAtText = result.expiresAt ? new Date(result.expiresAt).toLocaleDateString() : 'no expiry';
			setTokenMessage(`Token rotated successfully. Expires: ${expiresAtText}`);
		} catch (err: any) {
			const message = err?.response?.data?.error || 'Failed to rotate GitLab access token.';
			setTokenMessage(message);
		} finally {
			setTokenLoading(false);
		}
	};

	// ================= SPRINT CRUD =================
	const validateSprintForm = () => {
		if (!sprintForm.name.trim()) return 'Name is required';
		if (!sprintForm.start_date || !sprintForm.end_date) return 'Start & End date required';

		const start = new Date(sprintForm.start_date).getTime();
		const end = new Date(sprintForm.end_date).getTime();
		if (end <= start) return 'End date must be strictly after start date';

		if (sprintForm.name.trim().length > 255) return 'Name is too long';

		return null;
	};

	const resetSprintForm = () => setSprintForm(defaultSprintForm);

	const handleCreateSprint = async () => {
		if (!permissionService.canCreateSprint(permissions)) {
			showToast('Bạn không có quyền tạo sprint', 'error');
			return;
		}

		const error = validateSprintForm();
		if (error) {
			showToast(error, 'error');
			return;
		}

		try {
			await sprintService.create({
				name: sprintForm.name.trim(),
				goal: sprintForm.goal.trim(),
				start_date: sprintForm.start_date,
				end_date: sprintForm.end_date,
				project_id: projectId,
				status: 'PLANNING',
			});

			resetSprintForm();
			await loadSprints();
			showToast('Sprint created', 'success');
		} catch (err: any) {
			const backendMsg = err?.response?.data?.message || err?.response?.data?.error || 'Create failed';
			showToast(`Create sprint failed: ${backendMsg}`, 'error');
		}
	};

	const handleStartSprint = async (id: number) => {
		if (!permissionService.canUpdateSprint(permissions)) {
			showToast('Bạn không có quyền cập nhật sprint', 'error');
			return;
		}

		try {
			await sprintService.start(id);
			await loadSprints();
			showToast('Sprint started', 'success');
		} catch (err: any) {
			showToast('Unable to start sprint.', 'error');
		}
	};

	const handleCompleteSprint = async (id: number) => {
		if (!permissionService.canUpdateSprint(permissions)) {
			showToast('Bạn không có quyền cập nhật sprint', 'error');
			return;
		}

		try {
			await sprintService.complete(id);
			await loadSprints();
			showToast('Sprint completed', 'success');
		} catch (err: any) {
			showToast('Unable to complete sprint.', 'error');
		}
	};

	const startEditingSprint = (sprint: any) => {
		if (!permissionService.canUpdateSprint(permissions)) {
			showToast('Bạn không có quyền cập nhật sprint', 'error');
			return;
		}
		setEditingId(sprint.id);
		setEditData({ ...sprint, originalStatus: sprint.status });
	};

	const cancelEditingSprint = () => {
		setEditingId(null);
		setEditData({});
	};

	const handleSaveSprint = async (id: number) => {
		if (!editData.name?.trim()) {
			showToast('Name is required', 'error');
			return;
		}

		const start = new Date(editData.start_date).getTime();
		const end = new Date(editData.end_date).getTime();
		if (end <= start) {
			showToast('End date must be strictly after start date', 'error');
			return;
		}

		try {
			await sprintService.update(id, {
				name: editData.name.trim(),
				goal: editData.goal,
				start_date: editData.start_date,
				end_date: editData.end_date,
				status: editData.status,
			});

			cancelEditingSprint();
			await loadSprints();
			showToast('Sprint updated', 'success');
		} catch (err: any) {
			showToast('Update failed', 'error');
		}
	};

	const handleDeleteSprint = async (id: number) => {
		try {
			const sprint = sprints.find((s) => s.id === id);
			if (!sprint) return;
			
			// Get tasks from the stored map
			const sprintTasksMap = (window as any).sprintTasksMap || {};
			const tasks = sprintTasksMap[id] || [];
			
			const taskList = tasks.length > 0 
				? `\n\nTasks in this sprint (${tasks.length}):\n${tasks.map((t: any) => `  • ${t.title}`).join('\n')}`
				: '\n\nNo tasks in this sprint.';
			
			showConfirm(`Delete sprint "${sprint.name}"?${taskList}`, async () => {
				try {
					if (!permissionService.canUpdateSprint(permissions)) {
						showToast('Bạn không có quyền xóa sprint', 'error');
						return;
					}
					await sprintService.delete(id);
					await loadSprints();
					showToast('Sprint deleted', 'success');
				} catch (err: any) {
					showToast('Delete failed', 'error');
				} finally {
					setConfirmDialog(null);
				}
			});
		} catch (err) {
			showToast('Failed to fetch sprint tasks', 'error');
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

	return (
		<section className="dashboard-section">
			<div className="section-header project-detail-header">
				<div>
					<h2>{project.name}</h2>
					<p>{project.description || 'No description available.'}</p>
				</div>
				<div className="project-actions">
					<Link className="btn btn-secondary" to={`/projects/${projectId}/gitlab/issues`}>
						 GitLab Issues
					</Link>
					<Link className="btn btn-secondary" to={`/projects/${projectId}/gitlab`}>
						DevOps & Security
					</Link>
					<Link className="btn btn-secondary" to={`/projects/${projectId}/teams`}>
						View Teams
					</Link>
					<button type="button" className="btn btn-primary" onClick={() => void handleRotateToken()} disabled={tokenLoading}>
						{tokenLoading ? 'Rotating token...' : 'Rotate GitLab Token'}
					</button>
				</div>
			</div>

			{tokenMessage ? (
				<div className="project-info-card">
					<p>{tokenMessage}</p>
				</div>
			) : null}

			<div className="project-info-grid">
				<article className="project-info-card">
					<p className="label">Status</p>
					<strong>{project.status ?? 'n/a'}</strong>
				</article>
				<article className="project-info-card">
					<p className="label">GitLab Project</p>
					{project.gitlabProjectUrl ? (
						<a href={project.gitlabProjectUrl} target="_blank" rel="noreferrer">
							Open repository
						</a>
					) : (
						<strong>Not linked</strong>
					)}
				</article>
			</div>

			<section className="dashboard-section">
				<div className="section-header">
					<div>
						<h2>Sprints</h2>
						<p>Manage all sprints of your project</p>
					</div>
				</div>

				{/* TOAST */}
				{toast && (
					<div className={`app-toast app-toast--${toast.type}`}>
						{toast.message}
					</div>
				)}

				{/* CONFIRM DIALOG */}
				{confirmDialog?.open && (
					<div className="modal-overlay" onClick={() => setConfirmDialog(null)}>
						<div className="notification-modal" onClick={(e) => e.stopPropagation()}>
							<div style={{ padding: '20px', textAlign: 'center', minWidth: '300px' }}>
								<p style={{ marginBottom: '16px' }}>{confirmDialog.message}</p>
								<div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
									<button
										className="btn btn-secondary"
										onClick={() => setConfirmDialog(null)}
									>
										Cancel
									</button>
									<button
										className="btn btn-primary"
										onClick={() => confirmDialog.onConfirm()}
									>
										Confirm
									</button>
								</div>
							</div>
						</div>
					</div>
				)}

				{/* CREATE FORM */}
				<div className="table-shell" style={{ padding: 16 }}>
					<div className="form-actions" style={{ flexWrap: 'wrap', gap: '10px' }}>
						<input
							className="input-field"
							placeholder="Sprint name"
							maxLength={255}
							value={sprintForm.name}
							onChange={(e) => setSprintForm({ ...sprintForm, name: e.target.value })}
						/>
						<input
							className="input-field"
							placeholder="Goal"
							maxLength={255}
							value={sprintForm.goal}
							onChange={(e) => setSprintForm({ ...sprintForm, goal: e.target.value })}
						/>
						<input
							type="date"
							className="input-field"
							value={sprintForm.start_date}
							onChange={(e) => setSprintForm({ ...sprintForm, start_date: e.target.value })}
						/>
						<input
							type="date"
							className="input-field"
							min={sprintForm.start_date}
							value={sprintForm.end_date}
							onChange={(e) => setSprintForm({ ...sprintForm, end_date: e.target.value })}
						/>
						<button
							onClick={handleCreateSprint}
							className="btn btn-primary"
							disabled={!permissionService.canCreateSprint(permissions) || loadingPermissions}
							title={!permissionService.canCreateSprint(permissions) ? 'Bạn không có quyền tạo sprint' : 'Tạo sprint mới'}
						>
							+ Add Sprint
						</button>
					</div>
				</div>

				{/* FILTER PANEL */}
				<div className="table-shell" style={{ padding: '12px 16px', marginTop: 16 }}>
					<div className="form-actions" style={{ alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
						<div>
							<label style={{ marginRight: 8 }}>Status</label>
							<select
								value={statusFilter}
								onChange={(e) => setStatusFilter(e.target.value as any)}
								className="input-field"
								style={{ width: 160 }}
							>
								<option value="ALL">All</option>
								<option value="PLANNING">Planning</option>
								<option value="ACTIVE">Active</option>
								<option value="DONE">Done</option>
							</select>
						</div>
						<div>
							<input
								className="input-field"
								style={{ width: 260 }}
								placeholder="Search sprint name or goal"
								value={searchTerm}
								onChange={(e) => setSearchTerm(e.target.value)}
							/>
						</div>
						<div>
							<span className="muted">{filteredSprints.length} sprints found</span>
						</div>
					</div>
				</div>

				{/* SPRINTS TABLE */}
				<div className="table-shell" style={{ maxHeight: '520px', overflowY: 'auto' }}>
					<div className="table-header">
						<div>Name</div>
						<div>Tasks</div>
						<div>Goal</div>
						<div>Start</div>
						<div>End</div>
						<div>Status</div>
						<div>Actions</div>
					</div>

					{filteredSprints.map((s) => (
						<div key={s.id} className="table-row">
							{/* NAME - with underline on hover/edit */}
							<div
								className="cursor-pointer"
								onDoubleClick={() => navigate(`/sprint/${s.id}/tasks`)}
								title="Double click to open tasks"
								style={{
									textDecoration: editingId === s.id ? '' : 'none',
									cursor: editingId === s.id ? 'text' : 'pointer',
									borderBottom: editingId !== s.id ? '1px solid transparent' : 'none',
									paddingBottom: editingId !== s.id ? '4px' : '0px',
									transition: 'all 0.2s ease',
								}}
							>
								{editingId === s.id ? (
									<input
										className="input-field"
										value={editData.name}
										onChange={(e) => setEditData({ ...editData, name: e.target.value })}
										autoFocus
									/>
								) : (
									<span style={{ display: 'inline-block', borderBottom: '1px solid transparent', paddingBottom: '4px' }}>
										{s.name}
									</span>
								)}
							</div>

							{/* TASKS COUNT */}
							<div>{taskCountBySprint[s.id] ?? 0}</div>

							{/* GOAL */}
							<div>
								{editingId === s.id ? (
									<input
										className="input-field"
										value={editData.goal}
										onChange={(e) => setEditData({ ...editData, goal: e.target.value })}
									/>
								) : (
									s.goal || '-'
								)}
							</div>

							{/* START DATE */}
							<div>
								{editingId === s.id ? (
									<input
										type="date"
										className="input-field"
										value={editData.start_date}
										onChange={(e) => setEditData({ ...editData, start_date: e.target.value })}
									/>
								) : (
									s.start_date
								)}
							</div>

							{/* END DATE */}
							<div>
								{editingId === s.id ? (
									<input
										type="date"
										className="input-field"
										min={editData.start_date}
										value={editData.end_date}
										onChange={(e) => setEditData({ ...editData, end_date: e.target.value })}
									/>
								) : (
									s.end_date
								)}
							</div>

							{/* STATUS */}
							<div>
						{editingId === s.id ? (
							<select
								className="input-field"
								value={editData.status || s.status}
								onChange={(e) => setEditData({ ...editData, status: e.target.value })}
								style={{ width: '100%' }}
							>
								<option value="PLANNING">Planning</option>
								<option value="ACTIVE">Active</option>
								<option value="COMPLETED">Completed</option>
							</select>
						) : (
							<span className="status-pill">{s.status}</span>
						)}
							</div>
							{/* ACTIONS */}
							<div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
								{editingId === s.id ? (
									<>
										<button
											onClick={() => handleSaveSprint(s.id)}
											className="btn btn-secondary"
											style={{ padding: '6px 12px', fontSize: '12px' }}
										>
											Save
										</button>
										<button
											onClick={cancelEditingSprint}
											className="btn btn-secondary"
											style={{ padding: '6px 12px', fontSize: '12px' }}
										>
											Cancel
										</button>
									</>
								) : (
									<>
										<button
											onClick={() => startEditingSprint(s)}
											className="btn btn-secondary"
											style={{ padding: '6px 12px', fontSize: '12px' }}
											disabled={!permissionService.canUpdateSprint(permissions)}
										>
											Edit
										</button>
										{s.status === 'PLANNING' && (
											<button
												onClick={() => handleStartSprint(s.id)}
												className="btn btn-primary"
												style={{ padding: '6px 12px', fontSize: '12px' }}
												disabled={!permissionService.canUpdateSprint(permissions)}
											>
												Start
											</button>
										)}
										{s.status === 'ACTIVE' && (
											<button
												onClick={() => handleCompleteSprint(s.id)}
												className="btn btn-primary"
												style={{ padding: '6px 12px', fontSize: '12px' }}
												disabled={!permissionService.canUpdateSprint(permissions)}
											>
												Complete
											</button>
										)}
										<button
											onClick={() => handleDeleteSprint(s.id)}
											className="btn btn-secondary"
											style={{ padding: '6px 12px', fontSize: '12px' }}
											disabled={!permissionService.canUpdateSprint(permissions)}
										>
											Delete
										</button>
									</>
								)}
							</div>
						</div>
					))}
				</div>
			</section>

			<section className="dashboard-section">
				<div className="section-header">
					<h2>Members</h2>
					<p>{members.length} people in this project</p>
				</div>
				{members.length === 0 ? (
					<div className="empty-card">
						<p>No members found.</p>
					</div>
				) : (
					<div className="table-shell">
						<div className="table-header table-header-members">
							<span>User ID</span>
							<span>Role</span>
							<span>Joined At</span>
						</div>
						{members.map((member) => (
							<div className="table-row table-row-members" key={member.id}>
								<span>{member.userId}</span>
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
