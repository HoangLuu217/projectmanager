import { useEffect, useMemo, useState, type DragEvent, memo, useCallback } from 'react';
import { taskService } from '../../services/task.service';
import { permissionService } from '../../services/permission.service';
import TaskModal from './TaskModal';

const columns = [
  { key: 'NOT_STARTED', label: 'To Do' },
  { key: 'IN_PROGRESS', label: 'In Progress' },
  { key: 'IN_CODE_REVIEW', label: 'Code Review' },
  { key: 'IN_TEST', label: 'Testing' },
  { key: 'DONE', label: 'Done' },
];

//  Memoized TaskCard component to prevent unnecessary re-renders
const TaskCard = memo(({
  task,
  isEditingTaskId,
  editingTaskTitle,
  draggingTaskId,
  isColumnLocked,
  onSelect,
  onDragStart,
  onDragEnd,
  onDelete,
  onStartEditing,
  onCancelEditing,
  onSaveEditing,
  onEditTitleChange
}: {
  task: any;
  isEditingTaskId: boolean;
  editingTaskTitle: string;
  draggingTaskId: number | null;
  isColumnLocked: boolean;
  onSelect: (task: any) => void;
  onDragStart: (e: DragEvent<HTMLDivElement>, task: any) => void;
  onDragEnd: () => void;
  onDelete: (taskId: number) => void;
  onStartEditing: (task: any) => void;
  onCancelEditing: () => void;
  onSaveEditing: (taskId: number) => void;
  onEditTitleChange: (title: string) => void;
}) => {
  return (
    <div
      className={`notification-card cursor-pointer ${draggingTaskId === task.id ? 'dragging' : ''}`}
      draggable={!isColumnLocked}
      onClick={() => onSelect(task)}
      onDragStart={(e) => onDragStart(e, task)}
      onDragEnd={onDragEnd}
    >
      <div className="flex-1">
        {isEditingTaskId ? (
          <input
            className="input-field"
            value={editingTaskTitle}
            onChange={(e) => onEditTitleChange(e.target.value)}
            onBlur={() => onSaveEditing(task.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') onSaveEditing(task.id);
              if (e.key === 'Escape') onCancelEditing();
            }}
            autoFocus
          />
        ) : (
          <h4
            onDoubleClick={(e) => {
              e.stopPropagation();
              if (!isColumnLocked) onStartEditing(task);
            }}
          >
            {task.title}
          </h4>
        )}
        <div className="flex items-center justify-between mt-2">
          <span className="muted text-xs">#{task.id}</span>
          {/* Priority badge */}
          <span className={`text-xs px-2 py-1 rounded font-medium ${
            task.priority === 'CRITICAL' ? 'bg-red-100 text-red-700' :
            task.priority === 'HIGH' ? 'bg-orange-100 text-orange-700' :
            task.priority === 'MEDIUM' ? 'bg-yellow-100 text-yellow-700' :
            'bg-gray-100 text-gray-700'
          }`}>
            {task.priority?.slice(0, 1) || 'M'}
          </span>
        </div>

        {/* Primary Assignee - No Avatar */}
        {task.assigned_to_user && (
          <div className="mt-2 pt-2 border-t border-gray-200">
            <p className="text-xs text-gray-600">
              👤 <span className="font-medium text-gray-700">{task.assigned_to_user?.full_name}</span>
            </p>
          </div>
        )}
      </div>

      {/* ACTIONS */}
      <div className="flex gap-2 absolute top-2 right-2">
        <button
          className="icon-button danger opacity-0 group-hover:opacity-100 transition"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(task.id);
          }}
          title="Delete task"
        >
          🗑
        </button>
      </div>
    </div>
  );
}, (prevProps, nextProps) => {
  // Custom comparison: only re-render if task content or state truly changed
  return (
    prevProps.task.id === nextProps.task.id &&
    prevProps.task.title === nextProps.task.title &&
    prevProps.task.priority === nextProps.task.priority &&
    prevProps.task.assigned_to_user?.id === nextProps.task.assigned_to_user?.id &&
    prevProps.isEditingTaskId === nextProps.isEditingTaskId &&
    prevProps.draggingTaskId === nextProps.draggingTaskId &&
    prevProps.isColumnLocked === nextProps.isColumnLocked
  );
});

