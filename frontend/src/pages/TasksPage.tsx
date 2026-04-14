import { useParams, useNavigate } from 'react-router-dom';
import { useEffect, useState, useMemo } from 'react';
import { usePageCache } from '../hooks/usePageCache';
import '../styles/kanban-notion.css';
import { sprintService } from '../services/sprint.service';
import { taskService } from '../services/task.service';
import { commentService } from '../services/comment.service';
import { permissionService } from '../services/permission.service';
import { projectService } from '../services/project.service';
import { gitlabService } from '../services/gitlab.service';
import { teamService } from '../services/team.service';
import { userService } from '../services/user.service';

interface Task {
  id: number;
  title: string;
  description?: string;
  status: string;
  priority: string;
  assigned_to?: number;
  created_by: number;
  due_date?: string;
  gitlab_mr_url?: string;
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

const STATUS_COLUMNS = ['NOT_STARTED', 'IN_PROGRESS', 'IN_CODE_REVIEW', 'IN_TEST', 'READY_FOR_DEMO', 'DONE'];
const STATUS_LABELS: Record<string, string> = {
  NOT_STARTED: 'Not Started',
  IN_PROGRESS: 'In Progress',
  IN_CODE_REVIEW: 'In Code Review',
  IN_TEST: 'In Test',
  READY_FOR_DEMO: 'Ready for Demo',
  DONE: 'Done',
};

// Default task status
const DEFAULT_TASK_STATUS = 'NOT_STARTED';

const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#10b981',
  MEDIUM: '#f59e0b',
  HIGH: '#ef4444',
  CRITICAL: '#991b1b',
};

const STATUS_COLUMN_COLORS: Record<string, string> = {
  NOT_STARTED: '#9ca3af',
  IN_PROGRESS: '#0284c7',
  IN_CODE_REVIEW: '#f97316',
  IN_TEST: '#a855f7',
  READY_FOR_DEMO: '#06b6d4',
  DONE: '#10b981',
};

const getPriorityCardStyle = (priority: string) => {
  switch (priority?.toUpperCase()) {
    case 'LOW':
      return { bg: 'bg-gray-50', border: 'border-gray-200' };
    case 'MEDIUM':
      return { bg: 'bg-yellow-50', border: 'border-yellow-200' };
    case 'HIGH':
      return { bg: 'bg-red-50', border: 'border-red-200' };
    case 'CRITICAL':
      return { bg: 'bg-red-100', border: 'border-red-300' };
    default:
      return { bg: 'bg-white', border: 'border-gray-100' };
  }
};

const getPriorityBadgeColor = (priority: string) => {
  switch (priority?.toUpperCase()) {
    case 'LOW':
      return 'bg-green-100 text-green-800';
    case 'MEDIUM':
      return 'bg-yellow-100 text-yellow-800';
    case 'HIGH':
      return 'bg-red-100 text-red-800';
    case 'CRITICAL':
      return 'bg-red-200 text-red-900';
    default:
      return 'bg-gray-100 text-gray-800';
  }
};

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

