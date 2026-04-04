import { useParams, useNavigate } from 'react-router-dom';
import { useEffect, useState, useMemo } from 'react';
import { sprintService } from '../services/sprint.service';
import { taskService } from '../services/task.service';
import { commentService } from '../services/comment.service';
import { permissionService } from '../services/permission.service';
import { projectService } from '../services/project.service';
import { gitlabService } from '../services/gitlab.service';
import { teamService } from '../services/team.service';

interface Task {
  id: number;
  title: string;
  description?: string;
  status: string;
  priority: string;
  assigned_to?: number;
  created_by: number;
  due_date?: string;
  created_at: string;
  updated_at: string;
  comments?: Comment[];
}

interface Comment {
  id: number;
  task_id: number;
  user_id: number;
  content: string;
  authorName?: string;
  created_at: string;
  reply_to?: number;
  replies?: Comment[];
}

interface UserMap {
  [key: number]: { id: number; email?: string; name?: string };
}

const STATUS_COLUMNS = ['NOT_STARTED', 'IN_PROGRESS', 'IN_CODE_REVIEW', 'IN_TEST', 'DONE'];
const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  IN_CODE_REVIEW: 'In Code Review',
  IN_TEST: 'In Test',
  DONE: 'Done',
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#10b981',
  MEDIUM: '#f59e0b',
  HIGH: '#ef4444',
  CRITICAL: '#991b1b',
};

