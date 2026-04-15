import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { gitlabService, type GitlabChangedFile } from '../../services/gitlab.service';
import { userService } from '../../services/user.service';
import { useGitlabContext } from './GitlabContext.ts';
import { useAuth } from '../../auth/AuthContext';
import { connectTeamRealtimeSocket, disconnectTeamRealtimeSocket, subscribeProjectRealtime } from '../../services/team-realtime-socket.service';
import '../../styles/gitlab/GitlabFileChanges.css';

type DiffLine = {
  type: 'add' | 'remove' | 'context';
  content: string;
};

type DiffSummary = {
  filesChanged: number;
  additions: number;
  deletions: number;
};

type FileLineStats = {
  additions: number;
  deletions: number;
};

type ReviewComment = {
  id: number;
  author: string;
  username?: string;
  body: string;
  createdAt: string;
};

type FileViewMode = 'diff' | 'full' | 'edit';

const KEYWORDS = new Set([
  'const',
  'let',
  'var',
  'return',
  'function',
  'if',
  'else',
  'for',
  'while',
  'switch',
  'case',
  'break',
  'continue',
  'import',
  'from',
  'export',
  'default',
  'new',
  'class',
  'extends',
  'try',
  'catch',
  'finally',
  'async',
  'await',
  'typeof',
]);

function renderHighlightedCode(content: string, lineIndex: number): ReactNode[] {
  const firstChar = content.charAt(0);
  const hasDiffSign = firstChar === '+' || firstChar === '-' || firstChar === ' ';
  const sign = hasDiffSign ? firstChar : '';
  const rawCode = hasDiffSign ? content.slice(1) : content;

  const tokenRegex =
    /("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(<\/?[A-Za-z][\w:-]*\/?|\/?>)|([A-Za-z_][\w-]*=)|\b([A-Za-z_$][\w$]*)\b/g;

  const nodes: ReactNode[] = [];
  let cursor = 0;
  let tokenIndex = 0;
  let match = tokenRegex.exec(rawCode);

  if (hasDiffSign) {
    nodes.push(
      <span key={`sign-${lineIndex}`} className="gl-code-sign" aria-hidden="true">
        {sign}
      </span>,
    );
  }

  while (match) {
    const matchStart = match.index;
    const matchText = match[0];

    if (matchStart > cursor) {
      nodes.push(
        <span key={`plain-${lineIndex}-${tokenIndex}`} className="gl-code-plain">
          {rawCode.slice(cursor, matchStart)}
        </span>,
      );
      tokenIndex += 1;
    }

    let className = 'gl-code-var';
    if (match[1]) {
      className = 'gl-code-string';
    } else if (match[2]) {
      className = 'gl-code-tag';
    } else if (match[3]) {
      className = 'gl-code-attr';
    } else if (match[4] && KEYWORDS.has(match[4])) {
      className = 'gl-code-keyword';
    }

    nodes.push(
      <span key={`token-${lineIndex}-${tokenIndex}`} className={className}>
        {matchText}
      </span>,
    );

    tokenIndex += 1;
    cursor = matchStart + matchText.length;
    match = tokenRegex.exec(rawCode);
  }

  if (cursor < rawCode.length) {
    nodes.push(
      <span key={`tail-${lineIndex}`} className="gl-code-plain">
        {rawCode.slice(cursor)}
      </span>,
    );
  }

  if (!hasDiffSign && nodes.length === 0) {
    nodes.push(
      <span key={`line-${lineIndex}`} className="gl-code-plain">
        {rawCode || ' '}
      </span>,
    );
  }

  return nodes;
}

function mapDiffLines(diff?: string): DiffLine[] {
  if (!diff) return [];

  return diff
    .split('\n')
    .filter((line) => !line.startsWith('@@'))
    .map((line) => {
      if (line.startsWith('+') && !line.startsWith('+++')) {
        return { type: 'add' as const, content: line };
      }

      if (line.startsWith('-') && !line.startsWith('---')) {
        return { type: 'remove' as const, content: line };
      }

      return { type: 'context' as const, content: line };
    });
}

function getFileStatusLabel(file: GitlabChangedFile): string {
  if (file.new_file) return 'new';
  if (file.deleted_file) return 'deleted';
  if (file.renamed_file) return 'renamed';
  return 'modified';
}

function getFileStatusIcon(file: GitlabChangedFile): { iconClass: string; tone: string; label: string } {
  if (file.new_file) {
    return { iconClass: 'bi-file-earmark-plus-fill', tone: 'new', label: 'new file' };
  }

  if (file.deleted_file) {
    return { iconClass: 'bi-file-earmark-x-fill', tone: 'deleted', label: 'deleted file' };
  }

  if (file.renamed_file) {
    return { iconClass: 'bi-arrow-left-right', tone: 'modified', label: 'renamed file' };
  }

  return { iconClass: 'bi-pencil-square', tone: 'modified', label: 'modified file' };
}

function getDiffSummary(files: GitlabChangedFile[]): DiffSummary {
  return files.reduce<DiffSummary>((acc, file) => {
    acc.filesChanged += 1;

    if (!file.diff) {
      return acc;
    }

    file.diff.split('\n').forEach((line) => {
      if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) {
        return;
      }

      if (line.startsWith('+')) {
        acc.additions += 1;
      } else if (line.startsWith('-')) {
        acc.deletions += 1;
      }
    });

    return acc;
  }, { filesChanged: 0, additions: 0, deletions: 0 });
}

