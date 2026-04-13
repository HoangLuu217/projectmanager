import api from '../api/axiosInstance';

// ============================================
// ANALYTICS SERVICE - Sprint Dashboard & KPIs
// ============================================

export interface BurndownDataPoint {
  day: number;
  date: string;
  remaining: number;
  ideal: number;
  completed: number;
}

export interface BurndownChart {
  sprint_id: number;
  total_tasks: number;
  sprint_days: number;
  data: BurndownDataPoint[];
}

export interface TeamWorkloadItem {
  user_id: number;
  user_name: string;
  total: number;
  not_started: number;
  in_progress: number;
  in_code_review: number;
  in_test: number;
  ready_for_demo: number;
  done: number;
}

export interface TeamWorkload {
  sprint_id: number;
  workload: TeamWorkloadItem[];
  total_tasks: number;
}

export interface TaskStatusBreakdown {
  sprint_id: number;
  breakdown: {
    total: number;
    not_started: number;
    in_progress: number;
    in_code_review: number;
    in_test: number;
    ready_for_demo: number;
    done: number;
  };
}

export interface VelocityData {
  sprint_id: number;
  sprint_name: string;
  end_date: string;
  completed_tasks: number;
  velocity: number;
}

export interface SprintVelocity {
  project_id: number;
  velocities: VelocityData[];
  average_velocity: number;
}

export interface RiskDetail {
  [key: string]: any;
}

export interface Risk {
  type: string;
  severity: 'LOW' | 'MEDIUM' | 'HIGH';
  count?: number;
  message: string;
  details?: RiskDetail[];
  completion_percentage?: number;
  days_remaining?: number;
}

export interface SprintRisks {
  sprint_id: number;
  risk_level: 'LOW' | 'MEDIUM' | 'HIGH';
  total_risks: number;
  risks: Risk[];
}

export interface SprintDashboard {
  sprint_id: number;
  burndown: BurndownChart;
  workload: TeamWorkload;
  breakdown: TaskStatusBreakdown;
  risks: SprintRisks;
}

class AdminSprintAnalyticsService {
  /**
   * Get burndown chart data for a sprint
   */
  async getBurndownData(sprintId: number): Promise<BurndownChart> {
    const response = await api.get(`/sprints/${sprintId}/analytics/burndown`);
    return response.data;
  }

  /**
   * Get team workload distribution
   */
  async getTeamWorkload(sprintId: number): Promise<TeamWorkload> {
    const response = await api.get(`/sprints/${sprintId}/analytics/workload`);
    return response.data;
  }

  /**
   * Get task status breakdown
   */
  async getTaskStatusBreakdown(sprintId: number): Promise<TaskStatusBreakdown> {
    const response = await api.get(`/sprints/${sprintId}/analytics/status-breakdown`);
    return response.data;
  }

  /**
   * Get sprint velocity history
   */
  async getSprintVelocity(projectId: number, lastNSprints?: number): Promise<SprintVelocity> {
    const params = lastNSprints ? { n: lastNSprints } : {};
    const response = await api.get(`/projects/${projectId}/analytics/velocity`, { params });
    return response.data;
  }

  /**
   * Get sprint risks
   */
  async getRiskFactors(sprintId: number): Promise<SprintRisks> {
    const response = await api.get(`/sprints/${sprintId}/analytics/risks`);
    return response.data;
  }

  /**
   * Get complete sprint dashboard summary
   */
  async getSprintDashboard(sprintId: number): Promise<SprintDashboard> {
    const response = await api.get(`/sprints/${sprintId}/analytics/dashboard`);
    return response.data;
  }
}

// ============================================
// TIMELINE SERVICE - Task progress & planning
// ============================================

export interface TaskTimelineInfo {
  id: number;
  title: string;
  status: string;
  assigned_to: number | null;
  assigned_name?: string;
  due_date: string | null;
  created_at: string;
  updated_at: string;
  description?: string | null;
  priority?: string;
  percentage_complete?: number;
}

export interface SprintTimeline {
  sprint_id: number;
  sprint_name: string;
  sprint_start: string;
  sprint_end: string;
  tasks: TaskTimelineInfo[];
}

export interface TimelineEvent {
  date: string;
  old_status: string;
  new_status: string;
  changed_by: string;
}

export interface TaskHistoryTimeline {
  task_id: number;
  task_title: string;
  created_at: string;
  updated_at: string;
  current_status: string;
  progress_percentage: number;
  timeline_events: TimelineEvent[];
}

export interface CriticalPathTask {
  id: number;
  title: string;
  duration_days: number;
  start_date?: string;
  due_date?: string;
  slack_days: number;
  is_critical: boolean;
}

export interface CriticalPath {
  sprint_id: number;
  critical_path: CriticalPathTask[];
  total_duration: number;
  warning_count: number;
}

export interface AtRiskTask {
  id: number;
  title: string;
  status: string;
  assigned_to: string;
  due_date: string;
  days_remaining: number;
  is_overdue: boolean;
  risk_level: 'CRITICAL' | 'HIGH' | 'MEDIUM';
}

export interface AtRiskData {
  sprint_id: number;
  at_risk_count: number;
  at_risk_tasks: AtRiskTask[];
}

export interface TimelineStats {
  sprint_id: number;
  total_tasks: number;
  completed_tasks: number;
  in_progress_tasks: number;
  remaining_tasks: number;
  at_risk_tasks: number;
  completion_percentage: number;
  days_remaining: number;
  sprint_end_date: string;
}

class AdminSprintTimelineService {
  /**
   * Get sprint timeline with all tasks
   */
  async getSprintTimeline(sprintId: number): Promise<SprintTimeline> {
    const response = await api.get(`/sprints/${sprintId}/timeline`);
    return response.data;
  }

  /**
   * Get task timeline history
   */
  async getTaskTimelineHistory(taskId: number): Promise<TaskHistoryTimeline> {
    const response = await api.get(`/tasks/${taskId}/timeline/history`);
    return response.data;
  }

  /**
   * Get critical path tasks
   */
  async getCriticalPath(sprintId: number): Promise<CriticalPath> {
    const response = await api.get(`/sprints/${sprintId}/timeline/critical-path`);
    return response.data;
  }

  /**
   * Get at-risk tasks
   */
  async getAtRiskTasks(sprintId: number): Promise<AtRiskData> {
    const response = await api.get(`/sprints/${sprintId}/timeline/at-risk`);
    return response.data;
  }

  /**
   * Get timeline statistics
   */
  async getTimelineStats(sprintId: number): Promise<TimelineStats> {
    const response = await api.get(`/sprints/${sprintId}/timeline/stats`);
    return response.data;
  }
}

export const adminSprintAnalyticsService = new AdminSprintAnalyticsService();
export const adminSprintTimelineService = new AdminSprintTimelineService();

// Backward compatibility exports
export const analyticsService = adminSprintAnalyticsService;
export const timelineService = adminSprintTimelineService;
