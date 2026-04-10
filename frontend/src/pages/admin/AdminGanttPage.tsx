import { useState, useEffect } from 'react';
import { timelineService, type SprintTimeline, type TimelineStats } from '../../services/timeline.service';
import { projectService, type Project } from '../../services/project.service';
import { sprintService } from '../../services/sprint.service';
import toast from 'react-hot-toast';

export const AdminGanttPage = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [sprints, setSprints] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [selectedSprintId, setSelectedSprintId] = useState<number | null>(null);

  // Timeline data
  const [timeline, setTimeline] = useState<SprintTimeline | null>(null);
  const [stats, setStats] = useState<TimelineStats | null>(null);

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

  // Load timeline data when sprint changes
  useEffect(() => {
    if (!selectedSprintId) return;

    const loadTimeline = async () => {
      try {
        setLoading(true);
        setError(null);
        const [timelineData, statsData] = await Promise.all([
          timelineService.getSprintTimeline(selectedSprintId),
          timelineService.getTimelineStats(selectedSprintId),
        ]);
        setTimeline(timelineData);
        setStats(statsData);
      } catch (err) {
        setError(`Failed to load timeline: ${err}`);
        toast.error('Failed to load timeline');
      } finally {
        setLoading(false);
      }
    };
    loadTimeline();
  }, [selectedSprintId]);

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
    <div className="container-fluid py-4">
      <h1 className="mb-4">📅 Task Timeline / Gantt Chart</h1>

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
      ) : timeline ? (
        <>
          {/* Timeline Stats Summary */}
          {stats && (
            <div className="card mb-4">
              <div className="card-header">
                <h5 className="mb-0">📊 Sprint Progress</h5>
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
                    ⚠️ {stats.at_risk_tasks} task(s) at risk of missing deadline
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Gantt Timeline View */}
          <div className="card mb-4">
            <div className="card-header">
              <h5 className="mb-0">
                📅 Task Timeline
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
      ) : (
        <div className="alert alert-info">
          Select a project and sprint to view timeline.
        </div>
      )}
    </div>
  );
};

export default AdminGanttPage;
