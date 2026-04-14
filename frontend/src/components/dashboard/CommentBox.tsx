import { useEffect, useState, useMemo } from 'react';
import { commentService } from '../../services/comment.service';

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

// Consistent avatar color assignment based on user ID
const AVATAR_COLORS = [
  'from-red-400 to-red-600',
  'from-blue-400 to-blue-600',
  'from-purple-400 to-purple-600',
  'from-green-400 to-green-600',
  'from-pink-400 to-pink-600',
  'from-orange-400 to-orange-600',
  'from-cyan-400 to-cyan-600',
  'from-yellow-400 to-yellow-600'
];

const getAvatarColor = (userId: number) => {
  return AVATAR_COLORS[(Math.abs(userId) || 0) % AVATAR_COLORS.length];
};

export default function CommentBox({ taskId }: any) {
  const [comments, setComments] = useState<any[]>([]);
  const [content, setContent] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [commentCache, setCommentCache] = useState<Record<number, any[]>>({});

  const fetchComments = async () => {
    try {
      // Check cache first
      if (commentCache[taskId]) {
        setComments(commentCache[taskId]);
        return;
      }
      
      const res = await commentService.getByTask(taskId);
      const commentData = res.data;
      
      // Store in cache
      setCommentCache(prev => ({
        ...prev,
        [taskId]: commentData
      }));
      
      setComments(commentData);
    } catch (error) {
      console.error('Failed to fetch comments', error);
    }
  };

  const handleSend = async () => {
    if (!content.trim()) return;

    try {
      setIsSubmitting(true);
      await commentService.create({
        task_id: taskId,
        content,
      });
      setContent('');
      
      // Invalidate cache and fetch fresh comments
      setCommentCache(prev => {
        const updated = { ...prev };
        delete updated[taskId];
        return updated;
      });
      
      await fetchComments();
    } catch (error) {
      console.error('Failed to send comment', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async (id: number) => {
    try {
      await commentService.delete(id);
      
      // Invalidate cache and fetch fresh comments
      setCommentCache(prev => {
        const updated = { ...prev };
        delete updated[taskId];
        return updated;
      });
      
      await fetchComments();
    } catch (error) {
      console.error('Failed to delete comment', error);
    }
  };

  useEffect(() => {
    if (taskId) fetchComments();
  }, [taskId]);

  const handleKeyPress = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      handleSend();
    }
  };

  return (
    <div className="bg-white p-5 rounded-xl shadow flex flex-col h-full max-w-md">
      <h3 className="font-bold text-lg mb-4 text-gray-900">Activity</h3>

      {/* Comments List */}
      <div className="flex-1 overflow-y-auto space-y-4 mb-4 pr-2">
        {comments.length === 0 ? (
          <p className="text-gray-400 text-sm text-center py-4">No comments yet. Start a conversation!</p>
        ) : (
          comments.map((c) => {
            const bgColor = getAvatarColor(c.user?.id || c.user_id || 0);
            
            return (
              <div key={c.id} className="group hover:bg-gray-50 p-3 rounded-lg transition border border-transparent hover:border-gray-200 flex gap-3">
                {/* Avatar */}
                <div className={`w-8 h-8 rounded-full bg-gradient-to-br ${bgColor} flex items-center justify-center flex-shrink-0 text-white font-bold text-xs border border-gray-200`}>
                  {c.user?.full_name?.charAt(0).toUpperCase() || '?'}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline gap-2 mb-1">
                    <p className="font-semibold text-sm text-gray-900">
                      {c.user?.full_name || 'Unknown User'}
                    </p>
                    <p className="text-xs text-gray-500">{formatDate(c.created_at)}</p>
                  </div>

                  {/* Comment Content */}
                  <p className="text-gray-700 text-sm leading-relaxed whitespace-pre-wrap break-words">
                    {c.content}
                  </p>

                  {/* Delete Button */}
                  <button
                    onClick={() => handleDelete(c.id)}
                    className="mt-2 opacity-0 group-hover:opacity-100 text-xs text-gray-400 hover:text-red-500 transition"
                    title="Delete comment"
                  >
                    ✕ Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Comment Input */}
      <div className="border-t pt-4">
        <div className="flex gap-2">
          <textarea
            value={content}
            onChange={(e) => setContent(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Add a comment... (Cmd+Enter to send)"
            className="border border-gray-300 flex-1 px-3 py-2 rounded-lg text-sm resize-none focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
            rows={2}
          />
        </div>
        <div className="flex gap-2 mt-2">
          <button
            onClick={handleSend}
            disabled={isSubmitting || !content.trim()}
            className="bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-medium transition"
          >
            {isSubmitting ? 'Sending...' : 'Comment'}
          </button>
        </div>
      </div>
    </div>
  );
}