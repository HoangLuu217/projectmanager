import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { analyticsService, type SprintDashboard } from '../../services/analytics.service';
import { timelineService, type SprintTimeline, type TimelineStats } from '../../services/timeline.service';
import { sprintService } from '../../services/sprint.service';
import toast from 'react-hot-toast';
import '../../styles/admin-analytics.css';

type ViewMode = 'analytics' | 'gantt';

export const AdminSprintAnalyticsPage = () => {
  const { projectId, sprintId } = useParams<{ projectId: string; sprintId: string }>();
  const sprintIdNum = sprintId ? parseInt(sprintId, 10) : null;

  // View state
  const [viewMode, setViewMode] = useState<ViewMode>('analytics');

  // Analytics data
  const [dashboard, setDashboard] = useState<SprintDashboard | null>(null);

  // Timeline data
  const [timeline, setTimeline] = useState<SprintTimeline | null>(null);
  const [stats, setStats] = useState<TimelineStats | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Load data when sprint changes
  useEffect(() => {
    if (!sprintIdNum) return;

    const loadData = async () => {
      try {
        setLoading(true);
        setError(null);

        if (viewMode === 'analytics') {
          const data = await analyticsService.getSprintDashboard(sprintIdNum);
          setDashboard(data);
        } else {
          const [timelineData, statsData] = await Promise.all([
            timelineService.getSprintTimeline(sprintIdNum),
            timelineService.getTimelineStats(sprintIdNum),
          ]);
          setTimeline(timelineData);
          setStats(statsData);
        }
      } catch (err) {
        setError(`Failed to load data: ${err}`);
        toast.error('Failed to load data');
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [sprintIdNum, viewMode]);

  // ========== ANALYTICS VIEW HELPERS ==========
  const getRiskColor = (severity: string) => {
    switch (severity) {
      case 'HIGH': return 'danger';
      case 'MEDIUM': return 'warning';
      case 'LOW': return 'info';
      default: return 'secondary';
    }
  };

  // ========== GANTT VIEW HELPERS ==========
  const getStatusBadgeColor = (status: string) => {
    const statusMap: { [key: string]: string } = {
      NOT_STARTED: 'secondary',
      IN_PROGRESS: 'warning',
      IN_CODE_REVIEW: 'info',
      IN_TEST: 'primary',
      READY_FOR_DEMO: 'success',
      DONE: 'success',
    };
    return statusMap[status] || 'secondary';
  };

  const getStatusLabel = (status: string) => {
    const labels: { [key: string]: string } = {
      NOT_STARTED: 'Not Started',
      IN_PROGRESS: 'In Progress',
      IN_CODE_REVIEW: 'Code Review',
      IN_TEST: 'In Test',
      READY_FOR_DEMO: 'Ready for Demo',
      DONE: 'Done',
    };
    return labels[status] || status;
  };

  const calculateDaysUntilDue = (dueDate: string | null) => {
    if (!dueDate) return null;
    const today = new Date();
    const due = new Date(dueDate);
    const days = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return days;
  };

  const getDueDateColor = (daysRemaining: number | null) => {
    if (daysRemaining === null) return 'secondary';
    if (daysRemaining < 0) return 'danger';
    if (daysRemaining === 0) return 'danger';
    if (daysRemaining <= 3) return 'warning';
    return 'success';
  };

  return (
    <>
      <div className="admin-section-page admin-analytics-page">
        {/* ===== HEADER HERO ===== */}
        <header className="admin-analytics-hero">
          <div className="admin-analytics-hero__content">
            <div className="admin-analytics-hero__copy">
              <h2>Sprint Analytics</h2>
              <p className="admin-analytics-hero__subtitle">
                Monitor sprint progress, track team workload, and identify risks.
              </p>
            </div>

            <div className="admin-analytics-controls">
              <div className="admin-analytics-controls__group">
                <label className="admin-analytics-label">View Mode</label>
                <div className="btn-group btn-group-sm" role="group">
                  <button
                    type="button"
                    className={`btn btn-outline-primary ${viewMode === 'analytics' ? 'active' : ''}`}
                    onClick={() => setViewMode('analytics')}
                  >
                    Analytics
                  </button>
                  <button
                    type="button"
                    className={`btn btn-outline-primary ${viewMode === 'gantt' ? 'active' : ''}`}
                    onClick={() => setViewMode('gantt')}
                  >
                    Timeline
                  </button>
                </div>
              </div>
            </div>
          </div>
        </header>

      {error && (
        <div className="admin-analytics-alert admin-analytics-alert--error">
          <strong>Error:</strong> {error}
        </div>
      )}

      {loading ? (
        <div className="admin-analytics-loading">
          <div className="admin-analytics-loading__spinner" />
          <p>Loading analytics...</p>
        </div>
      ) : !sprintIdNum ? (
        <div className="admin-analytics-empty">
          <h3>No Sprint Selected</h3>
          <p>Navigate to a sprint to view analytics.</p>
        </div>
        ) : (
        <>
          {/* ========== ANALYTICS VIEW ========== */}
          {viewMode === 'analytics' && dashboard ? (
            <>
              {/* Task Status Overview */}
              {dashboard.breakdown && (
                <div className="card mb-4">
                  <div className="card-header">
                    <h5 className="mb-0">Task Status Overview</h5>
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
              {dashboard.burndown && (
                <div className="card mb-4">
                  <div className="card-header">
                    <h5 className="mb-0">Burndown Chart</h5>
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
              {dashboard.workload && (
                <div className="card mb-4">
                  <div className="card-header">
                    <h5 className="mb-0">Team Workload Distribution</h5>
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
              {dashboard.risks && dashboard.risks.total_risks > 0 && (
                <div className="card mb-4">
                  <div className="card-header bg-danger bg-opacity-10">
                    <h5 className="mb-0">Risk Alerts ({dashboard.risks.total_risks})</h5>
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

              {dashboard.risks && dashboard.risks.total_risks === 0 && (
                <div className="alert alert-success">
                  No risks detected. Sprint is on track.
                </div>
              )}
            </>
          ) : null}

          {/* ========== GANTT/TIMELINE VIEW ========== */}
          {viewMode === 'gantt' && timeline && stats ? (
            <>
              {/* Timeline Stats Summary */}
              <div className="card mb-4">
                <div className="card-header">
                  <h5 className="mb-0">Sprint Progress</h5>
                </div>
                <div className="card-body">
                  <div className="row">
                    <div className="col-md-3">
                      <div className="text-center">
                        <h6 className="text-muted mb-2">Total Tasks</h6>
                        <h3>{stats.total_tasks}</h3>
                      </div>
                    </div>
                    <div className="col-md-3">
                      <div className="text-center">
                        <h6 className="text-muted mb-2">Completed</h6>
                        <h3 className="text-success">{stats.completed_tasks}</h3>
                      </div>
                    </div>
                    <div className="col-md-3">
                      <div className="text-center">
                        <h6 className="text-muted mb-2">In Progress</h6>
                        <h3 className="text-warning">{stats.in_progress_tasks}</h3>
                      </div>
                    </div>
                    <div className="col-md-3">
                      <div className="text-center">
                        <h6 className="text-muted mb-2">Days Left</h6>
                        <h3 className={stats.days_remaining <= 3 ? 'text-danger' : ''}>
                          {stats.days_remaining}
                        </h3>
                      </div>
                    </div>
                  </div>

                  <div className="mt-3">
                    <h6>Overall Progress</h6>
                    <div className="progress">
                      <div
                        className="progress-bar"
                        role="progressbar"
                        style={{
                          width: `${stats.completion_percentage}%`,
                          backgroundColor: stats.completion_percentage >= 75 ? '#198754' : '#0dcaf0',
                        }}
                      >
                        {stats.completion_percentage}%
                      </div>
                    </div>
                  </div>

                  {stats.at_risk_tasks > 0 && (
                    <div className="alert alert-warning mt-3 mb-0">
                      {stats.at_risk_tasks} task(s) at risk of missing deadline
                    </div>
                  )}
                </div>
              </div>

              {/* Task Timeline Table */}
              <div className="card mb-4">
                <div className="card-header">
                  <h5 className="mb-0">
                    Task Timeline
                    <small className="text-muted ms-2">
                      {timeline.sprint_start} to {timeline.sprint_end}
                    </small>
                  </h5>
                </div>
                <div className="card-body">
                  <div style={{ overflowX: 'auto' }}>
                    <table className="table table-hover table-sm">
                      <thead>
                        <tr>
                          <th style={{ minWidth: '300px' }}>Task</th>
                          <th style={{ minWidth: '150px' }}>Assigned To</th>
                          <th style={{ minWidth: '120px' }}>Status</th>
                          <th style={{ minWidth: '100px' }}>Due Date</th>
                          <th style={{ minWidth: '200px' }}>Progress</th>
                        </tr>
                      </thead>
                      <tbody>
                        {timeline.tasks.map((task) => {
                          const daysRemaining = calculateDaysUntilDue(task.due_date);
                          return (
                            <tr key={task.id}>
                              <td>
                                <strong>{task.title}</strong>
                                {task.description && (
                                  <div className="text-muted small">{task.description.substring(0, 50)}...</div>
                                )}
                              </td>
                              <td>
                                <small>{task.assigned_name || 'Unassigned'}</small>
                              </td>
                              <td>
                                <span className={`badge bg-${getStatusBadgeColor(task.status)}`}>
                                  {getStatusLabel(task.status)}
                                </span>
                              </td>
                              <td>
                                {task.due_date ? (
                                  <div>
                                    <small>{task.due_date}</small>
                                    {daysRemaining !== null && (
                                      <div className={`small text-${getDueDateColor(daysRemaining)}`}>
                                        {daysRemaining < 0
                                          ? `${Math.abs(daysRemaining)} days overdue`
                                          : daysRemaining === 0
                                            ? 'Due today'
                                            : `${daysRemaining} days left`}
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-muted">No date</span>
                                )}
                              </td>
                              <td>
                                <div className="progress" style={{ height: '24px' }}>
                                  <div
                                    className="progress-bar"
                                    role="progressbar"
                                    style={{
                                      width: `${task.percentage_complete ?? 0}%`,
                                      backgroundColor:
                                        (task.percentage_complete ?? 0) === 100
                                          ? '#198754'
                                          : (task.percentage_complete ?? 0) >= 75
                                            ? '#0dcaf0'
                                            : (task.percentage_complete ?? 0) >= 50
                                              ? '#0d6efd'
                                              : '#ffc107',
                                    }}
                                  >
                                    <small>{task.percentage_complete ?? 0}%</small>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>

                    {timeline.tasks.length === 0 && (
                      <div className="text-center py-4">
                        <p className="text-muted">No tasks in this sprint</p>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Legend */}
              <div className="card">
                <div className="card-header">
                  <h6 className="mb-0">Legend</h6>
                </div>
                <div className="card-body">
                  <div className="row">
                    <div className="col-md-6">
                      <h6 className="mb-2">Status Badges</h6>
                      {[
                        { status: 'NOT_STARTED', color: 'secondary' },
                        { status: 'IN_PROGRESS', color: 'warning' },
                        { status: 'IN_CODE_REVIEW', color: 'info' },
                        { status: 'IN_TEST', color: 'primary' },
                        { status: 'DONE', color: 'success' },
                      ].map((item) => (
                        <div key={item.status} className="mb-1">
                          <span className={`badge bg-${item.color}`}>{getStatusLabel(item.status)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="col-md-6">
                      <h6 className="mb-2">Progress Bar Colors</h6>
                      <div className="mb-2">
                        <small>0-25%: Not started</small>
                        <div className="progress" style={{ height: '16px' }}>
                          <div className="progress-bar" style={{ width: '25%', backgroundColor: '#ffc107' }} />
                        </div>
                      </div>
                      <div className="mb-2">
                        <small>25-50%: In progress</small>
                        <div className="progress" style={{ height: '16px' }}>
                          <div className="progress-bar" style={{ width: '50%', backgroundColor: '#0d6efd' }} />
                        </div>
                      </div>
                      <div className="mb-2">
                        <small>50-75%: Almost done</small>
                        <div className="progress" style={{ height: '16px' }}>
                          <div className="progress-bar" style={{ width: '75%', backgroundColor: '#0dcaf0' }} />
                        </div>
                      </div>
                      <div>
                        <small>75-100%: Completed</small>
                        <div className="progress" style={{ height: '16px' }}>
                          <div className="progress-bar" style={{ width: '100%', backgroundColor: '#198754' }} />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </>
          ) : null}
        </>
      )}
      </div>
    </>
  );
};

export default AdminSprintAnalyticsPage;
