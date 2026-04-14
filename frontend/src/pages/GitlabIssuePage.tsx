
import { useEffect, useState, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import { projectService, type Project } from '../services/project.service';
import { gitlabService, type GitlabIssue } from '../services/gitlab.service';
import { taskService } from '../services/task.service';
import { usePageCache } from '../hooks/usePageCache';
import { GitlabIssueFormModal } from '../components/gitlab/GitlabIssueFormModal';
import api from '../api/axiosInstance';
import { useAuth } from '../auth/AuthContext';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeProjectRealtime,
} from '../services/team-realtime-socket.service';
import '../styles/index.css';

export default function GitlabIssuePage() {
  const { projectId: projectIdParam } = useParams();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { accessToken } = useAuth();
  const projectId = Number(projectIdParam);

  // ✅ Cache gitlab issues and related data with 5 minute TTL
  const issueCache = usePageCache(`gitlab-issues-project-${projectId}`, {
    initialData: [],
    ttl: 5 * 60 * 1000 // 5 minutes
  });

  const memberCache = usePageCache(`gitlab-members-project-${projectId}`, {
    initialData: [],
    ttl: 5 * 60 * 1000 // 5 minutes
  });

  const taskCache = usePageCache(`gitlab-tasks-project-${projectId}`, {
    initialData: [],
    ttl: 5 * 60 * 1000 // 5 minutes
  });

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

  const [issues, setIssues] = useState<GitlabIssue[]>(issueCache.getCachedData() || []);
  const [filteredIssues, setFilteredIssues] = useState<GitlabIssue[]>([]);
  const [selectedIssue, setSelectedIssue] = useState<GitlabIssue | null>(null);

  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OPENED' | 'CLOSED' | 'REOPENED'>(initialStatusFilter);
  const [priorityFilter, setPriorityFilter] = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');
  const [assigneeFilter, setAssigneeFilter] = useState<'ALL' | number>(initialAssigneeId ?? 'ALL');
  const [tasks, setTasks] = useState<Array<{ id: number; title: string }>>(taskCache.getCachedData() || []);
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; issueId: number | null } | null>(null);
  const [showFormModal, setShowFormModal] = useState(false);
  const [formModalMode, setFormModalMode] = useState<'create' | 'edit'>('create');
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

  // Set up real-time socket subscription for GitLab activity updates
  useEffect(() => {
    if (!Number.isFinite(effectiveProjectId) || !accessToken) return;

    connectTeamRealtimeSocket(accessToken);
    const unsubscribe = subscribeProjectRealtime(effectiveProjectId, (event) => {
      if (
        event.type === 'changed' &&
        event.source === 'gitlab-activity' &&
        event.data?.phase === 'synced'
      ) {
        // Reload issues when webhook sync completes
        void loadIssues();
      }
    });

    return () => {
      unsubscribe();
      disconnectTeamRealtimeSocket();
    };
  }, [effectiveProjectId, accessToken]);

  const initializePage = async () => {
    if (!Number.isFinite(effectiveProjectId)) {
      setCheckingAccess(false);
      setAccessDeniedMessage('Invalid project ID. Please check the URL.');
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
        
        // Load project members for assignee dropdown (with cache)
        try {
          const cachedMembers = memberCache.getCachedData();
          if (cachedMembers && cachedMembers.length > 0) {
            console.log('📦 Loading members from cache');
            setProjectMembers(cachedMembers);
          } else {
            const members = await projectService.getProjectMembers(effectiveProjectId);
            if (Array.isArray(members)) {
              const mappedMembers = members.map((m: any) => ({ 
                id: m.userId || m.user?.id,
                full_name: m.user?.full_name || m.full_name || 'Unknown' 
              }));
              console.log('[GitlabIssuePage] Project members loaded:', mappedMembers);
              setProjectMembers(mappedMembers);
              memberCache.setData(mappedMembers); // ✅ Update cache
            }
          }
        } catch (err) {
          console.error('[GitlabIssuePage] Failed to load project members:', err);
          setProjectMembers([]);
        }

        // Load project tasks for task dropdown (with cache)
        try {
          const cachedTasks = taskCache.getCachedData();
          if (cachedTasks && cachedTasks.length > 0) {
            console.log('📦 Loading tasks from cache');
            setTasks(cachedTasks);
          } else {
            const tasksRes = await taskService.getByProject(effectiveProjectId);
            const taskArray = Array.isArray(tasksRes.data) ? tasksRes.data : [];
            const mappedTasks = taskArray.map((t: any) => ({ id: t.id, title: t.title }));
            setTasks(mappedTasks);
            taskCache.setData(mappedTasks); // ✅ Update cache
          }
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
      
      // Check cache first
      const cachedIssues = issueCache.getCachedData();
      if (cachedIssues && cachedIssues.length > 0 && issueCache.hasCachedData) {
        console.log('📦 Loading issues from cache');
        setIssues(cachedIssues);
        applyFilters(cachedIssues);
        return;
      }

      // Load from API if cache is empty or expired
      console.log('📡 Loading issues from API');
      const data = await gitlabService.getIssues(effectiveProjectId);
      setIssues(data);
      issueCache.setData(data); // ✅ Update cache
      applyFilters(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading issues');
    } finally {
      setLoading(false);
    }
  };

  // ✅ Single-pass memoized filtering (instead of multiple sequential filters)
  const filteredIssuesMemoized = useMemo(() => {
    // Pre-compute today's midnight for overdue checks (only once per render)
    let todayAtMidnight: Date | null = null;
    if (overdueOnly) {
      const now = new Date();
      todayAtMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    // Single pass through all issues with all conditions combined
    return issues.filter((issue) => {
      // Status filter
      if (statusFilter !== 'ALL' && issue.status !== statusFilter) {
        return false;
      }

      // Priority filter
      if (priorityFilter !== 'ALL' && issue.priority !== priorityFilter) {
        return false;
      }

      // Assignee filter
      if (assigneeFilter !== 'ALL' && issue.assignee_id !== assigneeFilter) {
        return false;
      }

      // Overdue filter
      if (overdueOnly) {
        if (!issue.due_date) return false;
        const due = new Date(issue.due_date);
        if (Number.isNaN(due.getTime())) return false;
        
        const dueAtMidnight = new Date(due.getFullYear(), due.getMonth(), due.getDate());
        if (dueAtMidnight.getTime() >= todayAtMidnight!.getTime()) return false;
        if (issue.status === 'CLOSED') return false;
      }

      return true;
    });
  }, [issues, statusFilter, priorityFilter, assigneeFilter, overdueOnly]);

  // Update filteredIssues when memoized result changes
  useEffect(() => {
    setFilteredIssues(filteredIssuesMemoized);
    
    // Auto-select first issue if none is selected
    if (filteredIssuesMemoized.length > 0 && !selectedIssue) {
      setSelectedIssue(filteredIssuesMemoized[0]);
    }
  }, [filteredIssuesMemoized, selectedIssue]);

  // Deprecated: Old applyFilters function - kept for reference
  const applyFilters = (issuesToFilter: GitlabIssue[]) => {
    // This function is now replaced by filteredIssuesMemoized useMemo above
    // Kept for backward compatibility if needed
    console.warn('[GitlabIssuePage] applyFilters is deprecated. Using memoized filtering instead.');
  };

  const handleSyncIssues = async () => {
    try {
      setSyncing(true);
      setError(null);
      const result = await gitlabService.syncIssues(effectiveProjectId);
      
      //  Reload issues to get latest synced data
      // This preserves filter state and current selection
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

  // ✅ Memoized project members map for O(1) lookup instead of O(n)
  const projectMembersMap = useMemo(() => {
    const map: Record<number, typeof projectMembers[0]> = {};
    projectMembers.forEach(member => {
      map[member.id] = member;
    });
    return map;
  }, [projectMembers]);

  const handleSelectIssue = (issue: GitlabIssue) => {
    setSelectedIssue(issue);
    const formData = {
      title: issue.title,
      description: issue.description || '',
      labels: issue.labels?.join(', ') || '',
      assignee_id: String(issue.assignee_id || ''),
      priority: issue.priority || 'MEDIUM',
    };
    // ✅ O(1) lookup instead of O(n) with .find()
    const matchedMember = issue.assignee_id ? projectMembersMap[issue.assignee_id] : undefined;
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
      issueCache.clearCache(); // ✅ Clear cache after deleting
      showToast('Issue deleted successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error deleting issue';
      setError(msg);
      showToast(msg, 'error');
      setDeleteConfirm(null);
    }
  };

  const handleCreateIssue = async (formData: any) => {
    if (!formData.title.trim()) {
      setError('Issue title is required');
      showToast('Issue title is required', 'error');
      return;
    }

    if (formData.title.trim().length < 5) {
      setError('Issue title must be at least 5 characters long to avoid spam detection');
      showToast('Issue title must be at least 5 characters long', 'error');
      return;
    }

    try {
      setError(null);
      const labels = formData.labels
        .split(',')
        .map((l: string) => l.trim())
        .filter(Boolean) ?? undefined;

      // Ensure task_id is null or positive integer, never 0 or empty
      const taskId = formData.task_id ? Number(formData.task_id) : null;
      const validTaskId = taskId && taskId > 0 ? taskId : null;

      const newIssue = await gitlabService.createIssue(effectiveProjectId, {
        title: formData.title,
        description: formData.description || undefined,
        labels,
        priority: formData.priority as any,
        assignee_id: formData.assignee_id ? Number(formData.assignee_id) : null,
        task_id: validTaskId,
        due_date: formData.due_date || null,
      });

      // Enrich newIssue with assignee and task objects for display
      const enrichedIssue = {
        ...newIssue,
        assignee: newIssue.assignee_id ? projectMembers.find(m => m.id === newIssue.assignee_id) : null,
        task: newIssue.task_id ? tasks.find(t => t.id === newIssue.task_id) : null,
      };

      setIssues((prev) => [enrichedIssue, ...prev]);
      setShowFormModal(false);
      issueCache.clearCache(); // ✅ Clear cache after creating
      showToast('Issue created successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error creating issue';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleEditIssue = async (formData: any) => {
    if (!selectedIssue) return;
    
    // When editing, title is optional (can keep existing title)
    // But if user provides a new title, it must be valid
    if (formData.title.trim() && formData.title.trim().length < 5) {
      setError('Issue title must be at least 5 characters long to avoid spam detection');
      showToast('Issue title must be at least 5 characters long', 'error');
      return;
    }

    try {
      setError(null);
      const labels = formData.labels
        .split(',')
        .map((l: string) => l.trim())
        .filter(Boolean) ?? undefined;

      const assigneeId = formData.assignee_id ? Number(formData.assignee_id) : null;

      const updatedIssue = await gitlabService.updateIssue(effectiveProjectId, selectedIssue.id, {
        title: formData.title?.trim() || undefined,
        description: formData.description || undefined,
        labels,
        priority: formData.priority as any,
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
      setShowFormModal(false);
      issueCache.clearCache(); // ✅ Clear cache after updating
      showToast('Issue updated successfully');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error updating issue';
      setError(msg);
      showToast(msg, 'error');
    }
  };

  const handleFormModalSubmit = (formData: any) => {
    if (formModalMode === 'create') {
      handleCreateIssue(formData);
    } else {
      handleEditIssue(formData);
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
            onClick={() => {
              setFormModalMode('create');
              setCreateFormData({ title: '', description: '', labels: '', assignee_id: '', task_id: '', due_date: '', priority: 'MEDIUM' });
              setShowFormModal(true);
            }}
          >
            Create New Issue
          </button>
        )}
      </div>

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
                    onClick={() => {
                      setFormModalMode('edit');
                      setEditFormData({
                        title: selectedIssue.title,
                        description: selectedIssue.description || '',
                        labels: selectedIssue.labels?.join(', ') || '',
                        assignee_id: selectedIssue.assignee_id ? String(selectedIssue.assignee_id) : '',
                        priority: selectedIssue.priority || 'MEDIUM',
                      });
                      setShowFormModal(true);
                    }}
                  >
                    Edit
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

      {/* Form Modal for Create/Edit */}
      <GitlabIssueFormModal
        isOpen={showFormModal}
        mode={formModalMode}
        initialData={formModalMode === 'edit' && selectedIssue ? selectedIssue : undefined}
        projectMembers={projectMembers}
        tasks={tasks}
        onSubmit={handleFormModalSubmit}
        onClose={() => setShowFormModal(false)}
      />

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
