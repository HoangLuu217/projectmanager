import { useEffect, useState } from 'react';
import { commentService } from '../../services/comment.service';

export default function CommentBox({ taskId }: any) {
  const [comments, setComments] = useState<any[]>([]);
  const [content, setContent] = useState('');

  const fetchComments = async () => {
    const res = await commentService.getByTask(taskId);
    setComments(res.data);
  };

  const handleSend = async () => {
    if (!content.trim()) return;

    await commentService.create({
      task_id: taskId,
      content,
    });

    setContent('');
    fetchComments();
  };

  const handleDelete = async (id: number) => {
    await commentService.delete(id);
    fetchComments();
  };

  useEffect(() => {
    if (taskId) fetchComments();
  }, [taskId]);

  return (
    <div className="bg-white p-4 rounded-2xl shadow w-80 flex flex-col">
      <h3 className="font-semibold mb-2">Comments</h3>

      <div className="flex-1 overflow-y-auto space-y-2 mb-2">
        {comments.map((c) => (
          <div key={c.id} className="bg-gray-100 p-2 rounded flex justify-between">
            <span>{c.content}</span>
            <button onClick={() => handleDelete(c.id)}>❌</button>
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="border flex-1 px-2 py-1 rounded"
        />
        <button onClick={handleSend} className="bg-blue-500 text-white px-3 rounded">
          Send
        </button>
      </div>
    </div>
  );
}