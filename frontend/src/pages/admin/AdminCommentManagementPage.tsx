import { useCallback, useEffect, useMemo, useState } from 'react';

const normalizeText = (value: string | null | undefined) => String(value || '').trim().toLowerCase();
const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const TABLE_COLUMNS = ['Author', 'Comment', 'Task', 'Project', 'Date', 'Action'] as const;

const formatDateText = (value?: string) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return DATE_FORMATTER.format(date);
};

const truncateText = (text: string, maxLength: number = 100) => {
  if (!text) return '';
  if (text.length <= maxLength) return text;
  return text.substring(0, maxLength) + '...';
};

export const AdminCommentManagementPage = () => {
  const [comments, setComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');

  const loadComments = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      setComments([]);
    } catch (err: unknown) {
      setError('Unable to load comments');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadComments();
  }, [loadComments]);

  const filteredComments = useMemo(() => {
    const q = normalizeText(keyword);
    if (!q) return comments;
    return comments.filter((comment) => {
      const haystack = normalizeText(
        `${comment.content || ''} ${comment.author?.full_name || ''} ${comment.task?.title || ''}`
      );
      return haystack.includes(q);
    });
  }, [comments, keyword]);

  const summary = useMemo(() => {
    const total = comments.length;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let recentCount = 0;

    for (const comment of comments) {
      if (comment.createdAt) {
        const commentDate = new Date(comment.createdAt);
        commentDate.setHours(0, 0, 0, 0);
        if (commentDate.getTime() >= today.getTime()) {
          recentCount += 1;
        }
      }
    }

    return { total, recentCount };
  }, [comments]);

  const sortedComments = useMemo(() => {
    return [...filteredComments].sort((a, b) => {
      const aDate = new Date(a.createdAt || 0).getTime();
      const bDate = new Date(b.createdAt || 0).getTime();
      return bDate - aDate;
    });
  }, [filteredComments]);

  return (
    <section className="admin-section-page admin-comments-page">
      <header className="admin-comments-hero">
        <div className="admin-comments-hero__copy">
          <h2>Comment Management Center</h2>
          <div className="admin-comments-hero__badges">
            <span className="admin-comments-hero__badge">Discussion Hub</span>
            <span className="admin-comments-hero__badge admin-comments-hero__badge--soft">
              {summary.recentCount} today
            </span>
          </div>
        </div>

        <div className="admin-comments-kpis admin-comments-kpis--in-hero">
          <article className="admin-comment-kpi admin-comment-kpi--total">
            <span>Total Comments</span>
            <strong>{summary.total}</strong>
            <small>All discussions</small>
          </article>
          <article className="admin-comment-kpi admin-comment-kpi--recent">
            <span>Today</span>
            <strong>{summary.recentCount}</strong>
            <small>New comments</small>
          </article>
          <article className="admin-comment-kpi admin-comment-kpi--ratio">
            <span>Avg. Length</span>
            <strong>{Math.round((comments.reduce((sum, c) => sum + (c.content?.length || 0), 0) / Math.max(comments.length, 1)) / 10) * 10}</strong>
            <small>Characters</small>
          </article>
          <article className="admin-comment-kpi admin-comment-kpi--engagement">
            <span>Authors</span>
            <strong>{new Set(comments.map(c => c.author?.id)).size}</strong>
            <small>Unique users</small>
          </article>
        </div>
      </header>

      <article className="admin-comments-workbench">
        <div className="admin-comments-workbench__toolbar">
          <div className="admin-comments-workbench__filters">
            <div className="admin-comments-search-wrap">
              <span className="admin-comments-search-wrap__icon" aria-hidden="true">
                Search
              </span>
              <input
                className="form-control form-control-sm admin-comments-search"
                type="search"
                placeholder="Search comments, authors or tasks"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
              />
              {keyword ? (
                <button
                  type="button"
                  className="admin-comments-search-wrap__clear"
                  onClick={() => setKeyword('')}
                  aria-label="Clear search"
                >
                  Clear
                </button>
              ) : null}
            </div>
          </div>
          <div className="admin-comments-table-meta">
            <strong>{sortedComments.length} comments</strong>
          </div>
        </div>

        {loading ? (
          <div className="admin-comments-table-shell">
            <div className="table-responsive">
              <table className="table admin-comments-table align-middle">
                <thead>
                  <tr>
                    {TABLE_COLUMNS.map((column) => (
                      <th key={column} scope="col" className={column === 'Action' ? 'text-end' : undefined}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={TABLE_COLUMNS.length}>
                      <div className="admin-comments-empty admin-comments-empty--loading">
                        <div className="admin-comments-empty__pulse" />
                        <p>Loading comments...</p>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        ) : error ? (
          <div className="admin-comments-empty admin-comments-empty--error">
            <p>{error}</p>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => void loadComments()}>
              Retry
            </button>
          </div>
        ) : filteredComments.length === 0 ? (
          <div className="admin-comments-empty">
            <h3>No comments found</h3>
            <p>Try adjusting your search to see more results.</p>
          </div>
        ) : (
          <div className="admin-comments-table-shell">
            <div className="table-responsive">
              <table className="table admin-comments-table align-middle">
                <thead>
                  <tr>
                    {TABLE_COLUMNS.map((column) => (
                      <th key={column} scope="col" className={column === 'Action' ? 'text-end' : undefined}>
                        {column}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {sortedComments.map((comment) => (
                    <tr key={comment.id}>
                      <td>
                        <div className="admin-comments-author-cell">
                          <strong>{comment.author?.full_name || 'Unknown'}</strong>
                          <small>{comment.author?.email || ''}</small>
                        </div>
                      </td>
                      <td>
                        <div className="admin-comments-content-cell">
                          <p>{truncateText(comment.content)}</p>
                        </div>
                      </td>
                      <td>
                        <span className="admin-comments-task">{comment.task?.title || 'N/A'}</span>
                      </td>
                      <td>
                        <span className="admin-comments-project">{comment.task?.project?.name || 'N/A'}</span>
                      </td>
                      <td>
                        <span className="admin-comments-date">{formatDateText(comment.createdAt)}</span>
                      </td>
                      <td className="text-end">
                        <button className="btn btn-secondary btn-sm admin-comments-action-btn">
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </article>
    </section>
  );
};
