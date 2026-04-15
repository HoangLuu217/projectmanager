import { FormEvent, useEffect, useMemo, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext';
import { toast } from 'react-hot-toast';
import { DebugErrorBoundary } from '../../components/DebugErrorBoundary';
import {
  gitlabService,
  type GitlabMergeRequestComment,
  type GitlabMergeRequestSummary,
} from '../../services/gitlab.service';
import { formatVietnamDateTime } from '../../utils/datetime';
import { useAuth } from '../../auth/AuthContext';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeProjectRealtime,
} from '../../services/team-realtime-socket.service';
import '../../styles/gitlab/GitlabFileChanges.css';
import '../../styles/gitlab/GitlabMROverview.css';

const getTimeAgo = (dateString?: string | null) => {
  if (!dateString) return '';
  const date = new Date(dateString);
  const now = new Date();
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000);

  if (seconds < 60) return `${Math.max(0, seconds)} seconds ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} minutes ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hours ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days} days ago`;

  return `${Math.floor(days / 30)} months ago`;
};

const getPipelineTone = (status?: string | null) => {
  if (status === 'SUCCESS') return 'success';
  if (status === 'FAILED') return 'failed';
  if (status === 'RUNNING') return 'running';
  return 'unknown';
};

const normalizeMrState = (value?: string | null) => {
  const normalized = String(value ?? '').toUpperCase();
  if (normalized === 'OPENED') return 'OPEN';
  if (normalized === 'MERGED') return 'MERGED';
  if (normalized === 'CLOSED') return 'CLOSED';
  return normalized || 'OPEN';
};

export default function GitlabMROverviewWrapper() {
  return (
    <DebugErrorBoundary>
      <GitlabMROverview />
    </DebugErrorBoundary>
  );
}

