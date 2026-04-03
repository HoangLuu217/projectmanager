import { useEffect, useMemo, useState } from 'react';
import { sprintService } from '../services/sprint.service';
import { taskService } from '../services/task.service';
import { permissionService } from '../services/permission.service';
import { teamService } from '../services/team.service';
import { useParams, useNavigate } from 'react-router-dom';

export default function SprintPage() {
  const { projectId } = useParams();
  const id = Number(projectId);
  const navigate = useNavigate();

  const [sprints, setSprints] = useState<any[]>([]);
  const [members, setMembers] = useState<any[]>([]);
  const [userTeams, setUserTeams] = useState<any[]>([]);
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
  const [selectedSprintForMenu, setSelectedSprintForMenu] = useState<any | null>(null);

  const defaultForm = {
    name: '',
    goal: '',
    start_date: '',
    end_date: '',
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
      const res = await sprintService.getByProject(id);
      const data = res.data || [];
      setSprints(data);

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
      
      // Auto-select first team if user only belongs to one
      if (teams && teams.length === 1) {
        setForm(prev => ({ ...prev, team_id: teams[0].id }));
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
    } catch (err) {
      console.error('Failed to load permissions:', err);
      setPermissions([]);
    } finally {
      setLoadingPermissions(false);
    }
  };

  const validateForm = () => {
    if (!form.name.trim()) return 'Name is required';
    if (!form.start_date || !form.end_date)
      return 'Start & End date required';

    const start = new Date(form.start_date).getTime();
    const end = new Date(form.end_date).getTime();
    if (end <= start) return 'End date must be strictly after start date';

    if (form.name.trim().length > 255) return 'Name is too long';

    return null;
  };

  const validateEditForm = () => {
    if (!editData.name?.trim()) return 'Name is required';
    if (!editData.start_date || !editData.end_date) return 'Start & End date required';

    const start = new Date(editData.start_date).getTime();
    const end = new Date(editData.end_date).getTime();
    if (end <= start) return 'End date must be strictly after start date';

    if (editData.name.trim().length > 255) return 'Name is too long';

    return null;
  }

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
        start_date: form.start_date,
        end_date: form.end_date,
        project_id: id,
        team_id: form.team_id || undefined,
        status: 'PLANNING',
      });

      resetForm();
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

    try {
      await sprintService.complete(id);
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
        start_date: editData.start_date,
        end_date: editData.end_date,
        status: editData.status,
      });

      cancelEditing();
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
        try {
          if (!permissionService.canUpdateSprint(permissions)) {
            showToast('Bạn không có quyền xóa sprint', 'error');
            return;
          }
          await sprintService.delete(id);
          await loadSprints();
          showToast('Sprint deleted', 'success');
        } catch (err: any) {
          console.error('Delete sprint failed:', err);
          console.error('Error response:', err?.response?.data);
          const backendMsg = err?.response?.data?.message || err?.response?.data?.error || err?.message || 'Failed to delete';
          showToast(`Delete failed: ${backendMsg}`, 'error');
        } finally {
          setConfirmDialog(null);
        }
      });
    } catch (err) {
      showToast('Failed to delete sprint', 'error');
    }
  };

  return (
    <div className="content-area">
      {/* HEADER */}
      <div className="section-header">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2>Sprints</h2>
          </div>
          
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="btn btn-primary"
              disabled={!permissionService.canCreateSprint(permissions) || loadingPermissions}
              title={!permissionService.canCreateSprint(permissions) ? 'You do not have permission to create sprint' : 'Create new sprint'}
            >
              {showCreateForm ? '✕ Close' : '+ Add Sprint'}
            </button>

            <button 
              onClick={() => navigate(`/projects/${id}/gitlab/issues`)}
              className="btn btn-info"
              title="View and manage GitLab Issues"
            >
              Issues
            </button>
          </div>
        </div>
      </div>

      {/* FILTER PANEL */}
      <div className="table-shell" style={{ padding: '12px 16px', marginTop: 16 }}>
        <div className="form-actions" style={{ alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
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
          </div>

          <input
            className="input-field"
            style={{ flex: 1, minWidth: 260 }}
            placeholder="Search sprint name or goal"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />

          <span className="muted">{filteredSprints.length} sprints found</span>
        </div>
      </div>

      {/* CREATE FORM */}
      {showCreateForm && (
        <div className="table-shell" style={{ 
          padding: '20px', 
          marginTop: 16, 
          marginBottom: 16,
          width: '100%',
          boxSizing: 'border-box',
          display: 'grid',
          gridTemplateColumns: '1fr',
          gap: '12px'
        }}>
          <div style={{ marginBottom: 8 }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '15px', fontWeight: '600' }}>Create New Sprint</h3>
          </div>
          <div style={{ 
            display: 'grid', 
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '12px',
            alignItems: 'end'
          }}>
            <input
              className="input-field"
              placeholder="Sprint name"
              maxLength={255}
              value={form.name}
              onChange={(e) =>
                setForm({ ...form, name: e.target.value })
              }
            />

            <input
              className="input-field"
              placeholder="Goal"
              maxLength={255}
              value={form.goal}
              onChange={(e) =>
                setForm({ ...form, goal: e.target.value })
              }
            />

            <input
              type="date"
              className="input-field"
              value={form.start_date}
              onChange={(e) =>
                setForm({ ...form, start_date: e.target.value })
              }
            />

            <input
              type="date"
              className="input-field"
              min={form.start_date}
              value={form.end_date}
              onChange={(e) =>
                setForm({ ...form, end_date: e.target.value })
              }
            />

            {userTeams.length > 1 && (
              <select
                className="input-field"
                value={form.team_id || ''}
                onChange={(e) =>
                  setForm({ ...form, team_id: e.target.value ? Number(e.target.value) : undefined })
                }
              >
                <option value="">Select Team</option>
                {userTeams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            )}

            <button 
              onClick={handleCreate} 
              className="btn btn-primary"
              disabled={!permissionService.canCreateSprint(permissions) || loadingPermissions}
              title={!permissionService.canCreateSprint(permissions) ? 'You do not have permission to create sprint' : 'Create new sprint'}
            >
              Create
            </button>

            <button
              onClick={() => setShowCreateForm(false)}
              className="btn btn-secondary"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* TABLE */}
      <div className="sprint-table-wrapper" style={{ marginTop: 16 }}>
        <div className="sprint-table-content">
          <div className="sprint-table-row table-header">
            <div style={{ minWidth: '150px' }}>Name</div>
            <div style={{ textAlign: 'center', minWidth: '80px' }}>Tasks</div>
            <div style={{ minWidth: '180px' }}>Goal</div>
            <div style={{ minWidth: '200px' }}>Start - End</div>
            <div style={{ textAlign: 'center', minWidth: '120px' }}>Status</div>
            <div style={{ minWidth: '60px' }}>Actions</div>
          </div>

        {filteredSprints.map((s) => (
          <div key={s.id} className="sprint-table-row table-row">
            {/* NAME */}
            <div
              className="cursor-pointer text-blue-600"
              onDoubleClick={() => navigate(`/projects/${id}/sprint/${s.id}/tasks`)}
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

            {/* DATE */}
            <div>
              {editingId === s.id ? (
                <div style={{ display: 'flex', gap: '4px', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flex: 1, minWidth: 0 }}>
                    <input
                      type="date"
                      className="input-field"
                      value={editData.start_date}
                      style={{ fontSize: '12px', width: '100%' }}
                      onChange={(e) =>
                        setEditData({
                          ...editData,
                          start_date: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div style={{ fontSize: '11px', color: '#ccc', fontWeight: '600', flex: '0 0 auto' }}>—</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '2px', flex: 1, minWidth: 0 }}>
                    <input
                      type="date"
                      className="input-field"
                      style={{ fontSize: '12px', width: '100%' }}
                      min={editData.start_date}
                      value={editData.end_date}
                      onChange={(e) =>
                        setEditData({
                          ...editData,
                          end_date: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '4px', alignItems: 'center', justifyContent: 'space-between', fontSize: '13px', minWidth: 0 }}>
                  <span style={{ fontWeight: '500', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.start_date}</span>
                  <span style={{ fontSize: '12px', color: '#d1d5db', fontWeight: '600', flex: '0 0 auto' }}>—</span>
                  <span style={{ fontWeight: '500', minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.end_date}</span>
                </div>
              )}
            </div>

            {/* STATUS */}
            <div style={{ textAlign: 'center' }}>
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
                    onClick={() => navigate(`/projects/${id}/sprint/${s.id}/tasks`)}
                    className="btn btn-primary"
                    title="View and manage tasks in this sprint"
                  >
                    Show Tasks
                  </button>

                  <button
                    onClick={() => setSelectedSprintForMenu(s)}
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
        <div className="modal-overlay" onClick={() => setConfirmDialog(null)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ minWidth: '500px', maxWidth: '600px', maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ padding: '24px' }}>
              <p style={{ marginBottom: '20px', whiteSpace: 'pre-wrap', wordWrap: 'break-word', fontSize: '14px', lineHeight: '1.6' }}>
                {confirmDialog.message}
              </p>
              <div className="flex gap-2" style={{ marginTop: 20, justifyContent: 'flex-end' }}>
                <button className="btn btn-secondary" onClick={() => setConfirmDialog(null)}>
                  Cancel
                </button>
                <button className="btn btn-primary" onClick={() => confirmDialog.onConfirm()}>
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SPRINT MENU MODAL */}
      {selectedSprintForMenu && (
        <div className="modal-overlay" onClick={() => setSelectedSprintForMenu(null)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ minWidth: '400px', maxWidth: '500px' }}>
            <div style={{ padding: '24px' }}>
              <h3 style={{ margin: '0 0 24px 0', fontSize: '16px', fontWeight: '600' }}>
                {selectedSprintForMenu.name}
              </h3>
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {/* EDIT BUTTON */}
                <button
                  onClick={() => {
                    if (!permissionService.canUpdateSprint(permissions)) {
                      showToast('You do not have permission to edit', 'error');
                      setSelectedSprintForMenu(null);
                      return;
                    }
                    startEditing(selectedSprintForMenu);
                    setSelectedSprintForMenu(null);
                  }}
                  disabled={!permissionService.canUpdateSprint(permissions)}
                  style={{
                    padding: '12px 16px',
                    backgroundColor: permissionService.canUpdateSprint(permissions) ? '#f0f9ff' : '#f3f4f6',
                    border: '1px solid #e0e7ff',
                    borderRadius: '8px',
                    cursor: permissionService.canUpdateSprint(permissions) ? 'pointer' : 'not-allowed',
                    fontSize: '14px',
                    fontWeight: '500',
                    textAlign: 'left',
                    opacity: permissionService.canUpdateSprint(permissions) ? 1 : 0.5,
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => {
                    if (permissionService.canUpdateSprint(permissions)) {
                      e.currentTarget.style.backgroundColor = '#e0e7ff';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (permissionService.canUpdateSprint(permissions)) {
                      e.currentTarget.style.backgroundColor = '#f0f9ff';
                    }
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
                        return;
                      }
                      handleStart(selectedSprintForMenu.id);
                      setSelectedSprintForMenu(null);
                    }}
                    disabled={!permissionService.canUpdateSprint(permissions)}
                    style={{
                      padding: '12px 16px',
                      backgroundColor: permissionService.canUpdateSprint(permissions) ? '#f0fdf4' : '#f3f4f6',
                      border: '1px solid #dcfce7',
                      borderRadius: '8px',
                      cursor: permissionService.canUpdateSprint(permissions) ? 'pointer' : 'not-allowed',
                      fontSize: '14px',
                      fontWeight: '500',
                      textAlign: 'left',
                      opacity: permissionService.canUpdateSprint(permissions) ? 1 : 0.5,
                      transition: 'background-color 0.2s'
                    }}
                    onMouseEnter={(e) => {
                      if (permissionService.canUpdateSprint(permissions)) {
                        e.currentTarget.style.backgroundColor = '#dcfce7';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (permissionService.canUpdateSprint(permissions)) {
                        e.currentTarget.style.backgroundColor = '#f0fdf4';
                      }
                    }}
                  >
                     Start
                  </button>
                )}

                {/* DONE BUTTON - only for ACTIVE status */}
                {selectedSprintForMenu.status === 'ACTIVE' && (
                  <button
                    onClick={() => {
                      if (!permissionService.canUpdateSprint(permissions)) {
                        showToast('You do not have permission to complete', 'error');
                        setSelectedSprintForMenu(null);
                        return;
                      }
                      handleComplete(selectedSprintForMenu.id);
                      setSelectedSprintForMenu(null);
                    }}
                    disabled={!permissionService.canUpdateSprint(permissions)}
                    style={{
                      padding: '12px 16px',
                      backgroundColor: permissionService.canUpdateSprint(permissions) ? '#fef3c7' : '#f3f4f6',
                      border: '1px solid #fde68a',
                      borderRadius: '8px',
                      cursor: permissionService.canUpdateSprint(permissions) ? 'pointer' : 'not-allowed',
                      fontSize: '14px',
                      fontWeight: '500',
                      textAlign: 'left',
                      opacity: permissionService.canUpdateSprint(permissions) ? 1 : 0.5,
                      transition: 'background-color 0.2s'
                    }}
                    onMouseEnter={(e) => {
                      if (permissionService.canUpdateSprint(permissions)) {
                        e.currentTarget.style.backgroundColor = '#fde68a';
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (permissionService.canUpdateSprint(permissions)) {
                        e.currentTarget.style.backgroundColor = '#fef3c7';
                      }
                    }}
                  >
                     Done
                  </button>
                )}

                {/* DELETE BUTTON */}
                <button
                  onClick={() => {
                    if (!permissionService.canUpdateSprint(permissions)) {
                      showToast('You do not have permission to delete', 'error');
                      setSelectedSprintForMenu(null);
                      return;
                    }
                    handleDelete(selectedSprintForMenu.id);
                    setSelectedSprintForMenu(null);
                  }}
                  disabled={!permissionService.canUpdateSprint(permissions)}
                  style={{
                    padding: '12px 16px',
                    backgroundColor: permissionService.canUpdateSprint(permissions) ? '#fef2f2' : '#f3f4f6',
                    border: '1px solid #fee2e2',
                    borderRadius: '8px',
                    cursor: permissionService.canUpdateSprint(permissions) ? 'pointer' : 'not-allowed',
                    fontSize: '14px',
                    fontWeight: '500',
                    textAlign: 'left',
                    color: '#dc2626',
                    opacity: permissionService.canUpdateSprint(permissions) ? 1 : 0.5,
                    transition: 'background-color 0.2s'
                  }}
                  onMouseEnter={(e) => {
                    if (permissionService.canUpdateSprint(permissions)) {
                      e.currentTarget.style.backgroundColor = '#fee2e2';
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (permissionService.canUpdateSprint(permissions)) {
                      e.currentTarget.style.backgroundColor = '#fef2f2';
                    }
                  }}
                >
                   Delete
                </button>
              </div>

              <div style={{ marginTop: '24px', textAlign: 'center' }}>
                <button 
                  onClick={() => setSelectedSprintForMenu(null)}
                  className="btn btn-secondary"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}