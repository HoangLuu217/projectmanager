import { Link, useParams } from 'react-router-dom';
import { useMemo, useState } from 'react';
import { useGitlabContext } from './GitlabContext.ts';

export default function GitlabMembers() {
  const { projectId } = useParams();
  const { projectMetrics } = useGitlabContext();
  const [searchQuery, setSearchQuery] = useState('');

  const members = useMemo(
    () => projectMetrics?.member_summary?.slice().sort((a, b) => (b.latest_weekly_score ?? 0) - (a.latest_weekly_score ?? 0)) ?? [],
    [projectMetrics],
  );

  const filteredMembers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return members;

    return members.filter((member) => {
      const fullName = (member.full_name ?? '').toLowerCase();
      const email = (member.email ?? '').toLowerCase();
      return fullName.includes(query) || email.includes(query);
    });
  }, [members, searchQuery]);

  const buildAuthorQuery = (member: (typeof members)[number]) => {
    const authorName = member.full_name ?? member.email ?? 'Unknown';
    return `authorId=${encodeURIComponent(String(member.user_id))}&authorName=${encodeURIComponent(authorName)}`;
  };

  return (
    <div className="gitlab-members-page">
      <div className="gitlab-members-header">
        <div>
          <h2>Điểm thành viên GitLab</h2>
        </div>
      </div>

      <div className="gitlab-members-toolbar">
        <span className="gitlab-members-count">Showing {filteredMembers.length} / {members.length} members</span>
        <div className="gitlab-members-search">
          <i className="bi bi-search" />
          <input
            type="text"
            placeholder="Tìm theo tên hoặc email"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>
      </div>

      {members.length === 0 ? (
        <div className="empty-card">
          <h3>Không tìm thấy dữ liệu thành viên</h3>
          <p>
            Dữ liệu điểm thành viên chưa được đồng bộ hoặc chưa có thông tin GitLab cho dự án này.
          </p>
        </div>
      ) : (
        <div className="gitlab-member-table-shell">
          <div className="gitlab-member-table-wrapper">
            <table className="gitlab-member-table">
              <thead>
                <tr>
                  <th>Thành viên</th>
                  <th>Score</th>
                  <th>Commits</th>
                  <th>Active days</th>
                  <th>Pipeline %</th>
                  <th>Failed</th>
                  <th>Coverage</th>
                  <th>MR open</th>
                  <th>MR merged</th>
                  <th>MR 48h</th>
                  <th>Vuln open</th>
                  <th>Crit / High</th>
                  <th>Issues overdue</th>
                </tr>
              </thead>
              <tbody>
                {filteredMembers.map((member, index) => (
                  <tr key={member.user_id}>
                    <td>
                      <div className="gitlab-member-identity">
                        <span className="gitlab-member-rank">#{index + 1}</span>
                        <span>{member.full_name ?? member.email ?? 'Unknown'}</span>
                      </div>
                    </td>
                    <td>{member.latest_weekly_score !== null ? `${member.latest_weekly_score}%` : '-'}</td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/commits?${buildAuthorQuery(member)}`}
                          className="gitlab-member-commit-link"
                        >
                          {member.commits_last_30_days}
                        </Link>
                      ) : (
                        member.commits_last_30_days
                      )}
                    </td>
                    <td>{member.active_days_last_30_days}</td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/pipelines?${buildAuthorQuery(member)}`}
                          className="gitlab-member-commit-link"
                        >
                          {member.success_rate}%
                        </Link>
                      ) : (
                        `${member.success_rate}%`
                      )}
                    </td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/pipelines?${buildAuthorQuery(member)}&status=FAILED`}
                          className="gitlab-member-commit-link"
                        >
                          {member.failed_pipelines}
                        </Link>
                      ) : (
                        member.failed_pipelines
                      )}
                    </td>
                    <td>{member.average_coverage}%</td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/merge-requests?${buildAuthorQuery(member)}&tab=OPEN`}
                          className="gitlab-member-commit-link"
                        >
                          {member.open_merge_requests}
                        </Link>
                      ) : (
                        member.open_merge_requests
                      )}
                    </td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/merge-requests?${buildAuthorQuery(member)}&tab=MERGED`}
                          className="gitlab-member-commit-link"
                        >
                          {member.merged_merge_requests}
                        </Link>
                      ) : (
                        member.merged_merge_requests
                      )}
                    </td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/merge-requests?${buildAuthorQuery(member)}&tab=OPEN&overdue48h=1`}
                          className="gitlab-member-commit-link"
                        >
                          {member.pending_review_over_48h}
                        </Link>
                      ) : (
                        member.pending_review_over_48h
                      )}
                    </td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/security?status=OPEN&assigneeId=${encodeURIComponent(String(member.user_id))}&assigneeName=${encodeURIComponent(member.full_name ?? member.email ?? 'Unknown')}`}
                          className="gitlab-member-commit-link"
                        >
                          {member.open_vulnerabilities}
                        </Link>
                      ) : (
                        member.open_vulnerabilities
                      )}
                    </td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/security?status=OPEN&severity=CRITICAL_HIGH&assigneeId=${encodeURIComponent(String(member.user_id))}&assigneeName=${encodeURIComponent(member.full_name ?? member.email ?? 'Unknown')}`}
                          className="gitlab-member-commit-link"
                        >
                          {member.critical_or_high_open}
                        </Link>
                      ) : (
                        member.critical_or_high_open
                      )}
                    </td>
                    <td>
                      {projectId ? (
                        <Link
                          to={`/projects/${projectId}/gitlab/issues?status=OPENED&overdue=1&assigneeId=${encodeURIComponent(String(member.user_id))}&assigneeName=${encodeURIComponent(member.full_name ?? member.email ?? 'Unknown')}`}
                          className="gitlab-member-commit-link"
                        >
                          {member.overdue_tasks}
                        </Link>
                      ) : (
                        member.overdue_tasks
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