export default function TaskPage() {
  const { sprintId: sprintIdStr, projectId: projectIdStr, taskId: taskIdStr } = useParams();
  const navigate = useNavigate();
  const sprintId = Number(sprintIdStr);
  const projectId = Number(projectIdStr);
  const taskId = taskIdStr ? Number(taskIdStr) : null;

  // ✅ Cache tasks with 5 min TTL
  const taskCache = usePageCache(`task-sprint-${sprintId}`, {
    initialData: [],
    ttl: 5 * 60 * 1000 // 5 minutes
  });

  const [sprint, setSprint] = useState<any>(null);
  const [teamName, setTeamName] = useState<string | null>(null);
  const [_projectIdFromSprint, setProjectIdFromSprint] = useState<number | null>(null);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [comments, setComments] = useState<Map<number, Comment[]>>(new Map());
  const [issues, setIssues] = useState<any[]>([]);
  const [projectMembers, setProjectMembers] = useState<UserMap>({});
  const [currentUserId, setCurrentUserId] = useState<number | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string | null>(null);
  const [selectedDateTasks, setSelectedDateTasks] = useState<Task[]>([]);
  const [showDateModal, setShowDateModal] = useState(false);
  const [selectedDateForModal, setSelectedDateForModal] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ open: boolean; message: string; onConfirm: () => void } | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [loadingPermissions, setLoadingPermissions] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [showKanban, setShowKanban] = useState(true);
  const [showCalendar, setShowCalendar] = useState(false);

  // Modal states
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingComment, setEditingComment] = useState<any>(null);
  const [newCommentContent, setNewCommentContent] = useState<string>('');
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [draggedTaskSourceStatus, setDraggedTaskSourceStatus] = useState<string>('');
  const [calendarDate, setCalendarDate] = useState<Date>(new Date());
  const [taskOpenedFromDateModal, setTaskOpenedFromDateModal] = useState(false);

  const defaultTaskForm = {
    title: '',
    description: '',
    status: 'NOT_STARTED',
    priority: 'MEDIUM',
    assigned_to: undefined as number | undefined,
    due_date: '',
    gitlab_mr_url: '',
  };
  const [taskForm, setTaskForm] = useState<any>(defaultTaskForm);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3000);
  };

  const showConfirm = (message: string, onConfirm: () => void) => {
    setConfirmDialog({ open: true, message, onConfirm });
  };

  const tasksByStatus = useMemo(() => {
    const grouped: Record<string, Task[]> = {};
    STATUS_COLUMNS.forEach((status) => {
      grouped[status] = tasks.filter((t) => t.status === status);
    });
    return grouped;
  }, [tasks]);

  const getUserName = (userId?: number): string => {
    if (!userId) return 'Unassigned';
    return projectMembers[userId]?.name || projectMembers[userId]?.email || `User #${userId}`;
  };

  const getCommentAuthorName = (userId: number, authorName?: string): string => {
    if (projectMembers[userId]?.name) {
      return projectMembers[userId].name;
    }
    return authorName || `User #${userId}`;
  };

  const getDaysUntilDueTask = (dueDate?: string): number | null => getDaysUntilDue(dueDate);
  const isOverdue = (dueDate?: string): boolean => {
    const days = getDaysUntilDueTask(dueDate);
    return days !== null && days < 0;
  };
  const isDueSoon = (dueDate?: string): boolean => {
    const days = getDaysUntilDueTask(dueDate);
    return days !== null && days <= 3 && days >= 0;
  };

  const getIssueCountForTask = (taskId: number): number => {
    return issues.filter((issue) => issue.task_id === taskId).length;
  };

  const getTasksForDate = (date: Date): Task[] => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const dateStr = `${year}-${month}-${day}`;
    return tasks.filter((task) => task.due_date?.startsWith(dateStr));
  };

  const getCalendarDays = () => {
    const year = calendarDate.getFullYear();
    const month = calendarDate.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDayOfWeek = firstDay.getDay();

    const days = [];
    for (let i = 0; i < startingDayOfWeek; i++) {
      days.push(null);
    }
    for (let i = 1; i <= daysInMonth; i++) {
      days.push(new Date(year, month, i));
    }
    return days;
  };

  useEffect(() => {
    const fetchData = async () => {
      try {
        setLoading(false); // Show page UI immediately
        
        // Load current user ID
        let userId: number | null = null;
        try {
          const currentUser = await userService.getCurrentUser();
          userId = currentUser.id;
          setCurrentUserId(userId);
        } catch (err) {
          console.error('Failed to load current user:', err);
        }

        const sprintRes = await sprintService.getById(sprintId) as any;
        const sprintData = sprintRes?.data;
        setSprint(sprintData);
        const projId = sprintData.project_id;
        setProjectIdFromSprint(projId);

        // Try to get team name from sprint data
        if (sprintData?.team?.name) {
          setTeamName(sprintData.team.name);
        } else if (sprintData?.team_id && projId) {
          try {
            const teams = await teamService.getTeamsByProject(projId);
            const team = teams.find((t: any) => t.id === sprintData.team_id);
            setTeamName(team?.name || `Team ${sprintData.team_id}`);
          } catch (err) {
            console.error('Failed to load team name:', err);
            setTeamName(`Team ${sprintData.team_id}`);
          }
        }

        const tasksRes = await taskService.getBySprint(sprintId) as any;
        const taskArray = Array.isArray(tasksRes) ? tasksRes : Array.isArray(tasksRes?.data) ? tasksRes.data : [];
        setTasks(taskArray);

        // If taskId is in URL, auto-select that task
        if (taskId) {
          const taskToSelect = taskArray.find((t: Task) => t.id === taskId);
          if (taskToSelect) {
            setSelectedTask(taskToSelect);
            setShowDetailModal(true);
          }
        }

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

        try {
          const teamId = sprintRes?.data?.team_id;
          if (teamId) {
            const teamMembersRes: any = await teamService.getTeamMembers(projId, teamId);
            const memberMap: UserMap = {};
            
            (Array.isArray(teamMembersRes) ? teamMembersRes : teamMembersRes.data || []).forEach((member: any) => {
              const userId = member.user_id;
              const userName = member.user?.full_name || member.user?.email || `User #${userId}`;
              memberMap[userId] = { 
                id: userId, 
                email: member.user?.email,
                name: userName 
              };
            });
            
            setProjectMembers(memberMap);
          }
        } catch (err) {
          console.error('Failed to load team members:', err);
          setProjectMembers({});
        }

        try {
          const issuesRes = await gitlabService.getIssues(projId) as any;
          const issuesArray = Array.isArray(issuesRes) ? issuesRes : issuesRes?.data || [];
          setIssues(issuesArray);
        } catch (err: any) {
          console.error('Failed to load GitLab issues:', err?.message || err);
          setIssues([]);
        }

        const perms = await permissionService.getMyPermissions(projId);
        setPermissions(perms);

        // Fetch current user's role in project (normalize to lowercase)
        if (userId) {
          try {
            const allMembers: any = await projectService.getProjectMembers(projId);
            const membersArray = Array.isArray(allMembers) ? allMembers : allMembers?.data || [];
            const currentMember = membersArray.find((m: any) => m.userId === userId);
            if (currentMember) {
              // Normalize role to lowercase for consistent comparison
              const role = String(currentMember.role || '').toLowerCase();
              setCurrentUserRole(role);
            }
          } catch (err) {
            console.error('Failed to load current user role:', err);
          }
        }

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
  }, [sprintId, taskId]);

  const handleCreateTask = async () => {
    if (!permissionService.canCreateTask(permissions)) {
      showToast('You do not have permission to create a task', 'error');
      return;
    }
    if (!taskForm.title.trim()) {
      showToast('Title is required', 'error');
      return;
    }
    // ✅ Due date is now required
    if (!taskForm.due_date) {
      showToast('Due date is required', 'error');
      return;
    }

    try {
      await taskService.create({
        title: taskForm.title.trim(),
        description: taskForm.description.trim(),
        sprint_id: sprintId,
        project_id: projectId,
        status: taskForm.status,
        priority: taskForm.priority,
        assigned_to: taskForm.assigned_to || null,
        due_date: taskForm.due_date,
      });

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
        gitlab_mr_url: editingTask.gitlab_mr_url || null,
      });

      const res = await taskService.getBySprint(sprintId) as any;
      const taskArray = Array.isArray(res) ? res : Array.isArray(res?.data) ? res.data : [];
      setTasks(taskArray);
      setEditingTask(null);
      setShowEditModal(false);
      setShowDetailModal(true);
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
    // Find the old task to restore if needed
    const oldTask = tasks.find(t => t.id === taskId);
    const oldStatus = oldTask?.status || DEFAULT_TASK_STATUS;

    if (!oldTask) {
      showToast('Task not found', 'error');
      return;
    }

    // Check if user has permission to change status
    // Only OWNER, MENTOR, or assigned person can change status
    const isOwnerOrMentor = currentUserRole === 'owner' || currentUserRole === 'mentor';
    const isAssignedToTask = oldTask.assigned_to === currentUserId;
    const hasUpdatePermission = permissions.includes('UPDATE_TASK');

    if (!isOwnerOrMentor && !isAssignedToTask) {
      showToast('You do not have permission to change task status. Only project owner, mentor, or the assigned person can change task status.', 'error');
      return;
    }

    if (!hasUpdatePermission) {
      showToast('You do not have UPDATE_TASK permission', 'error');
      return;
    }

    // Only OWNER or MENTOR can move to DONE status
    if (newStatus === 'DONE' && !isOwnerOrMentor) {
      showToast('Only project owner or mentor can mark task as done.', 'error');
      return;
    }

    try {
      // Optimistic update: Update UI first
      const updatedTasks = tasks.map(t => 
        t.id === taskId ? { ...t, status: newStatus } : t
      );
      setTasks(updatedTasks);

      // Then call API
      await taskService.changeStatus(taskId, newStatus);
      showToast('Status updated', 'success');
      
      // Update selected task if it's being viewed
      if (selectedTask?.id === taskId) {
        setSelectedTask({ ...selectedTask, status: newStatus });
      }
    } catch (err: any) {
      // Revert UI on error
      const revertedTasks = tasks.map(t => 
        t.id === taskId ? { ...t, status: oldStatus } : t
      );
      setTasks(revertedTasks);
      showToast(err?.response?.data?.message || 'Failed to update status', 'error');
    }
  };

  const handleDropTask = (sourceStatus: string, targetStatus: string, taskId: number) => {
    if (sourceStatus !== targetStatus) {
      handleChangeTaskStatus(taskId, targetStatus);
    }
    setDraggedTaskId(null);
  };

  const handleAddComment = async (taskId: number, content: string, replyToCommentId?: number) => {
    if (!content.trim()) {
      showToast('Comment is required', 'error');
      return;
    }

    try {
      const commentData: any = { task_id: taskId, content };
      if (replyToCommentId) commentData.reply_to = replyToCommentId;

      await commentService.create(commentData);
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
        
        // Update all tasks' comments
        for (const [taskId, taskComments] of newComments.entries()) {
          const updated = taskComments
            .filter((c) => c.id !== commentId) // Remove the comment itself
            .map((c) => ({
              ...c,
              replies: (c.replies || []).filter((r) => r.id !== commentId) // Remove replies to deleted comment
            }));
          newComments.set(taskId, updated);
        }
        setComments(newComments);
        
        // Update selectedTask if viewing comments for this task
        if (selectedTask) {
          const taskComments = newComments.get(selectedTask.id) || [];
          setSelectedTask({ ...selectedTask, comments: taskComments });
        }
        
        setEditingComment(null);
        showToast('Comment deleted', 'success');
      } catch (err) {
        showToast('Delete failed', 'error');
      } finally {
        setConfirmDialog(null);
      }
    });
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

  if (error || !projectId) {
    return (
      <section className="dashboard-section projects-hub" style={{ display: 'grid', gap: '16px' }}>
        <p className="error-text">{error || 'Error loading sprint'}</p>
        <button className="btn btn-secondary" onClick={() => navigate(`/projects/${projectId || 1}/sprints`)}>
          Back to Sprints
        </button>
      </section>
    );
  }

  return (
    <section className="dashboard-section projects-hub" style={{ backgroundColor: '#f6f7f9', display: 'flex', flexDirection: 'column', height: '100%', minHeight: '100vh' }}>
      <div className="tasks-container" style={{ display: 'flex', flexDirection: 'column', gap: '0', width: '100%', flex: 1, minHeight: 0 }}>
        {/* BREADCRUMB */}
        <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(0,0,0,0.06)', borderRadius: '8px 8px 0 0', backgroundColor: '#f9fafb' }}>
          <p className="small text-muted mb-2" style={{ margin: 0 }}>
            <span onClick={() => navigate('/home')} style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}>Project Hub</span>
            {' / '}
            <span onClick={() => navigate(`/projects/${projectId}`)} style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}>Projects</span>
            {' / '}
            <span style={{ color: '#1f2937', fontWeight: 400 }}>{teamName || 'Team'}</span>
            {' / '}
            <span onClick={() => navigate(`/projects/${projectId}/sprint`)} style={{ cursor: 'pointer', color: '#1f2937', textDecoration: 'none', fontWeight: 400 }}>{sprint?.name || 'Sprint'}</span>
            {' / '}
            <strong className="text-body">Tasks</strong>
          </p>
        </div>

        <div className="tasks-board-wrapper" style={{ width: '100%', flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: '#f6f7f9', minHeight: 0, overflow: 'auto' }}>
          {/* KANBAN BOARD CONTAINER */}
          <div className="tasks-board-content" style={{ width: '100%', flex: 1, display: 'flex', flexDirection: 'column', overflow: 'auto', minHeight: 0 }}>
            {/* TOAST */}
            {toast && <div className={`app-toast app-toast--${toast.type}`}>{toast.message}</div>}

              {/* CONFIRM DIALOG */}
              {confirmDialog?.open && (
                <div className="modal-overlay" style={{ zIndex: 9999 }} onClick={() => setConfirmDialog(null)}>
                  <div className="notification-modal" onClick={(e) => e.stopPropagation()}>
                    <div style={{ padding: '20px', textAlign: 'center', minWidth: '300px' }}>
                      <p style={{ marginBottom: '16px' }}>{confirmDialog.message}</p>
                      <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                        <button className="btn btn-secondary" onClick={() => setConfirmDialog(null)}>Cancel</button>
                        <button className="btn btn-primary" onClick={() => confirmDialog.onConfirm()}>Confirm</button>
                      </div>
                    </div>
                  </div>
                </div>
              )}

            {/* TOOLBAR */}
            <div className="table-shell" style={{ padding: '12px 20px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', backgroundColor: '#ffffff', borderBottom: '1px solid rgba(0,0,0,0.06)', flexShrink: 0 }}>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button onClick={() => { setShowKanban(true); setShowCalendar(false); }} className={`btn ${showKanban ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '6px 12px', fontSize: '14px' }}> Board</button>
                <button onClick={() => { setShowCalendar(true); setShowKanban(false); }} className={`btn ${showCalendar ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '6px 12px', fontSize: '14px' }}> Calendar</button>
              </div>
              {permissionService.canCreateTask(permissions) && !loadingPermissions && (
                <button onClick={() => setShowCreateForm(!showCreateForm)} className="btn btn-primary">
                  {showCreateForm ? '✕ Close' : '+ New Task'}
                </button>
              )}
            </div>

            {/* CREATE TASK MODAL */}
            {showCreateForm && (
              <div className="modal-overlay" onClick={() => setShowCreateForm(false)}>
                <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px' }}>
                  <div style={{ padding: '24px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px' }}>
                      <h2 style={{ margin: 0, fontSize: '18px' }}>Create New Task</h2>
                      <button onClick={() => setShowCreateForm(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}>×</button>
                    </div>
                    <div style={{ display: 'grid', gap: '16px' }}>
                      <div>
                        <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Title</label>
                        <input className="input-field" placeholder="Task title" maxLength={255} value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} style={{ width: '100%' }} />
                      </div>
                      <div>
                        <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Description</label>
                        <textarea className="input-field" placeholder="Task description" value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} style={{ width: '100%', minHeight: '80px' }} />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                        <div>
                          <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Priority</label>
                          <select className="input-field" value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })} style={{ width: '100%' }}>
                            <option value="LOW">Low</option>
                            <option value="MEDIUM">Medium</option>
                            <option value="HIGH">High</option>
                            <option value="CRITICAL">Critical</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Due Date <span style={{ color: '#ef4444' }}>*</span></label>
                          <input type="date" required className="input-field" value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} style={{ width: '100%' }} />
                        </div>
                      </div>
                      <div>
                        <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Assign To</label>
                        <select className="input-field" value={taskForm.assigned_to || ''} onChange={(e) => setTaskForm({ ...taskForm, assigned_to: e.target.value ? Number(e.target.value) : undefined })} style={{ width: '100%' }}>
                          <option value="">Unassigned</option>
                          {Object.entries(projectMembers).sort(([, a], [, b]) => (a.name || a.email || '').localeCompare(b.name || b.email || '')).map(([userId, user]) => (
                            <option key={userId} value={userId}>{user.name || user.email || `User #${userId}`}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div style={{ display: 'flex', gap: '10px', marginTop: '24px', justifyContent: 'flex-end' }}>
                      <button onClick={() => setShowCreateForm(false)} className="btn btn-secondary">Cancel</button>
                      <button onClick={handleCreateTask} className="btn btn-primary" disabled={!permissionService.canCreateTask(permissions)}>Create Task</button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* KANBAN BOARD */}
            {showKanban && (
              <div style={{ flex: 1, backgroundColor: '#f6f7f9', display: 'flex', overflowX: 'auto', overflowY: 'hidden', padding: '20px', gap: '16px', alignItems: 'flex-start', scrollBehavior: 'smooth', width: '100%', minHeight: 0 }}>
                <div style={{ display: 'flex', flexDirection: 'row', gap: '12px', width: 'fit-content' }}>
                  {STATUS_COLUMNS.map((status) => {
                    const tasksInColumn = tasksByStatus[status] || [];
                    const taskCount = tasksInColumn.length;
                    const columnColor = STATUS_COLUMN_COLORS[status];

                    return (
                    <div
                      key={status}
                      style={{
                        flex: '0 0 192px',
                        width: '192px',
                        minWidth: '192px',
                        height: 'auto',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                        borderRadius: '8px',
                        padding: '10px',
                        backgroundColor: 'transparent',
                        transition: 'background-color 150ms ease-in-out',
                        overflow: 'hidden',
                      }}
                      onDragOver={(e) => { e.preventDefault(); e.currentTarget.style.backgroundColor = 'rgba(0,0,0,0.02)'; }}
                      onDragLeave={(e) => { e.currentTarget.style.backgroundColor = 'transparent'; }}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.currentTarget.style.backgroundColor = 'transparent';
                        if (draggedTaskId !== null) {
                          handleDropTask(draggedTaskSourceStatus, status, draggedTaskId);
                          setDraggedTaskSourceStatus('');
                        }
                      }}
                    >
                      {/* COLUMN HEADER */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px', paddingBottom: '10px', borderBottom: `2px solid ${columnColor}` }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1 }}>
                          <div style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: columnColor }} />
                          <h3 style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#111111' }}>{STATUS_LABELS[status]}</h3>
                        </div>
                        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px', height: '24px', borderRadius: '12px', backgroundColor: columnColor + '15', fontSize: '12px', fontWeight: '600', color: columnColor }}>
                          {taskCount}
                        </span>
                      </div>

                      {/* TASKS */}
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingRight: '6px', minHeight: '200px', maxHeight: 'calc(100vh - 280px)' }}>
                        {tasksInColumn.length === 0 ? (
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: '200px', color: '#b3b8bf', fontSize: '13px', fontWeight: '500', textAlign: 'center' }}>
                            No tasks
                          </div>
                        ) : (
                          tasksInColumn.map((task) => {
                            return (
                              <div
                                key={task.id}
                                draggable
                                onDragStart={() => { setDraggedTaskId(task.id); setDraggedTaskSourceStatus(status); }}
                                onDragEnd={() => { setDraggedTaskId(null); setDraggedTaskSourceStatus(''); }}
                                onClick={() => { 
                                  setSelectedTask(task); 
                                  setTaskOpenedFromDateModal(false);
                                  setShowDetailModal(true); 
                                }}
                                style={{
                                  position: 'relative',
                                  backgroundColor: draggedTaskId === task.id ? columnColor + '22' : columnColor + '10',
                                  border: `2px solid ${columnColor}`,
                                  borderRadius: '8px',
                                  padding: '12px',
                                  cursor: 'grab',
                                  transition: 'all 150ms ease-in-out',
                                  boxShadow: '0 1px 2px rgba(0,0,0,0.05)',
                                  opacity: draggedTaskId === task.id ? 0.65 : 1,
                                  transform: draggedTaskId === task.id ? 'scale(0.95)' : 'scale(1)',
                                  userSelect: 'none',
                                  flexShrink: 0,
                                }}
                                onMouseEnter={(e) => {
                                  if (draggedTaskId === null) {
                                    (e.currentTarget as HTMLDivElement).style.boxShadow = '0 4px 12px rgba(0,0,0,0.12)';
                                    (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)';
                                  }
                                }}
                                onMouseLeave={(e) => {
                                  if (draggedTaskId === null) {
                                    (e.currentTarget as HTMLDivElement).style.boxShadow = '0 1px 3px rgba(0,0,0,0.08)';
                                    (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)';
                                  }
                                }}
                              >
                                {/* ISSUES COUNT - TOP RIGHT */}
                                {getIssueCountForTask(task.id) > 0 && (
                                  <div style={{ position: 'absolute', top: '8px', right: '8px' }}>
                                    <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minWidth: '24px', height: '24px', borderRadius: '12px', backgroundColor: '#fecaca', fontSize: '12px', fontWeight: '600', color: '#991b1b' }}>
                                      {getIssueCountForTask(task.id)}
                                    </span>
                                  </div>
                                )}

                                {/* TITLE */}
                                <h4 style={{ margin: '0 0 12px 0', fontSize: '14px', fontWeight: '600', color: '#1f2937', lineHeight: '1.4', wordBreak: 'break-word' }}>
                                  {task.title}
                                </h4>

                                {/* FOOTER - ASSIGNEE ONLY */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                                  {task.assigned_to && projectMembers[task.assigned_to] ? (
                                    <>
                                      <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: '10px', fontWeight: '700', flexShrink: 0 }}>
                                        {projectMembers[task.assigned_to]?.name?.[0]?.toUpperCase() || projectMembers[task.assigned_to]?.email?.[0]?.toUpperCase()}
                                      </div>
                                      <span style={{ fontSize: '12px', color: '#374151', fontWeight: '500', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                        {getUserName(task.assigned_to)}
                                      </span>
                                    </>
                                  ) : (
                                    <span style={{ fontSize: '12px', color: '#9ca3af', fontStyle: 'italic' }}>Unassigned</span>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* ADD TASK BUTTON - REMOVED (now in toolbar) */}
                    </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* CALENDAR VIEW */}
            {showCalendar && !showKanban && (
              <div style={{ flex: 1, backgroundColor: '#ffffff', padding: '24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                <h3 style={{ marginBottom: '20px', fontSize: '18px', fontWeight: '700' }}>Calendar View</h3>
                
                {/* MONTH NAVIGATION */}
                <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'space-between', marginBottom: '24px', paddingBottom: '16px', borderBottom: '1px solid #e5e7eb' }}>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <button onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() - 1))} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '14px', minWidth: '80px' }}>Previous</button>
                    <div style={{ minWidth: '200px', textAlign: 'center' }}>
                      <div style={{ fontSize: '16px', fontWeight: '700', color: '#374151' }}>
                        {['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][calendarDate.getMonth()]} {calendarDate.getFullYear()}
                      </div>
                    </div>
                    <button onClick={() => setCalendarDate(new Date(calendarDate.getFullYear(), calendarDate.getMonth() + 1))} className="btn btn-secondary" style={{ padding: '6px 12px', fontSize: '14px', minWidth: '80px' }}>Next</button>
                  </div>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <select value={calendarDate.getMonth()} onChange={(e) => setCalendarDate(new Date(calendarDate.getFullYear(), parseInt(e.target.value)))} className="input-field" style={{ width: '100px', fontSize: '13px', padding: '6px 8px' }}>
                      {['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'].map((m, i) => <option key={i} value={i}>{m}</option>)}
                    </select>
                    <input type="number" value={calendarDate.getFullYear()} onChange={(e) => setCalendarDate(new Date(parseInt(e.target.value), calendarDate.getMonth()))} className="input-field" style={{ width: '80px', fontSize: '13px', padding: '6px 8px' }} />
                  </div>
                </div>

                {/* CALENDAR GRID */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: '1px', backgroundColor: '#e5e7eb', flex: 1, minHeight: 0 }}>
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((day) => (
                    <div key={day} style={{ backgroundColor: '#f3f4f6', padding: '12px', textAlign: 'center', fontWeight: '600', fontSize: '13px' }}>{day}</div>
                  ))}
                  {getCalendarDays().map((date, idx) => {
                    const tasksOnDate = date ? getTasksForDate(date) : [];
                    const isToday = date && new Date().toDateString() === date.toDateString();
                    const isCurrentMonth = date && date.getMonth() === calendarDate.getMonth();

                    return (
                      <div key={idx} style={{ backgroundColor: !isCurrentMonth ? '#f9fafb' : isToday ? '#eff6ff' : '#ffffff', padding: '12px', overflowY: 'hidden', opacity: isCurrentMonth ? 1 : 0.6, minHeight: '160px' }}>
                        {date && (
                          <>
                            <div style={{ fontSize: '12px', fontWeight: '700', marginBottom: '6px', color: isToday ? '#0284c7' : '#374151' }}>
                              {isToday ? <div style={{ display: 'inline-flex', width: '22px', height: '22px', borderRadius: '50%', backgroundColor: '#ef4444', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: '11px', fontWeight: '700', marginRight: '4px' }}>{date.getDate()}</div> : date.getDate()}
                            </div>
                    {tasksOnDate.length > 0 && (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                {tasksOnDate.slice(0, 2).map((task) => (
                                  <div key={task.id} onClick={() => { 
                                    setSelectedTask(task); 
                                    setTaskOpenedFromDateModal(false);
                                    setShowDetailModal(true); 
                                  }} style={{ fontSize: '10px', padding: '4px 6px', borderRadius: '3px', backgroundColor: '#e5e7eb', color: '#374151', cursor: 'pointer', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', transition: 'all 0.2s', fontWeight: '500' }} title={task.title}>
                                    {task.title}
                                  </div>
                                ))}
                                {tasksOnDate.length > 2 && (
                                  <div onClick={() => { setSelectedDateTasks(tasksOnDate); setSelectedDateForModal(date); setShowDateModal(true); }} style={{ fontSize: '10px', padding: '4px 6px', borderRadius: '3px', backgroundColor: '#d1d5db', color: '#374151', cursor: 'pointer', fontWeight: '600', textAlign: 'center' }}>
                                    +{tasksOnDate.length - 2} more
                                  </div>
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
          </div>
        </div>
      </div>

      {/* TASK DETAIL MODAL */}
      {showDetailModal && selectedTask && (
        <div className="modal-overlay" onClick={() => {
          setShowDetailModal(false);
          if (taskOpenedFromDateModal) {
            setShowDateModal(true);
            setTaskOpenedFromDateModal(false);
          }
        }}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '700px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700' }}>{selectedTask.title}</h2>
                  <p style={{ margin: '8px 0 0 0', fontSize: '13px', color: '#6b7280' }}>#{selectedTask.id}</p>
                </div>
                <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                  <button onClick={() => { setEditingTask({ ...selectedTask }); setShowEditModal(true); }} className="btn btn-primary" style={{ padding: '6px 12px', fontSize: '13px' }}>Edit</button>
                  <button onClick={() => {
                    setShowDetailModal(false);
                    if (taskOpenedFromDateModal) {
                      setShowDateModal(true);
                      setTaskOpenedFromDateModal(false);
                    }
                  }} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}>×</button>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px', marginBottom: '24px' }}>
                <div>
                  {selectedTask.description && (
                    <div style={{ marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Description</h3>
                      <p style={{ fontSize: '14px', color: '#374151', lineHeight: '1.6', margin: 0 }}>{selectedTask.description}</p>
                    </div>
                  )}
                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Status</h3>
                    <span style={{ display: 'inline-block', padding: '6px 12px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', backgroundColor: selectedTask.status === 'DONE' ? '#dcfce7' : '#dbeafe', color: selectedTask.status === 'DONE' ? '#15803d' : '#0284c7' }}>
                      {STATUS_LABELS[selectedTask.status]}
                    </span>
                  </div>
                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Priority</h3>
                    <span style={{ display: 'inline-block', padding: '6px 12px', borderRadius: '6px', fontSize: '13px', fontWeight: '600', backgroundColor: PRIORITY_COLORS[selectedTask.priority] ? PRIORITY_COLORS[selectedTask.priority] + '20' : '#f3f4f6', color: PRIORITY_COLORS[selectedTask.priority] || '#6b7280' }}>
                      {selectedTask.priority}
                    </span>
                  </div>
                  {selectedTask.due_date && (
                    <div style={{ marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Due Date</h3>
                      <span style={{ fontSize: '14px', color: '#374151' }}>
                        {new Date(selectedTask.due_date).toLocaleDateString('en-US', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' })}
                      </span>
                    </div>
                  )}
                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Merge Request</h3>
                    {selectedTask.gitlab_mr_url ? (
                      <a href={selectedTask.gitlab_mr_url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '14px', color: '#0284c7', textDecoration: 'underline', cursor: 'pointer', wordBreak: 'break-all' }}>
                        {selectedTask.gitlab_mr_url}
                      </a>
                    ) : (
                      <span style={{ fontSize: '14px', color: '#9ca3af', fontStyle: 'italic' }}>No merge request linked</span>
                    )}
                  </div>
                </div>
                <div>
                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>Assigned To</h3>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: selectedTask.assigned_to && projectMembers[selectedTask.assigned_to] ? '#3b82f6' : '#d1d5db', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: '12px', fontWeight: '600' }}>
                        {selectedTask.assigned_to && projectMembers[selectedTask.assigned_to] ? (projectMembers[selectedTask.assigned_to]?.name?.[0]?.toUpperCase() || projectMembers[selectedTask.assigned_to]?.email?.[0]?.toUpperCase()) : '?'}
                      </div>
                      <span style={{ fontSize: '14px', color: '#374151' }}>{getUserName(selectedTask.assigned_to) || 'Unassigned'}</span>
                    </div>
                  </div>
                  <div style={{ marginBottom: '16px', flex: 1 }}>
                    <h3 style={{ fontSize: '14px', fontWeight: '700', color: '#1f2937', marginBottom: '12px', textTransform: 'uppercase' }}>Comments ({(comments.get(selectedTask.id) || []).length})</h3>
                    <button onClick={() => { setShowDetailModal(false); setShowCommentsModal(true); setNewCommentContent(''); setEditingComment(null); }} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: '14px', fontWeight: '600', padding: 0 }}>
                      ... {(comments.get(selectedTask.id) || []).length} {(comments.get(selectedTask.id) || []).length === 1 ? 'comment' : 'comments'}
                    </button>
                  </div>
                  {getIssueCountForTask(selectedTask.id) > 0 && (
                    <div style={{ marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>GitLab Issues</h3>
                      <button onClick={() => { setShowDetailModal(false); navigate(`/projects/${projectId}/gitlab/issues`); }} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: '14px', fontWeight: '600', padding: 0 }}>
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
        <div className="modal-overlay" onClick={() => { setShowCommentsModal(false); setNewCommentContent(''); setEditingComment(null); }}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '950px', maxHeight: '85vh', overflowY: 'auto', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', height: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '12px', flexShrink: 0 }}>
                <h2 style={{ margin: 0, fontSize: '18px' }}>Comments - {selectedTask.title}</h2>
                <button onClick={() => { setShowCommentsModal(false); setNewCommentContent(''); setEditingComment(null); }} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}>×</button>
              </div>

              {!editingComment || editingComment.replyTo ? (
                <div style={{ marginBottom: '20px', flex: 1, overflowY: 'auto', minHeight: 0 }}>
                  {(comments.get(selectedTask.id) || []).length === 0 ? (
                    <div style={{ textAlign: 'center', color: '#999', padding: '20px' }}>No comments yet</div>
                  ) : (
                    (comments.get(selectedTask.id) || [])
                      .filter((comment) => !comment.reply_to) // Only show top-level comments
                      .map((comment) => (
                        <div key={comment.id}>
                          {/* Main comment */}
                          <div style={{ background: '#f8fafc', padding: '14px', borderRadius: '6px', marginBottom: '8px', borderLeft: '3px solid #3b82f6' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '8px' }}>
                              <strong style={{ fontSize: '14px', color: '#0c4a6e' }}>{getCommentAuthorName(comment.user_id, comment.authorName)}</strong>
                              <div style={{ display: 'flex', gap: '12px' }}>
                                <button onClick={() => setEditingComment({ ...comment })} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', color: '#3b82f6', fontWeight: '600', padding: 0 }}>Edit</button>
                                <button onClick={() => handleDeleteComment(comment.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', color: '#ef4444', fontWeight: '600', padding: 0 }}>Delete</button>
                              </div>
                            </div>
                            <p style={{ margin: '6px 0', fontSize: '14px', color: '#333', lineHeight: '1.5' }}>{comment.content}</p>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '11px' }}>
                              <span style={{ color: '#999' }}>{new Date(comment.created_at).toLocaleDateString('en-US')} {new Date(comment.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                              <button onClick={() => setEditingComment({ id: comment.id, replyTo: comment.id })} style={{ background: 'none', border: 'none', color: '#0284c7', cursor: 'pointer', fontWeight: '600', fontSize: '11px', padding: 0 }}>Reply</button>
                            </div>
                          </div>

                          {/* Replies to this comment */}
                          {comment.replies && comment.replies.length > 0 && (
                            <div style={{ marginLeft: '20px', marginBottom: '12px' }}>
                              {comment.replies.map((reply) => (
                                <div key={reply.id} style={{ background: '#f0f9ff', padding: '12px', borderRadius: '4px', marginBottom: '8px', borderLeft: '2px solid #0ea5e9', fontSize: '13px' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
                                    <strong style={{ color: '#0369a1' }}>{getCommentAuthorName(reply.user_id, reply.authorName)}</strong>
                                    <div style={{ display: 'flex', gap: '10px' }}>
                                      <button onClick={() => setEditingComment({ ...reply })} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: '#3b82f6', fontWeight: '600', padding: 0 }}>Edit</button>
                                      <button onClick={() => handleDeleteComment(reply.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '11px', color: '#ef4444', fontWeight: '600', padding: 0 }}>Delete</button>
                                    </div>
                                  </div>
                                  <p style={{ margin: '4px 0', fontSize: '13px', color: '#1f2937', lineHeight: '1.4' }}>{reply.content}</p>
                                  <span style={{ color: '#999', fontSize: '10px' }}>{new Date(reply.created_at).toLocaleDateString('en-US')} {new Date(reply.created_at).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                  )}
                </div>
              ) : (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', color: '#999', textAlign: 'center' }}>
                  <p style={{ fontSize: '14px' }}>Editing comment...</p>
                </div>
              )}

              {editingComment && !editingComment.replyTo && (
                <div style={{ borderTop: '1px solid #e5e7eb', paddingTop: '16px', marginBottom: '0', flexShrink: 0 }}>
                  <h3 style={{ fontSize: '14px', marginBottom: '12px', marginTop: 0 }}>Edit Comment</h3>
                  <textarea className="input-field" value={editingComment.content || ''} onChange={(e) => setEditingComment({ ...editingComment, content: e.target.value })} rows={4} style={{ width: '100%', marginBottom: '12px', fontSize: '14px' }} />
                  <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
                    <button className="btn btn-secondary" onClick={() => setEditingComment(null)}>Cancel</button>
                    <button className="btn btn-primary" onClick={handleUpdateComment}>Save Changes</button>
                  </div>
                </div>
              )}

              <div style={{ marginTop: editingComment && !editingComment.replyTo ? 0 : '16px', paddingTop: editingComment && !editingComment.replyTo ? 0 : '16px', borderTop: editingComment && !editingComment.replyTo ? 'none' : '1px solid #e5e7eb', flexShrink: 0 }}>
                {editingComment?.replyTo ? (
                  <div style={{ marginBottom: '12px' }}>
                    <p style={{ fontSize: '12px', color: '#6b7280', marginBottom: '8px' }}>Replying to comment from {getCommentAuthorName(
                      (comments.get(selectedTask.id) || []).find((c) => c.id === editingComment.replyTo)?.user_id || 0,
                      (comments.get(selectedTask.id) || []).find((c) => c.id === editingComment.replyTo)?.authorName
                    )}...</p>
                    <textarea placeholder="Write your reply..." value={editingComment.content || ''} onChange={(e) => setEditingComment({ ...editingComment, content: e.target.value })} style={{ width: '100%', padding: '10px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px', fontFamily: 'inherit', minHeight: '60px', marginBottom: '8px' }} />
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button onClick={async () => { if (editingComment.content?.trim()) { await handleAddComment(selectedTask.id, editingComment.content, editingComment.replyTo); setEditingComment(null); } }} className="btn btn-primary" style={{ fontSize: '13px', padding: '6px 12px' }}>Send Reply</button>
                      <button onClick={() => setEditingComment(null)} className="btn btn-secondary" style={{ fontSize: '13px', padding: '6px 12px' }}>Cancel</button>
                    </div>
                  </div>
                ) : (
                  !editingComment && (
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <textarea className="input-field comment-input" placeholder="Add a comment..." value={newCommentContent} onChange={(e) => setNewCommentContent(e.target.value)} style={{ flex: 1, padding: '10px', borderRadius: '6px', border: '1px solid #d1d5db', fontSize: '13px' }} />
                      <button onClick={() => { if (newCommentContent?.trim()) { handleAddComment(selectedTask.id, newCommentContent); setNewCommentContent(''); } }} className="btn btn-primary" style={{ padding: '8px 14px', whiteSpace: 'nowrap' }}>Post</button>
                    </div>
                  )
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* EDIT TASK MODAL */}
      {showEditModal && editingTask && selectedTask && (
        <div className="modal-overlay" onClick={() => {
          setShowEditModal(false);
          setShowDetailModal(true);
        }}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '600px', maxHeight: '90vh', overflowY: 'auto' }}
          >
            <div style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '20px' }}>
                <h2 style={{ margin: 0, fontSize: '18px' }}>Edit Task</h2>
                <button onClick={() => {
                  setShowEditModal(false);
                  setShowDetailModal(true);
                }} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}>×</button>
              </div>

              <div style={{ display: 'grid', gap: '16px' }}>
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Title</label>
                  <input className="input-field" value={editingTask.title} onChange={(e) => setEditingTask({ ...editingTask, title: e.target.value })} style={{ width: '100%' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Description</label>
                  <textarea className="input-field" value={editingTask.description || ''} onChange={(e) => setEditingTask({ ...editingTask, description: e.target.value })} rows={3} style={{ width: '100%' }} />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '12px' }}>
                  <div>
                    <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Priority</label>
                    <select className="input-field" value={editingTask.priority} onChange={(e) => setEditingTask({ ...editingTask, priority: e.target.value })} style={{ width: '100%' }}>
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="CRITICAL">Critical</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Due Date</label>
                  <input type="date" className="input-field" value={editingTask.due_date || ''} onChange={(e) => setEditingTask({ ...editingTask, due_date: e.target.value })} style={{ width: '100%' }} />
                </div>
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Merge Request Link</label>
                  <input 
                    className="input-field" 
                    placeholder="https://gitlab.com/repo/merge_requests/123" 
                    value={editingTask.gitlab_mr_url || ''} 
                    onChange={(e) => setEditingTask({ ...editingTask, gitlab_mr_url: e.target.value })} 
                    disabled={editingTask.assigned_to !== currentUserId}
                    title={editingTask.assigned_to !== currentUserId ? 'Only the assigned user can edit the merge request link' : ''}
                    style={{ width: '100%', opacity: editingTask.assigned_to !== currentUserId ? 0.6 : 1, cursor: editingTask.assigned_to !== currentUserId ? 'not-allowed' : 'text' }} 
                  />
                </div>
                <div>
                  <label style={{ fontSize: '12px', display: 'block', marginBottom: '6px', fontWeight: '600' }}>Assigned To</label>
                  {/* Only OWNER, MENTOR, or current assignee can change assigned person */}
                  <select 
                    className="input-field" 
                    value={editingTask.assigned_to || ''} 
                    onChange={(e) => setEditingTask({ ...editingTask, assigned_to: e.target.value ? Number(e.target.value) : undefined })} 
                    disabled={currentUserRole === 'developer' && editingTask.assigned_to !== currentUserId}
                    title={currentUserRole === 'developer' && editingTask.assigned_to !== currentUserId ? 'Only owner, mentor, or currently assigned person can change assignment' : ''}
                    style={{ width: '100%', opacity: currentUserRole === 'developer' && editingTask.assigned_to !== currentUserId ? 0.6 : 1, cursor: currentUserRole === 'developer' && editingTask.assigned_to !== currentUserId ? 'not-allowed' : 'pointer' }}
                  >
                    <option value="">Unassigned</option>
                    {Object.entries(projectMembers).sort(([, a], [, b]) => (a.name || a.email || '').localeCompare(b.name || b.email || '')).map(([userId, user]) => (
                      <option key={userId} value={userId}>{user.name || user.email || `User #${userId}`}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', marginTop: '24px', justifyContent: 'flex-end' }}>
                <button onClick={() => handleDeleteTask(selectedTask.id)} className="btn btn-secondary" style={{ color: '#b91c1c', marginRight: 'auto' }}>Delete Task</button>
                <button onClick={() => {
                  setShowEditModal(false);
                  setShowDetailModal(true);
                }} className="btn btn-secondary">Cancel</button>
                <button onClick={handleSaveTask} className="btn btn-primary">Save Changes</button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CALENDAR DATE TASKS MODAL */}
      {showDateModal && selectedDateForModal && (
        <div className="modal-overlay" onClick={() => setShowDateModal(false)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '900px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div style={{ padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '700' }}>
                  Tasks for {selectedDateForModal.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                </h2>
                <button onClick={() => setShowDateModal(false)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}>×</button>
              </div>

              <div style={{ display: 'grid', gap: '12px' }}>
                {selectedDateTasks.map((task) => (
                  <div 
                    key={task.id} 
                    onClick={() => { 
                      setSelectedTask(task); 
                      setTaskOpenedFromDateModal(true);
                      setShowDateModal(false); 
                      setShowDetailModal(true); 
                    }}
                    style={{
                      padding: '16px',
                      borderRadius: '8px',
                      backgroundColor: '#f9fafb',
                      border: '1px solid #e5e7eb',
                      cursor: 'pointer',
                      transition: 'all 0.2s',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center'
                    }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLDivElement).style.backgroundColor = '#f3f4f6'; (e.currentTarget as HTMLDivElement).style.boxShadow = '0 2px 8px rgba(0,0,0,0.1)'; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLDivElement).style.backgroundColor = '#f9fafb'; (e.currentTarget as HTMLDivElement).style.boxShadow = 'none'; }}
                  >
                    <div style={{ flex: 1 }}>
                      <h3 style={{ margin: '0 0 8px 0', fontSize: '15px', fontWeight: '600', color: '#111111' }}>{task.title}</h3>
                      <div style={{ display: 'flex', gap: '16px', fontSize: '13px', color: '#6b7280' }}>
                        <span>#{task.id}</span>
                        <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '4px', backgroundColor: STATUS_COLUMN_COLORS[task.status] + '20', color: STATUS_COLUMN_COLORS[task.status], fontWeight: '500' }}>
                          {STATUS_LABELS[task.status]}
                        </span>
                        <span style={{ display: 'inline-block', padding: '2px 8px', borderRadius: '4px', backgroundColor: PRIORITY_COLORS[task.priority] + '20', color: PRIORITY_COLORS[task.priority], fontWeight: '500' }}>
                          {task.priority}
                        </span>
                        {task.assigned_to && projectMembers[task.assigned_to] && (
                          <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <div style={{ width: '20px', height: '20px', borderRadius: '50%', backgroundColor: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: '11px', fontWeight: '600' }}>
                              {projectMembers[task.assigned_to]?.name?.[0]?.toUpperCase() || projectMembers[task.assigned_to]?.email?.[0]?.toUpperCase()}
                            </div>
                            {getUserName(task.assigned_to)}
                          </span>
                        )}
                      </div>
                    </div>
                    {task.description && (
                      <div style={{ fontSize: '12px', color: '#9ca3af', marginLeft: '16px', maxWidth: '300px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {task.description}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