export default function TaskPage() {
  const { sprintId: sprintIdStr, projectId: projectIdStr } = useParams();
  const navigate = useNavigate();
  const sprintId = Number(sprintIdStr);
  const projectId = Number(projectIdStr);

  const [sprint, setSprint] = useState<any>(null);
  const [_projectIdFromSprint, setProjectIdFromSprint] = useState<number | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [comments, setComments] = useState<Map<number, Comment[]>>(new Map());
  const [issues, setIssues] = useState<any[]>([]);
  const [projectMembers, setProjectMembers] = useState<UserMap>({});
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ open: boolean; message: string; onConfirm: () => void } | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loadingPermissions, setLoadingPermissions] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showKanban, setShowKanban] = useState(true);
  const [showCalendar, setShowCalendar] = useState(false);

  // Modal states for task detail
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingComment, setEditingComment] = useState<any>(null);
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [draggedTaskSourceStatus, setDraggedTaskSourceStatus] = useState<string>('');
  const [selectedDateTasks, setSelectedDateTasks] = useState<{ date: Date; tasks: Task[] } | null>(null);

  // Create task form
  const defaultTaskForm = {
    title: '',
    description: '',
    status: 'NOT_STARTED',
    priority: 'MEDIUM',
    assigned_to: undefined as number | undefined,
    due_date: '',
  };
  const [taskForm, setTaskForm] = useState<any>(defaultTaskForm);

  // Calendar/Month view state
  const [calendarDate, setCalendarDate] = useState<Date>(new Date());

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3000);
  };

  const showConfirm = (message: string, onConfirm: () => void) => {
    setConfirmDialog({ open: true, message, onConfirm });
  };

  // Group tasks by status
  const tasksByStatus = useMemo(() => {
    const grouped: Record<string, Task[]> = {};
    STATUS_COLUMNS.forEach((status) => {
      grouped[status] = tasks.filter((t) => t.status === status);
    });
    return grouped;
  }, [tasks]);

  // Get user name helper
  const getUserName = (userId?: number): string => {
    if (!userId) return 'Unassigned';
    return projectMembers[userId]?.name || projectMembers[userId]?.email || `User #${userId}`;
  };



  // Get comment author name helper
  const getCommentAuthorName = (userId: number, authorName?: string): string => {
    if (projectMembers[userId]?.name) {
      return projectMembers[userId].name;
    }
    return authorName || `User #${userId}`;
  };

  // Get days until due date
  const getDaysUntilDue = (dueDate?: string): number | null => {
    if (!dueDate) return null;
    const due = new Date(dueDate);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    due.setHours(0, 0, 0, 0);
    const diffTime = due.getTime() - today.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  // Check if task is due soon (within 3 days)
  const isDueSoon = (dueDate?: string): boolean => {
    const days = getDaysUntilDue(dueDate);
    return days !== null && days <= 3 && days >= 0;
  };

  // Check if task is overdue
  const isOverdue = (dueDate?: string): boolean => {
    const days = getDaysUntilDue(dueDate);
    return days !== null && days < 0;
  };

  const getIssueCountForTask = (taskId: number): number => {
    return issues.filter((issue) => issue.task_id === taskId).length;
  };

  const getIssuesForTask = (taskId: number) => {
    return issues.filter((issue) => issue.task_id === taskId);
  };

  // Get tasks for a specific date
  const getTasksForDate = (date: Date): Task[] => {
    // Format date as YYYY-MM-DD in local timezone, not UTC
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    return tasks.filter((task) => task.due_date?.startsWith(dateStr));
  };

  // Get calendar days for current month
  const getCalendarDays = () => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];
    // Add empty cells for days before the first day
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    // Add days of the month
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(year, month, i));
    }
    return days;
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(true);
        const sprintRes = await sprintService.getById(sprintId) as any;
        setSprint(sprintRes?.data);
        const projId = sprintRes.data.project_id;
        setProjectIdFromSprint(projId);

        // Load tasks
        const tasksRes = await taskService.getBySprint(sprintId) as any;
        // Handle both array and { data: [...] } response formats
        const taskArray = Array.isArray(tasksRes) ? tasksRes : Array.isArray(tasksRes?.data) ? tasksRes.data : [];
        setTasks(taskArray);

        // Load comments
        const commentsMap = new Map<number, Comment[]>();
        for (const task of taskArray) {
          try {
            const commentsRes = await commentService.getByTask(task.id) as any;
            commentsMap.set(task.id, commentsRes?.data || []);
          } catch (err) {
            console.error(`Failed to load comments for task ${task.id}:`, err);
          }
        }
        setComments(commentsMap);

        // Load team members - only show members of the same team
        try {
          const teamId = sprintRes?.data?.team_id;
          if (teamId) {
            const teamMembersRes: any = await teamService.getTeamMembers(projectId, teamId);
            console.log('Team members loaded:', teamMembersRes);
            const memberMap: UserMap = {};
            
            // Map team members
            (Array.isArray(teamMembersRes) ? teamMembersRes : teamMembersRes.data || []).forEach((member: any) => {
              const userId = member.user_id;
              const userName = member.user?.full_name || member.user?.email || `User #${userId}`;
              memberMap[userId] = { 
                id: userId, 
                email: member.user?.email,
                name: userName 
              };
            });
            
            console.log('Team member map created:', memberMap);
            setProjectMembers(memberMap);
          } else {
            console.error('Sprint has no team_id. This should not happen - sprints must be associated with a team');
            setProjectMembers({});
            showToast('Error: Sprint is not associated with any team', 'error');
          }
        } catch (err) {
          console.error('Failed to load team members:', err);
          setProjectMembers({});
        }

        // Load GitLab issues for this project
        try {
          console.log('[TasksPage] Loading GitLab issues for project:', projectId);
          const issuesRes = await gitlabService.getIssues(projectId) as any;
          console.log('[TasksPage] Issues response:', issuesRes);
          const issuesArray = Array.isArray(issuesRes) ? issuesRes : issuesRes?.data || [];
          setIssues(issuesArray);
          console.log('[TasksPage] Loaded', issuesArray.length, 'issues');
        } catch (err: any) {
          console.error('[TasksPage] Failed to load GitLab issues:', err?.message || err);
          // Set empty issues array on error to prevent undefined
          setIssues([]);
        }

        // Load permissions
        const perms = await permissionService.getMyPermissions(projectId);
        setPermissions(perms);

        setError(null);
      } catch (err: any) {
        console.error('Failed to fetch data:', err);
        setError('Unable to load sprint');
      } finally {
        setLoading(false);
        setLoadingPermissions(false);
      }
    };

    if (sprintId) fetchData();
  }, [sprintId]);

  const handleCreateTask = async () => {
    if (!permissionService.canCreateTask(permissions)) {
      showToast('You do not have permission to create a task', 'error');
      return;
    }

    if (!taskForm.title.trim()) {
      showToast('Title is required', 'error');
      return;
    }

    try {
      const response = await taskService.create({
        title: taskForm.title.trim(),
        description: taskForm.description.trim(),
        sprint_id: sprintId,
        project_id: projectId,
        status: taskForm.status,
        priority: taskForm.priority,
        assigned_to: taskForm.assigned_to || null,
        due_date: taskForm.due_date || null,
      });

      if (!response) {
        showToast('Create failed: Empty response', 'error');
        return;
      }

      setTaskForm(defaultTaskForm);
      setShowCreateForm(false);
      const res = await taskService.getBySprint(sprintId);
      const taskArray = Array.isArray(res) ? res : Array.isArray(res.data) ? res.data : [];
      setTasks(taskArray);
      showToast('Task created', 'success');
    } catch (err: any) {
      console.error('Create task error:', err);
      showToast(err?.response?.data?.message || err?.message || 'Create failed', 'error');
    }
  };

  const handleSaveTask = async () => {
    if (!editingTask.title?.trim()) {
      showToast('Title is required', 'error');
      return;
    }

    try {
      await taskService.update(editingTask.id, {
        title: editingTask.title.trim(),
        description: editingTask.description || '',
        status: editingTask.status,
        priority: editingTask.priority,
        assigned_to: editingTask.assigned_to || null,
        due_date: editingTask.due_date || null,
      });

      const res = await taskService.getBySprint(sprintId) as any;
      const taskArray = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setTasks(taskArray);
      setEditingTask(null);
      setShowEditModal(false);
      setShowDetailModal(false);
      setSelectedTask(null);
      showToast('Task updated', 'success');
    } catch (err: any) {
      showToast('Update failed', 'error');
    }
  };

  const handleDeleteTask = async (id: number) => {
    setShowEditModal(false);
    showConfirm('Delete this task?', async () => {
      try {
        await taskService.delete(id);
        const res = await taskService.getBySprint(sprintId) as any;
        const taskArray = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
        setTasks(taskArray);
        setSelectedTask(null);
        setShowDetailModal(false);
        showToast('Task deleted', 'success');
      } catch (err) {
        showToast('Delete failed', 'error');
      } finally {
        setConfirmDialog(null);
      }
    });
  };

  const handleChangeTaskStatus = async (taskId: number, newStatus: string) => {
    try {
      await taskService.changeStatus(taskId, newStatus);
      const res = await taskService.getBySprint(sprintId) as any;
      const taskArray = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setTasks(taskArray);
      showToast('Status updated', 'success');
    } catch (err) {
      showToast('Failed to update status', 'error');
    }
  };

  const handleDropTask = (sourceStatus: string, targetStatus: string, taskId: number) => {
    if (sourceStatus !== targetStatus) {
      handleChangeTaskStatus(taskId, targetStatus);
    }
    setDraggedTaskId(null);
  };

  const handleAssignUser = async (userId: number | null) => {
    if (!selectedTask) return;

    try {
      await taskService.update(selectedTask.id, {
        ...selectedTask,
        assigned_to: userId,
      });

      const res = await taskService.getBySprint(sprintId) as any;
      const taskArray = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setTasks(taskArray);
      setSelectedTask(taskArray.find((t: Task) => t.id === selectedTask.id) || null);
      setShowAssignModal(false);
      showToast('Assigned user updated', 'success');
    } catch (err) {
      showToast('Failed to assign user', 'error');
    }
  };

  const handleAddComment = async (taskId: number, content: string, replyToCommentId?: number) => {
    if (!content.trim()) {
      showToast('Comment is required', 'error');
      return;
    }

    try {
      const commentData: any = {
        task_id: taskId,
        content,
      };
      
      if (replyToCommentId) {
        commentData.reply_to = replyToCommentId;
      }

      await commentService.create(commentData);

      // Send email notification if replying
      if (replyToCommentId && selectedTask) {
        try {
          // Your friend's email notification function (if available)
          const repliedComment = comments.get(taskId)?.find((c) => c.id === replyToCommentId);
          if (repliedComment) {
            // You can call a notification service here if available
            // await notificationService.sendCommentReplyNotification(repliedComment.user_id, selectedTask.id)
          }
        } catch (err) {
          console.log('Email notification not sent');
        }
      }

      const commentsRes = await commentService.getByTask(taskId) as any;
      const newComments = new Map(comments);
      newComments.set(taskId, commentsRes?.data || []);
      setComments(newComments);

      if (selectedTask) {
        setSelectedTask({ ...selectedTask, comments: commentsRes?.data || [] });
      }
      showToast(replyToCommentId ? 'Reply sent' : 'Comment added', 'success');
    } catch (err) {
      showToast('Failed to add comment', 'error');
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    showConfirm('Delete comment?', async () => {
      try {
        await commentService.delete(commentId);

        const newComments = new Map(comments);
        for (const [taskId, taskComments] of newComments.entries()) {
          newComments.set(
            taskId,
            taskComments.filter((c) => c.id !== commentId)
          );
        }
        setComments(newComments);
        setEditingComment(null);
        showToast('Comment deleted', 'success');
      } catch (err) {
        showToast('Delete failed', 'error');
      } finally {
        setConfirmDialog(null);
      }
    });
  };

  const handleEditComment = async (comment: Comment) => {
    setEditingComment({ ...comment });
  };

  const handleUpdateComment = async () => {
    if (!editingComment.content?.trim()) {
      showToast('Comment content is required', 'error');
      return;
    }

    try {
      await commentService.update(editingComment.id, editingComment.content.trim());

      const taskId = selectedTask?.id;
      if (taskId) {
        const commentsRes = await commentService.getByTask(taskId) as any;
        const newComments = new Map(comments);
        newComments.set(taskId, commentsRes?.data || []);
        setComments(newComments);
      }
      
      setEditingComment(null);
      showToast('Comment updated', 'success');
    } catch (err) {
      showToast('Update failed', 'error');
    }
  };

  if (loading)
    return (
      <section className="dashboard-section projects-hub">
        <p>Loading...</p>
      </section>
    );

  if (error || !projectId || !sprint) {
    return (
      <section className="dashboard-section projects-hub" style={{ display: 'grid', gap: '16px' }}>
        <p className="error-text">{error || 'Sprint not found'}</p>
        <button className="btn btn-secondary" onClick={() => navigate(`/projects/${projectId || 1}/sprints`)}>
          Back to Sprints
        </button>
      </section>
    );
  }

  return (
    <section className="dashboard-section projects-hub" style={{ backgroundColor: '#ffffff', minHeight: '100vh' }}>
      <div className="tasks-container" style={{ display: 'flex', flexDirection: 'column', gap: '0', width: '100%', minHeight: '100%' }}>
      {/* BREADCRUMB WITH SPRINT NAME */}
      <div style={{ padding: '16px 0' }}>
        <p className="small text-muted mb-2">
          Project Hub / Projects / <strong className="text-body">{sprint?.name || 'Tasks'}</strong> / <strong className="text-body">Tasks</strong>
        </p>
      </div>

      {/* LEFT SIDE - KANBAN BOARD */}
      <div className="tasks-board-wrapper" style={{ width: '100%', flex: '1', display: 'flex', flexDirection: 'column', minHeight: 'auto' }}>
        <div className="tasks-board-content" style={{ width: '100%', display: 'flex', flexDirection: 'column', flex: '1' }}>
          {/* TOAST */}
          {toast && <div className={`app-toast app-toast--${toast.type}`}>{toast.message}</div>}

          {/* CONFIRM DIALOG */}
          {confirmDialog?.open && (
            <div className="modal-overlay" onClick={() => setConfirmDialog(null)}>
              <div className="notification-modal" onClick={(e) => e.stopPropagation()}>
                <div style={{ padding: '20px', textAlign: 'center', minWidth: '300px' }}>
                  <p style={{ marginBottom: '16px' }}>{confirmDialog.message}</p>
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                    <button className="btn btn-secondary" onClick={() => setConfirmDialog(null)}>
                      Cancel
                    </button>
                    <button className="btn btn-primary" onClick={() => confirmDialog.onConfirm()}>
                      Confirm
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TOOLBAR */}
          <div className="table-shell" style={{ padding: '12px 16px', marginBottom: '16px', marginTop: '0px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px' }}>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <button
                onClick={() => setShowKanban(!showKanban)}
                className={`btn ${showKanban ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '6px 12px', fontSize: '14px'}}
              >
                Board
              </button>

              <button
                onClick={() => setShowCalendar(!showCalendar)}
                className={`btn ${showCalendar ? 'btn-primary' : 'btn-secondary'}`}
                style={{ padding: '6px 12px', fontSize: '14px'}}
              >
                Calendar
              </button>
            </div>

            <button
              onClick={() => setShowCreateForm(!showCreateForm)}
              className="btn btn-primary"
              disabled={!permissionService.canCreateTask(permissions) || loadingPermissions}
            >
              {showCreateForm ? '✕ Close' : '+ New Task'}
            </button>
          </div>

          {/* CREATE TASK MODAL */}
          {showCreateForm && (
            <div className="modal-overlay" onClick={() => setShowCreateForm(false)}>
              <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
                <div style={{ padding: '24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                    <h2 style={{ margin: 0, fontSize: '18px' }}>Create New Task</h2>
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
                      <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Title</label>
                      <input
                        className="input-field"
                        placeholder="Task title"
                        maxLength={255}
                        value={taskForm.title}
                        onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })}
                        style={{ width: '100%' }}
                      />
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Description</label>
                      <textarea
                        className="input-field"
                        placeholder="Task description"
                        value={taskForm.description}
                        onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })}
                        style={{ width: '100%', minHeight: '80px' }}
                      />
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                      <div>
                        <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Priority</label>
                        <select
                          className="input-field"
                          value={taskForm.priority}
                          onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                          style={{ width: '100%' }}
                        >
                          <option value="LOW">Low</option>
                          <option value="MEDIUM">Medium</option>
                          <option value="HIGH">High</option>
                          <option value="CRITICAL">Critical</option>
                        </select>
                      </div>

                      <div>
                        <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Due Date</label>
                        <input
                          type="date"
                          className="input-field"
                          value={taskForm.due_date}
                          onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })}
                          style={{ width: '100%' }}
                        />
                      </div>
                    </div>

                    <div>
                      <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Assign To</label>
                      <select
                        className="input-field"
                        value={taskForm.assigned_to || ''}
                        onChange={(e) => setTaskForm({ ...taskForm, assigned_to: e.target.value ? Number(e.target.value) : undefined })}
                        style={{ width: '100%' }}
                      >
                        <option value="">Unassigned</option>
                        {Object.entries(projectMembers)
                          .sort(([, a], [, b]) => (a.name || a.email || '').localeCompare(b.name || b.email || ''))
                          .map(([userId, user]) => (
                            <option key={userId} value={userId}>
                              {user.name || user.email || `User #${userId}`}
                            </option>
                          ))}
                      </select>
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
                      onClick={handleCreateTask}
                      className="btn btn-primary"
                      disabled={!permissionService.canCreateTask(permissions) || loadingPermissions}
                    >
                      Create Task
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* KANBAN BOARD - WITH GRID */}
          {showKanban && (
            <div className="kanban-grid" style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '16px', padding: '0 16px 16px 16px', overflowY: 'auto', overflowX: 'hidden' }}>
                {STATUS_COLUMNS.map((status) => {
                  const tasksInColumn = tasksByStatus[status] || [];
                  const taskCount = tasksInColumn.length;

                  return (
                    <div 
                      key={status} 
                      className={`kanban-column ${draggedTaskId !== null ? 'drag-active' : ''}`}
                      style={{ minHeight: 'calc(100vh - 240px)' }}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.add('drag-active');
                      }}
                      onDragLeave={(e) => {
                        e.currentTarget.classList.remove('drag-active');
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.currentTarget.classList.remove('drag-active');
                        if (draggedTaskId !== null && draggedTaskSourceStatus) {
                          handleDropTask(draggedTaskSourceStatus, status, draggedTaskId);
                          setDraggedTaskSourceStatus('');
                        }
                      }}
                    >
                      {/* COLUMN HEADER */}
                      <div className="kanban-column-header">
                        <h3>{STATUS_LABELS[status]}</h3>
                        <span className="kanban-column-badge">{taskCount} tasks</span>
                      </div>

                      {/* TASKS IN COLUMN */}
                      <div className="kanban-tasks">
                        {tasksInColumn.length === 0 ? (
                          <div className="kanban-empty">No tasks yet</div>
                        ) : (
                          tasksInColumn.map((task) => (
                            <div
                              key={task.id}
                              draggable
                              onDragStart={() => {
                                setDraggedTaskId(task.id);
                                setDraggedTaskSourceStatus(status);
                              }}
                              onDragEnd={() => {
                                setDraggedTaskId(null);
                                setDraggedTaskSourceStatus('');
                              }}
                              onClick={() => {
                                setSelectedTask(task);
                                setShowDetailModal(true);
                              }}
                              className={`task-card ${draggedTaskId === task.id ? 'dragging' : ''}`}
                              style={{
                                cursor: 'pointer',
                                borderLeft: `6px solid ${
                                  status === 'NOT_STARTED' ? '#6b7280' :
                                  status === 'IN_PROGRESS' ? '#0ea5e9' :
                                  status === 'IN_CODE_REVIEW' ? '#f97316' :
                                  status === 'IN_TEST' ? '#a855f7' :
                                  status === 'DONE' ? '#22c55e' : '#64748b'
                                }`,
                                backgroundColor: `${
                                  status === 'NOT_STARTED' ? '#f8fafc' :
                                  status === 'IN_PROGRESS' ? '#e0f2fe' :
                                  status === 'IN_CODE_REVIEW' ? '#fed7aa' :
                                  status === 'IN_TEST' ? '#f3e8ff' :
                                  status === 'DONE' ? '#dcfce7' : '#f1f5f9'
                                }`,
                              }}
                            >
                              {/* MINIMAL TASK CARD - TITLE ONLY */}
                              <div style={{ marginBottom: '12px' }}>
                                <h4 className="task-card-title" style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#1f2937' }}>
                                  {task.title}
                                </h4>
                              </div>

                              {/* ASSIGNED USER AVATAR + NAME */}
                              <div className="task-assigned-user" style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#6b7280' }}>
                                <div style={{
                                  display: 'flex',
                                  alignItems: 'center',
                                  gap: '8px'
                                }}>
                                  {task.assigned_to && projectMembers[task.assigned_to] ? (
                                    <div style={{
                                      width: '24px',
                                      height: '24px',
                                      borderRadius: '50%',
                                      backgroundColor: '#3b82f6',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      color: '#ffffff',
                                      fontSize: '10px',
                                      fontWeight: '600',
                                    }}>
                                      {projectMembers[task.assigned_to]?.name?.[0]?.toUpperCase() || 
                                       projectMembers[task.assigned_to]?.email?.[0]?.toUpperCase()}
                                    </div>
                                  ) : (
                                    <div style={{
                                      width: '24px',
                                      height: '24px',
                                      borderRadius: '50%',
                                      backgroundColor: '#d1d5db',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      color: '#6b7280',
                                      fontSize: '10px',
                                      fontWeight: '600',
                                    }}>
                                      ?
                                    </div>
                                  )}
                                  <span>{getUserName(task.assigned_to) || 'Unassigned'}</span>
                                </div>
                            </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
            </div>
          )}

      {/* CALENDAR/MONTH VIEW */}
      {showCalendar && (
      <div className="tasks-calendar-wrapper" style={{ position: 'relative', flex: 1, backgroundColor: '#ffffff', padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
        <button
          onClick={() => setShowCalendar(false)}
          style={{
            position: 'absolute',
            top: '16px',
            right: '16px',
            background: 'none',
            border: 'none',
            fontSize: '28px',
            cursor: 'pointer',
            color: '#999',
          }}
        >
          ×
        </button>

        <h3 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '700' }}>Calendar View</h3>
        
        {/* Month/Year Header and Navigation */}
        <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', paddingBottom: '16px', borderBottom: '1px solid #e5e7eb' }}>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <button 
              onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1))}
              className="btn btn-secondary"
              style={{ padding: '6px 12px', fontSize: '14px', minWidth: '80px' }}
            >
              Previous
            </button>
            
            <div style={{ minWidth: '200px', textAlign: 'center' }}>
              <div style={{ fontSize: '16px', fontWeight: '700', color: '#374151' }}>
                {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][calendarDate.getMonth()]} {calendarDate.getFullYear()}
              </div>
            </div>
            
            <button 
              onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1))}
              className="btn btn-secondary"
              style={{ padding: '6px 12px', fontSize: '14px', minWidth: '80px' }}
            >
              Next
            </button>
          </div>

          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <select
              value={calendarDate.getMonth()}
              onChange={(e) => setCalendarDate(new Date(calendarDate.getFullYear(), parseInt(e.target.value)))}
              className="input-field"
              style={{ width: '100px', fontSize: '13px', padding: '6px 8px' }}
            >
              {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => (
                <option key={i} value={i}>{m}</option>
              ))}
            </select>
            <input
              type="number"
              value={calendarDate.getFullYear()}
              onChange={(e) => setCalendarDate(new Date(parseInt(e.target.value), calendarDate.getMonth()))}
              className="input-field"
              style={{ width: '80px', fontSize: '13px', padding: '6px 8px' }}
            />
          </div>
        </div>

        {/* Calendar Grid */}
        <div className="calendar-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '1px', backgroundColor: '#e5e7eb', flex: 1, minHeight: 0 }}>
            {/* Day headers */}
            {['CN', 'Th 2', 'Th 3', 'Th 4', 'Th 5', 'Th 6', 'Th 7'].map((day) => (
              <div 
                key={day}
                className="calendar-day-header"
                style={{ backgroundColor: '#f3f4f6', padding: '12px', textAlign: 'center', fontWeight: '600', fontSize: '13px' }}
              >
                {day}
              </div>
            ))}

            {/* Calendar days */}
            {getCalendarDays().map((date, idx) => {
              const tasksOnDate = date ? getTasksForDate(date) : [];
              const isToday = date && new Date().toDateString() === date.toDateString();
              const isCurrentMonth = date && date.getMonth() === calendarDate.getMonth();

              return (
                <div
                  key={idx}
                  className="calendar-day"
                  style={{
                    backgroundColor: !isCurrentMonth ? '#f9fafb' : isToday ? '#eff6ff' : '#ffffff',
                    padding: '12px',
                    overflowY: 'auto',
                    opacity: isCurrentMonth ? 1 : 0.6,
                    minHeight: '120px',
                  }}
                >
                  {date && (
                    <>
                      <div style={{
                        fontSize: '13px',
                        fontWeight: '600',
                        marginBottom: '8px',
                        color: isToday ? '#0284c7' : '#374151',
                        position: 'relative'
                      }}>
                        {isToday && (
                          <div style={{
                            display: 'inline-flex',
                            width: '24px',
                            height: '24px',
                            borderRadius: '50%',
                            backgroundColor: '#ef4444',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: '#ffffff',
                            fontSize: '12px',
                            fontWeight: '700',
                            marginRight: '4px'
                          }}>
                            {date.getDate()}
                          </div>
                        )}
                        {!isToday && date.getDate()}
                      </div>
                      
                      {tasksOnDate.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          {tasksOnDate.slice(0, 2).map((task) => (
                            <div
                              key={task.id}
                              onClick={() => {
                                setSelectedTask(task);
                                setShowDetailModal(true);
                              }}
                              style={{
                                fontSize: '11px',
                                padding: '6px 8px',
                                borderRadius: '4px',
                                backgroundColor: '#e5e7eb',
                                color: '#374151',
                                cursor: 'pointer',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                transition: 'all 0.2s',
                                fontWeight: '500',
                              }}
                              title={`${task.title} - ${getUserName(task.assigned_to) || 'Unassigned'}`}
                            >
                              {task.title}
                            </div>
                          ))}
                          {tasksOnDate.length > 2 && (
                            <button
                              onClick={() => setSelectedDateTasks({ date, tasks: tasksOnDate })}
                              style={{
                                fontSize: '10px',
                                color: '#0284c7',
                                fontWeight: '600',
                                background: 'none',
                                border: 'none',
                                cursor: 'pointer',
                                textDecoration: 'underline',
                                padding: '0',
                                textAlign: 'left'
                              }}
                              title="Click to view all tasks"
                            >
                              +{tasksOnDate.length - 2} more
                            </button>
                          )}
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL HIỂN THỊ TASKS TRONG NGÀY */}
      {selectedDateTasks && (
        <div className="modal-overlay" onClick={() => setSelectedDateTasks(null)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '500px', maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ padding: '24px' }}>
              {/* HEADER */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px' }}>
                <h2 style={{ margin: 0, fontSize: '18px' }}>Tasks on {selectedDateTasks.date.toLocaleDateString('en-US')}</h2>
                <button
                  onClick={() => setSelectedDateTasks(null)}
                  style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}
                >
                  ×
                </button>
              </div>

              {/* TASKS LIST */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {selectedDateTasks.tasks.map((task) => (
                  <div
                    key={task.id}
                    onClick={() => {
                      setSelectedTask(task);
                      setEditingTask({ ...task });
                      setSelectedDateTasks(null);
                    }}
                    style={{
                      padding: '12px',
                      borderRadius: '6px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #e5e7eb',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.backgroundColor = '#eff6ff';
                      e.currentTarget.style.borderColor = '#0284c7';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.backgroundColor = '#f8fafc';
                      e.currentTarget.style.borderColor = '#e5e7eb';
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '8px' }}>
                      <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#0c4a6e', flex: 1 }}>{task.title}</h4>
                      <span
                        style={{
                          background: PRIORITY_COLORS[task.priority] || '#6b7280',
                          color: '#ffffff',
                          fontSize: '10px',
                          padding: '4px 8px',
                          borderRadius: '3px',
                          fontWeight: '600',
                          whiteSpace: 'nowrap',
                          marginLeft: '8px'
                        }}
                      >
                        {task.priority}
                      </span>
                    </div>
                    {task.description && (
                      <p style={{ margin: '6px 0', fontSize: '13px', color: '#666', lineHeight: '1.4' }}>{task.description.substring(0, 100)}{task.description.length > 100 ? '...' : ''}</p>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', color: '#666', marginTop: '8px' }}>
                      <span> {STATUS_LABELS[task.status]}</span>
                      <span> {getUserName(task.assigned_to) || 'Unassigned'}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* TASK DETAIL MODAL */}
      {showDetailModal && selectedTask && (
        <div className="modal-overlay" onClick={() => setShowDetailModal(false)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ padding: '24px' }}>
              {/* HEADER */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700' }}>{selectedTask.title}</h2>
                  <p style={{ margin: '8px 0 0 0', fontSize: '13px', color: '#6b7280' }}>#{selectedTask.id}</p>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                  <button
                    onClick={() => {
                      setEditingTask({ ...selectedTask });
                      setShowEditModal(true);
                    }}
                    className="btn btn-primary"
                    style={{ padding: '6px 12px', fontSize: '13px' }}
                  >
                     Edit
                  </button>
                  <button
                    onClick={() => setShowDetailModal(false)}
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
              </div>

              {/* CONTENT GRID */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
                {/* LEFT COLUMN */}
                <div>
                  {/* DESCRIPTION */}
                  {selectedTask.description && (
                    <div style={{ marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Description</h3>
                      <p style={{ fontSize: '14px', color: '#374151', lineHeight: '1.6', margin: 0 }}>{selectedTask.description}</p>
                    </div>
                  )}

                  {/* STATUS */}
                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Status</h3>
                    <span style={{
                      display: 'inline-block',
                      padding: '6px 12px',
                      borderRadius: '6px',
                      fontSize: '13px',
                      fontWeight: '600',
                      backgroundColor:
                        selectedTask.status === 'NOT_STARTED' ? '#f3f4f6' :
                        selectedTask.status === 'IN_PROGRESS' ? '#dbeafe' :
                        selectedTask.status === 'IN_CODE_REVIEW' ? '#fef3c7' :
                        selectedTask.status === 'IN_TEST' ? '#ede9fe' :
                        selectedTask.status === 'DONE' ? '#dcfce7' : '#f3f4f6',
                      color:
                        selectedTask.status === 'NOT_STARTED' ? '#374151' :
                        selectedTask.status === 'IN_PROGRESS' ? '#0284c7' :
                        selectedTask.status === 'IN_CODE_REVIEW' ? '#b45309' :
                        selectedTask.status === 'IN_TEST' ? '#6d28d9' :
                        selectedTask.status === 'DONE' ? '#15803d' : '#374151',
                    }}>
                      {STATUS_LABELS[selectedTask.status]}
                    </span>
                  </div>

                  {/* PRIORITY */}
                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Priority</h3>
                    <span style={{
                      display: 'inline-block',
                      padding: '6px 12px',
                      borderRadius: '6px',
                      fontSize: '13px',
                      fontWeight: '600',
                      backgroundColor: PRIORITY_COLORS[selectedTask.priority] ? PRIORITY_COLORS[selectedTask.priority] + '20' : '#f3f4f6',
                      color: PRIORITY_COLORS[selectedTask.priority] || '#6b7280',
                    }}>
                      {selectedTask.priority}
                    </span>
                  </div>

                  {/* DUE DATE */}
                  {selectedTask.due_date && (
                    <div style={{ marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Due Date</h3>
                      <span style={{ fontSize: '14px', color: '#374151' }}>
                        {new Date(selectedTask.due_date).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  )}
                </div>

                {/* RIGHT COLUMN */}
                <div>
                  {/* ASSIGNED TO */}
                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Assigned To</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        backgroundColor: selectedTask.assigned_to && projectMembers[selectedTask.assigned_to] ? '#3b82f6' : '#d1d5db',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#ffffff',
                        fontSize: '12px',
                        fontWeight: '600',
                      }}>
                        {selectedTask.assigned_to && projectMembers[selectedTask.assigned_to] ? (
                          projectMembers[selectedTask.assigned_to]?.name?.[0]?.toUpperCase() || 
                          projectMembers[selectedTask.assigned_to]?.email?.[0]?.toUpperCase()
                        ) : '?'}
                      </div>
                      <span style={{ fontSize: '14px', color: '#374151' }}>
                        {getUserName(selectedTask.assigned_to) || 'Unassigned'}
                      </span>
                    </div>
                  </div>

                  {/* COMMENTS COUNT */}
                  <div style={{ marginBottom: '16px', flex: 1 }}>
                    <h3 style={{ fontSize: '14px', fontWeight: '700', color: '#1f2937', marginBottom: '12px', textTransform: 'uppercase' }}>Comments ({selectedTask.comments?.length || 0})</h3>
                    <button
                      onClick={() => {
                        setShowDetailModal(false);
                        setShowCommentsModal(true);
                      }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#3b82f6',
                        cursor: 'pointer',
                        fontSize: '14px',
                        fontWeight: '600',
                        padding: 0,
                      }}
                    >
                      ... {(comments.get(selectedTask.id) || []).length} {(comments.get(selectedTask.id) || []).length === 1 ? 'comment' : 'comments'}
                    </button>
                  </div>

                  {/* GITLAB ISSUES */}
                  {getIssueCountForTask(selectedTask.id) > 0 && (
                    <div style={{ marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>GitLab Issues</h3>
                      <button
                        onClick={() => {
                          setShowDetailModal(false);
                          navigate(`/projects/${projectId}/gitlab/issues`);
                        }}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: '#3b82f6',
                          cursor: 'pointer',
                          fontSize: '14px',
                          fontWeight: '600',
                          padding: 0,
                        }}
                      >
                         {getIssueCountForTask(selectedTask.id)} {getIssueCountForTask(selectedTask.id) === 1 ? 'issue' : 'issues'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* COMMENTS MODAL */}
      {showCommentsModal && selectedTask && (
        <div className="modal-overlay" onClick={() => setShowCommentsModal(false)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px', maxHeight: '80vh', overflowY: 'auto' }}>
            <div style={{ padding: '24px' }}>
              {/* HEADER */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px' }}>
                <h2 style={{ margin: 0, fontSize: '18px' }}>Comments - {selectedTask.title}</h2>
                <button
                  onClick={() => setShowCommentsModal(false)}
                  style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}
                >
                  ×
                </button>
              </div>

              {/* COMMENTS LIST */}
              <div style={{ marginBottom: '20px', maxHeight: '300px', overflowY: 'auto' }}>
                {(comments.get(selectedTask.id) || []).length === 0 ? (
                  <div style={{ textAlign: 'center', color: '#999', padding: '20px' }}>No comments yet</div>
                ) : (
                  (comments.get(selectedTask.id) || []).map((comment) => (
                    <div key={comment.id} style={{ background: '#f8fafc', padding: '12px', borderRadius: '6px', marginBottom: '12px', borderLeft: '3px solid #3b82f6' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px' }}>
                        <strong style={{ fontSize: '13px', color: '#0c4a6e' }}>{getCommentAuthorName(comment.user_id, comment.authorName)}</strong>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <button onClick={() => handleEditComment(comment)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px' }} title="Edit">✏️</button>
                          <button onClick={() => handleDeleteComment(comment.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px' }} title="Delete">🗑️</button>
                        </div>
                      </div>
                      <p style={{ margin: '6px 0', fontSize: '13px', color: '#333', lineHeight: '1.5' }}>{comment.content}</p>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px' }}>
                        <span style={{ color: '#999' }}>{new Date(comment.created_at).toLocaleDateString('en-US')} {new Date(comment.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                        <button
                          onClick={() => setEditingComment({ id: comment.id, replyTo: comment.id })}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: '#0284c7',
                            cursor: 'pointer',
                            fontWeight: '600',
                            fontSize: '11px',
                          }}
                        >
                          Reply
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* EDIT COMMENT */}
              {editingComment && (
                <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '16px', marginBottom: '16px' }}>
                  <h3 style={{ fontSize: '14px', marginBottom: '12px' }}>Edit Comment</h3>
                  <textarea className="input-field" value={editingComment.content || ''} onChange={(e) => setEditingComment({ ...editingComment, content: e.target.value })} rows={3} style={{ width: '100%', marginBottom: '12px' }} />
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                    <button className="btn btn-secondary" onClick={() => setEditingComment(null)}>Cancel</button>
                    <button className="btn btn-primary" onClick={handleUpdateComment}>Save</button>
                  </div>
                </div>
              )}

              {/* ADD COMMENT */}
              <div style={{ marginTop: '16px', paddingTop: '16px', borderTop: '1px solid #e5e7eb' }}>
                {editingComment?.replyTo ? (
                  <div style={{ marginBottom: '12px' }}>
                    <p style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px' }}>Replying to comment...</p>
                    <textarea
                      placeholder="Write your reply..."
                      value={editingComment.content || ''}
                      onChange={(e) => setEditingComment({ ...editingComment, content: e.target.value })}
                      style={{
                        width: '100%',
                        padding: '10px',
                        borderRadius: '6px',
                        border: '1px solid #d1d5db',
                        fontSize: '13px',
                        fontFamily: 'inherit',
                        minHeight: '60px',
                        marginBottom: '8px',
                      }}
                    />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        onClick={async () => {
                          if (editingComment.content?.trim()) {
                            await handleAddComment(selectedTask.id, editingComment.content, editingComment.replyTo);
                            setEditingComment(null);
                          }
                        }}
                        className="btn btn-primary"
                        style={{ fontSize: '13px', padding: '6px 12px' }}
                      >
                        Send Reply
                      </button>
                      <button
                        onClick={() => setEditingComment(null)}
                        className="btn btn-secondary"
                        style={{ fontSize: '13px', padding: '6px 12px' }}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <CommentInput onSubmit={(content) => handleAddComment(selectedTask.id, content)} />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT TASK MODAL */}
      {showEditModal && editingTask && selectedTask && (
        <div className="modal-overlay" onClick={() => setShowEditModal(false)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ padding: '24px' }}>
              {/* HEADER */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '20px' }}>
                <h2 style={{ margin: 0, fontSize: '18px' }}>Edit Task</h2>
                <button
                  onClick={() => setShowEditModal(false)}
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

              {/* FORM */}
              <div style={{ display: 'grid', gap: '16px' }}>
                {/* TITLE */}
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Title</label>
                  <input
                    className="input-field"
                    value={editingTask.title}
                    onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                {/* DESCRIPTION */}
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Description</label>
                  <textarea
                    className="input-field"
                    value={editingTask.description || ''}
                    onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })}
                    rows={3}
                    style={{ width: '100%' }}
                  />
                </div>

                {/* STATUS & PRIORITY */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Status</label>
                    <select
                      className="input-field"
                      value={editingTask.status}
                      onChange={(e) => setEditingTask({ ...editingTask, status: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      {STATUS_COLUMNS.map((s) => (
                        <option key={s} value={s}>
                          {STATUS_LABELS[s]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Priority</label>
                    <select
                      className="input-field"
                      value={editingTask.priority}
                      onChange={(e) => setEditingTask({ ...editingTask, priority: e.target.value })}
                      style={{ width: '100%' }}
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="CRITICAL">Critical</option>
                    </select>
                  </div>
                </div>

                {/* DUE DATE */}
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Due Date</label>
                  <input
                    type="date"
                    className="input-field"
                    value={editingTask.due_date || ''}
                    onChange={(e) => setEditingTask({ ...editingTask, due_date: e.target.value })}
                    style={{ width: '100%' }}
                  />
                </div>

                {/* ASSIGNED TO */}
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Assigned To</label>
                  <select
                    className="input-field"
                    value={editingTask.assigned_to || ''}
                    onChange={(e) => setEditingTask({ ...editingTask, assigned_to: e.target.value ? Number(e.target.value) : undefined })}
                    style={{ width: '100%' }}
                  >
                    <option value="">Unassigned</option>
                    {Object.entries(projectMembers)
                      .sort(([, a], [, b]) => (a.name || a.email || '').localeCompare(b.name || b.email || ''))
                      .map(([userId, user]) => (
                        <option key={userId} value={userId}>
                          {user.name || user.email || `User #${userId}`}
                        </option>
                      ))}
                  </select>
                </div>
              </div>

              {/* ACTIONS */}
              <div style={{ display: 'flex', gap: '10px', marginTop: '24px', justifyContent: 'flex-end' }}>
                <button
                  onClick={() => handleDeleteTask(selectedTask.id)}
                  className="btn btn-secondary"
                  style={{ color: '#b91c1c', marginRight: 'auto' }}
                >
                  Delete Task
                </button>
                <button
                  onClick={() => setShowEditModal(false)}
                  className="btn btn-secondary"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveTask}
                  className="btn btn-primary"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
        </div>
      </div>
    </section>
  );
}


// Comment input component
function CommentInput({ onSubmit }: { onSubmit: (content: string) => void }) {
  const [content, setContent] = useState('');

  return (
    <div className="comment-input-wrapper">
      <input
        className="input-field comment-input"
        placeholder="Add a comment..."
        value={content}
        onChange={(e) => setContent(e.target.value)}
        onKeyPress={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            onSubmit(content);
            setContent('');
          }
        }}
      />
      <button
        onClick={() => {
          onSubmit(content);
          setContent('');
        }}
        className="btn btn-primary"
        style={{ padding: '8px 14px', whiteSpace: 'nowrap' }}
      >
        Post
      </button>
    </div>
  );
}
