import { useEffect, useState } from 'react';
import { commentService } from '../../services/comment.service';
import { permissionService } from '../../services/permission.service';

const formatDate = (date: string) => {
  const d = new Date(date);
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const mins = Math.floor(diff / 60000);
  const hours = Math.floor(diff / 3600000);
  const days = Math.floor(diff / 86400000);
  
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days < 7) return `${days}d ago`;
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
};

const getPriorityColor = (priority: string) => {
  switch(priority) {
    case 'CRITICAL': return { bg: 'bg-red-100', text: 'text-red-700', label: 'Critical' };
    case 'HIGH': return { bg: 'bg-orange-100', text: 'text-orange-700', label: 'High' };
    case 'MEDIUM': return { bg: 'bg-yellow-100', text: 'text-yellow-700', label: 'Medium' };
    case 'LOW': return { bg: 'bg-green-100', text: 'text-green-700', label: 'Low' };
    default: return { bg: 'bg-gray-100', text: 'text-gray-700', label: 'Medium' };
  }
};

const getStatusColor = (status: string) => {
  switch(status) {
    case 'NOT_STARTED': return { bg: 'bg-gray-100', text: 'text-gray-700', label: '📋 To Do' };
    case 'IN_PROGRESS': return { bg: 'bg-blue-100', text: 'text-blue-700', label: '🚀 In Progress' };
    case 'IN_CODE_REVIEW': return { bg: 'bg-purple-100', text: 'text-purple-700', label: '👀 Code Review' };
    case 'IN_TEST': return { bg: 'bg-amber-100', text: 'text-amber-700', label: '🧪 Testing' };
    case 'DONE': return { bg: 'bg-green-100', text: 'text-green-700', label: '✅ Done' };
    default: return { bg: 'bg-gray-100', text: 'text-gray-700', label: status };
  }
};

