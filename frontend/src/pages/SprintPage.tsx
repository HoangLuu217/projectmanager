import { useEffect, useMemo, useState } from 'react';
import { sprintService } from '../services/sprint.service';
import { taskService } from '../services/task.service';
import { permissionService } from '../services/permission.service';
import { teamService } from '../services/team.service';
import { projectService } from '../services/project.service';
import { getTokenSubject } from '../auth/authUtils';
import { usePageCache } from '../hooks/usePageCache';
import { useParams, useNavigate } from 'react-router-dom';

export default function SprintPage() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const navigate = useNavigate();

  // ✅ Cache sprints and members data
  const sprintCache = usePageCache(`sprint-project-${id}`, {
    initialData: [],
    ttl: 10 * 60 * 1000 // 10 minutes
  });

  const memberCache = usePageCache(`member-project-${id}`, {
    initialData: [],
    ttl: 15 * 60 * 1000 // 15 minutes
  });

  const [sprints, setSprints] = useState<any[]>(sprintCache.getCachedData() || []);
  const [members, setMembers] = useState<any[]>(memberCache.getCachedData() || []);
  const [userTeams, setUserTeams] = useState<any[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editData, setEditData] = useState<any>({});
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PLANNING' | 'ACTIVE' | 'DONE'>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ open: boolean; message: string; onConfirm: () => void } | null>(null);
  const [taskCountBySprint, setTaskCountBySprint] = useState<Record<number, number>>({});
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loadingPermissions, setLoadingPermissions] = useState(true);
  const [userRole, setUserRole] = useState<string>('');
  const [selectedSprintForMenu, setSelectedSprintForMenu] = useState<any | null>(null);
  const [menuPosition, setMenuPosition] = useState<{ x: number; y: number } | null>(null);
  const [deletingSprintId, setDeletingSprintId] = useState<number | null>(null);
  const [showTeamSelector, setShowTeamSelector] = useState(false);

  const defaultForm = {
    name: '',
    goal: '',
    team_id: undefined as number | undefined,
  };

  const [form, setForm] = useState(defaultForm);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3000);
  };

  const showConfirm = (message: string, onConfirm: () => void) => {
    setConfirmDialog({ open: true, message, onConfirm });
  };

  const loadSprints = async () => {
    try {
      // ✅ Check cache first
      if (sprintCache.hasCachedData) {
        console.log('📦 Loading sprints from cache');
        const cachedData = sprintCache.getCachedData();
        setSprints(cachedData);
        return;
      }

      // Load from API if cache is empty or expired
      console.log(' Loading sprints from API');
      const res = await sprintService.getByProject(id);
      const data = res.data || [];
      setSprints(data);
      sprintCache.setData(data); // ✅ Update cache

      // Load task counts per sprint
      const counts = await Promise.all(
        data.map(async (s: any) => {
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
      console.error('Failed to load sprints', err);
      showToast('Không tải được sprint. Vui lòng thử lại.', 'error');
    }
  };

  const loadMembers = async () => {
    try {
      // Don't call /api/projects/{id}/members - endpoint doesn't exist
      // Members are loaded per-team in TasksPage when task sprint is selected
      console.log('[loadMembers] Skipping - members loaded per-team in TasksPage');
    } catch (err: any) {
      console.error('Failed to load members', err);
      // Don't show error toast, just continue
    }
  };

  const loadUserTeams = async () => {
    try {
      const teams = await teamService.getTeamsByProject(id);
      setUserTeams(teams || []);
      
      // Auto-assign team based on priority:
      // 1. Use team from recent context (where user just came from)
      // 2. Use first team user belongs to
      let selectedTeamId: number | undefined;
      
      // First, check if there's a recent team context stored
      const storedTeamContext = sessionStorage.getItem(`currentTeam-project-${id}`);
      if (storedTeamContext) {
        try {
          const context = JSON.parse(storedTeamContext);
          const contextTeamId = context.id;
          
          // Verify this team still exists and user is in it
          if (teams && teams.find((t: any) => t.id === contextTeamId)) {
            selectedTeamId = contextTeamId;
          }
        } catch (e) {
          // Ignore parsing errors
        }
      }
      
      // If no team selected from context, use first team user belongs to
      if (!selectedTeamId && teams && teams.length > 0) {
        selectedTeamId = teams[0].id;
      }
      
      if (selectedTeamId) {
        setForm(prev => ({ ...prev, team_id: selectedTeamId }));
        setSelectedTeamId(selectedTeamId);
      }
    } catch (err: any) {
      console.error('Failed to load teams', err);
      // Don't show error toast, just continue
    }
  };

  useEffect(() => {
    if (id) {
      loadSprints();
      loadMembers();
      loadUserTeams();
      loadPermissions();
    }
  }, [id]);

  const loadPermissions = async () => {
    try {
      setLoadingPermissions(true);
      const perms = await permissionService.getMyPermissions(id);
      setPermissions(perms);
      
      // Get user role from project members
      try {
        const token = localStorage.getItem('accessToken');
        const userId = getTokenSubject(token);
        
        if (userId) {
          const members = await projectService.getProjectMembers(id);
          const currentMember = members.find((m: any) => m.userId === userId);
          if (currentMember) {
            setUserRole(currentMember.role);
          }
        }
      } catch (err) {
        console.error('Failed to load user role:', err);
      }
    } catch (err) {
      console.error('Failed to load permissions:', err);
      setPermissions([]);
    } finally {
      setLoadingPermissions(false);
    }
  };

  const validateForm = () => {
    if (!form.team_id) return 'Please select a team';
    if (!form.name.trim()) return 'Name is required';
    if (form.name.trim().length > 255) return 'Name is too long';
    return null;
  };

  const validateEditForm = () => {
    if (!editData.name?.trim()) return 'Name is required';
    if (editData.name.trim().length > 255) return 'Name is too long';
    return null;
  }

  const filteredSprints = useMemo(() => {
    let list = [...sprints];
    if (selectedTeamId) {
      list = list.filter((s) => s.team_id === selectedTeamId);
    }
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
  }, [sprints, statusFilter, searchTerm, selectedTeamId]);

  // ================= CREATE =================
  const resetForm = () => {
    setForm(defaultForm);
    setShowCreateForm(false);
  };

  const handleCreate = async () => {    if (!permissionService.canUpdateSprint(permissions)) {
      showToast('Bạn không có quyền cập nhật sprint', 'error');
      return;
    }
    if (!permissionService.canCreateSprint(permissions)) {
      showToast('Bạn không có quyền tạo sprint', 'error');
      return;
    }

    const error = validateForm();
    if (error) {
      showToast(error, 'error');
      return;
    }

    try {
      await sprintService.create({
        name: form.name.trim(),
        goal: form.goal.trim(),
        project_id: id,
        team_id: form.team_id || undefined,
        status: 'PLANNING',
      });

      resetForm();
      sprintCache.clearCache(); // ✅ Invalidate cache
      await loadSprints();
      showToast('Sprint created', 'success');
    } catch (err: any) {
      const backendMsg =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        'Create failed';
      console.error('Create sprint failed:', err.response?.data || err);
      showToast(`Create sprint failed: ${backendMsg}`, 'error');
    }
  };

  // ================= UPDATE =================
  const handleStart = async (id: number) => {
    if (!permissionService.canUpdateSprint(permissions)) {
      showToast('Bạn không có quyền cập nhật sprint', 'error');
      return;
    }

    try {
      await sprintService.start(id);
      sprintCache.clearCache(); // ✅ Invalidate cache
      await loadSprints();
      showToast('Sprint started', 'success');
    } catch (err: any) {
      console.error('Start sprint failed:', err);
      showToast('Unable to start sprint.', 'error');
    }
  };

  const handleComplete = async (id: number) => {
    if (!permissionService.canUpdateSprint(permissions)) {
      showToast('Bạn không có quyền cập nhật sprint', 'error');
      return;
    }

    // Check if all tasks are done
    const sprintTasksMap = (window as any).sprintTasksMap || {};
    const tasks = sprintTasksMap[id] || [];
    
    const incompleteTasks = tasks.filter((t: any) => t.status !== 'DONE');
    if (incompleteTasks.length > 0) {
      const taskList = incompleteTasks.map((t: any) => `• ${t.title}`).join('\n');
      showToast(`Cannot complete sprint. ${incompleteTasks.length} task(s) not done:\n${taskList}`, 'error');
      return;
    }

    try {
      await sprintService.complete(id);
      sprintCache.clearCache(); // ✅ Invalidate cache
      await loadSprints();
      showToast('Sprint completed', 'success');
    } catch (err: any) {
      console.error('Complete sprint failed:', err);
      showToast('Unable to complete sprint.', 'error');
    }
  };

  const startEditing = (sprint: any) => {
    if (!permissionService.canUpdateSprint(permissions)) {
      showToast('Bạn không có quyền cập nhật sprint', 'error');
      return;
    }
    setEditingId(sprint.id);
    setEditData({ ...sprint });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditData({});
  };

  const handleSave = async (id: number) => {
    const error = validateEditForm();
    if (error) {
      showToast(error, 'error');
      return;
    }

    try {
      await sprintService.update(id, {
        name: editData.name.trim(),
        goal: editData.goal,
      });

      cancelEditing();
      sprintCache.clearCache(); // ✅ Invalidate cache
      await loadSprints();
      showToast('Sprint updated', 'success');
    } catch (err: any) {
      console.error('Update sprint failed:', err.response?.data || err);
      showToast('Update failed', 'error');
    }
  }

  const handleDelete = (id: number) => {
    try {
      const sprint = sprints.find((s) => s.id === id);
      if (!sprint) return;
      
      // Get tasks from the stored map
      const sprintTasksMap = (window as any).sprintTasksMap || {};
      const tasks = sprintTasksMap[id] || [];
      
      // Filter to show only incomplete tasks
      const incompleteTasks = tasks.filter((t: any) => t.status !== 'DONE');
      
      const taskList = incompleteTasks.length > 0 
        ? `Tasks in this sprint (${incompleteTasks.length}):\n${incompleteTasks.map((t: any) => `• ${t.title}`).join('\n')}`
        : 'No incomplete tasks in this sprint.';
      
      showConfirm(`Delete sprint "${sprint.name}"?\n\n${taskList}`, async () => {
        setDeletingSprintId(id);
        try {
          if (!permissionService.canDeleteSprint(permissions)) {
            showToast('Bạn không có quyền xóa sprint', 'error');
            setDeletingSprintId(null);
            return;
          }
          
          // Perform delete
          await sprintService.delete(id);
          
          // Wait a bit for backend to finish cascade delete
          await new Promise(resolve => setTimeout(resolve, 300));
          
          // Clear cache and reload
          sprintCache.clearCache();
          await loadSprints();
          
          showToast('Sprint deleted successfully', 'success');
        } catch (err: any) {
          console.error('Delete sprint failed:', err);
          console.error('Error response:', err?.response?.data);
          const backendMsg = err?.response?.data?.message || err?.response?.data?.error || err?.message || 'Failed to delete';
          showToast(`Delete failed: ${backendMsg}`, 'error');
        } finally {
          setDeletingSprintId(null);
          setConfirmDialog(null);
        }
      });
    } catch (err) {
      showToast('Failed to delete sprint', 'error');
    }
  };

  return (
    <section className="dashboard-section projects-hub" style={{ backgroundColor: '#ffffff', display: 'flex', flexDirection: 'column', height: '100%', minHeight: '100vh' }}>
      {/* BREADCRUMB + FILTERS + BUTTONS */}
      <div style={{ padding: '16px 24px', borderRadius: '8px 8px 0 0', backgroundColor: '#f9fafb' }}>
        <p className="small text-muted mb-2" style={{ margin: 0 }}>
          <span onClick={() => navigate('/home')} style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}>Project Hub</span>
          {' / '}
          <span onClick={() => navigate(`/projects/${id}`)} style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}>Projects</span>
          {' / '}
          {selectedTeamId && userTeams.length > 0 && (
            <>
              <span style={{ color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}>
                {userTeams.find(t => t.id === selectedTeamId)?.name}
              </span>
              {' / '}
            </>
          )}
          <strong className="text-body">Sprints</strong>
        </p>
      </div>

      {/* FILTER PANEL WITH BUTTONS */}
      <div className="table-shell" style={{ padding: '12px 16px', marginTop: 0 }}>
        <div className="form-actions" style={{ alignItems: 'center', flexWrap: 'wrap', gap: '12px', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <label style={{ marginRight: 0, fontWeight: 500, fontSize: '14px' }}>Team</label>
            <select
              value={selectedTeamId || ''}
              onChange={(e) => {
                const teamId = e.target.value ? Number(e.target.value) : null;
                setSelectedTeamId(teamId);
              }}
              className="input-field"
              style={{ width: 160 }}
            >
              <option value="">All Teams</option>
              {userTeams.map(team => (
                <option key={team.id} value={team.id}>{team.name}</option>
              ))}
            </select>

            <label style={{ marginRight: 0, fontWeight: 500, fontSize: '14px' }}>Status</label>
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

            <input
              className="input-field"
              style={{ flex: 1, minWidth: 260 }}
              placeholder="Search sprint name or goal"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />

            <span className="muted">{filteredSprints.length} sprints found</span>
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            {userRole === 'owner' && (
              <button
                className="btn btn-secondary"
                title="Owner only: Manage sprint settings"
                style={{ backgroundColor: '#9ca3af', color: '#fff' }}
              >
                ⚙ Settings
              </button>
            )}
            
            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="btn btn-primary"
              disabled={!permissionService.canCreateSprint(permissions) || loadingPermissions}
              title={!permissionService.canCreateSprint(permissions) ? 'You do not have permission to create sprint' : 'Create new sprint'}
            >
              {showCreateForm ? '✕ Close' : '+ Add Sprint'}
            </button>
          </div>
        </div>
      </div>

      {/* CREATE FORM MODAL */}
      {showCreateForm && (
        <div className="modal-overlay" onClick={() => setShowCreateForm(false)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
            <div style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                <h2 style={{ margin: 0, fontSize: '18px' }}>Create New Sprint</h2>
                <button
                  onClick={() => setShowCreateForm(false)}
                  style={{
                    background: 'none',
                    border: 'none',
                    fontSize: '24px',
                    cursor: 'pointer',
                    color: '#999',
                  }}
                >
                  ×
                </button>
              </div>

              <div style={{ display: 'grid', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '8px', fontWeight: '600' }}>
                    Team <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  {form.team_id ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ padding: '8px 12px', backgroundColor: '#dbeafe', border: '1px solid #93c5fd', borderRadius: '6px', fontSize: '13px', fontWeight: '500', color: '#1e40af', flex: 1 }}>
                        ✓ {userTeams.find(t => t.id === form.team_id)?.name}
                      </div>
                      <button
                        onClick={() => setShowTeamSelector(true)}
                        className="btn btn-secondary"
                        style={{ padding: '6px 12px', fontSize: '12px' }}
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setShowTeamSelector(true)}
                      className="btn btn-secondary"
                      style={{ width: '100%', textAlign: 'center' }}
                    >
                      + Select Team
                    </button>
                  )}
                </div>

                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Sprint Name</label>
                  <input
                    className="input-field"
                    placeholder="Sprint name"
                    maxLength={255}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Goal</label>
                  <input
                    className="input-field"
                    placeholder="Goal"
                    maxLength={255}
                    value={form.goal}
                    onChange={(e) => setForm({ ...form, goal: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '24px', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => setShowCreateForm(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleCreate} 
                  className="btn btn-primary"
                  disabled={
                    !permissionService.canCreateSprint(permissions) || 
                    loadingPermissions ||
                    !form.team_id
                  }
                  title={
                    !form.team_id
                      ? 'Please select a team' 
                      : !permissionService.canCreateSprint(permissions) 
                        ? 'You do not have permission to create sprint' 
                        : 'Create new sprint'
                  }
                >
                  Create Sprint
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TABLE */}
      <div className="sprint-table-wrapper" style={{ marginTop: 16, position: 'relative' }}>
        {deletingSprintId && (
          <div style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            backgroundColor: 'rgba(255, 255, 255, 0.7)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 50,
            borderRadius: '8px',
            backdropFilter: 'blur(2px)'
          }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                display: 'inline-block',
                width: '40px',
                height: '40px',
                border: '3px solid #e5e7eb',
                borderTop: '3px solid #3b82f6',
                borderRadius: '50%',
                animation: 'spin 0.8s linear infinite',
                marginBottom: '12px'
              }} />
              <p style={{ margin: '0', color: '#6b7280', fontSize: '14px', fontWeight: '500' }}>Deleting sprint...</p>
            </div>
          </div>
        )}
        <div className="sprint-table-content">
          <div className="sprint-table-row table-header">
            <div style={{ minWidth: '90px' }}>Name</div>
            <div style={{ textAlign: 'center', minWidth: '50px' }}>Tasks</div>
            <div style={{ minWidth: '70px' }}>Goal</div>
            <div style={{ minWidth: '80px' }}>Start</div>
            <div style={{ minWidth: '80px' }}>End</div>
            <div style={{ textAlign: 'center', minWidth: '80px' }}>Status</div>
            <div style={{ minWidth: '90px' }}>Actions</div>
          </div>

        {filteredSprints.map((s) => (
          <div key={s.id} className="sprint-table-row table-row">
            {/* NAME */}
            <div
              className="cursor-pointer text-blue-600"
              onDoubleClick={() => {
                setTimeout(() => navigate(`/projects/${id}/sprint/${s.id}/tasks`), 1500);
              }}
              title="Double click to open tasks"
            >
              {editingId === s.id ? (
                <input
                  className="input-field"
                  value={editData.name}
                  onChange={(e) =>
                    setEditData({
                      ...editData,
                      name: e.target.value,
                    })
                  }
                  style={{ width: '100%' }}
                />
              ) : (
                s.name
              )}
            </div>

            {/* TASKS */}
            <div style={{ textAlign: 'center' }}>{taskCountBySprint[s.id] ?? 0}</div>

            {/* GOAL */}
            <div>
              {editingId === s.id ? (
                <input
                  className="input-field"
                  value={editData.goal}
                  onChange={(e) =>
                    setEditData({
                      ...editData,  
                      goal: e.target.value,
                    })
                  }
                  style={{ width: '100%' }}
                />
              ) : (
                s.goal
              )}
            </div>

            {/* START DATE */}
            <div>
              <span style={{ fontWeight: '500' }}>
                {s.start_date && s.start_date !== '1111-11-11' ? s.start_date : 'N/A'}
              </span>
            </div>

            {/* END DATE */}
            <div>
              <span style={{ fontWeight: '500' }}>
                {s.end_date && s.end_date !== '1111-12-11' ? s.end_date : 'N/A'}
              </span>
            </div>

            {/* STATUS */}
            <div style={{ textAlign: 'center' }}>
              <span className="status-pill">{s.status}</span>
            </div>

            {/* ACTIONS */}
            <div className="flex gap-2 flex-wrap" style={{ position: 'relative', alignItems: 'center', justifyContent: 'center' }}>
              {editingId === s.id ? (
                <>
                  <button
                    onClick={() => handleSave(s.id)}
                    className="btn btn-primary"
                  >
                    Save
                  </button>

                  <button
                    onClick={cancelEditing}
                    className="btn btn-secondary"
                  >
                    Cancel
                  </button>
                </>
              ) : (
                <>
                  <button
                    onClick={() => {
                      setTimeout(() => navigate(`/projects/${id}/sprint/${s.id}/tasks`), 1500);
                    }}
                    className="btn btn-primary"
                    title="View and manage tasks in this sprint"
                  >
                    Show Tasks
                  </button>

                  <button
                    onClick={(e) => {
                      const rect = e.currentTarget.getBoundingClientRect();
                      setMenuPosition({ x: rect.right, y: rect.bottom });
                      setSelectedSprintForMenu(s);
                    }}
                    className="btn btn-secondary"
                    title="More options"
                    style={{ padding: '6px 12px', minWidth: '40px' }}
                  >
                    ⋮
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
        </div>
      </div>

      {toast && (
        <div className={`toast-box toast-${toast.type}`}>
          {toast.message}
        </div>
      )}

      {confirmDialog?.open && (
        <div className="modal-overlay" onClick={() => !deletingSprintId && setConfirmDialog(null)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ minWidth: '500px', maxWidth: '600px', maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ padding: '24px' }}>
              <p style={{ marginBottom: '20px', whiteSpace: 'pre-wrap', wordWrap: 'break-word', fontSize: '14px', lineHeight: '1.6' }}>
                {confirmDialog.message}
              </p>
              <div className="flex gap-2" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
                <button 
                  className="btn btn-secondary" 
                  onClick={() => setConfirmDialog(null)}
                  disabled={!!deletingSprintId}
                >
                  Cancel
                </button>
                <button 
                  className="btn btn-primary" 
                  onClick={() => confirmDialog.onConfirm()}
                  disabled={!!deletingSprintId}
                  style={{
                    opacity: deletingSprintId ? 0.6 : 1,
                    cursor: deletingSprintId ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  {deletingSprintId ? (
                    <>
                      <span style={{
                        display: 'inline-block',
                        width: '14px',
                        height: '14px',
                        border: '2px solid #f3f4f6',
                        borderTop: '2px solid #3b82f6',
                        borderRadius: '50%',
                        animation: 'spin 0.8s linear infinite'
                      }} />
                      Deleting...
                    </>
                  ) : (
                    'Delete'
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TEAM SELECTOR MODAL */}
      {showTeamSelector && (
        <div className="modal-overlay" onClick={() => setShowTeamSelector(false)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '400px' }}>
            <div style={{ padding: '24px' }}>
              <h2 style={{ margin: '0 0 20px 0', fontSize: '18px' }}>Select Team for Sprint</h2>
              <div style={{ maxHeight: '400px', overflowY: 'auto' }}>
                {userTeams.map(team => (
                  <button
                    key={team.id}
                    onClick={() => {
                      setForm({ ...form, team_id: team.id });
                      setShowTeamSelector(false);
                    }}
                    style={{
                      width: '100%',
                      padding: '12px 16px',
                      marginBottom: '8px',
                      border: form.team_id === team.id ? '2px solid #3b82f6' : '1px solid #e5e7eb',
                      backgroundColor: form.team_id === team.id ? '#eff6ff' : '#ffffff',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      textAlign: 'left',
                      fontSize: '14px',
                      fontWeight: form.team_id === team.id ? '600' : '500',
                      color: form.team_id === team.id ? '#1e40af' : '#1f2937',
                      transition: 'all 0.15s'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#f3f4f6';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = form.team_id === team.id ? '#eff6ff' : '#ffffff';
                    }}
                  >
                    {form.team_id === team.id ? '✓ ' : ''}{team.name}
                  </button>
                ))}
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '20px', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => setShowTeamSelector(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SPRINT DROPDOWN MENU */}
      {selectedSprintForMenu && menuPosition && (
        <>
          <div 
            className="modal-overlay" 
            onClick={() => {
              setSelectedSprintForMenu(null);
              setMenuPosition(null);
            }}
            style={{ background: 'transparent' }}
          />
          <div 
            style={{
              position: 'fixed',
              left: menuPosition.x - 160,
              top: menuPosition.y + 8,
              zIndex: 1000,
              backgroundColor: '#ffffff',
              border: '1px solid #e5e7eb',
              borderRadius: '8px',
              boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
              minWidth: '160px',
              padding: '8px 0'
            }}
          >
            {/* EDIT BUTTON */}
            <button
              onClick={() => {
                if (!permissionService.canUpdateSprint(permissions)) {
                  showToast('You do not have permission to edit', 'error');
                  setSelectedSprintForMenu(null);
                  setMenuPosition(null);
                  return;
                }
                startEditing(selectedSprintForMenu);
                setSelectedSprintForMenu(null);
                setMenuPosition(null);
              }}
              disabled={!permissionService.canUpdateSprint(permissions)}
              style={{
                width: '100%',
                padding: '10px 16px',
                border: 'none',
                backgroundColor: 'transparent',
                cursor: permissionService.canUpdateSprint(permissions) ? 'pointer' : 'not-allowed',
                fontSize: '14px',
                fontWeight: '500',
                textAlign: 'left',
                opacity: permissionService.canUpdateSprint(permissions) ? 1 : 0.5,
                transition: 'background-color 0.15s',
                color: '#1f2937',
                display: 'block'
              }}
              onMouseEnter={(e) => {
                if (permissionService.canUpdateSprint(permissions)) {
                  e.currentTarget.style.backgroundColor = '#f3f4f6';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
               Edit
            </button>

            {/* START BUTTON - only for PLANNING status */}
            {selectedSprintForMenu.status === 'PLANNING' && (
              <button
                onClick={() => {
                  if (!permissionService.canUpdateSprint(permissions)) {
                    showToast('You do not have permission to start', 'error');
                    setSelectedSprintForMenu(null);
                    setMenuPosition(null);
                    return;
                  }
                  handleStart(selectedSprintForMenu.id);
                  setSelectedSprintForMenu(null);
                  setMenuPosition(null);
                }}
                disabled={!permissionService.canUpdateSprint(permissions)}
                style={{
                  width: '100%',
                  padding: '10px 16px',
                  border: 'none',
                  backgroundColor: 'transparent',
                  cursor: permissionService.canUpdateSprint(permissions) ? 'pointer' : 'not-allowed',
                  fontSize: '14px',
                  fontWeight: '500',
                  textAlign: 'left',
                  opacity: permissionService.canUpdateSprint(permissions) ? 1 : 0.5,
                  transition: 'background-color 0.15s',
                  color: '#1f2937',
                  display: 'block'
                }}
                onMouseEnter={(e) => {
                  if (permissionService.canUpdateSprint(permissions)) {
                    e.currentTarget.style.backgroundColor = '#f3f4f6';
                  }
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                 Start
              </button>
            )}

            {/* DONE BUTTON - only for ACTIVE status */}
            {selectedSprintForMenu.status === 'ACTIVE' && (() => {
              const sprintTasksMap = (window as any).sprintTasksMap || {};
              const tasks = sprintTasksMap[selectedSprintForMenu.id] || [];
              const incompleteTasks = tasks.filter((t: any) => t.status !== 'DONE');
              const hasIncompleteTasks = incompleteTasks.length > 0;
              const canComplete = permissionService.canUpdateSprint(permissions) && !hasIncompleteTasks;

              return (
                <button
                  onClick={() => {
                    if (!permissionService.canUpdateSprint(permissions)) {
                      showToast('You do not have permission to complete', 'error');
                      setSelectedSprintForMenu(null);
                      setMenuPosition(null);
                      return;
                    }
                    handleComplete(selectedSprintForMenu.id);
                    setSelectedSprintForMenu(null);
                    setMenuPosition(null);
                  }}
                  disabled={!canComplete}
                  title={hasIncompleteTasks ? `${incompleteTasks.length} task(s) not done` : ''}
                  style={{
                    width: '100%',
                    padding: '10px 16px',
                    border: 'none',
                    backgroundColor: 'transparent',
                    cursor: canComplete ? 'pointer' : 'not-allowed',
                    fontSize: '14px',
                    fontWeight: '500',
                    textAlign: 'left',
                    opacity: canComplete ? 1 : 0.5,
                    transition: 'background-color 0.15s',
                    color: hasIncompleteTasks ? '#d1d5db' : '#1f2937',
                    display: 'block'
                  }}
                  onMouseEnter={(e) => {
                    if (canComplete) {
                      e.currentTarget.style.backgroundColor = '#f3f4f6';
                    }
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = 'transparent';
                  }}
                >
                   Done
                </button>
              );
            })()} 

            {/* DELETE BUTTON */}
            <button
              onClick={() => {
                if (!permissionService.canDeleteSprint(permissions)) {
                  showToast('You do not have permission to delete', 'error');
                  setSelectedSprintForMenu(null);
                  setMenuPosition(null);
                  return;
                }
                handleDelete(selectedSprintForMenu.id);
                setSelectedSprintForMenu(null);
                setMenuPosition(null);
              }}
              disabled={!permissionService.canDeleteSprint(permissions)}
              style={{
                width: '100%',
                padding: '10px 16px',
                border: 'none',
                backgroundColor: 'transparent',
                cursor: permissionService.canDeleteSprint(permissions) ? 'pointer' : 'not-allowed',
                fontSize: '14px',
                fontWeight: '500',
                textAlign: 'left',
                color: permissionService.canDeleteSprint(permissions) ? '#dc2626' : '#d1d5db',
                opacity: permissionService.canDeleteSprint(permissions) ? 1 : 0.5,
                transition: 'background-color 0.15s',
                display: 'block'
              }}
              onMouseEnter={(e) => {
                if (permissionService.canDeleteSprint(permissions)) {
                  e.currentTarget.style.backgroundColor = '#fef2f2';
                }
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'transparent';
              }}
            >
               Delete
            </button>
          </div>
        </>
      )}
    </section>
  );
}