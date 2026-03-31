import { useState, useMemo } from 'react';
import { useParams } from 'react-router-dom';
import { useGitlabContext } from './GitlabContext.ts';
import '../../styles/gitlab/GitlabCommits.css';
import type { GitlabCommit } from '../../services/gitlab.service';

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
  const months = Math.floor(days / 30);
  if (months < 12) return `${months} months ago`;
  const years = Math.floor(days / 365);
  return `${years} years ago`;
};

const formatDateGroup = (dateString: string) => {
  return new Date(dateString).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
};

export default function GitlabCommits() {
  const { commits, configMissing } = useGitlabContext();
  const { projectId } = useParams();
  const [searchQuery, setSearchQuery] = useState('');

  const groupedCommits = useMemo(() => {
    let filtered = commits;
    if (searchQuery.trim()) {
      const lowQ = searchQuery.toLowerCase();
      filtered = filtered.filter((c) => c.message.toLowerCase().includes(lowQ));
    }

    const groups: Record<string, GitlabCommit[]> = {};
    filtered.forEach((c) => {
      const dateKey = formatDateGroup(c.committed_at);
      if (!groups[dateKey]) groups[dateKey] = [];
      groups[dateKey].push(c);
    });

    return Object.entries(groups).sort((a, b) => new Date(b[0]).getTime() - new Date(a[0]).getTime());
  }, [commits, searchQuery]);

  if (configMissing) return null;

  return (
    <section className="gl-commits-container">
      <div className="gl-page-path">Project Hub / Projects / [ID: {projectId}] / Gitlab / Commits</div>

      <div className="gl-commits-toolbar">
        <div className="gl-toolbar-left">
          <button className="gl-branch-selector" title="Select branch">
            <i className="bi bi-diagram-2" />
            <span>main</span>
            <i className="bi bi-chevron-down" style={{ fontSize: '10px', marginLeft: '4px' }} />
          </button>
          <span className="gl-commits-path">Project Repository</span>
        </div>
        <div className="gl-toolbar-right">
          <div className="gl-commits-search" style={{ marginLeft: '8px' }}>
            <i className="bi bi-search" />
            <input
              type="text"
              placeholder="Search by message"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </div>

      <div className="gl-commits-content">
        {groupedCommits.length === 0 ? (
          <div className="gl-commits-empty">No commits found.</div>
        ) : (
          groupedCommits.map(([dateKey, groupCommits]) => (
            <div key={dateKey} className="gl-date-group">
              <div className="gl-date-header">{dateKey}</div>
              <div className="gl-commit-list">
                {groupCommits.map((commit) => (
                  <div key={commit.id} className="gl-commit-item">
                    <div className="gl-commit-left">
                      <div className="gl-commit-avatar">
                        <i className="bi bi-person-fill" style={{ fontSize: '20px' }} />
                      </div>
                      <div className="gl-commit-info">
                        <p className="gl-commit-message">{commit.message}</p>
                        <div className="gl-commit-meta">
                          <span className="gl-commit-author">User {commit.author_id ?? 'Unknown'}</span>
                          <span>authored {getTimeAgo(commit.committed_at)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="gl-commit-right">
                      <a href="#" className="gl-commit-hash">{commit.commit_hash.slice(0, 8)}</a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>
    </section>
  );
}
