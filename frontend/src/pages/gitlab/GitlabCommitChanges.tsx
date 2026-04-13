import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { gitlabService, type GitlabChangedFile } from '../../services/gitlab.service';
import { useGitlabContext } from './GitlabContext.ts';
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

export default function GitlabCommitChanges() {
  const { projectId, commitSha } = useParams();
  const numericProjectId = Number(projectId);
  const { commits } = useGitlabContext();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<GitlabChangedFile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!Number.isFinite(numericProjectId) || !commitSha) {
      setError('Project ID hoac commit SHA khong hop le.');
      return;
    }

    const loadChanges = async () => {
      try {
        setLoading(true);
        setError(null);

        const changedFiles = await gitlabService.getChangedFiles(numericProjectId, {
          commitSha,
        });

        setFiles(changedFiles);
        setActiveIndex(0);
      } catch (err: any) {
        const message = err?.response?.data?.message || err?.message || 'Khong the tai danh sach file changes cua commit.';
        setError(message);
      } finally {
        setLoading(false);
      }
    };

    void loadChanges();
  }, [commitSha, numericProjectId]);

  const filteredFiles = useMemo(() => {
    if (!searchQuery.trim()) return files;

    const query = searchQuery.trim().toLowerCase();
    return files.filter((file) => {
      const fileName = file.new_path || file.old_path;
      return fileName.toLowerCase().includes(query);
    });
  }, [files, searchQuery]);

  const selectedCommit = useMemo(
    () => commits.find((item) => item.commit_hash === commitSha || item.short_hash === commitSha),
    [commits, commitSha],
  );

  const safeIndex = filteredFiles.length === 0 ? -1 : Math.min(activeIndex, filteredFiles.length - 1);
  const selectedFile = safeIndex >= 0 ? filteredFiles[safeIndex] : null;
  const diffLines = mapDiffLines(selectedFile?.diff);
  const summary = useMemo(() => getDiffSummary(files), [files]);
  const commitLabel = selectedCommit?.message || commitSha || 'Commit';

  return (
    <section className="gl-changes-container">
      <div className="gl-page-path">
        <Link to="/projects" className="gl-breadcrumb-item">Project Hub</Link>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <Link to={`/projects/${projectId}`} className="gl-breadcrumb-item">Projects</Link>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <Link to={`/projects/${projectId}/gitlab/overview`} className="gl-breadcrumb-item">Gitlab</Link>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <Link to={`/projects/${projectId}/gitlab/commits`} className="gl-breadcrumb-item">Commits</Link>
        <span className="gl-sec-breadcrumb-sep" style={{ margin: '0 6px' }}>/</span>
        <strong className="text-body gl-breadcrumb-item">Changes</strong>
      </div>

      <div className="gl-changes-toolbar">
        <div className="gl-changes-toolbar-left">
          <span className="gl-changes-summary" title={commitLabel}>
            Commit: {commitLabel}
          </span>
        </div>
        <div className="gl-diff-counters gl-commit-diff-counters" aria-label="Diff summary">
          <span className="gl-diff-counter files">{summary.filesChanged} files</span>
          <span className="gl-diff-counter additions">+{summary.additions}</span>
          <span className="gl-diff-counter deletions">-{summary.deletions}</span>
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
                  const stats = getFileLineStats(file);
                  return (
                    <button
                      type="button"
                      key={`${filePath}-${index}`}
                      className={`gl-file-item ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveIndex(index)}
                    >
                      <span className="gl-file-item__main">
                        <span className="gl-file-path" title={filePath}>{filePath}</span>
                        <i
                          className={`bi ${statusIcon.iconClass} gl-file-status-icon ${statusIcon.tone}`}
                          aria-label={statusIcon.label}
                          title={statusIcon.label}
                        />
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
                  <strong>{selectedFile.new_path || selectedFile.old_path}</strong>
                  <span className={`gl-file-status ${getFileStatusLabel(selectedFile)}`}>
                    {getFileStatusLabel(selectedFile)}
                  </span>
                  <span className="gl-file-item__meta gl-diff-file-stats" aria-label={`+${getFileLineStats(selectedFile).additions} additions, -${getFileLineStats(selectedFile).deletions} deletions`}>
                    <span className="gl-file-stat additions" title={`+${getFileLineStats(selectedFile).additions} additions`}>
                      +{getFileLineStats(selectedFile).additions}
                    </span>
                    <span className="gl-file-stat deletions" title={`-${getFileLineStats(selectedFile).deletions} deletions`}>
                      -{getFileLineStats(selectedFile).deletions}
                    </span>
                  </span>
                </div>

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
              </>
            )}
          </section>
        </div>
      ) : null}
    </section>
  );
}