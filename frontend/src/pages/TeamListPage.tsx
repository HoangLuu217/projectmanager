import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { userService } from '../services/user.service';
import { teamService, type Team } from '../services/team.service';

export const TeamListPage = () => {
  const { projectId } = useParams();
  const parsedProjectId = Number(projectId);

  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadData();
  }, [parsedProjectId]);

  const loadData = async () => {
    try {
      if (Number.isNaN(parsedProjectId)) {
        setError('Invalid project id.');
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);

      await userService.getCurrentUser();
      const teamList = await teamService.getTeamsByProject(parsedProjectId);
      setTeams(teamList);
    } catch (err) {
      console.error('Failed to load team list:', err);
      setError('Unable to load teams in this project.');
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="page-shell">
        <p>Loading teams...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="page-shell">
        <p className="error-text">{error}</p>
        <button type="button" className="btn btn-secondary" onClick={loadData}>
          Try again
        </button>
      </div>
    );
  }

  return (
    <>
      <section className="dashboard-section">
        <div className="section-header">
          <h2>Team List</h2>
          <p>Project #{parsedProjectId} has {teams.length} team(s).</p>
        </div>

        {teams.length === 0 ? (
          <div className="empty-card">
            <p>No teams found in this project.</p>
          </div>
        ) : (
          <div className="project-grid">
            {teams.map((team) => (
              <article key={team.id} className="project-card">
                <div>
                  <h3>{team.name}</h3>
                  <p className="project-description">Team ID: #{team.id}</p>
                </div>
                <div className="project-actions">
                  <Link className="btn btn-primary" to={`/projects/${parsedProjectId}/teams/${team.id}`}>
                    View Details
                  </Link>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </>
  );
};
