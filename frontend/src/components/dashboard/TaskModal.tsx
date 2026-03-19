import { useEffect, useState } from 'react';
import { commentService } from '../../services/comment.service';

export default function TaskModal({ task, onClose }: any) {
  const [comments, setComments] = useState<any[]>([]);
  const [content, setContent] = useState('');

  const loadComments = async () => {
    const res = await commentService.getByTask(task.id);
    setComments(res.data || []);
  };

  useEffect(() => {
    if (task) loadComments();
  }, [task]);

  const handleUpdate = async (id: number) => {
    const newContent = prompt('Edit comment');
    if (!newContent) return;

    await commentService.update(id, newContent);
    loadComments();
  };

  const handleAdd = async () => {
    if (!content) return;
    await commentService.create({
      task_id: task.id,
      content,
    });
    setContent('');
    loadComments();
  };

  const handleDelete = async (id: number) => {
    await commentService.delete(id);
    loadComments();
  };

  if (!task) return null;

  return (
    <div className="fixed inset-0 bg-black/40 flex justify-center items-center">
      <div className="bg-white p-4 rounded-xl w-[500px]">
        <h2 className="text-lg font-bold mb-2">{task.title}</h2>

        <div className="mb-3">
          <input
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Add comment..."
            className="border p-2 w-full"
          />
          <button onClick={handleAdd} className="btn btn-primary mt-2">
            Add
          </button>
        </div>

        <div>
          {comments.map((c) => (
  <div key={c.id} className="border-b py-2 flex justify-between">
    <span>{c.content}</span>

    <div>
      <button onClick={() => handleUpdate(c.id)}>✏️</button>
      <button onClick={() => handleDelete(c.id)}>🗑</button>
    </div>
  </div>
))}
        </div>
        

        <button onClick={onClose} className="mt-3">
          Close
        </button>
      </div>
    </div>
  );
}