function getFileLineStats(file: GitlabChangedFile): FileLineStats {
  if (!file.diff) {
    return { additions: 0, deletions: 0 };
  }

  return file.diff.split('\n').reduce<FileLineStats>((acc, line) => {
    if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('@@')) {
      return acc;
    }

    if (line.startsWith('+')) {
      acc.additions += 1;
    } else if (line.startsWith('-')) {
      acc.deletions += 1;
    }

    return acc;
  }, { additions: 0, deletions: 0 });
}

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

export default function GitlabFileChanges() {
  const { projectId, mrId } = useParams();
  const navigate = useNavigate();
  const numericProjectId = Number(projectId);
  const { mergeRequests } = useGitlabContext();
  const { accessToken } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<GitlabChangedFile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const [viewedByName, setViewedByName] = useState('You');
  const [viewedFiles, setViewedFiles] = useState<Record<string, boolean>>({});
  const [gitlabViewedSyncUnavailable, setGitlabViewedSyncUnavailable] = useState(false);
  const [currentGitlabUsername, setCurrentGitlabUsername] = useState<string | null>(null);
  const [isCommentPanelOpen, setIsCommentPanelOpen] = useState(false);
  const [isActionMenuOpen, setIsActionMenuOpen] = useState(false);
  const [commentDraft, setCommentDraft] = useState('');
  const [editingCommentId, setEditingCommentId] = useState<number | null>(null);
  const [editingCommentBody, setEditingCommentBody] = useState('');
  const [activeReplyId, setActiveReplyId] = useState<number | null>(null);
  const [replyBody, setReplyBody] = useState('');
  const [reviewComments, setReviewComments] = useState<ReviewComment[]>([]);
  const [fileViewMode, setFileViewMode] = useState<FileViewMode>('diff');
  const diffPanelBodyRef = useRef<HTMLDivElement | null>(null);
  const commentPanelRef = useRef<HTMLDivElement | null>(null);
  const commentInputRef = useRef<HTMLTextAreaElement | null>(null);

  const fetchCommentsOnly = async () => {
    if (!Number.isFinite(numericProjectId) || !mrId) return;
    try {
      const mrComments = await gitlabService.getMergeRequestComments(numericProjectId, mrId);
      const mappedComments: ReviewComment[] = mrComments.map((c: any) => ({
        id: Number(c.id),
        body: c.body,
        author: `${c.author.name} @${c.author.username}`,
        createdAt: c.created_at,
        isOwner: false,
      }));
      setReviewComments(mappedComments);
    } catch (err) {
      console.error('Error auto-syncing comments', err);
    }
  };

  useEffect(() => {
    if (!numericProjectId || !accessToken) return;

    connectTeamRealtimeSocket(accessToken);
    const unsubscribe = subscribeProjectRealtime(numericProjectId, (event) => {
      if (
        event.type === 'changed' &&
        event.source === 'gitlab-activity' &&
        event.data?.event === 'Note Hook' &&
        event.data?.phase === 'received'
      ) {
        fetchCommentsOnly();
      }
    });

    return () => {
      unsubscribe();
    };
  }, [numericProjectId, accessToken, mrId]);

  useEffect(() => {
    if (!Number.isFinite(numericProjectId) || !mrId) {
      setError('Project ID hoac Merge Request ID khong hop le.');
      return;
    }

    const loadChanges = async () => {
      try {
        setLoading(true);
        setError(null);

        const [changedFiles, mrComments] = await Promise.all([
          gitlabService.getChangedFiles(numericProjectId, {
            mrIid: mrId,
          }),
          gitlabService.getMergeRequestComments(numericProjectId, mrId),
        ]);

        const normalizedComments: ReviewComment[] = mrComments
          .filter((comment: any) => !comment.system && comment.body?.trim())
          .map((comment: any) => ({
            id: Number(comment.id),
            author: comment.author ? `${comment.author.name} @${comment.author.username}` : 'GitLab user',
            username: comment.author?.username,
            body: comment.body,
            createdAt: comment.created_at,
          }))
          .sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

        setFiles(changedFiles);
        setReviewComments(normalizedComments);
        setActiveIndex(0);
      } catch (err: any) {
        const message = err?.response?.data?.message || err?.message || 'Khong the tai danh sach file changes.';
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    void loadChanges();
  }, [mrId, numericProjectId]);

  useEffect(() => {
    let isMounted = true;

    void userService.getCurrentUser().then((currentUser) => {
      if (isMounted) {
        setViewedByName(currentUser.full_name || 'You');
        if (currentUser.providers) {
          const glProvider = (currentUser.providers as any[]).find((p: any) => p.provider === 'gitlab');
          if (glProvider && glProvider.provider_username) {
            setCurrentGitlabUsername(glProvider.provider_username);
          }
        }
      }
    }).catch(() => {
      if (isMounted) {
        setViewedByName('You');
      }
    });

    return () => {
      isMounted = false;
    };
  }, []);

  const filteredFiles = useMemo(() => {
    if (!searchQuery.trim()) return files;

    const query = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      const fileName = file.new_path || file.old_path;
      return fileName.toLowerCase().includes(query);
    });
  }, [files, searchQuery]);

  const safeIndex = filteredFiles.length === 0 ? -1 : Math.min(activeIndex, filteredFiles.length - 1);
  const selectedFile = safeIndex >= 0 ? filteredFiles[safeIndex] : null;
  const selectedFilePath = selectedFile ? (selectedFile.new_path || selectedFile.old_path) : '';
  const isViewed = selectedFilePath ? Boolean(viewedFiles[selectedFilePath]) : false;
  const diffLines = mapDiffLines(selectedFile?.diff);
  const selectedMergeRequest = useMemo(
    () => mergeRequests.find((mr) => String(mr.gitlab_mr_iid ?? mr.id) === String(mrId)),
    [mergeRequests, mrId],
  );
  const summary = useMemo(() => getDiffSummary(files), [files]);
  const mergeRequestTitle = selectedMergeRequest?.title || `Merge request !${mrId}`;
  const mergeRequestStatus = String(selectedMergeRequest?.status || 'OPEN').toLowerCase();
  const commentCount = reviewComments.length;
  const viewedStorageKey = useMemo(
    () => `gitlab-viewed:${Number.isFinite(numericProjectId) ? numericProjectId : 'unknown'}:${mrId || 'unknown'}`,
    [numericProjectId, mrId],
  );

  useEffect(() => {
    if (!selectedFilePath) return;

    if (Object.prototype.hasOwnProperty.call(viewedFiles, selectedFilePath)) {
      return;
    }

    setViewedFiles((prev) => ({
      ...prev,
      [selectedFilePath]: false,
    }));
  }, [selectedFilePath, viewedFiles]);

  useEffect(() => {
    if (!Number.isFinite(numericProjectId) || !mrId) return;

    try {
      const raw = localStorage.getItem(viewedStorageKey);
      if (!raw) {
        setViewedFiles({});
        return;
      }
      const parsed = JSON.parse(raw) as Record<string, boolean>;
      setViewedFiles(parsed && typeof parsed === 'object' ? parsed : {});
    } catch {
      setViewedFiles({});
    }
  }, [numericProjectId, mrId, viewedStorageKey]);

  useEffect(() => {
    if (!Number.isFinite(numericProjectId) || !mrId) return;

    try {
      localStorage.setItem(viewedStorageKey, JSON.stringify(viewedFiles));
    } catch {
      // Ignore localStorage failures.
    }
  }, [numericProjectId, mrId, viewedFiles, viewedStorageKey]);

  const handleViewedToggle = async (nextViewed: boolean) => {
    if (!selectedFilePath || !Number.isFinite(numericProjectId) || !mrId) {
      return;
    }

    setViewedFiles((prev) => ({
      ...prev,
      [selectedFilePath]: nextViewed,
    }));

    try {
      const result = await gitlabService.setMergeRequestFileViewed(numericProjectId, String(mrId), selectedFilePath, nextViewed);
      if (!result.synced && !gitlabViewedSyncUnavailable) {
        setGitlabViewedSyncUnavailable(true);
        toast('Viewed state duoc luu trong Project Hub. GitLab khong ho tro dong bo Viewed qua API voi token hien tai.');
      }
    } catch {
      if (!gitlabViewedSyncUnavailable) {
        setGitlabViewedSyncUnavailable(true);
        toast('Khong the dong bo Viewed len GitLab. Trang thai da duoc luu local trong Project Hub.');
      }
    }
  };

  const handleAddReviewComment = async () => {
    const trimmed = commentDraft.trim();
    if (!trimmed) {
      toast.error('Vui lòng nhập nội dung comment');
      return;
    }

    const loadingToastId = toast.loading('Đang gửi comment lên GitLab...');
    try {
      const newComment = await gitlabService.addMergeRequestComment(numericProjectId, mrId as string, trimmed);
      
      setReviewComments((prev) => [
        {
          id: newComment.id || Date.now(),
          author: newComment.author ? `${newComment.author.name} @${newComment.author.username}` : `${viewedByName} (You)`,
          username: newComment.author?.username,
          body: newComment.body || trimmed,
          createdAt: newComment.created_at || new Date().toISOString(),
        },
        ...prev,
      ]);
      setCommentDraft('');
      toast.success('Đã gửi comment thành công! (GitLab sẽ tự động thông báo qua Email/Notification nội bộ)', { id: loadingToastId });
    } catch (err: any) {
      console.error('Lỗi khi gửi comment:', err);
      toast.error(err?.response?.data?.message || 'Lỗi khi gửi comment!', { id: loadingToastId }); // Cập nhật ID để tắt alert xoay
    }
  };

  const handleEditComment = async (commentId: number) => {
    const trimmed = editingCommentBody.trim();
    if (!trimmed) {
      toast.error('Vui lòng nhập nội dung cần sửa');
      return;
    }
    const loadingToastId = toast.loading('Đang cập nhật comment...');
    try {
      await gitlabService.updateMergeRequestComment(numericProjectId, mrId as string, commentId, trimmed);
      setReviewComments((prev) =>
        prev.map((c) => (c.id === commentId ? { ...c, body: trimmed } : c))
      );
      setEditingCommentId(null);
      setEditingCommentBody('');
      toast.success('Cập nhật thành công!', { id: loadingToastId });
    } catch (err: any) {
      console.error('Lỗi khi cập nhật comment:', err);
      toast.error('Lỗi khi sửa comment!', { id: loadingToastId });
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    if (!window.confirm('Bạn có chắc chắn muốn xoá comment này?')) return;
    const loadingToastId = toast.loading('Đang xóa comment...');
    try {
      await gitlabService.deleteMergeRequestComment(numericProjectId, mrId as string, commentId);
      setReviewComments((prev) => prev.filter((c) => c.id !== commentId));
      toast.success('Đã xóa comment!', { id: loadingToastId });
    } catch (err: any) {
      console.error('Lỗi khi xóa comment:', err);
      toast.error('Lỗi khi xóa comment!', { id: loadingToastId });
    }
  };

  const handleReplyComment = async (parentCommentId: number) => {
    const trimmed = replyBody.trim();
    if (!trimmed) {
      toast.error('Vui lòng nhập nội dung reply');
      return;
    }
    const loadingToastId = toast.loading('Đang gửi reply...');
    try {
      const newComment = await gitlabService.addMergeRequestComment(numericProjectId, mrId as string, trimmed);
      setReviewComments((prev) => [
        {
          id: newComment.id || Date.now(),
          author: newComment.author ? `${newComment.author.name} @${newComment.author.username}` : `${viewedByName} (You)`,
          username: newComment.author?.username,
          body: newComment.body || trimmed,
          createdAt: newComment.created_at || new Date().toISOString(),
        },
        ...prev,
      ]);
      setActiveReplyId(null);
      setReplyBody('');
      toast.success('Đã reply thành công!', { id: loadingToastId });
    } catch (err: any) {
      console.error('Lỗi khi gửi reply:', err);
      toast.error('Lỗi khi reply!', { id: loadingToastId });
    }
  };

  const handleFileModeChange = (mode: FileViewMode) => {
    setFileViewMode(mode);
    setIsActionMenuOpen(false);
  };

  useEffect(() => {
    if (!isCommentPanelOpen) return;

    commentPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    commentInputRef.current?.focus();
  }, [isCommentPanelOpen]);

  return (
    <section className="gl-changes-container">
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
        <strong className="text-body gl-breadcrumb-item">Changes</strong>
      </div>

      <div className="gl-mr-detail-head">
        <h2>{mergeRequestTitle}</h2>
        <div className="gl-mr-detail-meta">
          <span className={`gl-mr-state ${mergeRequestStatus}`}>{mergeRequestStatus}</span>
          <span>!{mrId}</span>
          <span>updated {getTimeAgo(selectedMergeRequest?.updated_at)}</span>
        </div>

        <div className="gl-mr-detail-tabs-row">
          <div className="gl-mr-detail-tabs" role="tablist" aria-label="Merge request tabs">
              <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/overview`} className="gl-mr-detail-tab" title="Overview">
                Overview
              </Link>
              <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/commits`} className="gl-mr-detail-tab" title="Commits">
                Commits
              </Link>
              <Link to={`/projects/${projectId}/gitlab/merge-requests/${mrId}/pipelines`} className="gl-mr-detail-tab" title="Pipelines">
                Pipelines
              </Link>
              <button type="button" className="gl-mr-detail-tab active" aria-current="page">
                Changes
              </button>
          </div>

          <div className="gl-diff-counters gl-mr-diff-counters" aria-label="Diff summary">
            <span className="gl-diff-counter files">{summary.filesChanged} files</span>
            <span className="gl-diff-counter additions">+{summary.additions}</span>
            <span className="gl-diff-counter deletions">-{summary.deletions}</span>
          </div>
        </div>
      </div>

      {loading ? <div className="gl-changes-empty">Loading file changes...</div> : null}
      {error ? <div className="gl-changes-error">{error}</div> : null}

      {!loading && !error ? (
        <div className="gl-changes-content">
          <aside className="gl-files-panel">
            <div className="gl-files-panel-header gl-files-panel-header-row">
              <span>Files</span>
              <div className="gl-search-box gl-files-search-box">
                <i className="bi bi-search" />
                <input
                  type="text"
                  placeholder="Search files..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setActiveIndex(0);
                  }}
                />
              </div>
            </div>
            {filteredFiles.length === 0 ? (
              <div className="gl-changes-empty">No files found.</div>
            ) : (
              <div className="gl-files-list">
                {filteredFiles.map((file, index) => {
                  const filePath = file.new_path || file.old_path;
                  const isActive = index === safeIndex;
                  const statusIcon = getFileStatusIcon(file);
                  return (
                    <button
                      type="button"
                      key={`${filePath}-${index}`}
                      className={`gl-file-item ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveIndex(index)}
                    >
                      <span className="gl-file-item__body">
                        <span className="gl-file-item__main">
                          <span className="gl-file-path" title={filePath}>{filePath}</span>
                          <i
                            className={`bi ${statusIcon.iconClass} gl-file-status-icon ${statusIcon.tone}`}
                            aria-label={statusIcon.label}
                            title={statusIcon.label}
                          />
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          <section className="gl-diff-panel">
            {!selectedFile ? (
              <div className="gl-changes-empty">Select a file to view diff.</div>
            ) : (
              <>
                <div className="gl-diff-header">
                  <div className="gl-diff-header-left">
                    <strong>
                      <span className="gl-diff-file-name" title={selectedFile.new_path || selectedFile.old_path}>
                        {selectedFile.new_path || selectedFile.old_path}
                      </span>
                      <span className={`gl-file-status ${getFileStatusLabel(selectedFile)}`}>
                        {getFileStatusLabel(selectedFile)}
                      </span>
                    </strong>
                  </div>

                  <div className="gl-diff-header-right">
                    <span className="gl-file-item__meta gl-diff-file-stats" aria-label={`+${getFileLineStats(selectedFile).additions} additions, -${getFileLineStats(selectedFile).deletions} deletions`}>
                      <span className="gl-file-stat additions" title={`+${getFileLineStats(selectedFile).additions} additions`}>
                        +{getFileLineStats(selectedFile).additions}
                      </span>
                      <span className="gl-file-stat deletions" title={`-${getFileLineStats(selectedFile).deletions} deletions`}>
                        -{getFileLineStats(selectedFile).deletions}
                      </span>
                    </span>

                    <button
                      type="button"
                      className="gl-header-icon-btn"
                      onClick={() => setIsCommentPanelOpen((prev) => !prev)}
                      title="Open comments"
                      aria-label="Open comments"
                    >
                      <i className="bi bi-chat-left-text" />
                      {commentCount > 0 ? <span className="gl-header-badge">{commentCount}</span> : null}
                    </button>

                    <div className="gl-menu-anchor">
                      <button
                        type="button"
                        className="gl-header-icon-btn"
                        onClick={() => setIsActionMenuOpen((prev) => !prev)}
                        title="More actions"
                        aria-label="More actions"
                      >
                        <i className="bi bi-three-dots-vertical" />
                      </button>

                      {isActionMenuOpen ? (
                        <div className="gl-action-menu" role="menu" aria-label="File actions">
                          <button type="button" role="menuitem" onClick={() => handleFileModeChange('diff')}>
                            View file
                          </button>
                          <button type="button" role="menuitem" onClick={() => handleFileModeChange('edit')}>
                            Edit file
                          </button>
                          <button type="button" role="menuitem" onClick={() => handleFileModeChange('full')}>
                            Show full file
                          </button>
                        </div>
                      ) : null}
                    </div>

                    <label className="gl-viewed-toggle">
                      <input
                        type="checkbox"
                        checked={isViewed}
                        onChange={(e) => {
                          void handleViewedToggle(e.target.checked);
                        }}
                      />
                      <span>{isViewed ? `Viewed by ${viewedByName}` : 'Viewed'}</span>
                    </label>

                  </div>
                </div>

                <div ref={diffPanelBodyRef} className="gl-diff-panel-body">
                  {isCommentPanelOpen ? (
                    <div ref={commentPanelRef} className="gl-comment-panel">
                      <div className="gl-comment-panel__header">
                      <strong>Comments</strong>
                      <span>{reviewComments.length} comment{reviewComments.length === 1 ? '' : 's'}</span>
                    </div>

                    <div className="gl-comment-panel__body">
                      {reviewComments.length === 0 ? (
                        <div className="gl-comment-empty">No comments yet.</div>
                      ) : (
                          reviewComments.map((comment) => {
                            const isOwner = comment.username === currentGitlabUsername || comment.author.includes(viewedByName) || comment.author.includes('(You)');
                            return (
                              <article key={comment.id} className="gl-comment-item">
                                <div className="gl-comment-item__meta">
                                  <strong>{comment.author}</strong>
                                  <span>{getTimeAgo(comment.createdAt)}</span>
                                </div>
                                {editingCommentId === comment.id ? (
                                  <div className="gl-comment-edit-box">
                                    <textarea
                                      value={editingCommentBody}
                                      onChange={(e) => setEditingCommentBody(e.target.value)}
                                      rows={2}
                                      className="gl-comment-edit-input"
                                    />
                                    <div className="gl-comment-actions">
                                      <button type="button" onClick={() => setEditingCommentId(null)}>Hủy</button>
                                      <button type="button" className="gl-btn-primary" onClick={() => handleEditComment(comment.id)}>Lưu</button>
                                    </div>
                                  </div>
                                ) : (
                                  <p>{comment.body}</p>
                                )}

                                {editingCommentId !== comment.id && (
                                  <div className="gl-comment-actions">
                                    <button type="button" title="Reply" onClick={() => { setActiveReplyId(comment.id); setReplyBody(''); }}>
                                      <i className="bi bi-reply"></i>
                                    </button>
                                    {isOwner && (
                                      <>
                                        <button type="button" title="Edit" onClick={() => { setEditingCommentId(comment.id); setEditingCommentBody(comment.body); }}>
                                          <i className="bi bi-pencil"></i>
                                        </button>
                                        <button type="button" className="gl-btn-danger" title="Delete" onClick={() => handleDeleteComment(comment.id)}>
                                          <i className="bi bi-trash"></i>
                                        </button>
                                      </>
                                    )}
                                  </div>
                                )}

                                {activeReplyId === comment.id && (
                                  <div className="gl-comment-reply-box">
                                    <textarea
                                      value={replyBody}
                                      onChange={(e) => setReplyBody(e.target.value)}
                                      rows={2}
                                      placeholder="Viết reply..."
                                      className="gl-comment-edit-input"
                                    />
                                    <div className="gl-comment-actions">
                                      <button type="button" onClick={() => setActiveReplyId(null)}>Hủy</button>
                                      <button type="button" className="gl-btn-primary" onClick={() => handleReplyComment(comment.id)}>Reply</button>
                                    </div>
                                  </div>
                                )}
                              </article>
                            )
                          })
                      )}
                    </div>

                    <div className="gl-comment-panel__footer">
                      <textarea
                        ref={commentInputRef}
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        placeholder="Write a comment..."
                        rows={3}
                      />
                      <div className="gl-comment-panel__actions">
                        <button type="button" className="gl-control-btn" onClick={() => setIsCommentPanelOpen(false)}>
                          Close
                        </button>
                        <button type="button" className="gl-control-btn gl-control-btn-primary" onClick={handleAddReviewComment}>
                          Comment
                        </button>
                      </div>
                    </div>
                  </div>
                ) : null}

                {fileViewMode !== 'diff' ? (
                  <div className="gl-view-mode-banner">
                    {fileViewMode === 'edit'
                      ? 'Edit file mode is open. Connect a file save API to persist changes to GitLab.'
                      : 'Full file view is not available yet. The app currently has diff data only.'}
                  </div>
                ) : null}

                {selectedFile.too_large ? (
                  <div className="gl-changes-empty">Diff is too large and cannot be displayed.</div>
                ) : diffLines.length === 0 ? (
                  <div className="gl-changes-empty">No diff details available.</div>
                ) : (
                  <pre className="gl-diff-code" aria-label="Diff content">
                    {diffLines.map((line, idx) => (
                      <div key={`${line.content}-${idx}`} className={`gl-diff-line ${line.type}`}>
                        {renderHighlightedCode(line.content || ' ', idx)}
                      </div>
                    ))}
                  </pre>
                )}
              </div>
            </>
          )}
        </section>
        </div>
      ) : null}
    </section>
  );
}