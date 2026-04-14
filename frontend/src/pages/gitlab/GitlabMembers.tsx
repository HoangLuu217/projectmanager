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
          <h2>GitLab Member Scores</h2>
        </div>
      </div>

      <div className="gitlab-members-toolbar">
        <span className="gitlab-members-count">Showing {filteredMembers.length} / {members.length} members</span>
        <div className="gitlab-members-search">
          <i className="bi bi-search" />
          <input
            type="text"
            placeholder="Search by name or email"
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
          />
        </div>
      </div>

      {members.length === 0 ? (
        <div className="empty-card">
          <h3>No member data found</h3>
          <p>
            Member score data has not been synced yet, or this project has no GitLab data.
          </p>
        </div>
      ) : (
        <div className="gitlab-member-table-shell">
          <div className="gitlab-member-table-wrapper">
            <table className="gitlab-member-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Score</th>
                  <th>Commits</th>
                  <th>Active days</th>
                  <th>Pipeline %</th>
                  <th>Failed</th>
                  <th>MR open</th>
                  <th>MR merged</th>
                  <th>MR 24h</th>
                  <th>MR 48h</th>
                  <th>Review cycles</th>
                  <th>Vuln open</th>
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
                          to={`/projects/${projectId}/gitlab/merge-requests?${buildAuthorQuery(member)}&tab=OPEN&overdue24h=1`}
                          className="gitlab-member-commit-link"
                        >
                          {member.pending_review_over_24h}
                        </Link>
                      ) : (
                        member.pending_review_over_24h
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
                          to={`/projects/${projectId}/gitlab/merge-requests?${buildAuthorQuery(member)}&tab=OPEN`}
                          className="gitlab-member-commit-link"
                        >
                          {member.review_cycles_estimated}
                        </Link>
                      ) : (
                        member.review_cycles_estimated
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
