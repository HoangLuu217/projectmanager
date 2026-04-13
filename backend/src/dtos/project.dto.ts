import { ProjectRole } from '../models/project-member.model';
import { ProjectPermission } from '../models/project-member-permission.model';
import { ProjectStatus } from '../models/project.model';

// Project DTOs
export interface CreateProjectDto {
  name: string;
  description?: string;
  status?: ProjectStatus; // will default to ACTIVE if omitted
}

export interface CreateGitlabProjectDto {
  name: string;
  description?: string;
  status?: ProjectStatus;
  visibility?: "private" | "internal" | "public";
  initialize_with_readme?: boolean;
}

export interface ProjectTokenOptionsDto {
  scopes?: string[];
  access_level?: number;
  expires_days?: number | null;
}

export type RotateProjectAccessTokenDto = ProjectTokenOptionsDto;

export interface ProjectAccessTokenInfoDto {
  has_token: boolean;
  access_token: string | null;
  token_expires_at: Date | null;
  repo_id: string | null;
}

export interface GitlabRepositorySummaryDto {
  id: number;
  name: string;
  path_with_namespace: string;
  web_url: string;
  visibility?: string;
  default_branch?: string | null;
}

export interface LinkGitlabRepositoryDto {
  repo_id: string;
}

export interface UpdateProjectDto {
  name?: string;
  description?: string;
  status?: ProjectStatus;
}

export interface ProjectCodeActivityMetricsDto {
  commits_last_30_days: number;
  active_days_last_30_days: number;
}

export interface ProjectPipelineMetricsDto {
  total_pipelines_last_30_days: number;
  success_rate: number;
  failed_pipelines: number;
  average_coverage: number;
  slow_pipelines: number;
}

export interface ProjectMergeRequestMetricsDto {
  open_merge_requests: number;
  merged_merge_requests: number;
  average_merge_time_hours: number;
  review_cycles_estimated: number;
  pending_review_over_24h: number;
  pending_review_over_48h: number;
}

export interface ProjectSecurityMetricsDto {
  open_vulnerabilities: number;
  new_vulnerabilities_last_30_days: number;
  critical_or_high_open: number;
  fixed_vulnerabilities_this_month: number;
  average_open_to_fixed_days: number;
  overdue_vulnerabilities: number;
}

export interface ProjectDeliveryMetricsDto {
  completed_tasks_last_30_days: number;
  sprint_completion_rate: number;
  overdue_tasks: number;
}

export interface ProjectQualityMetricsDto {
  latest_weekly_score: number | null;
  average_weekly_score: number | null;
}

export type ProjectHealthTone = 'good' | 'warn' | 'bad';

export interface ProjectWeeklyTrendDto {
  week_start: string;
  score: number | null;
}

export interface ProjectMemberHealthSummaryDto {
  user_id: number;
  full_name: string | null;
  email: string | null;
  role: ProjectRole;
  commits_last_30_days: number;
  active_days_last_30_days: number;
  open_merge_requests: number;
  merged_merge_requests: number;
  average_merge_time_hours: number;
  review_cycles_estimated: number;
  pending_review_over_24h: number;
  pending_review_over_48h: number;
  total_pipelines_last_30_days: number;
  success_rate: number;
  failed_pipelines: number;
  average_coverage: number;
  slow_pipelines: number;
  open_vulnerabilities: number;
  new_vulnerabilities_last_30_days: number;
  critical_or_high_open: number;
  fixed_vulnerabilities_this_month: number;
  average_open_to_fixed_days: number;
  overdue_vulnerabilities: number;
  completed_tasks_last_30_days: number;
  sprint_completion_rate: number;
  overdue_tasks: number;
  latest_weekly_score: number | null;
}

export interface ProjectHealthInfoDto {
  metrics_scope: 'project' | 'user';
  target_user_id: number | null;
  label: 'Tốt' | 'Cần chú ý' | 'Nguy cơ' | 'Không xác định';
  tone: ProjectHealthTone;
  insights: string[];
  weekly_trend: ProjectWeeklyTrendDto[];
}

export interface ProjectMetricsDto {
  project_id: number;
  last_synced_at: string | null;
  code_activity: ProjectCodeActivityMetricsDto;
  pipeline_quality: ProjectPipelineMetricsDto;
  merge_request: ProjectMergeRequestMetricsDto;
  security: ProjectSecurityMetricsDto;
  delivery: ProjectDeliveryMetricsDto;
  quality: ProjectQualityMetricsDto;
  group_scores: {
    code_activity_score: number;
    pipeline_quality_score: number;
    review_effectiveness_score: number;
    security_delivery_score: number;
    overall_score: number | null;
  };
  health: ProjectHealthInfoDto;
  member_summary?: ProjectMemberHealthSummaryDto[];
}

// Project Member DTOs
export interface AddProjectMemberDto {
  user_id: number;
  role: ProjectRole;
}

export interface UpdateProjectMemberRoleDto {
  role: ProjectRole;
}

// Project Member Permission DTOs
export interface AddProjectMemberPermissionDto {
  user_id: number;
  permission: ProjectPermission;
}

export interface RemoveProjectMemberPermissionDto {
  user_id: number;
  permission: ProjectPermission;
}
