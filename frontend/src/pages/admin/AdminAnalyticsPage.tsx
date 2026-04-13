import { useState, useEffect } from 'react';
import { analyticsService, type SprintDashboard } from '../../services/analytics.service';
import { projectService, type Project } from '../../services/project.service';
import { sprintService } from '../../services/sprint.service';
import toast from 'react-hot-toast';

export const AdminAnalyticsPage = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [sprints, setSprints] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [selectedSprintId, setSelectedSprintId] = useState<number | null>(null);

  // Dashboard data
  const [dashboard, setDashboard] = useState<SprintDashboard | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load projects on mount
  useEffect(() => {
    const loadProjects = async () => {
      try {
        const data = await projectService.getProjects();
        setProjects(data);
        if (data.length > 0) {
          setSelectedProjectId(data[0].id);
        }
      } catch (err) {
        toast.error('Failed to load projects');
      }
    };
    loadProjects();
  }, []);

  // Load sprints when project changes
  useEffect(() => {
    if (!selectedProjectId) return;

    const loadSprints = async () => {
      try {
        const response = await sprintService.getByProject(selectedProjectId);
        const data = response.data;
        setSprints(data);
        if (data.length > 0) {
          setSelectedSprintId(data[0].id);
        }
      } catch (err) {
        toast.error('Failed to load sprints');
      }
    };
    loadSprints();
  }, [selectedProjectId]);

  // Load analytics data when sprint changes
  useEffect(() => {
    if (!selectedSprintId) return;

    const loadAnalytics = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await analyticsService.getSprintDashboard(selectedSprintId);
        setDashboard(data);
      } catch (err) {
        setError(`Failed to load analytics: ${err}`);
        toast.error('Failed to load analytics');
      } finally {
        setLoading(false);
      }
    };
    loadAnalytics();
  }, [selectedSprintId]);

  const getProgressColor = (percentage: number) => {
    if (percentage >= 75) return 'bg-success';
    if (percentage >= 50) return 'bg-info';
    if (percentage >= 25) return 'bg-warning';
    return 'bg-danger';
  };

  const getRiskColor = (severity: string) => {
    switch (severity) {
      case 'HIGH': return 'danger';
      case 'MEDIUM': return 'warning';
      case 'LOW': return 'info';
      default: return 'secondary';
    }
  };

  return (
    <div className="container-fluid py-4">
      <h1 className="mb-4">📊 Sprint Analytics Dashboard</h1>

      {/* Selectors */}
      <div className="row mb-4">
        <div className="col-md-6">
          <label className="form-label">Select Project</label>
          <select
            className="form-select"
            value={selectedProjectId || ''}
            onChange={(e) => setSelectedProjectId(parseInt(e.target.value, 10))}
          >
            <option value="">Choose a project...</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="col-md-6">
          <label className="form-label">Select Sprint</label>
          <select
            className="form-select"
            value={selectedSprintId || ''}
            onChange={(e) => setSelectedSprintId(parseInt(e.target.value, 10))}
          >
            <option value="">Choose a sprint...</option>
            {sprints.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="text-center">
          <div className="spinner-border" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
        </div>
      ) : dashboard ? (
        <>
          {/* Task Status Overview */}
          {dashboard?.breakdown && (
            <div className="card mb-4">
              <div className="card-header">
                <h5 className="mb-0">📋 Task Status Overview</h5>
              </div>
              <div className="card-body">
                <div className="row">
                  {[
                    { label: 'Total', count: dashboard.breakdown.breakdown.total, color: 'secondary' },
                    { label: 'Not Started', count: dashboard.breakdown.breakdown.not_started, color: 'danger' },
                    { label: 'In Progress', count: dashboard.breakdown.breakdown.in_progress, color: 'warning' },
                    { label: 'Code Review', count: dashboard.breakdown.breakdown.in_code_review, color: 'info' },
                    { label: 'In Test', count: dashboard.breakdown.breakdown.in_test, color: 'primary' },
                    { label: 'Ready for Demo', count: dashboard.breakdown.breakdown.ready_for_demo, color: 'success' },
                    { label: 'Done', count: dashboard.breakdown.breakdown.done, color: 'success' },
                  ].map((item) => (
                    <div key={item.label} className="col-md-4 col-lg-2 mb-3">
                      <div className={`alert alert-${item.color} text-center`}>
                        <p className="small mb-1">{item.label}</p>
                        <h5 className="mb-0">{item.count}</h5>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Burndown Chart */}
          {dashboard?.burndown && (
            <div className="card mb-4">
              <div className="card-header">
                <h5 className="mb-0">📉 Burndown Chart</h5>
              </div>
              <div className="card-body">
                <p className="text-muted">
                  Total Tasks: {dashboard.burndown.total_tasks} | Sprint Days: {dashboard.burndown.sprint_days}
                </p>

                <div className="table-responsive">
                  <table className="table table-sm">
                    <thead>
                      <tr>
                        <th>Day</th>
                        <th>Date</th>
                        <th>Ideal</th>
                        <th>Actual</th>
                        <th>Completed</th>
                      </tr>
                    </thead>
                    <tbody>
                      {dashboard.burndown.data.slice(0, 10).map((point: any, idx: number) => (
                        <tr key={idx}>
                          <td>{point.day}</td>
                          <td>{point.date}</td>
                          <td>
                            <span className="badge bg-info">{point.ideal}</span>
                          </td>
                          <td>
                            <span className={`badge bg-${point.remaining === 0 ? 'success' : 'warning'}`}>
                              {point.remaining}
                            </span>
                          </td>
                          <td>
                            <span className="badge bg-success">{point.completed}</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* Team Workload */}
          {dashboard?.workload && (
            <div className="card mb-4">
              <div className="card-header">
                <h5 className="mb-0">👥 Team Workload Distribution</h5>
              </div>
              <div className="card-body">
                <div className="row">
                  {dashboard.workload.workload.map((member: any) => (
                    <div key={member.user_id} className="col-md-6 mb-4">
                      <div className="card">
                        <div className="card-body">
                          <h6 className="card-title">{member.user_name}</h6>
                          <p className="small text-muted mb-2">Total Tasks: {member.total}</p>

                          <div className="mb-2">
                            <small>Completed</small>
                            <div className="progress" style={{ height: '20px' }}>
                              <div
                                className="progress-bar bg-success"
                                role="progressbar"
                                style={{
                                  width: `${(member.done / Math.max(member.total, 1)) * 100}%`,
                                }}
                              >
                                {member.done}
                              </div>
                            </div>
                          </div>

                          <div className="mb-2">
                            <small>In Progress</small>
                            <div className="progress" style={{ height: '20px' }}>
                              <div
                                className="progress-bar bg-warning"
                                role="progressbar"
                                style={{
                                  width: `${(member.in_progress / Math.max(member.total, 1)) * 100}%`,
                                }}
                              >
                                {member.in_progress}
                              </div>
                            </div>
                          </div>

                          <div>
                            <small>Not Started</small>
                            <div className="progress" style={{ height: '20px' }}>
                              <div
                                className="progress-bar bg-danger"
                                role="progressbar"
                                style={{
                                  width: `${(member.not_started / Math.max(member.total, 1)) * 100}%`,
                                }}
                              >
                                {member.not_started}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Risks & Alerts */}
          {dashboard?.risks && dashboard.risks.total_risks > 0 && (
            <div className="card mb-4">
              <div className="card-header bg-danger bg-opacity-10">
                <h5 className="mb-0">⚠️ Risk Alerts ({dashboard.risks.total_risks})</h5>
                <small className="text-muted">Risk Level: {dashboard.risks.risk_level}</small>
              </div>
              <div className="card-body">
                {dashboard.risks.risks.map((risk: any, idx: number) => (
                  <div key={idx} className="alert alert-dismissible" role="alert">
                    <button type="button" className="btn-close" data-bs-dismiss="alert"></button>
                    <h6 className={`alert-heading text-${getRiskColor(risk.severity)}`}>
                      [{risk.severity}] {risk.type}
                    </h6>
                    <p className="mb-1">{risk.message}</p>
                    {risk.details && risk.details.length > 0 && (
                      <small className="d-block">
                        <ul className="mb-0">
                          {risk.details.slice(0, 3).map((detail: any, dIdx: number) => (
                            <li key={dIdx}>
                              {typeof detail === 'object'
                                ? Object.values(detail).join(' - ')
                                : String(detail)}
                            </li>
                          ))}
                          {risk.details.length > 3 && (
                            <li>... and {risk.details.length - 3} more</li>
                          )}
                        </ul>
                      </small>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {dashboard?.risks && dashboard.risks.total_risks === 0 && (
            <div className="alert alert-success">
              ✅ No risks detected! Sprint is on track.
            </div>
          )}
        </>
      ) : (
        <div className="alert alert-info">
          Select a project and sprint to view analytics.
        </div>
      )}
    </div>
  );
};

export default AdminAnalyticsPage;