function GitlabMROverview() {
  const { projectId, mrId } = useParams();
  const navigate = useNavigate();
  const { mergeRequests } = useGitlabContext();

  const [comments, setComments] = useState<GitlabMergeRequestComment[]>([]);
  const [summary, setSummary] = useState<GitlabMergeRequestSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [loadingComments, setLoadingComments] = useState(false);
  const [commentValue, setCommentValue] = useState('');
  const [submittingComment, setSubmittingComment] = useState(false);
  const [editingMeta, setEditingMeta] = useState(false);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingDescription, setEditingDescription] = useState('');
  const [updatingMeta, setUpdatingMeta] = useState(false);
  const [closingMr, setClosingMr] = useState(false);
  const [acceptingMr, setAcceptingMr] = useState(false);

    const numericProjectId = Number(projectId);
  const { accessToken } = useAuth();

  useEffect(() => {
    if (!Number.isFinite(numericProjectId) || !mrId || !accessToken) return;

    connectTeamRealtimeSocket(accessToken);
    const unsubscribe = subscribeProjectRealtime(numericProjectId, (event) => {
      if (
        event.type === 'changed' &&
        event.source === 'gitlab-activity' &&
        event.data?.phase === 'synced'
      ) {
        // Auto-refresh summary when webhook syncs changes
        gitlabService.getMergeRequestSummary(numericProjectId, mrId)
          .then((res) => {
            setSummary(res);
            setEditingTitle(res.title || '');
            setEditingDescription(res.description || '');
          })
          .catch(console.error);
      }
    });

    return () => unsubscribe();
  }, [numericProjectId, mrId, accessToken]);
  const selectedMergeRequest = useMemo(
    () =>
      mergeRequests.find((mr) => String(mr.gitlab_mr_iid ?? mr.id) === String(mrId)) ??
      mergeRequests.find((mr) => mr.gitlab_mr_iid === Number(mrId)),
    [mergeRequests, mrId],
  );

  const participantUsers = useMemo(() => {
    const usersMap = new Map<string, { name: string, avatar_url?: string }>();
    
    // Add author
    if (selectedMergeRequest?.author || selectedMergeRequest?.author_name) {
      const authorId = selectedMergeRequest.author?.id ? String(selectedMergeRequest.author.id) : (selectedMergeRequest.author_name || 'unknown');
      usersMap.set(authorId, {
        name: (selectedMergeRequest.author as any)?.name || selectedMergeRequest.author?.full_name || selectedMergeRequest.author_name || 'Unknown',
        avatar_url: (summary as any)?.author?.avatar_url || (selectedMergeRequest.author as any)?.avatar_url
      });
    }

    // Add commenters
    comments.forEach(c => {
      if (c.author) {
        usersMap.set(String((c.author as any).id), {
          name: c.author.name || c.author.username || 'Contributor',
          avatar_url: (c.author as any).avatar_url
        });
      }
    });

    return Array.from(usersMap.values());
  }, [selectedMergeRequest, summary, comments]);

  const effectivePipelineStatus = summary?.pipeline_status ?? selectedMergeRequest?.pipeline_status;
  const pipelineTone = getPipelineTone(effectivePipelineStatus);
  const pipelineStatusLabel = pipelineTone === 'success' ? 'passed' : pipelineTone === 'running' ? 'running' : 'failed';
  const mergeRequestTitle = summary?.title || selectedMergeRequest?.title || `Merge request !${mrId}`;

  const commitsBadge = summary?.commits_count ?? 0;
  const pipelinesBadge = summary?.pipelines_count ?? (selectedMergeRequest?.pipeline_status ? 1 : 0);
  const changesBadge = summary?.changes_count ?? 0;
  const mrState = normalizeMrState(summary?.state || selectedMergeRequest?.status || 'OPEN');

  useEffect(() => {
    const loadSummary = async () => {
      if (!Number.isFinite(numericProjectId) || !mrId) {
        setSummary(null);
        return;
      }

      try {
        setLoadingSummary(true);
        const response = await gitlabService.getMergeRequestSummary(numericProjectId, mrId);
        setSummary(response);
        setEditingTitle(response.title || '');
        setEditingDescription(response.description || '');
      } catch {
        setSummary(null);
      } finally {
        setLoadingSummary(false);
      }
    };

    void loadSummary();
  }, [numericProjectId, mrId]);

  useEffect(() => {
    const loadComments = async () => {
      if (!Number.isFinite(numericProjectId) || !mrId) {
        setComments([]);
        return;
      }

      try {
        setLoadingComments(true);
        const response = await gitlabService.getMergeRequestComments(numericProjectId, mrId);
        setComments(response.filter((item) => !item.system));
      } catch {
        setComments([]);
      } finally {
        setLoadingComments(false);
      }
    };

    void loadComments();
  }, [numericProjectId, mrId]);

  const handleSubmitComment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const body = commentValue.trim();
    if (!body || !Number.isFinite(numericProjectId) || !mrId) {
      return;
    }

    try {
      setSubmittingComment(true);
      await gitlabService.addMergeRequestComment(numericProjectId, mrId, body);
      setCommentValue('');
      const refreshed = await gitlabService.getMergeRequestComments(numericProjectId, mrId);
      setComments(refreshed.filter((item) => !item.system));
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to add comment');
    } finally {
      setSubmittingComment(false);
    }
  };

  const handleSaveMeta = async () => {
    if (!Number.isFinite(numericProjectId) || !mrId) return;

    try {
      setUpdatingMeta(true);
      await gitlabService.updateMergeRequest(numericProjectId, mrId, {
        title: editingTitle.trim(),
        description: editingDescription,
      });
      const refreshed = await gitlabService.getMergeRequestSummary(numericProjectId, mrId);
      setSummary(refreshed);
      setEditingTitle(refreshed.title || editingTitle.trim());
      setEditingDescription(refreshed.description || editingDescription);
      setEditingMeta(false);
      toast.success('Updated merge request');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to update merge request');
    } finally {
      setUpdatingMeta(false);
    }
  };

  const handleCloseMergeRequest = async () => {
    if (!Number.isFinite(numericProjectId) || !mrId) return;

    try {
      setClosingMr(true);
      await gitlabService.closeMergeRequest(numericProjectId, mrId);
      const refreshed = await gitlabService.getMergeRequestSummary(numericProjectId, mrId);
      setSummary(refreshed);
      toast.success('Merge request closed');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to close merge request');
    } finally {
      setClosingMr(false);
    }
  };

  const handleReopenMergeRequest = async () => {
    if (!Number.isFinite(numericProjectId) || !mrId) return;

    try {
      setClosingMr(true);
      await gitlabService.reopenMergeRequest(numericProjectId, mrId);
      const refreshed = await gitlabService.getMergeRequestSummary(numericProjectId, mrId);
      setSummary(refreshed);
      toast.success('Merge request reopened');
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to reopen merge request');
    } finally {
      setClosingMr(false);
    }
  };

  const handleAcceptMergeRequest = async () => {
    if (!Number.isFinite(numericProjectId) || !mrId) return;

    try {
      setAcceptingMr(true);
      await gitlabService.acceptMergeRequest(numericProjectId, mrId, {
        should_remove_source_branch: !!summary?.force_remove_source_branch,
        squash: !!summary?.squash,
        merge_when_pipeline_succeeds: true
      });
      toast.success('Merge request accepted successfully!');
      setTimeout(() => window.location.reload(), 1500);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Failed to accept merge request');
    } finally {
      setAcceptingMr(false);
    }
  };

  return (
    <div className="gl-page-content gl-mr-overview-page">
      <div className="gl-page-path">
        <span className="gl-breadcrumb-item" onClick={() => navigate('/')}>Project Hub</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}`)}>Projects</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}/gitlab/overview`)}>Gitlab</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item" onClick={() => navigate(`/projects/${projectId}/gitlab/merge-requests`)}>Merge Requests</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <span className="gl-breadcrumb-item">!{mrId || ''}</span>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <strong className="text-body gl-breadcrumb-item">Overview</strong>
      </div>

      <div className="gl-mr-detail-head">
        <h2>{mergeRequestTitle}</h2>
        <div className="gl-mr-detail-meta">
          <span className={`gl-mr-state ${mrState.toLowerCase()}`}>
            {mrState}
          </span>
          <span>
            {selectedMergeRequest?.author_name || selectedMergeRequest?.author?.full_name || 'Unknown author'} requested to merge{' '}
            <strong>{summary?.source_branch || 'feature'}</strong> into <strong>{summary?.target_branch || 'main'}</strong>
          </span>
          <span>{getTimeAgo(summary?.updated_at || selectedMergeRequest?.updated_at)}</span>
        </div>

        {editingMeta ? (
          <div className="gl-mr-edit-panel">
            <label>
              Title
              <input
                value={editingTitle}
                onChange={(event) => setEditingTitle(event.target.value)}
                placeholder="Merge request title"
              />
            </label>
            <label>
              Description
              <textarea
                rows={4}
                value={editingDescription}
                onChange={(event) => setEditingDescription(event.target.value)}
                placeholder="Describe your merge request"
              />
            </label>
            <div className="gl-mr-edit-actions">
              <button type="button" className="gl-control-btn" onClick={() => setEditingMeta(false)} disabled={updatingMeta}>Cancel</button>
              <button type="button" className="gl-control-btn gl-control-btn-primary" onClick={() => void handleSaveMeta()} disabled={updatingMeta || !editingTitle.trim()}>
                {updatingMeta ? 'Saving...' : 'Save changes'}
              </button>
            </div>
          </div>
        ) : null}

        <div className="gl-mr-detail-tabs-row">
          <div className="gl-mr-detail-tabs" role="tablist">
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/overview`} className="gl-mr-detail-tab active">Overview <span className="gl-inline-count">{comments.length}</span></Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/commits`} className="gl-mr-detail-tab">Commits <span className="gl-inline-count">{commitsBadge}</span></Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/pipelines`} className="gl-mr-detail-tab">Pipelines <span className="gl-inline-count">{pipelinesBadge}</span></Link>
            <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/changes`} className="gl-mr-detail-tab">Changes <span className="gl-inline-count">{changesBadge}</span></Link>
          </div>
          <div className="gl-mr-actions">
            <button type="button" className="gl-control-btn" onClick={() => setEditingMeta((prev) => !prev)}>Edit</button>
            <a
              className="gl-control-btn"
              href={summary?.web_url || '#'}
              target="_blank"
              rel="noreferrer"
              aria-disabled={!summary?.web_url}
              onClick={(event) => {
                if (!summary?.web_url) event.preventDefault();
              }}
            >
              Code
            </a>
          </div>
        </div>
      </div>

      <div className="gl-mr-overview-layout">
        <section className="gl-mr-main">
          {effectivePipelineStatus && (
            <article className="gl-mr-pipeline-card">
              <div className="gl-mr-pipeline-card__icon">
                <i
                  className={
                    pipelineTone === 'success'
                      ? 'bi bi-check-circle-fill text-success'
                      : pipelineTone === 'running'
                        ? 'bi bi-arrow-repeat text-info'
                        : 'bi bi-x-circle-fill text-danger'
                  }
                ></i>
              </div>
              <div className="gl-mr-pipeline-card__body">
                <h3>Merge request pipeline <span>#{(summary?.pipeline_id ?? (selectedMergeRequest as any)?.pipeline_id) || '2424898529'}</span> {pipelineStatusLabel}</h3>
                <p>
                  Merge request pipeline {pipelineStatusLabel} for <code>{(summary?.sha || (selectedMergeRequest as any)?.sha || '').substring(0, 8) || '0a10c1a8'}</code> {(summary?.pipeline_updated_at || selectedMergeRequest?.updated_at) ? getTimeAgo(summary?.pipeline_updated_at || selectedMergeRequest?.updated_at) : ''} <i className="bi bi-question-circle text-muted"></i>
                </p>
              </div>
              <div className="gl-mr-pipeline-card__actions">
                <div className="gl-mr-pipeline-stages">
                  <i className="bi bi-check-circle-fill text-success"></i>
                  <i className="bi bi-check-circle-fill text-success"></i>
                  <i className="bi bi-check-circle-fill text-success"></i>
                  <i className="bi bi-check-circle-fill text-success"></i>
                </div>
                <button type="button" className="gl-control-btn">
                  <i className="bi bi-download"></i> <i className="bi bi-chevron-down"></i>
                </button>
              </div>
            </article>
          )}

          <article className="gl-mr-approval-card">
            <div className="gl-mr-approval-card__head">
              <div className="gl-mr-approval-card__icon">
                <i className="bi bi-person-check"></i>
              </div>
              <button type="button" className="gl-control-btn gl-control-btn-primary gl-control-btn-outline">Approve</button>
              <span>Approval is optional <i className="bi bi-question-circle text-muted"></i></span>
            </div>
            <button type="button" className="gl-mr-approval-card__expand"><i className="bi bi-chevron-down"></i></button>
          </article>