export default function TaskBoard({ sprintId, projectId }: { sprintId: number; projectId?: number }) {
  const [tasks, setTasks] = useState<any[]>([]);
  const [selectedTask, setSelectedTask] = useState<any>(null);
  const [newTitle, setNewTitle] = useState('');
  const [draggingTaskId, setDraggingTaskId] = useState<number | null>(null);
  const [hoverStatus, setHoverStatus] = useState<string | null>(null);
  const [lockedColumns, setLockedColumns] = useState<Record<string, boolean>>({});
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editingTaskTitle, setEditingTaskTitle] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const showConfirm = (message: string, onConfirm: () => void) => {
    setConfirmDialog({ message, onConfirm });
  };

  const tasksByStatus = useMemo(() => {
    return columns.reduce((acc, col) => {
      acc[col.key] = tasks.filter((t) => t.status === col.key);
      return acc;
    }, {} as Record<string, any[]>);
  }, [tasks]);

  // ================= LOAD =================
  const loadTasks = async () => {
    try {
      const res = await taskService.getBySprint(sprintId);
      const taskList = res.data || [];
      setTasks(taskList);
    } catch (err) {
      console.error('Failed to load tasks:', err);
      showToast('Unable to load tasks. Please reload.', 'error');
    }
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, task: any) => {
    setDraggingTaskId(task.id);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', String(task.id));
  };

  const handleDragEnd = () => {
    setDraggingTaskId(null);
    setHoverStatus(null);
  };

  const toggleColumnLock = (status: string) => {
    setLockedColumns((prev) => ({
      ...prev,
      [status]: !prev[status],
    }));
  };

  const startEditingTask = (task: any) => {
    setEditingTaskId(task.id);
    setEditingTaskTitle(task.title);
  };

  const cancelEditingTask = () => {
    setEditingTaskId(null);
    setEditingTaskTitle('');
  };

  const saveEditingTask = async (id: number) => {
    const newTitle = editingTaskTitle.trim();
    if (!newTitle) {
      showToast('Task title cannot be empty', 'error');
      return;
    }

    try {
      await taskService.update(id, { title: newTitle });
      await loadTasks();
      cancelEditingTask();
      showToast('Task updated successfully', 'success');
    } catch (err) {
      console.error('Update task title failed:', err);
      showToast('Update failed', 'error');
    }
  };

  const handleDrop = async (status: string) => {
    if (!draggingTaskId) return;

    const task = tasks.find((item) => item.id === draggingTaskId);
    if (!task || task.status === status) return;

    try {
      await taskService.changeStatus(task.id, status);
      loadTasks();
      showToast('Task moved successfully', 'success');
    } catch (err) {
      console.error('Failed to change status:', err);
      showToast('Unable to move task', 'error');
    } finally {
      handleDragEnd();
    }
  };

  useEffect(() => {
    if (sprintId) loadTasks();
    if (projectId) loadPermissions();
  }, [sprintId, projectId]);

  const loadPermissions = async () => {
    if (!projectId) return;
    try {
      const perms = await permissionService.getMyPermissions(projectId);
      setPermissions(perms);
    } catch (err) {
      console.error('Failed to load permissions:', err);
      setPermissions([]);
    }
  };

  // ================= CREATE =================
  const handleCreate = async () => {
    const title = newTitle.trim();
    if (!title) return;

    if (!permissionService.canCreateTask(permissions)) {
      showToast('Bạn không có quyền tạo task', 'error');
      return;
    }

    if (!projectId) {
      showToast('Project ID not available', 'error');
      return;
    }

    try {
      await taskService.create({
        title,
        sprint_id: sprintId,
        project_id: projectId,
      });

      setNewTitle('');
      loadTasks();
      showToast('Task created successfully', 'success');
    } catch (err: any) {
      console.error('Create failed:', err);
      const backendMsg = err?.response?.data?.message || 'Create failed';
      showToast(`Create failed: ${backendMsg}`, 'error');
    }
  };

  const handleDelete = async (id: number) => {
    if (!permissionService.canDeleteTask(permissions)) {
      showToast('Bạn không có quyền xóa task', 'error');
      return;
    }

    showConfirm('Delete this task?', async () => {
      try {
        await taskService.delete(id);
        loadTasks();
        showToast('Task deleted', 'success');
        setConfirmDialog(null);
      } catch (err) {
        console.error(err);
        showToast('Delete failed', 'error');
      }
    });
  };

  // ================= CHANGE STATUS =================
  const handleChangeStatus = async (id: number, status: string) => {
    try {
      await taskService.changeStatus(id, status);
      loadTasks();
      showToast('Status updated', 'success');
    } catch (err) {
      console.error('Update status failed:', err);
      showToast('Update status failed', 'error');
    }
  };

  return (
    <div className="dashboard-section">
      {/* ===== CREATE ===== */}
      <div className="form-actions">
        <input
          className="input-field"
          placeholder="New task..."
          value={newTitle}
          maxLength={255}
          onChange={(e) => setNewTitle(e.target.value)}
          disabled={!permissionService.canCreateTask(permissions)}
        />
        <button 
          onClick={handleCreate} 
          className="btn btn-primary"
          disabled={!permissionService.canCreateTask(permissions)}
          title={!permissionService.canCreateTask(permissions) ? 'Bạn không có quyền tạo task' : 'Tạo task mới'}
        >
          Add
        </button>
      </div>

      {/* ===== BOARD ===== */}
      <div className="project-grid">
        {columns.map((col) => {
          const colTasks = tasksByStatus[col.key] || [];

          return (
            <div
              key={col.key}
              className={`project-card column-card ${hoverStatus === col.key ? 'drag-over' : ''} ${lockedColumns[col.key] ? 'column-locked' : ''}`}
              onDragOver={(e) => {
                e.preventDefault();
                setHoverStatus(col.key);
              }}
              onDragLeave={() => setHoverStatus(null)}
              onDrop={async (e) => {
                e.preventDefault();
                setHoverStatus(null);
                if (lockedColumns[col.key]) {
                  showToast('Column is locked', 'error');
                  return;
                }
                await handleDrop(col.key);
              }}
            >
              {/* HEADER */}
              <div className="project-card__header">
                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <h3>{col.label}</h3>
                  <button
                    className={`icon-button ${lockedColumns[col.key] ? 'danger' : 'secondary'}`}
                    title={lockedColumns[col.key] ? 'Unlock column' : 'Lock column'}
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleColumnLock(col.key);
                    }}
                  >
                    {lockedColumns[col.key] ? '🔒' : '🔓'}
                  </button>
                </div>
                <span className="status-pill">{colTasks.length}</span>
              </div>

              {/* TASK LIST */}
              <div className="notification-list">
                {colTasks.length === 0 ? (
                  <div className="empty-card">Add tasks to this column or drag one here</div>
                ) : (
                  colTasks.map((task) => (
                    <TaskCard
                      key={task.id}
                      task={task}
                      isEditingTaskId={editingTaskId === task.id}
                      editingTaskTitle={editingTaskTitle}
                      draggingTaskId={draggingTaskId}
                      isColumnLocked={lockedColumns[task.status] || false}
                      onSelect={setSelectedTask}
                      onDragStart={handleDragStart}
                      onDragEnd={handleDragEnd}
                      onDelete={handleDelete}
                      onStartEditing={startEditingTask}
                      onCancelEditing={cancelEditingTask}
                      onSaveEditing={saveEditingTask}
                      onEditTitleChange={setEditingTaskTitle}
                    />
                  ))
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ===== MODAL ===== */}
      {selectedTask && (
        <TaskModal
          task={selectedTask}
          onClose={() => setSelectedTask(null)}
        />
      )}

      {toast && (
        <div className={`toast-box toast-${toast.type}`}>
          {toast.message}
        </div>
      )}

      {confirmDialog && (
        <div className="modal-overlay" onClick={() => setConfirmDialog(null)}>
          <div className="notification-modal" onClick={(e) => e.stopPropagation()}>
            <p>{confirmDialog.message}</p>
            <div className="flex gap-2" style={{ marginTop: 12 }}>
              <button className="btn btn-primary" onClick={() => confirmDialog.onConfirm()}>
                Yes
              </button>
              <button className="btn btn-secondary" onClick={() => setConfirmDialog(null)}>
                No
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}