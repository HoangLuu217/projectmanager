import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AdminBreadcrumb } from '../../components/admin/AdminBreadcrumb';
import { adminCommentService } from '../../services/adminTask.service';

const normalizeText = (value: string | null | undefined) => String(value || '').trim().toLowerCase();
const DATE_FORMATTER = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const TABLE_COLUMNS = ['Author', 'Comment', 'Task', 'Date', 'Action'] as const;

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
  const { projectId } = useParams();
  const [comments, setComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [selectedCommentDetail, setSelectedCommentDetail] = useState<any | null>(null);

  const loadComments = useCallback(async () => {
    if (!projectId) return;
    try {
      setLoading(true);
      setError(null);
      const response = await adminCommentService.getByProject(Number(projectId));
      setComments(response.data || []);
    } catch (err: unknown) {
      setError('Unable to load comments');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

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
    <>
      <AdminBreadcrumb />
      <section className="admin-section-page admin-comments-page">
        <header className="admin-comments-hero">
        <div className="admin-comments-hero__copy">
          <h2>Project Comments</h2>
          <div className="admin-comments-hero__badges">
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
                        <span className="admin-comments-date">{formatDateText(comment.createdAt)}</span>
                      </td>
                      <td className="text-end">
                        <button
                          className="btn btn-primary btn-sm admin-comments-action-btn"
                          onClick={() => setSelectedCommentDetail(comment)}
                        >
                          View Details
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

    {selectedCommentDetail && (
      <div className="modal-overlay" onClick={() => setSelectedCommentDetail(null)}>
        <div style={{ padding: '24px', maxWidth: '600px', backgroundColor: '#ffffff', borderRadius: '8px' }} onClick={(e) => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', borderBottom: '1px solid #e5e7eb', paddingBottom: '16px' }}>
            <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '700' }}>Comment Details</h2>
            <button onClick={() => setSelectedCommentDetail(null)} style={{ background: 'none', border: 'none', fontSize: '24px', cursor: 'pointer', color: '#6b7280', padding: 0 }}>
              ×
            </button>
          </div>

          <div style={{ display: 'grid', gap: '16px' }}>
            <div>
              <label style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '6px' }}>Author</label>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: '600', color: '#1f2937' }}>{selectedCommentDetail.author?.full_name || 'Unknown'}</p>
              {selectedCommentDetail.author?.email && (
                <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: '#6b7280' }}>{selectedCommentDetail.author.email}</p>
              )}
            </div>

            <div>
              <label style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '6px' }}>Task</label>
              <p style={{ margin: 0, fontSize: '14px', color: '#374151' }}>{selectedCommentDetail.task?.title || 'N/A'}</p>
            </div>

            <div>
              <label style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '6px' }}>Content</label>
              <p style={{ margin: 0, fontSize: '14px', color: '#374151', lineHeight: '1.5', wordBreak: 'break-word' }}>{selectedCommentDetail.content}</p>
            </div>

            <div>
              <label style={{ fontSize: '12px', fontWeight: '600', color: '#6b7280', display: 'block', marginBottom: '6px' }}>Created</label>
              <p style={{ margin: 0, fontSize: '14px', color: '#374151' }}>{formatDateText(selectedCommentDetail.createdAt)}</p>
            </div>

            {selectedCommentDetail.reply_to && (
              <div style={{ padding: '12px', borderLeft: '3px solid #0369a1', backgroundColor: '#eff6ff', borderRadius: '4px' }}>
                <p style={{ margin: 0, fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Reply to</p>
                <p style={{ margin: 0, fontSize: '13px', color: '#1f2937', fontWeight: '600' }}>Comment #{selectedCommentDetail.reply_to}</p>
              </div>
            )}

            {selectedCommentDetail.task && (
              <div style={{ padding: '12px', backgroundColor: '#fef2f2', borderRadius: '4px', borderLeft: '3px solid #dc2626' }}>
                <p style={{ margin: 0, fontSize: '12px', color: '#6b7280', marginBottom: '4px' }}>Related Task</p>
                <p style={{ margin: 0, fontSize: '13px', color: '#1f2937', fontWeight: '600' }}>#{selectedCommentDetail.task.id} - {selectedCommentDetail.task.title}</p>
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '24px', justifyContent: 'flex-end' }}>
            <button onClick={() => setSelectedCommentDetail(null)} className="btn btn-secondary btn-sm">
              Close
            </button>
          </div>
        </div>
      </div>
    )}
    </>
  );
};
