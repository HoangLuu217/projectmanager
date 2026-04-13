
import { useEffect, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { projectService, type Project } from '../services/project.service';
import { gitlabService, type GitlabIssue } from '../services/gitlab.service';
import { taskService } from '../services/task.service';
import '../styles/index.css';

export default function GitlabIssuePage() {
  const { projectId: projectIdParam } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const projectId = Number(projectIdParam);

  const statusQuery = (searchParams.get('status') ?? '').toUpperCase();
  const initialStatusFilter: 'ALL' | 'OPENED' | 'CLOSED' | 'REOPENED' =
    statusQuery === 'OPENED' || statusQuery === 'CLOSED' || statusQuery === 'REOPENED' ? statusQuery : 'ALL';
  const assigneeIdParam = searchParams.get('assigneeId');
  const assigneeNameQuery = searchParams.get('assigneeName') ?? '';
  const parsedAssigneeId = assigneeIdParam ? Number(assigneeIdParam) : NaN;
  const initialAssigneeId = Number.isFinite(parsedAssigneeId) && parsedAssigneeId > 0 ? parsedAssigneeId : null;
  const overdueOnly = searchParams.get('overdue') === '1';

  const [project, setProject] = useState<Project | null>(null);
  const [myPermissions, setMyPermissions] = useState<string[]>([]);
  const [checkingAccess, setCheckingAccess] = useState(true);
  const [accessDeniedMessage, setAccessDeniedMessage] = useState<string | null>(null);

  const [issues, setIssues] = useState<GitlabIssue[]>([]);
  const [filteredIssues, setFilteredIssues] = useState<GitlabIssue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<GitlabIssue | null>(null);

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPENED' | 'CLOSED' | 'REOPENED'>(initialStatusFilter);
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<'ALL' | number>(initialAssigneeId ?? 'ALL');

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [tasks, setTasks] = useState<Array<{ id: number; title: string }>>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; issueId: number | null } | null>(null);
  const [createFormData, setCreateFormData] = useState({
    title: '',
    description: '',
    labels: '',
    assignee_id: '',
    task_id: '',
    due_date: '',
    priority: 'MEDIUM',
  });
  const [editFormData, setEditFormData] = useState({
    title: '',
    description: '',
    labels: '',
    assignee_id: '',
    priority: 'MEDIUM',
  });

  const [projectMembers, setProjectMembers] = useState<Array<{ id: number; full_name: string }>>([]);

  const skipPermissionChecks = import.meta.env.DEV && import.meta.env.VITE_SKIP_GITLAB_PERMISSION_CHECK !== 'false';
  const effectiveProjectId = projectId;  // Luôn dùng projectId từ URL params
  const canManage = skipPermissionChecks || myPermissions.includes('MANAGE_PERMISSIONS');

  useEffect(() => {
    void initializePage();
  }, [projectId, effectiveProjectId]);

  const initializePage = async () => {
    if (!Number.isFinite(effectiveProjectId)) {
      setCheckingAccess(false);
      setAccessDeniedMessage('ID dự án không hợp lệ. Vui lòng kiểm tra lại đường dẫn.');
      return;
    }

    try {
      setCheckingAccess(true);
      setAccessDeniedMessage(null);
      setError(null);
      setNotice(null);

      const projects = await projectService.getProjects();
      const targetProject = projects.find((item) => item.id === effectiveProjectId) ?? null;
      setProject(targetProject);

      if (targetProject) {
        const permissions = await projectService.getMyPermissions(effectiveProjectId);
        setMyPermissions(permissions ?? []);
        
        // Load project members for assignee dropdown
        const members = await projectService.getProjectMembers(effectiveProjectId);
        console.log('[GitlabIssuePage] Raw members from API:', JSON.stringify(members, null, 2));
        if (Array.isArray(members)) {
          const mappedMembers = members.map((m: any) => ({ 
            id: m.userId || m.user?.id,  // Use userId (camelCase) not user_id
            full_name: m.user?.full_name || m.full_name || 'Unknown' 
          }));
          console.log('[GitlabIssuePage] Mapped projectMembers:', mappedMembers);
          console.log('[GitlabIssuePage] Member IDs available:', mappedMembers.map(m => m.id).join(', '));
          setProjectMembers(mappedMembers);
        }

        // Load project tasks for task dropdown
        try {
          const tasksRes = await taskService.getByProject(effectiveProjectId);
          const taskArray = Array.isArray(tasksRes.data) ? tasksRes.data : [];
          setTasks(taskArray.map((t: any) => ({ id: t.id, title: t.title })));
        } catch (err) {
          console.error('Failed to load tasks:', err);
          // Set empty array on error so form still works
          setTasks([]);
        }
      }

      setCheckingAccess(false);
      await loadIssues();
    } catch (err) {
      setCheckingAccess(false);
      setAccessDeniedMessage(err instanceof Error ? err.message : 'Failed to load project data');
    }
  };

  const loadIssues = async () => {
    try {
      setLoading(true);
      setError(null);
      const data = await gitlabService.getIssues(effectiveProjectId);
      setIssues(data);
      applyFilters(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading issues');
    } finally {
      setLoading(false);
    }
  };

  const applyFilters = (issuesToFilter: GitlabIssue[]) => {
    let filtered = issuesToFilter;

    if (statusFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.status === statusFilter);
    }

    if (priorityFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.priority === priorityFilter);
    }

    if (assigneeFilter !== 'ALL') {
      filtered = filtered.filter((i) => i.assignee_id === assigneeFilter);
    }

    if (overdueOnly) {
      const now = new Date();
      filtered = filtered.filter((issue) => {
        if (!issue.due_date) return false;
        const due = new Date(issue.due_date);
        if (Number.isNaN(due.getTime())) return false;
        return due.getTime() < now.getTime() && issue.status !== 'CLOSED';
      });
    }

    setFilteredIssues(filtered);
  };

  useEffect(() => {
    applyFilters(issues);
  }, [statusFilter, priorityFilter, assigneeFilter, issues]);

  const handleSyncIssues = async () => {
    try {
      setSyncing(true);
      setError(null);
      const result = await gitlabService.syncIssues(effectiveProjectId);
      await loadIssues();
      showToast(`Synced ${result.count ?? 0} new issues`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error syncing issues';
      setError(msg);
      showToast(msg, 'error');
    } finally {
      setSyncing(false);
    }
  };

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setNotice(message);
    setTimeout(() => setNotice(null), 3000);
  };

  const handleSelectIssue = (issue: GitlabIssue) => {
    setSelectedIssue(issue);
    setShowEditForm(false);
    const formData = {
      title: issue.title,
      description: issue.description || '',
      labels: issue.labels?.join(', ') || '',
      assignee_id: String(issue.assignee_id || ''),
      priority: issue.priority || 'MEDIUM',
    };
    const matchedMember = projectMembers.find(m => String(m.id) === formData.assignee_id);
    console.log('[handleSelectIssue] Issue selected:', {
      issue_id: issue.id,
      issue_assignee_id: issue.assignee_id,
      issue_assignee_name: issue.assignee?.full_name,
      form_assignee_id: formData.assignee_id,
      form_assignee_label: matchedMember?.full_name,
      projectMembers_count: projectMembers.length,
      projectMembers_ids: projectMembers.map(m => m.id).join(', '),
      lookup_result: matchedMember ? 'FOUND' : 'NOT FOUND IN projectMembers',
    });
    setEditFormData(formData);
  };

  const handleCloseIssue = async (issue: GitlabIssue) => {
    try {
      const updated = await gitlabService.closeIssue(effectiveProjectId, issue.id);
      setIssues((prev) =>
        prev.map((i) => (i.id === issue.id ? updated : i))
      );
      setSelectedIssue(updated);
      showToast('Issue closed successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error closing issue';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleReopenIssue = async (issue: GitlabIssue) => {
    try {
      const updated = await gitlabService.reopenIssue(effectiveProjectId, issue.id);
      setIssues((prev) =>
        prev.map((i) => (i.id === issue.id ? updated : i))
      );
      setSelectedIssue(updated);
      showToast('Issue reopened successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error reopening issue';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleDeleteIssue = async (issue: GitlabIssue) => {
    setDeleteConfirm({ show: true, issueId: issue.id });
  };

  const confirmDeleteIssue = async () => {
    if (!deleteConfirm?.issueId) return;

    try {
      await gitlabService.deleteIssue(effectiveProjectId, deleteConfirm.issueId);
      setIssues((prev) => prev.filter((i) => i.id !== deleteConfirm.issueId));
      setSelectedIssue(null);
      setDeleteConfirm(null);
      showToast('Issue deleted successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error deleting issue';
      setError(msg);
      showToast(msg, 'error');
      setDeleteConfirm(null);
    }
  };

  const handleCreateIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createFormData.title.trim()) {
      setError('Issue title is required');
      showToast('Issue title is required', 'error');
      return;
    }

    try {
      setError(null);
      const labels = createFormData.labels
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean) ?? undefined;

      // Ensure task_id is null or positive integer, never 0 or empty
      const taskId = createFormData.task_id ? Number(createFormData.task_id) : null;
      const validTaskId = taskId && taskId > 0 ? taskId : null;

      const newIssue = await gitlabService.createIssue(effectiveProjectId, {
        title: createFormData.title,
        description: createFormData.description || undefined,
        labels,
        priority: createFormData.priority as any,
        assignee_id: createFormData.assignee_id ? Number(createFormData.assignee_id) : null,
        task_id: validTaskId,
        due_date: createFormData.due_date || null,
      });

      // Enrich newIssue with assignee and task objects for display
      const enrichedIssue = {
        ...newIssue,
        assignee: newIssue.assignee_id ? projectMembers.find(m => m.id === newIssue.assignee_id) : null,
        task: newIssue.task_id ? tasks.find(t => t.id === newIssue.task_id) : null,
      };

      setIssues((prev) => [enrichedIssue, ...prev]);
      setCreateFormData({ title: '', description: '', labels: '', assignee_id: '', task_id: '', due_date: '', priority: 'MEDIUM' });
      setShowCreateForm(false);
      showToast('Issue created successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error creating issue';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleEditIssue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedIssue) return;
    if (!editFormData.title.trim()) {
      setError('Issue title is required');
      showToast('Issue title is required', 'error');
      return;
    }

    try {
      setError(null);
      const labels = editFormData.labels
        .split(',')
        .map((l) => l.trim())
        .filter(Boolean) ?? undefined;

      const assigneeId = editFormData.assignee_id ? Number(editFormData.assignee_id) : null;
      console.log('[handleEditIssue] Sending request:', {
        title: editFormData.title,
        description: editFormData.description,
        labels,
        assignee_id: assigneeId,
        priority: editFormData.priority,
        editFormData_assignee_id: editFormData.assignee_id,
        selectedAssigneeLabel: projectMembers.find(m => String(m.id) === editFormData.assignee_id)?.full_name,
      });

      const updatedIssue = await gitlabService.updateIssue(effectiveProjectId, selectedIssue.id, {
        title: editFormData.title,
        description: editFormData.description || undefined,
        labels,
        priority: editFormData.priority as any,
        assignee_id: assigneeId,
      });

      // Enrich updatedIssue with assignee and task objects for display
      const enrichedIssue = {
        ...updatedIssue,
        assignee: updatedIssue.assignee_id ? projectMembers.find(m => m.id === updatedIssue.assignee_id) : null,
        task: updatedIssue.task_id ? tasks.find(t => t.id === updatedIssue.task_id) : null,
      };

      setIssues((prev) =>
        prev.map((i) => (i.id === selectedIssue.id ? enrichedIssue : i))
      );
      setSelectedIssue(enrichedIssue);
      setShowEditForm(false);
      showToast('Issue updated successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error updating issue';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  if (accessDeniedMessage) {
    return <div className="gitlab-issues-error">{accessDeniedMessage}</div>;
  }

  return (
    <div className="gitlab-issues-container">
      {/* Breadcrumb Navigation */}
      <div className="gitlab-issues-breadcrumb">
        <button 
          className="breadcrumb-link" 
          onClick={() => navigate('/home')}
        >
          Project Hub
        </button>
        <span className="breadcrumb-separator">/</span>
        <button 
          className="breadcrumb-link" 
          onClick={() => navigate(`/projects/${projectId}`)}
        >
          Projects
        </button>
        <span className="breadcrumb-separator">/</span>
        <span className="breadcrumb-current">Issues</span>
      </div>

      <div className="gitlab-issues-header">
        <h1>GitLab Issues</h1>
        {project && <p className="gitlab-issues-project-name">{project.name}</p>}
      </div>

      {error && <div className="gitlab-issues-alert gitlab-issues-alert-error">{error}</div>}
      {notice && <div className="gitlab-issues-alert gitlab-issues-alert-success">{notice}</div>}

      <div className="gitlab-issues-toolbar">
        {initialAssigneeId !== null && (
          <span className="gl-pill-glow" style={{ alignSelf: 'center' }}>
            Assignee: {assigneeNameQuery || `#${initialAssigneeId}`}
          </span>
        )}
        {overdueOnly && (
          <span className="gl-pill-glow" style={{ alignSelf: 'center' }}>
            Only overdue tasks
          </span>
        )}
        <button
          className="gitlab-issues-btn gitlab-issues-btn-primary"
          onClick={handleSyncIssues}
          disabled={syncing}
        >
          {syncing ? 'Syncing...' : 'Sync from GitLab'}
        </button>
        {canManage && (
          <button
            className="gitlab-issues-btn gitlab-issues-btn-primary"
            onClick={() => setShowCreateForm(!showCreateForm)}
          >
            {showCreateForm ? 'Cancel' : 'Create New Issue'}
          </button>
        )}
      </div>

      {showCreateForm && canManage && (
        <form className="gitlab-issues-create-form" onSubmit={handleCreateIssue}>
          <div className="gitlab-issues-form-group">
            <label>Title *</label>
            <input
              type="text"
              value={createFormData.title}
              onChange={(e) => setCreateFormData({ ...createFormData, title: e.target.value })}
              placeholder="Enter issue title"
              required
            />
          </div>

          <div className="gitlab-issues-form-group">
            <label>Description</label>
            <textarea
              value={createFormData.description}
              onChange={(e) => setCreateFormData({ ...createFormData, description: e.target.value })}
              placeholder="Enter detailed description (optional)"
              rows={4}
            />
          </div>

          <div className="gitlab-issues-form-group">
            <label>Priority</label>
            <select
              value={createFormData.priority}
              onChange={(e) => setCreateFormData({ ...createFormData, priority: e.target.value })}
            >
              <option value="CRITICAL">Critical</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>

          <div className="gitlab-issues-form-group">
            <label>Labels (comma-separated)</label>
            <input
              type="text"
              value={createFormData.labels}
              onChange={(e) => setCreateFormData({ ...createFormData, labels: e.target.value })}
              placeholder="e.g.: bug, high, urgent"
            />
          </div>

          <div className="gitlab-issues-form-group">
            <label>Assigned To</label>
            <select
              value={createFormData.assignee_id}
              onChange={(e) => setCreateFormData({ ...createFormData, assignee_id: e.target.value })}
            >
              <option value="">-- Select team member --</option>
              {projectMembers.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.full_name}
                </option>
              ))}
            </select>
          </div>

          <div className="gitlab-issues-form-group">
            <label>Due Date</label>
            <input
              type="date"
              value={createFormData.due_date}
              onChange={(e) => setCreateFormData({ ...createFormData, due_date: e.target.value })}
            />
          </div>

          <div className="gitlab-issues-form-group">
            <label>Task (Link to task)</label>
            <select
              value={createFormData.task_id}
              onChange={(e) => setCreateFormData({ ...createFormData, task_id: e.target.value })}
            >
              <option value="">-- Select task (optional) --</option>
              {tasks.map((task) => (
                <option key={task.id} value={String(task.id)}>
                  Task #{task.id}: {task.title}
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className="gitlab-issues-btn gitlab-issues-btn-primary">
            Create Issue
          </button>
        </form>
      )}

      <div className="gitlab-issues-filters">
        <div className="gitlab-issues-filter-group">
          <label>Status:</label>
          <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as any)}>
            <option value="ALL">All</option>
            <option value="OPENED">Opened</option>
            <option value="CLOSED">Closed</option>
            <option value="REOPENED">Reopened</option>
          </select>
        </div>

        <div className="gitlab-issues-filter-group">
          <label>Priority:</label>
          <select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value as any)}>
            <option value="ALL">All</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>
        </div>

        <div className="gitlab-issues-filter-group">
          <label>Assigned To:</label>
          <select value={assigneeFilter === 'ALL' ? 'ALL' : assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value === 'ALL' ? 'ALL' : Number(e.target.value))}>
            <option value="ALL">All</option>
            {projectMembers.map((member) => (
              <option key={member.id} value={member.id}>
                {member.full_name}
              </option>
            ))}
          </select>
        </div>

        <span className="gitlab-issues-count">
          {loading ? 'Loading...' : `${filteredIssues.length} results`}
        </span>
      </div>

      <div className="gitlab-issues-content">
        <div className="gitlab-issues-list">
          {filteredIssues.length === 0 ? (
            <div className="gitlab-issues-empty">
              {loading ? (
                <div>
                  <div>Loading issues list...</div>
                </div>
              ) : (
                <div className="gitlab-issues-empty-guide">
                  <div style={{ fontSize: '48px', marginBottom: '12px' }}></div>
                  <h3>No issues found</h3>
                  <p>Click "<strong>Sync from GitLab</strong>" to sync issues from GitLab</p>
                </div>
              )}
            </div>
          ) : (
            filteredIssues.map((issue) => (
              <div
                key={issue.id}
                className={`gitlab-issues-item ${selectedIssue?.id === issue.id ? 'active' : ''}`}
                onClick={() => handleSelectIssue(issue)}
              >
                <div className="gitlab-issues-item-header">
                  <h3>Issue #{issue.id}: {issue.title}</h3>
                  <span className={`gitlab-issues-badge gitlab-issues-badge-${issue.status.toLowerCase()}`}>
                    {issue.status === 'OPENED' && 'Opened'}
                    {issue.status === 'CLOSED' && 'Closed'}
                    {issue.status === 'REOPENED' && 'Reopened'}
                  </span>
                </div>

                <div className="gitlab-issues-item-meta">
                  <span className={`gitlab-issues-priority gitlab-issues-priority-${issue.priority.toLowerCase()}`}>
                    {issue.priority}
                  </span>
                  <span className="gitlab-issues-date">{new Date(issue.created_at).toLocaleDateString('en-US')}</span>
                  {issue.assignee && (
                    <span className="gitlab-issues-assignee">{issue.assignee.full_name}</span>
                  )}
                </div>

                {issue.task && (
                  <div className="gitlab-issues-item-task">
                    <span className="gitlab-issues-task-name">Task: {issue.task.title}</span>
                  </div>
                )}

                {issue.labels && issue.labels.length > 0 && (
                  <div className="gitlab-issues-item-labels">
                    {issue.labels.map((label) => (
                      <span key={label} className="gitlab-issues-label">
                        {label}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="gitlab-issues-detail">
          {selectedIssue ? (
            <>
              <h2>Issue #{selectedIssue.id}: {selectedIssue.title}</h2>

              <div className="gitlab-issues-detail-info">
                <div className="gitlab-issues-detail-row">
                  <span className="gitlab-issues-detail-label">Status:</span>
                  <span className={`gitlab-issues-badge gitlab-issues-badge-${selectedIssue.status.toLowerCase()}`}>
                    {selectedIssue.status === 'OPENED' && 'Opened'}
                    {selectedIssue.status === 'CLOSED' && 'Closed'}
                    {selectedIssue.status === 'REOPENED' && 'Reopened'}
                  </span>
                </div>

                <div className="gitlab-issues-detail-row">
                  <span className="gitlab-issues-detail-label">Priority:</span>
                  <span className={`gitlab-issues-priority gitlab-issues-priority-${selectedIssue.priority.toLowerCase()}`}>
                    {selectedIssue.priority}
                  </span>
                </div>

                <div className="gitlab-issues-detail-row">
                  <span className="gitlab-issues-detail-label">Created:</span>
                  <span>{new Date(selectedIssue.created_at).toLocaleDateString('en-US')}</span>
                </div>

                {selectedIssue.closed_at && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Closed:</span>
                    <span>{new Date(selectedIssue.closed_at).toLocaleDateString('en-US')}</span>
                  </div>
                )}

                {selectedIssue.labels && selectedIssue.labels.length > 0 && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Labels:</span>
                    <div className="gitlab-issues-item-labels">
                      {selectedIssue.labels.map((label) => (
                        <span key={label} className="gitlab-issues-label">
                          {label}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {selectedIssue.assignee_id && selectedIssue.assignee && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Assigned To:</span>
                    <span>{selectedIssue.assignee.full_name}</span>
                  </div>
                )}

                {selectedIssue.task && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Task:</span>
                    <span className="gitlab-issues-task-link">{selectedIssue.task.title}</span>
                  </div>
                )}

                {selectedIssue.due_date && (
                  <div className="gitlab-issues-detail-row">
                    <span className="gitlab-issues-detail-label">Due Date:</span>
                    <span>{new Date(selectedIssue.due_date).toLocaleDateString('en-US')}</span>
                  </div>
                )}
              </div>

              {selectedIssue.description && (
                <div className="gitlab-issues-detail-description">
                  <h3>Description</h3>
                  <p>{selectedIssue.description}</p>
                </div>
              )}

              {canManage && (
                <div className="gitlab-issues-detail-actions">
                  <button
                    className="gitlab-issues-btn gitlab-issues-btn-primary"
                    onClick={() => setShowEditForm(!showEditForm)}
                  >
                    {showEditForm ? 'Cancel' : 'Edit'}
                  </button>
                  {selectedIssue.status !== 'CLOSED' ? (
                    <button
                      className="gitlab-issues-btn gitlab-issues-btn-primary"
                      onClick={() => handleCloseIssue(selectedIssue)}
                    >
                      Close Issue
                    </button>
                  ) : (
                    <button
                      className="gitlab-issues-btn gitlab-issues-btn-primary"
                      onClick={() => handleReopenIssue(selectedIssue)}
                    >
                      Reopen Issue
                    </button>
                  )}
                  <button
                    className="gitlab-issues-btn gitlab-issues-btn-primary"
                    onClick={() => handleDeleteIssue(selectedIssue)}
                  >
                    Delete Issue
                  </button>
                </div>
              )}

              {canManage && showEditForm && (
                <form className="gitlab-issues-edit-form" onSubmit={handleEditIssue}>
                  <div className="gitlab-issues-form-group">
                    <label>Title *</label>
                    <input
                      type="text"
                      value={editFormData.title}
                      onChange={(e) => setEditFormData({ ...editFormData, title: e.target.value })}
                      placeholder="Enter issue title"
                      required
                    />
                  </div>

                  <div className="gitlab-issues-form-group">
                    <label>Description</label>
                    <textarea
                      value={editFormData.description}
                      onChange={(e) => setEditFormData({ ...editFormData, description: e.target.value })}
                      placeholder="Enter detailed description (optional)"
                      rows={4}
                    />
                  </div>

                  <div className="gitlab-issues-form-group">
                    <label>Priority</label>
                    <select
                      value={editFormData.priority}
                      onChange={(e) => setEditFormData({ ...editFormData, priority: e.target.value })}
                    >
                      <option value="CRITICAL">Critical</option>
                      <option value="HIGH">High</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="LOW">Low</option>
                    </select>
                  </div>

                  <div className="gitlab-issues-form-group">
                    <label>Labels (comma-separated)</label>
                    <input
                      type="text"
                      value={editFormData.labels}
                      onChange={(e) => setEditFormData({ ...editFormData, labels: e.target.value })}
                      placeholder="e.g.: bug, high, urgent"
                    />
                  </div>

                  <div className="gitlab-issues-form-group">
                    <label>Assigned To</label>
                    <select
                      value={editFormData.assignee_id}
                      onChange={(e) => setEditFormData({ ...editFormData, assignee_id: e.target.value })}
                    >
                      <option value="">-- Select team member --</option>
                      {projectMembers.map((member) => (
                        <option key={member.id} value={member.id}>
                          {member.full_name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button type="submit" className="gitlab-issues-btn gitlab-issues-btn-primary">
                    Update Issue
                  </button>
                </form>
              )}

              {selectedIssue.gitlab_web_url && (
                <div className="gitlab-issues-detail-link">
                  <a href={selectedIssue.gitlab_web_url} target="_blank" rel="noopener noreferrer">
                    View on GitLab →
                  </a>
                </div>
              )}
            </>
          ) : (
            <div className="gitlab-issues-detail-empty">Select an issue to view details</div>
          )}
        </div>
      </div>

      {/* Custom Delete Confirmation Modal */}
      {deleteConfirm?.show && (
        <div className="gitlab-issues-modal-overlay">
          <div className="gitlab-issues-modal-dialog">
            <div className="gitlab-issues-modal-header">
              <h2>Confirm Delete Issue</h2>
            </div>
            <div className="gitlab-issues-modal-body">
              <p>Are you sure you want to delete this issue?</p>
              <p style={{ color: '#666', fontSize: '14px', marginTop: '8px' }}>
                This action cannot be undone.
              </p>
            </div>
            <div className="gitlab-issues-modal-footer">
              <button
                className="gitlab-issues-modal-btn gitlab-issues-modal-btn-cancel"
                onClick={() => setDeleteConfirm(null)}
              >
                Cancel
              </button>
              <button
                className="gitlab-issues-modal-btn gitlab-issues-modal-btn-confirm"
                onClick={confirmDeleteIssue}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
