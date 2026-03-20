import { useEffect, useState } from 'react';
import { commentService } from '../../services/comment.service';

export default function TaskModal({ task, onClose }: any) {
  const [comments, setComments] = useState<any[]>([]);
  const [content, setContent] = useState('');
  const [toast, setToast] = useState<{ message: string; type: 'success' | 'error' } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{ message: string; onConfirm: () => void } | null>(null);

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
    if (task) loadComments();
  }, [task]);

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

  const handleUpdate = async (id: number) => {
    const comment = comments.find((c) => c.id === id);
    const newContent = prompt('Edit comment', comment?.content || '');
    if (!newContent?.trim()) return;

    try {
      await commentService.update(id, newContent.trim());
      loadComments();
      showToast('Comment updated', 'success');
    } catch (err) {
      console.error('Update comment failed:', err);
      showToast('Update failed', 'error');
    }
  };

  if (!task) return null;

  return (
    <div
      className="modal-overlay"
      onClick={(e: any) => {
        if (e.target.classList.contains('modal-overlay')) onClose();
      }}
    >
      <div className="notification-modal">
        {/* HEADER */}
        <div className="notification-modal__header">
          <h3>{task.title}</h3>
          <button onClick={onClose} className="icon-button">
            ✕
          </button>
        </div>

        {/* ADD COMMENT */}
        <div className="form-stack">
          <input
            className="input-field"
            placeholder="Write a comment..."
            value={content}
            onChange={(e) => setContent(e.target.value)}
          />
          <button onClick={handleAdd} className="btn btn-primary">
            Add Comment
          </button>
        </div>

        {/* COMMENTS */}
        <div className="notification-list">
          {comments.length === 0 ? (
            <div className="empty-card">No comments yet.</div>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="notification-card">
                <div>
                  <p>{c.content}</p>
                </div>

                <div className="flex gap-2">
                  <button
                    className="icon-button"
                    onClick={() => handleUpdate(c.id)}
                  >
                    ✏️
                  </button>

                  <button
                    className="icon-button danger"
                    onClick={() => handleDelete(c.id)}
                  >
                    🗑
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* FOOTER */}
        <button onClick={onClose} className="btn btn-secondary">
          Close
        </button>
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
