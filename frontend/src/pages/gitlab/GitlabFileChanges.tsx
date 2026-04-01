import { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { gitlabService, type GitlabChangedFile } from '../../services/gitlab.service';
import '../../styles/gitlab/GitlabFileChanges.css';

type DiffLine = {
  type: 'add' | 'remove' | 'context';
  content: string;
};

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

export default function GitlabFileChanges() {
  const { projectId, mrId } = useParams();
  const numericProjectId = Number(projectId);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<GitlabChangedFile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  useEffect(() => {
    if (!Number.isFinite(numericProjectId) || !mrId) {
      setError('Project ID hoac Merge Request ID khong hop le.');
      return;
    }

    const loadChanges = async () => {
      try {
        setLoading(true);
        setError(null);

        const changedFiles = await gitlabService.getChangedFiles(numericProjectId, {
          mrIid: mrId,
        });

        setFiles(changedFiles);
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
  const diffLines = mapDiffLines(selectedFile?.diff);

  return (
    <section className="gl-changes-container">
      <div className="gl-page-path">
        Project Hub / Projects / [ID: {projectId}] / Gitlab / Merge Requests / !{mrId} / Changes
      </div>

      <div className="gl-changes-toolbar">
        <div className="gl-changes-toolbar-left">
          <Link to={`/projects/${projectId}/gitlab/merge-requests`} className="gl-control-btn">
            Back to Merge Requests
          </Link>
          <span className="gl-changes-summary">{files.length} files changed</span>
        </div>
        <div className="gl-search-box">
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

      {loading ? <div className="gl-changes-empty">Loading file changes...</div> : null}
      {error ? <div className="gl-changes-error">{error}</div> : null}

      {!loading && !error ? (
        <div className="gl-changes-content">
          <aside className="gl-files-panel">
            <div className="gl-files-panel-header">Files</div>
            {filteredFiles.length === 0 ? (
              <div className="gl-changes-empty">No files found.</div>
            ) : (
              <div className="gl-files-list">
                {filteredFiles.map((file, index) => {
                  const filePath = file.new_path || file.old_path;
                  const isActive = index === safeIndex;
                  return (
                    <button
                      type="button"
                      key={`${filePath}-${index}`}
                      className={`gl-file-item ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveIndex(index)}
                    >
                      <span className={`gl-file-status ${getFileStatusLabel(file)}`}>{getFileStatusLabel(file)}</span>
                      <span className="gl-file-path" title={filePath}>{filePath}</span>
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
                </div>

                {selectedFile.too_large ? (
                  <div className="gl-changes-empty">Diff is too large and cannot be displayed.</div>
                ) : diffLines.length === 0 ? (
                  <div className="gl-changes-empty">No diff details available.</div>
                ) : (
                  <pre className="gl-diff-code" aria-label="Diff content">
                    {diffLines.map((line, idx) => (
                      <div key={`${line.content}-${idx}`} className={`gl-diff-line ${line.type}`}>
                        {line.content || ' '}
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