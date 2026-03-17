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

    await commentService.create({ taskId, content });
    setContent('');
    fetchComments();
  };

  useEffect(() => {
    if (taskId) fetchComments();
  }, [taskId]);

  return (
    <div className="bg-white rounded-2xl shadow p-4 flex flex-col h-full">
      <h3 className="font-semibold mb-3">Comments</h3>

      <div className="flex-1 overflow-y-auto space-y-2 mb-3">
        {comments.map((c) => (
          <div key={c.id} className="bg-gray-50 p-2 rounded-lg text-sm">
            {c.content}
          </div>
        ))}
      </div>

      <div className="flex gap-2">
        <input
          value={content}
          onChange={(e) => setContent(e.target.value)}
          className="flex-1 border rounded-xl px-3 py-2"
          placeholder="Write comment..."
        />
        <button
          onClick={handleSend}
          className="bg-blue-500 hover:bg-blue-600 text-white px-4 rounded-xl"
        >
          Send
        </button>
      </div>
    </div>
  );
}