{mrState === 'CLOSED' ? (
            <article key="card-closed" className="gl-mr-ready-card gl-mr-closed-card">
              <div className="gl-mr-ready-card__head" style={{ backgroundColor: '#fdf2f2', borderColor: '#fca5a5' }}>
                <div className="gl-mr-ready-card__title" style={{ gap: '8px' }}>
                  <i className="bi bi-diagram-3 text-danger"></i>
                  <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    Closed by
                    {participantUsers[0] ? (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {participantUsers[0].avatar_url ? (
                          <img src={participantUsers[0].avatar_url} alt="" style={{ width: 20, height: 20, borderRadius: '50%' }} />
                        ) : (
                          <div style={{ width: 20, height: 20, borderRadius: '50%', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><i className="bi bi-person-fill" style={{ fontSize: 12 }} /></div>
                        )}
                        <span style={{ color: '#334155' }}>{participantUsers[0].name}</span>
                      </span>
                    ) : 'Unknown'}
                    <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 'normal' }}>{getTimeAgo(summary?.updated_at || selectedMergeRequest?.updated_at)}</span>
                  </h3>
                </div>
                <button type="button" className="gl-control-btn" style={{ color: '#3b82f6', border: 'none', background: 'transparent', padding: 0 }} onClick={() => void handleReopenMergeRequest()}>Reopen</button>
              </div>

              <div className="gl-mr-ready-card__content" style={{ borderTop: '1px solid #fca5a5', padding: '16px 20px', backgroundColor: '#fdf2f2' }}>
                <p style={{ margin: '0 0 8px 0', color: '#334155', fontWeight: 500 }}>Merge details</p>
                <ul className="gl-mr-ready-card__commits-info" style={{ listStyleType: 'disc', paddingLeft: '24px', margin: 0, color: '#64748b' }}>
                  <li>The changes were not merged into <code>{summary?.target_branch || 'main'}</code>.</li>
                </ul>
              </div>
            </article>
          ) : (
            <article key="card-ready" className="gl-mr-ready-card">
              <div className="gl-mr-ready-card__head">
                <div className="gl-mr-ready-card__title">
                  <i className="bi bi-check-circle-fill text-success"></i>
                  <h3>Ready to merge!</h3>
                </div>
                <button type="button" className="gl-mr-ready-card__expand"><i className="bi bi-chevron-down"></i></button>
              </div>

              <div className="gl-mr-ready-card__content">
                <div className="gl-mr-ready-card__options">
                  <label className="gl-checkbox-label"><input type="checkbox" defaultChecked /> Delete source branch</label>
                  <label className="gl-checkbox-label"><input type="checkbox" /> Squash commits <i className="bi bi-question-circle text-muted" style={{marginLeft: 4}}></i></label>
                  <label className="gl-checkbox-label"><input type="checkbox" /> Edit commit message</label>
                </div>

                <ul className="gl-mr-ready-card__commits-info">
                  <li>The source branch is <a href="#">10 commits behind</a> the target branch. <a href="#">Rebase source branch</a></li>
                  <li><strong>1</strong> commit and <strong>1</strong> merge commit will be added to <code>main</code>.</li>
                </ul>

                <div className="gl-mr-ready-card__actions">
                    <button type="button" className="gl-merge-btn" disabled={mrState !== 'OPEN' || acceptingMr} onClick={() => void handleAcceptMergeRequest()}>
                      {acceptingMr ? 'Merging...' : (summary?.has_conflicts ? 'Resolve conflicts to merge' : 'Set to auto-merge')}
                  </button>
                  <span className="gl-mr-ready-card__help">Merge when all merge checks pass <i className="bi bi-question-circle text-muted" style={{marginLeft: 4, fontSize: 13}}></i></span>
                </div>
              </div>
            </article>
          )}

          <section className="gl-mr-activity">
            <div className="gl-mr-activity__head">
              <h3>Activity</h3>
              <div className="gl-mr-activity-tools">
                <button type="button" className="gl-control-btn">
                  All activity <i className="bi bi-chevron-down" style={{marginLeft: 4}}></i>
                </button>
                <button type="button" className="gl-control-btn gl-control-btn-icon">
                  <i className="bi bi-sort-down"></i>
                </button>
              </div>
            </div>

            {loadingComments ? <div className="gl-mr-empty-note">Loading comments...</div> : null}
            {!loadingComments && comments.length === 0 ? <div className="gl-mr-empty-note">No comments yet. Start the discussion below.</div> : null}

            {!loadingComments && comments.length > 0 ? (
              <div className="gl-mr-comment-list">
                {comments.map((comment) => {
                  const authorName = comment.author?.name || comment.author?.username || 'Contributor';
                  const authorUsername = comment.author?.username ? `@${comment.author.username}` : '';
                  const avatarUrl = (comment.author as any)?.avatar_url;
                  const isAuthor = (comment.author as any)?.id === selectedMergeRequest?.author_id;

                  return (
                  <article key={comment.id} className="gl-mr-comment-item-wrapper">
                    <div className="gl-mr-comment-avatar">
                      {avatarUrl ? <img src={avatarUrl} alt={authorName} /> : <div className="gl-mr-comment-avatar-placeholder"><i className="bi bi-person-fill" /></div>}
                    </div>
                    <div className="gl-mr-comment-item">
                      <div className="gl-mr-comment-item__head">
                        <div className="gl-mr-comment-author-info">
                          <strong>{authorName}</strong>
                          {authorUsername && <span className="gl-mr-comment-username">{authorUsername}</span>}
                          <span className="gl-mr-comment-time">{getTimeAgo(comment.created_at)}</span>
                          {isAuthor && <span className="gl-mr-badge">Author</span>}
                        </div>
                        <div className="gl-mr-comment-actions">
                          <button type="button" title="Reply"><i className="bi bi-reply"></i></button>
                          {isAuthor && (
                            <>
                              <button type="button" title="Edit"><i className="bi bi-pencil"></i></button>
                              <button type="button" className="gl-btn-danger" title="Delete"><i className="bi bi-trash"></i></button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="gl-mr-comment-item__body">
                        <p>{comment.body}</p>
                      </div>
                    </div>
                  </article>
                )})}
              </div>
            ) : null}

            <form className="gl-mr-comment-form" onSubmit={handleSubmitComment}>
              <div className="gl-mr-editor-toolbar">
                <button type="button">Normal text</button>
                <button type="button"><i className="bi bi-type-bold" /></button>
                <button type="button"><i className="bi bi-type-italic" /></button>
                <button type="button"><i className="bi bi-list-ul" /></button>
                <button type="button"><i className="bi bi-link-45deg" /></button>
                <button type="button"><i className="bi bi-paperclip" /></button>
              </div>
              <textarea
                id="mr-comment-box"
                value={commentValue}
                onChange={(event) => setCommentValue(event.target.value)}
                placeholder="Write a comment or drag your files here..."
                rows={5}
              />
              <label className="gl-mr-internal-note">
                <input type="checkbox" />
                <span>Make this an internal note</span>
              </label>
              <div className="gl-mr-comment-form__actions">
                <button type="submit" className="gl-control-btn gl-control-btn-primary" disabled={submittingComment || !commentValue.trim()}>
                  {submittingComment ? 'Commenting...' : 'Comment'}
                </button>
                <button type="button" className="gl-control-btn">Start review</button>
                {mrState === 'CLOSED' ? (
                  <button
                    key="btn-reopen"
                    type="button"
                    className="gl-control-btn"
                    style={{ borderColor: 'rgba(148, 163, 184, 0.4)', color: '#475569' }}
                    onClick={() => void handleReopenMergeRequest()}
                    disabled={closingMr}
                  >
                    {closingMr ? 'Reopening...' : 'Reopen merge request'}
                  </button>
                ) : (
                  <button
                    key="btn-close"
                    type="button"
                    className="gl-control-btn gl-control-btn-danger"
                    onClick={() => void handleCloseMergeRequest()}
                    disabled={closingMr || mrState !== 'OPEN'}
                  >
                    {closingMr ? 'Closing...' : 'Close merge request'}
                  </button>
                )}
              </div>
            </form>
          </section>
        </section>

        <aside className="gl-mr-side">
          <div className="gl-mr-side-card">
            <div className="gl-mr-side-row">
              <span>Assignees</span>
              <button type="button">Edit</button>
            </div>
            <p>None - assign yourself</p>
          </div>
          <div className="gl-mr-side-card">
            <div className="gl-mr-side-row">
              <span>Reviewers</span>
              <button type="button">Edit</button>
            </div>
            <p>None - assign yourself</p>
          </div>
          <div className="gl-mr-side-card">
            <div className="gl-mr-side-row">
              <span>Labels</span>
              <button type="button">Edit</button>
            </div>
            <p>None</p>
          </div>
          <div className="gl-mr-side-card">
            <div className="gl-mr-side-row">
              <span>Milestone</span>
              <button type="button">Edit</button>
            </div>
            <p>None</p>
          </div>
          <div className="gl-mr-side-card">
            <div className="gl-mr-side-row">
              <span>Time tracking</span>
              <button type="button">+</button>
            </div>
            <p>No estimate or time spent</p>
          </div>
          <div className="gl-mr-side-card">
            <div className="gl-mr-side-row">
              <span>{participantUsers.length} Participant{participantUsers.length !== 1 ? 's' : ''}</span>
            </div>
            <div className="gl-mr-participant-list">
              {participantUsers.map((user, idx) => (
                user.avatar_url ? (
                  <img key={idx} src={user.avatar_url} alt={user.name} title={user.name} className="gl-mr-participant-avatar" />
                ) : (
                  <div key={idx} className="gl-mr-participant-avatar-placeholder" title={user.name}><i className="bi bi-person-fill" /></div>
                )
              ))}
            </div>
            <small className="gl-mr-participant-updated">{summary?.updated_at ? formatVietnamDateTime(summary.updated_at) : ''}</small>
          </div>
        </aside>
      </div>

      {loadingSummary ? <p className="gl-mr-loading-note">Refreshing merge request details...</p> : null}
    </div>
  );
}