export default function TaskModal({ task, onClose }: any) {
  const [comments, setComments] = useState<any[]>([]);
  const [content, setContent]= useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<'comments' | 'activity'>('comments');

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const showConfirm = (message: string, onConfirm: () => void) => {
    setConfirmDialog({ message, onConfirm });
  };

  const loadComments = async () => {
    if (!task?.id) return;
    try {
      const res = await commentService.getByTask(task.id);
      setComments(res.data || []);
    } catch (err) {
      console.error('Failed to load comments:', err);
    }
  };

  useEffect(() => {
    if (task) {
      loadComments();
      loadPermissions();
    }
  }, [task]);

  const loadPermissions = async () => {
    if (!task?.project_id) return;
    try {
      const perms = await permissionService.getMyPermissions(task.project_id);
      setPermissions(perms);
    } catch (err) {
      console.error('Failed to load permissions:', err);
      setPermissions([]);
    }
  };

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };

    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [onClose]);

  const handleAdd = async () => {
    const trimmed = content.trim();
    if (!trimmed || !task?.id) return;

    try {
      await commentService.create({ task_id: task.id, content: trimmed });
      setContent('');
      loadComments();
      showToast('Comment added', 'success');
    } catch (err) {
      console.error('Add comment failed:', err);
      showToast('Add comment failed', 'error');
    }
  };

  const handleDelete = async (id: number) => {
    showConfirm('Delete this comment?', async () => {
      try {
        await commentService.delete(id);
        loadComments();
        showToast('Comment deleted', 'success');
        setConfirmDialog(null);
      } catch (err) {
        console.error('Delete comment failed:', err);
        showToast('Delete failed', 'error');
      }
    });
  };

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      handleAdd();
    }
  };

  if (!task) return null;

  const statusColor = getStatusColor(task.status);
  const priorityColor = getPriorityColor(task.priority);

  return (
    <div
      className="modal-overlay"
      onClick={(e: any) => {
        if (e.target.classList.contains('modal-overlay')) onClose();
      }}
    >
      <div className="notification-modal p-0 overflow-hidden flex flex-col" style={{ maxWidth: '1100px', height: '85vh' }}>
        
        {/* ===== HEADER ===== */}
        <div style={{ padding: '24px 32px', borderBottom: '1px solid #e5e7eb', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', background: '#fafafa' }}>
          <div>
            <h1 style={{ fontSize: '28px', fontWeight: 'bold', marginBottom: '12px', color: '#111827' }}>{task.title}</h1>
            <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
              <span style={{ fontSize: '12px', color: '#6b7280' }}>Task #{task.id}</span>
              <span style={{ padding: '4px 12px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', background: statusColor.bg, color: statusColor.text }}>
                {statusColor.label}
              </span>
              <span style={{ padding: '4px 12px', borderRadius: '4px', fontSize: '12px', fontWeight: '600', background: priorityColor.bg, color: priorityColor.text }}>
                {priorityColor.label}
              </span>
            </div>
          </div>
          <button onClick={onClose} style={{ fontSize: '24px', color: '#9ca3af', cursor: 'pointer', border: 'none', background: 'none' }}>✕</button>
        </div>

        {/* ===== MAIN CONTENT - 2 COLUMNS ===== */}
        <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', flex: 1, overflow: 'hidden' }}>
          
          {/* LEFT COLUMN - Properties Table */}
          <div style={{ borderRight: '1px solid #e5e7eb', overflowY: 'auto', background: '#ffffff', padding: '20px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
              <tbody style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Assigned to */}
                <tr style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <td style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', textTransform: 'uppercase' }}>Assigned to</td>
                  <td style={{ color: '#111827', fontWeight: '500' }}>
                    {task.assigned_to_user ? task.assigned_to_user.full_name : 'Unassigned'}
                  </td>
                </tr>

                {/* Due Date */}
                {task.due_date && (
                  <tr style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <td style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', textTransform: 'uppercase' }}>Due date</td>
                    <td style={{ color: '#111827', fontWeight: '500' }}>
                      {new Date(task.due_date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                    </td>
                  </tr>
                )}

                {/* Priority */}
                <tr style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <td style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', textTransform: 'uppercase' }}>Priority</td>
                  <td style={{ color: '#111827', fontWeight: '500' }}>
                    {priorityColor.label}
                  </td>
                </tr>

                {/* Status */}
                <tr style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <td style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', textTransform: 'uppercase' }}>Status</td>
                  <td style={{ color: '#111827', fontWeight: '500' }}>
                    {statusColor.label}
                  </td>
                </tr>

                {/* Created by */}
                {task.created_by_user && (
                  <tr style={{ display: 'flex', flexDirection: 'column', gap: '6px', paddingTop: '12px', borderTop: '1px solid #e5e7eb' }}>
                    <td style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', textTransform: 'uppercase' }}>Created by</td>
                    <td style={{ color: '#111827', fontWeight: '500' }}>
                      {task.created_by_user.full_name}
                    </td>
                  </tr>
                )}

                {/* Created at */}
                {task.created_at && (
                  <tr style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <td style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', textTransform: 'uppercase' }}>Created</td>
                    <td style={{ fontSize: '13px', color: '#6b7280' }}>
                      {new Date(task.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {/* RIGHT COLUMN - Description & Comments */}
          <div style={{ display: 'flex', flexDirection: 'column', background: '#ffffff', overflow: 'hidden' }}>
            
            {/* Description Section */}
            {task.description && (
              <div style={{ padding: '20px 32px', borderBottom: '1px solid #e5e7eb', background: '#fafafa' }}>
                <p style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', textTransform: 'uppercase', marginBottom: '8px' }}>Description</p>
                <p style={{ fontSize: '14px', color: '#374151', lineHeight: '1.6', whiteSpace: 'pre-wrap' }}>
                  {task.description}
                </p>
              </div>
            )}

            {/* Comments/Activity Tabs */}
            <div style={{ padding: '0 32px', borderBottom: '1px solid #e5e7eb', display: 'flex', gap: '32px', background: '#fafafa' }}>
              <button
                onClick={() => setActiveTab('comments')}
                style={{
                  padding: '12px 0',
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: activeTab === 'comments' ? '600' : '500',
                  color: activeTab === 'comments' ? '#0f766e' : '#6b7280',
                  borderBottom: activeTab === 'comments' ? '2px solid #0f766e' : 'none',
                }}
              >
                💬 Comments
              </button>
              <button
                onClick={() => setActiveTab('activity')}
                style={{
                  padding: '12px 0',
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  fontSize: '14px',
                  fontWeight: activeTab === 'activity' ? '600' : '500',
                  color: activeTab === 'activity' ? '#0f766e' : '#6b7280',
                  borderBottom: activeTab === 'activity' ? '2px solid #0f766e' : 'none',
                }}
              >
                📝 Activity
              </button>
            </div>

            {/* Comments List */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '20px 32px' }}>
              {comments.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '40px 20px', color: '#9ca3af' }}>
                  <p style={{ fontSize: '14px' }}>No comments yet</p>
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <tbody style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {comments.map((c, idx) => (
                      <tr key={c.id} style={{ display: 'flex', gap: '12px', paddingBottom: '12px', borderBottom: '1px solid #f3f4f6' }}>
                        {/* Avatar */}
                        <td style={{ flex: '0 0 auto' }}>
                          <div style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '50%',
                            background: ['linear-gradient(135deg, #ef4444, #dc2626)', 'linear-gradient(135deg, #3b82f6, #1d4ed8)', 'linear-gradient(135deg, #8b5cf6, #6d28d9)', 'linear-gradient(135deg, #10b981, #059669)'][idx % 4],
                            color: 'white',
                            fontWeight: 'bold',
                            fontSize: '14px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}>
                            {c.user?.full_name?.charAt(0).toUpperCase() || '?'}
                          </div>
                        </td>

                        {/* Content */}
                        <td style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', gap: '8px', alignItems: 'baseline', marginBottom: '4px' }}>
                            <span style={{ fontWeight: '600', fontSize: '14px', color: '#111827' }}>
                              {c.user?.full_name || 'Unknown'}
                            </span>
                            <span style={{ fontSize: '12px', color: '#9ca3af' }}>
                              {formatDate(c.created_at)}
                            </span>
                          </div>
                          <p style={{ fontSize: '14px', color: '#374151', lineHeight: '1.5', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                            {c.content}
                          </p>
                          <button
                            onClick={() => handleDelete(c.id)}
                            style={{
                              marginTop: '6px',
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              fontSize: '12px',
                              color: '#9ca3af',
                              padding: 0,
                            }}
                            onMouseEnter={(e) => {
                              (e.target as HTMLButtonElement).style.color = '#ef4444';
                            }}
                            onMouseLeave={(e) => {
                              (e.target as HTMLButtonElement).style.color = '#9ca3af';
                            }}
                          >
                            ✕ Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Comment Input */}
            <div style={{ padding: '20px 32px', borderTop: '1px solid #e5e7eb', background: '#fafafa' }}>
              <p style={{ fontSize: '11px', fontWeight: '600', color: '#6b7280', textTransform: 'uppercase', marginBottom: '12px' }}>Add Comment</p>
              <div style={{ display: 'flex', gap: '12px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #10b981, #059669)',
                  color: 'white',
                  fontWeight: 'bold',
                  fontSize: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}>
                  You
                </div>
                <div style={{ flex: 1 }}>
                  <textarea
                    value={content}
                    onChange={(e) => setContent(e.target.value)}
                    onKeyPress={handleKeyPress}
                    placeholder="Add your comment here..."
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      border: '1px solid #e5e7eb',
                      borderRadius: '6px',
                      fontSize: '13px',
                      fontFamily: 'inherit',
                      resize: 'vertical',
                      minHeight: '80px',
                      outline: 'none',
                    }}
                    onFocus={(e) => {
                      (e.target as HTMLTextAreaElement).style.borderColor = '#0f766e';
                      (e.target as HTMLTextAreaElement).style.boxShadow = '0 0 0 2px rgba(15, 118, 110, 0.1)';
                    }}
                    onBlur={(e) => {
                      (e.target as HTMLTextAreaElement).style.borderColor = '#e5e7eb';
                      (e.target as HTMLTextAreaElement).style.boxShadow = 'none';
                    }}
                  />
                  <div style={{ marginTop: '10px', textAlign: 'right' }}>
                    <button
                      onClick={handleAdd}
                      disabled={!content.trim()}
                      style={{
                        padding: '8px 16px',
                        borderRadius: '6px',
                        border: 'none',
                        fontSize: '13px',
                        fontWeight: '600',
                        cursor: content.trim() ? 'pointer' : 'not-allowed',
                        background: content.trim() ? '#0f766e' : '#d1d5db',
                        color: 'white',
                      }}
                    >
                      Send
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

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
