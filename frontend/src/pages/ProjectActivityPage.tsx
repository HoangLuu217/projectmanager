import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { projectService, type Project, type ProjectActivity } from '../services/project.service';
import { formatVietnamDateTime } from '../utils/datetime';
import {
  connectTeamRealtimeSocket,
  disconnectTeamRealtimeSocket,
  subscribeProjectRealtime,
} from '../services/team-realtime-socket.service';

export const ProjectActivityPage = () => {
  const { id } = useParams();
  const { accessToken } = useAuth();
  const projectId = Number(id);

  const [project, setProject] = useState<Project | null>(null);
  const [activities, setActivities] = useState<ProjectActivity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadData();
  }, [projectId]);

  useEffect(() => {
    if (!Number.isFinite(projectId) || !accessToken) {
      return;
    }

    const refreshActivities = async () => {
      try {
        const activityData = await projectService.getProjectActivities(projectId);
        setActivities(activityData);
      } catch {
        // Keep existing activity list on transient polling errors.
      }
    };

    connectTeamRealtimeSocket(accessToken);
    const off = subscribeProjectRealtime(projectId, (event) => {
      if (event.project_id !== projectId) {
        return;
      }

      if (event.source === 'team' || event.source === 'gitlab-activity') {
        void refreshActivities();
      }
    });

    return () => {
      off();
      disconnectTeamRealtimeSocket();
    };
  }, [accessToken, projectId]);

  const loadData = async () => {
    if (!Number.isFinite(projectId)) {
      setError('Invalid project id.');
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const [projectData, activityData] = await Promise.all([
        projectService.getProjectById(projectId),
        projectService.getProjectActivities(projectId),
      ]);
      setProject(projectData);
      setActivities(activityData);
    } catch (err: any) {
      const message = err?.response?.data?.error || 'Unable to load project activity.';
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  const formatActivityLabel = (activity: ProjectActivity) => {
    const actorName = activity.actor?.name || activity.actor?.username || 'Unknown';
    const action = activity.action || activity.type;
    if (activity.source === 'GITLAB') {
      return `${actorName}: ${action}`;
    }
    return `${actorName}: ${activity.type.replace(/_/g, ' ')}`;
  };

  if (loading) {
    return (
      <section className="project-detail-shell">
        <div className="empty-card">
          <p>Loading project activity...</p>
        </div>
      </section>
    );
  }

  if (error || !project) {
    return (
      <section className="project-detail-shell">
        <div className="empty-card">
          <p className="error-text">{error ?? 'Project not found.'}</p>
          <button type="button" className="btn btn-secondary" onClick={() => void loadData()}>
            Try again
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="project-detail-shell project-overview-page">
      <header className="project-detail-hero">
        <div className="project-detail-hero__content">
          <div className="project-detail-hero__title-row">
            <div className="project-detail-hero__title">
              <p className="project-detail-hero__eyebrow">Project workspace</p>
              <h1>{project.name} - Activity</h1>
            </div>
            <div className="project-detail-hero__actions">
              <Link className="btn btn-secondary" to={`/projects/${projectId}`}>
                Back to overview
              </Link>
            </div>
          </div>
          <p className="project-detail-hero__description">All recorded actions for this project, including internal actions and GitLab events.</p>
        </div>
      </header>

      <section className="project-detail-panel project-overview-activity-panel">
        <div className="project-detail-panel__header">
          <h2>Project activity</h2>
          <p>{activities.length} records</p>
        </div>

        {activities.length === 0 ? (
          <div className="empty-card">
            <p>No activity found for this project.</p>
          </div>
        ) : (
          <div className="project-activity-list">
            {activities.map((activity) => (
              <div className="project-activity-row" key={activity.id}>
                <div className="project-activity-row__main">
                  <strong>{formatActivityLabel(activity)}</strong>
                  <span>
                    {activity.source} - {activity.entity_type} #{activity.entity_id}
                  </span>
                  {activity.source === 'GITLAB' && activity.commit ? (
                    <div className="project-activity-row__commit">
                      {activity.commit.title ? <span>Commit: {activity.commit.title}</span> : null}
                      {activity.commit.ref ? <span>Ref: {activity.commit.ref}</span> : null}
                      {activity.commit.action ? <span>Action: {activity.commit.action}</span> : null}
                      {activity.commit.ref_type ? <span>Ref type: {activity.commit.ref_type}</span> : null}
                    </div>
                  ) : null}
                </div>
                <div className="project-activity-row__meta">
                  <span>{formatVietnamDateTime(activity.occurred_at)}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </section>
  );
};
