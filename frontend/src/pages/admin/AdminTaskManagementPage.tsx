import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AdminBreadcrumb } from '../../components/admin/AdminBreadcrumb';
import { adminTaskService, adminCommentService } from '../../services/adminTask.service';
import { gitlabService } from '../../services/gitlab.service';
import { teamService } from '../../services/team.service';
import { sprintService } from '../../services/sprint.service';
import { userService } from '../../services/user.service';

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
  comments?: any[];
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

const STATUS_COLUMN_COLORS: Record<string, string> = {
  NOT_STARTED: '#9ca3af',
  IN_PROGRESS: '#0284c7',
  IN_CODE_REVIEW: '#f97316',
  IN_TEST: '#a855f7',
  READY_FOR_DEMO: '#06b6d4',
  DONE: '#10b981',
};

const PRIORITY_COLORS: Record<string, string> = {
  LOW: '#10b981',
  MEDIUM: '#f59e0b',
  HIGH: '#ef4444',
  CRITICAL: '#991b1b',
};

export const AdminTaskManagementPage = () => {
  const { projectId, sprintId } = useParams();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [comments, setComments] = useState<Map<number, Comment[]>>(new Map());
  const [issues, setIssues] = useState<any[]>([]);
  const [projectMembers, setProjectMembers] = useState<UserMap>({});
  const [initialShowLoading, setInitialShowLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showKanban, setShowKanban] = useState(true);
  const [showCalendar, setShowCalendar] = useState(false);
  const [calendarDate, setCalendarDate] = useState<Date>(new Date());
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [editingTask, setEditingTask] = useState<any>(null);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingComment, setEditingComment] = useState<any>(null);
  const [showCommentsModal, setShowCommentsModal] = useState(false);
  const [draggedTaskId, setDraggedTaskId] = useState<number | null>(null);
  const [draggedTaskSourceStatus, setDraggedTaskSourceStatus] = useState<string>('');
  const [selectedDateTasks, setSelectedDateTasks] = useState<Task[]>([]);
  const [selectedDateForModal, setSelectedDateForModal] = useState<Date | null>(null);
  const [showDateModal, setShowDateModal] = useState(false);
  const [taskOpenedFromDateModal, setTaskOpenedFromDateModal] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'error' | 'info'; message: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ open: boolean; message: string; onConfirm: () => void } | null>(null);

  const showToast = (message: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToast({ message, type });
    window.setTimeout(() => setToast(null), 3000);
  };

  const showConfirm = (message: string, onConfirm: () => void) => {
    setConfirmDialog({ open: true, message, onConfirm });
  };

  const getUserName = (userId?: number): string => {
    if (!userId) return 'Unassigned';
    if (projectMembers[userId]?.name) return projectMembers[userId].name;
    if (projectMembers[userId]?.email) return projectMembers[userId].email as string;
    return `User #${userId}`;
  };

  const getCommentAuthorName = (userId: number, authorName?: string): string => {
    if (projectMembers[userId]?.name) {
      return projectMembers[userId].name;
    }
    return authorName || `User #${userId}`;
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

  const loadTasks = useCallback(async () => {
    if (!projectId || !sprintId) return;
    try {
      setLoading(true);
      setError(null);
      
      const memberMap: UserMap = {};

      const sprintRes = await sprintService.getById(Number(sprintId)) as any;
      const teamId = sprintRes?.data?.team_id;

      if (teamId) {
        try {
          const membersRes = await teamService.getTeamMembers(Number(projectId), Number(teamId));
          const teamMembers = Array.isArray(membersRes) ? membersRes : [];

          teamMembers.forEach((member: any) => {
            const userId = member.user_id ?? member.user?.id;
            if (!userId) return;

            memberMap[userId] = {
              id: userId,
              name: member.user?.full_name || member.full_name || member.name,
              email: member.user?.email || member.email,
            };
          });
        } catch (err) {
          console.warn('Warning: Could not load team members, will load user profiles on demand:', err);
        }
      }

      const response = await adminTaskService.getBySprint(Number(sprintId));
      const tasksData = (response.data || []) as Task[];

      // Collect all unique assigned_to user IDs
      const assignedUserIds = new Set<number>();
      tasksData.forEach((task) => {
        if (task.assigned_to && !memberMap[task.assigned_to]) {
          assignedUserIds.add(task.assigned_to);
        }
      });

      // Load user profiles for assigned users not in team
      const userIdsToLoad = Array.from(assignedUserIds);
      const updatedMemberMap = { ...memberMap };

      for (const userId of userIdsToLoad) {
        try {
          const userProfile = await userService.getUserProfileById(userId);
          if (userProfile?.user) {
            updatedMemberMap[userId] = {
              id: userId,
              name: userProfile.user.full_name,
              email: userProfile.user.email,
            };
          }
        } catch (err) {
          console.error(`Error loading user ${userId}:`, err);
        }
      }

      setProjectMembers(updatedMemberMap);

      // Load comments and issues for each task
      const enhancedTasks = await Promise.all(
        tasksData.map(async (task: Task) => {
          try {
            const commentsRes = await adminCommentService.getByTask(task.id);
            const taskComments = Array.isArray(commentsRes.data) ? commentsRes.data : [];
            
            const issuesRes = await gitlabService.getIssues(Number(projectId)) as any;
            const issuesArray = Array.isArray(issuesRes) ? issuesRes : issuesRes?.data || [];
            const taskIssues = issuesArray.filter((i: any) => i.task_id === task.id);

            return { ...task, comments: taskComments, gitlab_issues: taskIssues };
          } catch (err) {
            console.error(`Error loading data for task ${task.id}:`, err);
            return { ...task, comments: [], gitlab_issues: [] };
          }
        })
      );

      setTasks(enhancedTasks);

      // Load comments map
      const commentsMap = new Map<number, Comment[]>();
      for (const task of enhancedTasks) {
        commentsMap.set(task.id, task.comments || []);
      }
      setComments(commentsMap);

      // Load issues
      const issuesRes = await gitlabService.getIssues(Number(projectId)) as any;
      const issuesArray = Array.isArray(issuesRes) ? issuesRes : issuesRes?.data || [];
      setIssues(issuesArray);

    } catch (err: unknown) {
      setError('Unable to load tasks');
      console.error('Load tasks error:', err);
    } finally {
      setLoading(false);
      setInitialShowLoading(false);
    }
  }, [projectId, sprintId]);

  useEffect(() => {
    void loadTasks();
  }, [loadTasks]);

  const tasksByStatus = useMemo(() => {
    const grouped: Record<string, Task[]> = {};
    STATUS_COLUMNS.forEach((status) => {
      grouped[status] = tasks.filter((t) => t.status === status);
    });
    return grouped;
  }, [tasks]);

  const handleDeleteComment = async (commentId: number) => {
    showConfirm('Delete comment?', async () => {
      try {
        await adminCommentService.delete(commentId);
        const newComments = new Map(comments);
        for (const [taskId, taskComments] of newComments.entries()) {
          newComments.set(taskId, taskComments.filter((c) => c.id !== commentId));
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

  const handleUpdateComment = async () => {
    if (!editingComment.content?.trim()) {
      showToast('Comment content is required', 'error');
      return;
    }

    try {
      await adminCommentService.update(editingComment.id, editingComment.content.trim());
      const taskId = selectedTask?.id;
      if (taskId) {
        const commentsRes = await adminCommentService.getByTask(taskId) as any;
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

  const handleAddComment = async (taskId: number, content: string, replyToCommentId?: number) => {
    if (!content.trim()) {
      showToast('Comment is required', 'error');
      return;
    }

    try {
      const commentData: any = { task_id: taskId, content };
      if (replyToCommentId) commentData.reply_to = replyToCommentId;

      await adminCommentService.create(commentData);
      const commentsRes = await adminCommentService.getByTask(taskId) as any;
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

  const handleDropTask = (sourceStatus: string, targetStatus: string, taskId: number) => {
    // For admin view, just update the state without API call
    if (sourceStatus !== targetStatus) {
      const updatedTasks = tasks.map(t => 
        t.id === taskId ? { ...t, status: targetStatus } : t
      );
      setTasks(updatedTasks);
      if (selectedTask?.id === taskId) {
        setSelectedTask({ ...selectedTask, status: targetStatus });
      }
    }
    setDraggedTaskId(null);
  };

  return (
    <>
      <AdminBreadcrumb />
      
      <section className="admin-section-page admin-tasks-page">
        <header className="admin-sprints-hero">
          <div className="admin-sprints-hero__copy">
            <h2>Sprint Tasks</h2>
            <div className="admin-sprints-hero__badges">
              <span className="admin-sprints-hero__badge admin-sprints-hero__badge--soft">
                {tasks.filter((t) => t.status === 'DONE').length} completed
              </span>
              <span className="admin-sprints-hero__badge admin-sprints-hero__badge--soft">
                {tasks.filter((t) => t.status !== 'DONE').length} remaining
              </span>
            </div>
          </div>

          <div className="admin-sprints-kpis admin-sprints-kpis--in-hero">
            <article className="admin-sprint-kpi admin-sprint-kpi--total">
              <span>Total Tasks</span>
              <strong>{tasks.length}</strong>
              <small>All tasks</small>
            </article>
            <article className="admin-sprint-kpi admin-sprint-kpi--active">
              <span>Completed</span>
              <strong>{tasks.filter((t) => t.status === 'DONE').length}</strong>
              <small>Finished tasks</small>
            </article>
            <article className="admin-sprint-kpi admin-sprint-kpi--completed">
              <span>In Progress</span>
              <strong>{tasks.filter((t) => ['IN_PROGRESS', 'IN_CODE_REVIEW', 'IN_TEST'].includes(t.status)).length}</strong>
              <small>Currently working</small>
            </article>
            <article className="admin-sprint-kpi admin-sprint-kpi--tasks">
              <span>Not Started</span>
              <strong>{tasks.filter((t) => t.status === 'NOT_STARTED').length}</strong>
              <small>Planned tasks</small>
            </article>
          </div>
        </header>

        <article className="admin-sprints-workbench">
          <div className="admin-sprints-workbench__toolbar">
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <button onClick={() => { setShowKanban(true); setShowCalendar(false); }} className={`btn ${showKanban ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '6px 12px', fontSize: '14px' }}>Board</button>
              <button onClick={() => { setShowCalendar(true); setShowKanban(false); }} className={`btn ${showCalendar ? 'btn-primary' : 'btn-secondary'}`} style={{ padding: '6px 12px', fontSize: '14px' }}>Calendar</button>
            </div>
          </div>

          {loading ? (
            <div className="admin-sprints-table-shell">
              <div className="table-responsive">
                <div style={{ padding: '40px', textAlign: 'center', color: '#9ca3af' }}>
                  <p style={{ margin: 0, fontSize: '14px' }}>Loading tasks...</p>
                </div>
              </div>
            </div>
          ) : error ? (
            <div className="admin-sprints-empty admin-sprints-empty--error">
              <p>{error}</p>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadTasks()}>
                Retry
              </button>
            </div>
          ) : tasks.length === 0 ? (
            <div className="admin-sprints-empty">
              <h3>No tasks found</h3>
              <p>Try adjusting your filters or view to see more results.</p>
            </div>
          ) : (
            <>
              {/* KANBAN BOARD */}
              {showKanban && (
                <div style={{ flex: 1, backgroundColor: '#f6f7f9', display: 'flex', overflowX: 'auto', overflowY: 'visible', padding: '20px', gap: '16px', alignItems: 'stretch', scrollBehavior: 'smooth', width: '100%', minHeight: 0 }}>
                  <div style={{ display: 'flex', flexDirection: 'row', gap: '12px', width: 'fit-content', alignItems: 'stretch' }}>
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
                          height: 'calc(100vh - 280px)',
                          maxHeight: 'calc(100vh - 280px)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '10px',
                          borderRadius: '8px',
                          padding: '10px',
                          backgroundColor: 'transparent',
                          transition: 'background-color 150ms ease-in-out',
                          overflow: 'hidden',
                        }}
                        onDragOver={(e) => { e.preventDefault(); }}
                        onDragLeave={(e) => { }}
                        onDrop={(e) => { e.preventDefault(); }}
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
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', flex: 1, overflow: 'auto', paddingRight: '4px', minHeight: 0 }}>
                          {tasksInColumn.length === 0 ? (
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flex: 1, minHeight: '200px', color: '#b3b8bf', fontSize: '13px', fontWeight: '500', textAlign: 'center' }}>
                              No tasks
                            </div>
                          ) : (
                            tasksInColumn.map((task) => {
                              return (
                                <div
                                  key={task.id}
                                  draggable={false}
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
                                    cursor: 'pointer',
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
                                    {task.assigned_to ? (
                                      <>
                                        <div style={{ width: '24px', height: '24px', borderRadius: '50%', backgroundColor: '#3b82f6', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ffffff', fontSize: '10px', fontWeight: '700', flexShrink: 0 }}>
                                          {(projectMembers[task.assigned_to]?.name?.[0] || projectMembers[task.assigned_to]?.email?.[0] || '?').toUpperCase()}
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
            </>
          )}
        </article>

        {/* TOAST */}
        {toast && <div className={`app-toast app-toast--${toast.type}`}>{toast.message}</div>}

        {/* CONFIRM DIALOG */}
        {confirmDialog?.open && (
          <div className="modal-overlay" onClick={() => setConfirmDialog(null)}>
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
                <button onClick={() => { 
                  setShowDetailModal(false);
                  if (taskOpenedFromDateModal) {
                    setShowDateModal(true);
                    setTaskOpenedFromDateModal(false);
                  }
                }} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#999' }}>×</button>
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
                    <button onClick={() => { setShowDetailModal(false); setShowCommentsModal(true); }} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: '14px', fontWeight: '600', padding: 0 }}>
                      ... {(comments.get(selectedTask.id) || []).length} {(comments.get(selectedTask.id) || []).length === 1 ? 'comment' : 'comments'}
                    </button>
                  </div>
                  {getIssueCountForTask(selectedTask.id) > 0 && (
                    <div style={{ marginBottom: '16px' }}>
                      <h3 style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', marginBottom: '8px', textTransform: 'uppercase' }}>GitLab Issues</h3>
                      <button onClick={() => { setShowDetailModal(false); }} style={{ background: 'none', border: 'none', color: '#3b82f6', cursor: 'pointer', fontSize: '14px', fontWeight: '600', padding: 0 }}>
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

      {/* TOAST */}
      {toast && <div className={`app-toast app-toast--${toast.type}`}>{toast.message}</div>}

      {/* CONFIRM DIALOG */}
      {confirmDialog?.open && (
        <div className="modal-overlay" onClick={() => setConfirmDialog(null)}>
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
    </section>
    </>
  );
};
