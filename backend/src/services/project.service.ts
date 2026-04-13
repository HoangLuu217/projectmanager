import { AppDataSource } from "../config/database";
import { Project, ProjectStatus } from "../models/project.model";
import { ProjectMember, ProjectRole } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { ProjectActivity } from "../models/project-activity.model";
import { GitlabConfig } from "../models/gitlab-config.model";
import { GitlabCommit } from "../models/gitlab-commit.model";
import { GitlabIssue } from "../models/gitlab-issue.model";
import { GitlabPipeline, PipelineStatus } from "../models/gitlab-pipeline.model";
import { GitlabMergeRequest, MergeRequestStatus } from "../models/gitlab-merge-request.model";
import { Vulnerability, VulnerabilitySeverity, VulnerabilityStatus } from "../models/vulnerability.model";
import { AuthProvider, UserProvider } from "../models/user-provider.model";
import { User, UserRole } from "../models/user.model";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { Task, TaskStatus } from "../models/task.model";
import { TaskComment } from "../models/task-comment.model";
import { TaskHistory } from "../models/task-history.model";
import { QualityScore } from "../models/quality-score.model";
import { ProjectFavorite } from "../models/project-favorite.model";
import { Team } from "../models/team.model";
import { TeamMember, TeamMemberStatus } from "../models/team-member.model";
import { Invitation } from "../models/invitation.model";
import { Meeting } from "../models/meeting.model";
import { gitlabService } from "./gitlab.service";
import {
  CreateProjectDto,
  CreateGitlabProjectDto,
  GitlabRepositorySummaryDto,
  LinkGitlabRepositoryDto,
  ProjectAccessTokenInfoDto,
  RotateProjectAccessTokenDto,
  UpdateProjectDto,
  AddProjectMemberDto,
  UpdateProjectMemberRoleDto,
  AddProjectMemberPermissionDto,
  RemoveProjectMemberPermissionDto,
  ProjectMetricsDto,
} from "../dtos/project.dto";
import { In, ILike, IsNull, MoreThanOrEqual, MoreThan, LessThan, LessThanOrEqual, Not } from "typeorm";

export class ProjectService {
  private projectRepo = AppDataSource.getRepository(Project);
  private projectMemberRepo = AppDataSource.getRepository(ProjectMember);
  private projectMemberPermissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private projectActivityRepo = AppDataSource.getRepository(ProjectActivity);
  private gitlabConfigRepo = AppDataSource.getRepository(GitlabConfig);
  private userProviderRepo = AppDataSource.getRepository(UserProvider);
  private userRepo = AppDataSource.getRepository(User);
  private gitlabIssueRepo = AppDataSource.getRepository(GitlabIssue);
  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);
  private taskCommentRepo = AppDataSource.getRepository(TaskComment);
  private taskHistoryRepo = AppDataSource.getRepository(TaskHistory);
  private qualityScoreRepo = AppDataSource.getRepository(QualityScore);
  private qualityScoreTableExistsPromise: Promise<boolean> | null = null;
  private gitlabCommitRepo = AppDataSource.getRepository(GitlabCommit);
  private gitlabPipelineRepo = AppDataSource.getRepository(GitlabPipeline);
  private gitlabMrRepo = AppDataSource.getRepository(GitlabMergeRequest);
  private vulnerabilityRepo = AppDataSource.getRepository(Vulnerability);
  private projectFavoriteRepo = AppDataSource.getRepository(ProjectFavorite);
  private teamRepo = AppDataSource.getRepository(Team);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);
  private invitationRepo = AppDataSource.getRepository(Invitation);
  private meetingRepo = AppDataSource.getRepository(Meeting);

  private async hasQualityScoreTable() {
    if (!this.qualityScoreTableExistsPromise) {
      this.qualityScoreTableExistsPromise = AppDataSource.query(
        "SELECT to_regclass('public.quality_scores') IS NOT NULL AS has_table",
      )
        .then((rows) => Boolean(rows?.[0]?.has_table))
        .catch(() => false);
    }

    return this.qualityScoreTableExistsPromise;
  }

  // ------------------- PROJECTS -------------------

  async createProject(userId: number, data: CreateProjectDto) {
    const project = this.projectRepo.create({
      ...data,
      created_by: userId,
    });

    const savedProject = await this.projectRepo.save(project);

    // Khi tạo project, tự động thêm creator làm member với quyền OWNER
    const ownerMember = await this.projectMemberRepo.save(
      this.projectMemberRepo.create({
        projectId: savedProject.id,
        userId,
        role: ProjectRole.OWNER,
      }),
    );

    await this.assignDefaultPermissions(ownerMember);

    return savedProject;
  }

  async createGitlabProject(userId: number, data: CreateGitlabProjectDto) {
    const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);

    const gitlabProject = await gitlabService.createProject(gitlabAccessToken, {
      name: data.name,
      description: data.description,
      visibility: data.visibility,
      initialize_with_readme: data.initialize_with_readme,
    });

    const localProject = await this.createProject(userId, {
      name: data.name,
      description: data.description,
      status: data.status,
    });

    localProject.gitlabProjectId = String(gitlabProject.id);
    localProject.gitlabProjectUrl = gitlabProject.web_url;
    await this.projectRepo.save(localProject);

    return localProject;
  }

  async rotateGitlabProjectAccessToken(
    userId: number,
    projectId: number,
    options?: RotateProjectAccessTokenDto,
  ) {
    const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);

    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error("Project not found");
    }

    const repoId = project.gitlabProjectId;
    if (!repoId) {
      throw new Error("GitLab project is not linked for this project");
    }

    const repoIdNumber = Number(repoId);
    if (!Number.isFinite(repoIdNumber)) {
      throw new Error("GitLab repo_id is invalid");
    }

    const token = await gitlabService.createProjectAccessToken(
      gitlabAccessToken,
      repoIdNumber,
      options,
    );

    let config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });
    if (!config) {
      config = this.gitlabConfigRepo.create({
        project_id: projectId,
        gitlab_repo_url: project.gitlabProjectUrl ?? `${process.env.GITLAB_BASE_URL ?? 'https://gitlab.com'}/${repoId}`,
        access_token: token.token,
        token_expires_at: token.expiresAt,
        repo_id: repoId,
      });
    } else {
      config.gitlab_repo_url = project.gitlabProjectUrl ?? config.gitlab_repo_url;
      config.access_token = token.token;
      config.token_expires_at = token.expiresAt;
      config.repo_id = repoId;
    }

    await this.gitlabConfigRepo.save(config);

    return {
      project_id: projectId,
      repo_id: repoId,
      token_expires_at: config.token_expires_at,
      message: 'Project Access Token created successfully',
    };
  }

  async getGitlabProjectAccessToken(projectId: number): Promise<ProjectAccessTokenInfoDto> {
    await this.ensureProjectExists(projectId);

    const config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });
    if (!config?.access_token) {
      return {
        has_token: false,
        access_token: null,
        token_expires_at: null,
        repo_id: config?.repo_id ?? null,
      };
    }

    return {
      has_token: true,
      access_token: config.access_token,
      token_expires_at: config.token_expires_at,
      repo_id: config.repo_id,
    };
  }

  async listGitlabRepositories(userId: number, projectId: number): Promise<GitlabRepositorySummaryDto[]> {
    await this.ensureProjectExists(projectId);

    const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);
    return gitlabService.listUserProjects(gitlabAccessToken);
  }

  async linkGitlabRepository(userId: number, projectId: number, data: LinkGitlabRepositoryDto) {
    const project = await this.ensureProjectExists(projectId);
    const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);

    const repoId = Number(data.repo_id);
    if (!Number.isFinite(repoId)) {
      throw new Error("GitLab repo_id is invalid");
    }

    const gitlabProject = await gitlabService.getProjectById(gitlabAccessToken, repoId);

    project.gitlabProjectId = String(gitlabProject.id);
    project.gitlabProjectUrl = gitlabProject.web_url;
    const savedProject = await this.projectRepo.save(project);

    let config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });
    if (!config) {
      config = this.gitlabConfigRepo.create({
        project_id: projectId,
        gitlab_repo_url: gitlabProject.web_url,
        repo_id: String(gitlabProject.id),
        // Fallback to OAuth token until a dedicated project access token is generated.
        access_token: gitlabAccessToken,
        token_expires_at: null,
      });
    } else {
      config.gitlab_repo_url = gitlabProject.web_url;
      config.repo_id = String(gitlabProject.id);
      if (!config.access_token) {
        config.access_token = gitlabAccessToken;
      }
    }

    await this.gitlabConfigRepo.save(config);

    return savedProject;
  }

  async getLinkedGitlabRepository(projectId: number) {
    const project = await this.ensureProjectExists(projectId);
    const config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });

    if (!config?.repo_id) {
      return null;
    }

    try {
      const repository = await gitlabService.getProjectById(config.access_token, Number(config.repo_id));
      return repository;
    } catch (error) {
      return {
        id: Number(config.repo_id),
        name: project.name,
        path_with_namespace: project.gitlabProjectUrl ?? config.gitlab_repo_url,
        web_url: project.gitlabProjectUrl ?? config.gitlab_repo_url,
        visibility: null,
        default_branch: null,
      };
    }
  }

  async getProjectMetrics(projectId: number, targetUserId?: number): Promise<ProjectMetricsDto> {
    const project = await this.ensureProjectExists(projectId);
    if (targetUserId) {
      const membership = await this.projectMemberRepo.findOneBy({ projectId, userId: targetUserId });
      if (!membership) {
        throw new Error('Requested user is not a member of this project');
      }
    }

    const config = await this.gitlabConfigRepo.findOneBy({ project_id: projectId });

    const now = new Date();
    const from30Days = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const weekWindowStart = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000);
    const todayDate = new Date(now);
    todayDate.setHours(0, 0, 0, 0);

    const codeActivity = {
      commits_last_30_days: 0,
      active_days_last_30_days: 0,
    };

    const pipelineQuality = {
      total_pipelines_last_30_days: 0,
      success_rate: 0,
      failed_pipelines: 0,
      average_coverage: 0,
      slow_pipelines: 0,
    };

    const mergeRequestMetrics = {
      open_merge_requests: 0,
      merged_merge_requests: 0,
      average_merge_time_hours: 0,
      review_cycles_estimated: 0,
      pending_review_over_24h: 0,
      pending_review_over_48h: 0,
    };

    const securityMetrics = {
      open_vulnerabilities: 0,
      new_vulnerabilities_last_30_days: 0,
      critical_or_high_open: 0,
      fixed_vulnerabilities_this_month: 0,
      average_open_to_fixed_days: 0,
      overdue_vulnerabilities: 0,
    };

    const deliveryMetrics = {
      completed_tasks_last_30_days: 0,
      sprint_completion_rate: 0,
      overdue_tasks: 0,
    };

    const qualityMetrics = {
      latest_weekly_score: null as number | null,
      average_weekly_score: null as number | null,
    };

    if (config) {
      const configId = config.id;

      const commitDayQuery = this.gitlabCommitRepo
        .createQueryBuilder('commit')
        .select('DATE(commit.committed_at)', 'day')
        .where('commit.gitlab_config_id = :configId', { configId })
        .andWhere('commit.committed_at >= :fromDate', { fromDate: from30Days.toISOString() });
      if (targetUserId) {
        commitDayQuery.andWhere('commit.author_id = :targetUserId', { targetUserId });
      }
      const commitRows = await commitDayQuery.groupBy('day').getRawMany();

      const commitCountWhere: any = {
        gitlab_config_id: configId,
        committed_at: MoreThanOrEqual(from30Days),
      };
      if (targetUserId) {
        commitCountWhere.author_id = targetUserId;
      }

      codeActivity.commits_last_30_days = await this.gitlabCommitRepo.count({
        where: commitCountWhere,
      });
      codeActivity.active_days_last_30_days = commitRows.length;

      const createPipelineQuery = () => {
        const qb = this.gitlabPipelineRepo
          .createQueryBuilder('pipeline')
          .where('pipeline.gitlab_config_id = :configId', { configId })
          .andWhere('pipeline.ran_at >= :fromDate', { fromDate: from30Days.toISOString() });

        if (targetUserId) {
          qb.leftJoin(
            GitlabCommit,
            'commit',
            'commit.gitlab_config_id = pipeline.gitlab_config_id AND commit.commit_hash = pipeline.sha AND commit.author_id = :targetUserId',
            { targetUserId },
          );
          qb.andWhere('commit.id IS NOT NULL');
        }

        return qb;
      };

      const totalPipelines = await createPipelineQuery().getCount();
      const successfulPipelines = await createPipelineQuery()
        .andWhere('pipeline.status = :success', { success: PipelineStatus.SUCCESS })
        .getCount();
      const failedPipelines = await createPipelineQuery()
        .andWhere('pipeline.status = :failed', { failed: PipelineStatus.FAILED })
        .getCount();
      const slowPipelines = await createPipelineQuery()
        .andWhere('pipeline.duration_seconds > :slowSeconds', { slowSeconds: 1800 })
        .getCount();

      const avgCoverageRow = await createPipelineQuery()
        .select('AVG(pipeline.coverage)', 'avgCoverage')
        .getRawOne();

      const averageCoverage = Number(avgCoverageRow?.avgCoverage) || 0;
      pipelineQuality.total_pipelines_last_30_days = totalPipelines;
      pipelineQuality.success_rate = totalPipelines > 0 ? Math.round((successfulPipelines / totalPipelines) * 100) : 0;
      pipelineQuality.failed_pipelines = failedPipelines;
      pipelineQuality.average_coverage = Math.round(averageCoverage * 10) / 10;
      pipelineQuality.slow_pipelines = slowPipelines;

      const mrBaseWhere: any = { gitlab_config_id: configId };
      const mrAuthorFilter = targetUserId ? { author_id: targetUserId } : {};

      mergeRequestMetrics.open_merge_requests = await this.gitlabMrRepo.count({
        where: { ...mrBaseWhere, ...mrAuthorFilter, status: MergeRequestStatus.OPEN },
      });
      mergeRequestMetrics.merged_merge_requests = await this.gitlabMrRepo.count({
        where: { ...mrBaseWhere, ...mrAuthorFilter, status: MergeRequestStatus.MERGED },
      });
      mergeRequestMetrics.review_cycles_estimated = await this.gitlabMrRepo.count({
        where: { ...mrBaseWhere, ...mrAuthorFilter, comment_count: MoreThanOrEqual(3) },
      });
      mergeRequestMetrics.pending_review_over_24h = await this.gitlabMrRepo.count({
        where: {
          ...mrBaseWhere,
          ...mrAuthorFilter,
          status: MergeRequestStatus.OPEN,
          created_at: LessThanOrEqual(new Date(Date.now() - 24 * 60 * 60 * 1000)),
        },
      });
      mergeRequestMetrics.pending_review_over_48h = await this.gitlabMrRepo.count({
        where: {
          ...mrBaseWhere,
          ...mrAuthorFilter,
          status: MergeRequestStatus.OPEN,
          created_at: LessThanOrEqual(new Date(Date.now() - 48 * 60 * 60 * 1000)),
        },
      });

      const avgMergeTimeQuery = this.gitlabMrRepo
        .createQueryBuilder('mr')
        .select('AVG(EXTRACT(EPOCH FROM (mr.merged_at - mr.created_at)))', 'avgSeconds')
        .where('mr.gitlab_config_id = :configId', { configId })
        .andWhere('mr.status = :merged', { merged: 'MERGED' })
        .andWhere('mr.merged_at IS NOT NULL');
      if (targetUserId) {
        avgMergeTimeQuery.andWhere('mr.author_id = :targetUserId', { targetUserId });
      }
      const avgMergeTimeRow = await avgMergeTimeQuery.getRawOne();
      const avgMergeSeconds = Number(avgMergeTimeRow?.avgSeconds) || 0;
      mergeRequestMetrics.average_merge_time_hours = avgMergeSeconds > 0 ? Math.round((avgMergeSeconds / 3600) * 10) / 10 : 0;

      const vulnBaseWhere: any = { gitlab_config_id: configId };
      if (targetUserId) {
        vulnBaseWhere.assigned_to = targetUserId;
      }

      securityMetrics.open_vulnerabilities = await this.vulnerabilityRepo.count({
        where: { ...vulnBaseWhere, status: VulnerabilityStatus.OPEN },
      });
      securityMetrics.new_vulnerabilities_last_30_days = await this.vulnerabilityRepo.count({
        where: {
          ...vulnBaseWhere,
          detected_at: MoreThanOrEqual(from30Days),
        },
      });
      securityMetrics.critical_or_high_open = await this.vulnerabilityRepo.count({
        where: {
          ...vulnBaseWhere,
          status: VulnerabilityStatus.OPEN,
          severity: In([VulnerabilitySeverity.CRITICAL, VulnerabilitySeverity.HIGH]),
        },
      });
      securityMetrics.fixed_vulnerabilities_this_month = await this.vulnerabilityRepo.count({
        where: {
          ...vulnBaseWhere,
          status: VulnerabilityStatus.FIXED,
          updated_at: MoreThanOrEqual(monthStart),
        },
      });

      const avgVulnFixQuery = this.vulnerabilityRepo
        .createQueryBuilder('vuln')
        .select('AVG(EXTRACT(EPOCH FROM (vuln.updated_at - vuln.detected_at)))', 'avgSeconds')
        .where('vuln.gitlab_config_id = :configId', { configId })
        .andWhere('vuln.status = :fixed', { fixed: VulnerabilityStatus.FIXED });
      if (targetUserId) {
        avgVulnFixQuery.andWhere('vuln.assigned_to = :targetUserId', { targetUserId });
      }
      const avgVulnFixRow = await avgVulnFixQuery.getRawOne();
      const avgVulnSeconds = Number(avgVulnFixRow?.avgSeconds) || 0;
      securityMetrics.average_open_to_fixed_days = avgVulnSeconds > 0 ? Math.round((avgVulnSeconds / 86400) * 10) / 10 : 0;
      securityMetrics.overdue_vulnerabilities = await this.vulnerabilityRepo.count({
        where: {
          ...vulnBaseWhere,
          status: VulnerabilityStatus.OPEN,
          due_date: LessThan(todayDate.toISOString().slice(0, 10)),
        },
      });
    }

    const taskBaseWhere: any = {
      project_id: projectId,
    };
    if (targetUserId) {
      taskBaseWhere.assigned_to = targetUserId;
    }

    deliveryMetrics.completed_tasks_last_30_days = await this.taskRepo.count({
      where: {
        ...taskBaseWhere,
        status: TaskStatus.DONE,
        updated_at: MoreThanOrEqual(from30Days),
      },
    });
    deliveryMetrics.overdue_tasks = await this.taskRepo.count({
      where: {
        ...taskBaseWhere,
        status: Not(TaskStatus.DONE),
        due_date: LessThan(todayDate.toISOString().slice(0, 10)),
      },
    });
    const totalSprints = await this.sprintRepo.count({
      where: {
        project_id: projectId,
        status: In([SprintStatus.ACTIVE, SprintStatus.COMPLETED]),
      },
    });
    const completedSprints = await this.sprintRepo.count({
      where: {
        project_id: projectId,
        status: SprintStatus.COMPLETED,
      },
    });
    deliveryMetrics.sprint_completion_rate = totalSprints > 0 ? Math.round((completedSprints / totalSprints) * 100) : 0;
    const hasQualityScoreTable = await this.hasQualityScoreTable();
    let weeklyTrend: { week_start: string; score: number | null }[] = [];

    if (hasQualityScoreTable) {
      const qualityScoreQuery = this.qualityScoreRepo
        .createQueryBuilder('score')
        .where('score.project_id = :projectId', { projectId })
        .andWhere('score.week_start_date >= :fromDate', { fromDate: weekWindowStart.toISOString().slice(0, 10) });
      if (targetUserId) {
        qualityScoreQuery.andWhere('score.user_id = :targetUserId', { targetUserId });
      }
      const recentQualityScores = await qualityScoreQuery.orderBy('score.week_start_date', 'DESC').getMany();

      if (recentQualityScores.length > 0) {
        qualityMetrics.latest_weekly_score = Math.round((recentQualityScores[0].total_score || 0) * 10) / 10;
        const avgScore = recentQualityScores.reduce((sum, item) => sum + (item.total_score ?? 0), 0) / recentQualityScores.length;
        qualityMetrics.average_weekly_score = Math.round(avgScore * 10) / 10;
      }

      const weeklyTrendRows = await this.qualityScoreRepo
        .createQueryBuilder('score')
        .select('score.week_start_date', 'week_start')
        .addSelect('AVG(score.total_score)', 'avgScore')
        .where('score.project_id = :projectId', { projectId })
        .andWhere('score.week_start_date >= :fromDate', { fromDate: weekWindowStart.toISOString().slice(0, 10) });
      if (targetUserId) {
        weeklyTrendRows.andWhere('score.user_id = :targetUserId', { targetUserId });
      }
      const weeklyTrendRaw = await weeklyTrendRows
        .groupBy('score.week_start_date')
        .orderBy('score.week_start_date', 'ASC')
        .getRawMany();

      weeklyTrend = weeklyTrendRaw.map((row) => ({
        week_start: String(row.week_start),
        score: row.avgScore !== null ? Math.round(Number(row.avgScore) * 10) / 10 : null,
      }));
    }

    const calculateFallbackMemberScore = (
      codeActivity: { commits_last_30_days: number; active_days_last_30_days: number },
      pipelineQuality: { success_rate: number; average_coverage: number },
      mergeRequestMetrics: { review_cycles_estimated: number; pending_review_over_24h: number; pending_review_over_48h: number },
      securityMetrics: { critical_or_high_open: number; overdue_vulnerabilities: number },
      deliveryMetrics: { overdue_tasks: number; sprint_completion_rate: number },
    ) => {
      const codeActivityScore = Math.min(100, Math.round(codeActivity.commits_last_30_days * 2 + codeActivity.active_days_last_30_days * 2));
      const pipelineQualityScore = Math.min(100, Math.round(pipelineQuality.success_rate * 0.55 + pipelineQuality.average_coverage * 0.45));
      const reviewEffectivenessScore = Math.max(
        0,
        Math.round(100 - mergeRequestMetrics.pending_review_over_24h * 4 - mergeRequestMetrics.pending_review_over_48h * 6 - mergeRequestMetrics.review_cycles_estimated * 2),
      );
      const securityDeliveryScore = Math.max(
        0,
        Math.round(
          100 - securityMetrics.critical_or_high_open * 8 - securityMetrics.overdue_vulnerabilities * 5 - deliveryMetrics.overdue_tasks * 1 - (100 - deliveryMetrics.sprint_completion_rate) * 0.5,
        ),
      );

      return Math.round(
        (codeActivityScore * 0.2 + pipelineQualityScore * 0.25 + reviewEffectivenessScore * 0.25 + securityDeliveryScore * 0.3) * 10,
      ) / 10;
    };

    const configId = config?.id;
    let memberSummary: any[] | undefined;
    if (!targetUserId && configId) {
      const members = await this.projectMemberRepo.find({
        where: { projectId },
        relations: ['user'],
      });

      memberSummary = await Promise.all(
        members.map(async (member) => {
          const commitDaysRow = await this.gitlabCommitRepo
            .createQueryBuilder('commit')
            .select('COUNT(DISTINCT DATE(commit.committed_at))', 'days')
            .where('commit.gitlab_config_id = :configId', { configId })
            .andWhere('commit.author_id = :userId', { userId: member.userId })
            .andWhere('commit.committed_at >= :fromDate', { fromDate: from30Days.toISOString() })
            .getRawOne();

          const pipelineBaseQuery = () => {
            const qb = this.gitlabPipelineRepo
              .createQueryBuilder('pipeline')
              .where('pipeline.gitlab_config_id = :configId', { configId })
              .andWhere('pipeline.ran_at >= :fromDate', { fromDate: from30Days.toISOString() })
              .leftJoin(
                GitlabCommit,
                'commit',
                'commit.gitlab_config_id = pipeline.gitlab_config_id AND commit.commit_hash = pipeline.sha AND commit.author_id = :userId',
                { userId: member.userId },
              )
              .andWhere('commit.id IS NOT NULL');

            return qb;
          };

          const latestScorePromise = hasQualityScoreTable
            ? this.qualityScoreRepo
                .createQueryBuilder('score')
                .where('score.project_id = :projectId', { projectId })
                .andWhere('score.user_id = :userId', { userId: member.userId })
                .orderBy('score.week_start_date', 'DESC')
                .getOne()
            : Promise.resolve(null);

          const [commits, mergedMrs, openMrs, reviewCyclesEstimated, pendingReview24h, pendingReview48h, avgMergeTimeRow, overdueTasks, openVulns, newVulnsLast30Days, criticalOrHighOpen, fixedVulnsThisMonth, avgVulnFixRow, overdueVulns, completedTasksLast30Days, totalSprintTasks, completedSprintTasks, latestScore, totalPipelines, successPipelines, failedPipelines, slowPipelines, avgPipelineCoverageRow] = await Promise.all([
            this.gitlabCommitRepo.count({
              where: {
                gitlab_config_id: configId,
                author_id: member.userId,
                committed_at: MoreThanOrEqual(from30Days),
              },
            }),
            this.gitlabMrRepo.count({
              where: {
                gitlab_config_id: configId,
                author_id: member.userId,
                status: MergeRequestStatus.MERGED,
              },
            }),
            this.gitlabMrRepo.count({
              where: {
                gitlab_config_id: configId,
                author_id: member.userId,
                status: MergeRequestStatus.OPEN,
              },
            }),
            this.gitlabMrRepo.count({
              where: {
                gitlab_config_id: configId,
                author_id: member.userId,
                comment_count: MoreThanOrEqual(3),
              },
            }),
            this.gitlabMrRepo.count({
              where: {
                gitlab_config_id: configId,
                author_id: member.userId,
                status: MergeRequestStatus.OPEN,
                created_at: LessThanOrEqual(new Date(Date.now() - 24 * 60 * 60 * 1000)),
              },
            }),
            this.gitlabMrRepo.count({
              where: {
                gitlab_config_id: configId,
                author_id: member.userId,
                status: MergeRequestStatus.OPEN,
                created_at: LessThanOrEqual(new Date(Date.now() - 48 * 60 * 60 * 1000)),
              },
            }),
            this.gitlabMrRepo
              .createQueryBuilder('mr')
              .select('AVG(EXTRACT(EPOCH FROM (mr.merged_at - mr.created_at)))', 'avgSeconds')
              .where('mr.gitlab_config_id = :configId', { configId })
              .andWhere('mr.status = :merged', { merged: 'MERGED' })
              .andWhere('mr.merged_at IS NOT NULL')
              .andWhere('mr.author_id = :userId', { userId: member.userId })
              .getRawOne(),
            this.gitlabIssueRepo.count({
              where: {
                gitlab_config_id: configId,
                assignee_id: member.userId,
                status: Not('CLOSED'),
                due_date: LessThan(todayDate.toISOString().slice(0, 10) as any),
              },
            }),
            this.vulnerabilityRepo.count({
              where: {
                gitlab_config_id: configId,
                assigned_to: member.userId,
                status: VulnerabilityStatus.OPEN,
              },
            }),
            this.vulnerabilityRepo.count({
              where: {
                gitlab_config_id: configId,
                assigned_to: member.userId,
                detected_at: MoreThanOrEqual(from30Days),
              },
            }),
            this.vulnerabilityRepo.count({
              where: {
                gitlab_config_id: configId,
                assigned_to: member.userId,
                status: VulnerabilityStatus.OPEN,
                severity: In([VulnerabilitySeverity.CRITICAL, VulnerabilitySeverity.HIGH]),
              },
            }),
            this.vulnerabilityRepo.count({
              where: {
                gitlab_config_id: configId,
                assigned_to: member.userId,
                status: VulnerabilityStatus.FIXED,
                updated_at: MoreThanOrEqual(monthStart),
              },
            }),
            this.vulnerabilityRepo
              .createQueryBuilder('vuln')
              .select('AVG(EXTRACT(EPOCH FROM (vuln.updated_at - vuln.detected_at)))', 'avgSeconds')
              .where('vuln.gitlab_config_id = :configId', { configId })
              .andWhere('vuln.status = :fixed', { fixed: VulnerabilityStatus.FIXED })
              .andWhere('vuln.assigned_to = :userId', { userId: member.userId })
              .getRawOne(),
            this.vulnerabilityRepo.count({
              where: {
                gitlab_config_id: configId,
                assigned_to: member.userId,
                status: VulnerabilityStatus.OPEN,
                due_date: LessThan(todayDate.toISOString().slice(0, 10)),
              },
            }),
            this.taskRepo.count({
              where: {
                project_id: projectId,
                assigned_to: member.userId,
                status: TaskStatus.DONE,
                updated_at: MoreThanOrEqual(from30Days),
              },
            }),
            this.taskRepo.count({
              where: {
                project_id: projectId,
                assigned_to: member.userId,
                sprint_id: Not(IsNull()),
              },
            }),
            this.taskRepo.count({
              where: {
                project_id: projectId,
                assigned_to: member.userId,
                sprint_id: Not(IsNull()),
                status: TaskStatus.DONE,
              },
            }),
            latestScorePromise,
            pipelineBaseQuery().getCount(),
            pipelineBaseQuery()
              .andWhere('pipeline.status = :success', { success: PipelineStatus.SUCCESS })
              .getCount(),
            pipelineBaseQuery()
              .andWhere('pipeline.status = :failed', { failed: PipelineStatus.FAILED })
              .getCount(),
            pipelineBaseQuery()
              .andWhere('pipeline.duration_seconds > :slowSeconds', { slowSeconds: 1800 })
              .getCount(),
            pipelineBaseQuery().select('AVG(pipeline.coverage)', 'avgCoverage').getRawOne(),
          ]);

          const avgMergeSeconds = Number(avgMergeTimeRow?.avgSeconds) || 0;
          const avgVulnSeconds = Number(avgVulnFixRow?.avgSeconds) || 0;
          const avgPipelineCoverage = Number(avgPipelineCoverageRow?.avgCoverage) || 0;
          const activeDays = Number(commitDaysRow?.days) || 0;
          const totalSprintTasksCount = Number(totalSprintTasks) || 0;
          const completedSprintTasksCount = Number(completedSprintTasks) || 0;

          const hasAnyActivity =
            commits > 0 ||
            activeDays > 0 ||
            totalPipelines > 0 ||
            mergedMrs > 0 ||
            openMrs > 0 ||
            completedTasksLast30Days > 0 ||
            openVulns > 0 ||
            newVulnsLast30Days > 0 ||
            reviewCyclesEstimated > 0 ||
            pendingReview24h > 0 ||
            pendingReview48h > 0;

          const fallbackScore = hasAnyActivity
            ? calculateFallbackMemberScore(
                { commits_last_30_days: commits, active_days_last_30_days: activeDays },
                { success_rate: totalPipelines > 0 ? Math.round((successPipelines / totalPipelines) * 100) : 0, average_coverage: Math.round(avgPipelineCoverage * 10) / 10 },
                { review_cycles_estimated: reviewCyclesEstimated, pending_review_over_24h: pendingReview24h, pending_review_over_48h: pendingReview48h },
                { critical_or_high_open: criticalOrHighOpen, overdue_vulnerabilities: overdueVulns },
                { overdue_tasks: overdueTasks, sprint_completion_rate: totalSprintTasksCount > 0 ? Math.round((completedSprintTasksCount / totalSprintTasksCount) * 100) : 0 },
              )
            : 0;

          return {
            user_id: member.userId,
            full_name: member.user?.full_name ?? null,
            email: member.user?.email ?? null,
            role: member.role,
            commits_last_30_days: commits,
            active_days_last_30_days: activeDays,
            open_merge_requests: openMrs,
            merged_merge_requests: mergedMrs,
            average_merge_time_hours:
              avgMergeSeconds > 0 ? Math.round((avgMergeSeconds / 3600) * 10) / 10 : 0,
            review_cycles_estimated: reviewCyclesEstimated,
            pending_review_over_24h: pendingReview24h,
            pending_review_over_48h: pendingReview48h,
            total_pipelines_last_30_days: totalPipelines,
            success_rate: totalPipelines > 0 ? Math.round((successPipelines / totalPipelines) * 100) : 0,
            failed_pipelines: failedPipelines,
            average_coverage: Math.round(avgPipelineCoverage * 10) / 10,
            slow_pipelines: slowPipelines,
            open_vulnerabilities: openVulns,
            new_vulnerabilities_last_30_days: newVulnsLast30Days,
            critical_or_high_open: criticalOrHighOpen,
            fixed_vulnerabilities_this_month: fixedVulnsThisMonth,
            average_open_to_fixed_days: avgVulnSeconds > 0 ? Math.round((avgVulnSeconds / 86400) * 10) / 10 : 0,
            overdue_vulnerabilities: overdueVulns,
            completed_tasks_last_30_days: completedTasksLast30Days,
            sprint_completion_rate:
              totalSprintTasksCount > 0
                ? Math.round((completedSprintTasksCount / totalSprintTasksCount) * 100)
                : 0,
            overdue_tasks: overdueTasks,
            latest_weekly_score: latestScore ? Math.round((latestScore.total_score || 0) * 10) / 10 : fallbackScore,
          };
        }),
      );
    }

    const codeActivityScore = Math.min(100, Math.round(codeActivity.commits_last_30_days * 2 + codeActivity.active_days_last_30_days * 2));
    const pipelineQualityScore = Math.min(100, Math.round(pipelineQuality.success_rate * 0.55 + pipelineQuality.average_coverage * 0.45));
    const reviewEffectivenessScore = Math.max(
      0,
      Math.round(100 - mergeRequestMetrics.pending_review_over_24h * 4 - mergeRequestMetrics.pending_review_over_48h * 6 - mergeRequestMetrics.review_cycles_estimated * 2),
    );
    const securityDeliveryScore = Math.max(
      0,
      Math.round(
        100 - securityMetrics.critical_or_high_open * 8 - securityMetrics.overdue_vulnerabilities * 5 - deliveryMetrics.overdue_tasks * 1 - (100 - deliveryMetrics.sprint_completion_rate) * 0.5,
      ),
    );
    const overallScore = config
      ? Math.round(
          codeActivityScore * 0.2 +
            pipelineQualityScore * 0.25 +
            reviewEffectivenessScore * 0.25 +
            securityDeliveryScore * 0.3,
        )
      : null;

    const healthLabel = this.getHealthLabel(overallScore);
    const healthTone = this.getHealthTone(overallScore);
    const insights = this.buildHealthInsights(
      codeActivity,
      pipelineQuality,
      mergeRequestMetrics,
      securityMetrics,
      deliveryMetrics,
      targetUserId,
    );

    return {
      project_id: project.id,
      last_synced_at: config?.last_synced_at?.toISOString() ?? null,
      code_activity: codeActivity,
      pipeline_quality: pipelineQuality,
      merge_request: mergeRequestMetrics,
      security: securityMetrics,
      delivery: deliveryMetrics,
      quality: qualityMetrics,
      group_scores: {
        code_activity_score: codeActivityScore,
        pipeline_quality_score: pipelineQualityScore,
        review_effectiveness_score: reviewEffectivenessScore,
        security_delivery_score: securityDeliveryScore,
        overall_score: overallScore,
      },
      health: {
        metrics_scope: targetUserId ? 'user' : 'project',
        target_user_id: targetUserId ?? null,
        label: healthLabel,
        tone: healthTone,
        insights,
        weekly_trend: weeklyTrend,
      },
      member_summary: memberSummary,
    };
  }

  async getAllProjects(userId?: number, userRole?: string) {
    // If user is not logged in, return empty array (no public projects anymore)
    if (!userId) {
      return [];
    }

    // Check if user is admin: first check token role (fast), then verify with database (accurate)
    let isAdmin = String(userRole || "").toLowerCase() === "admin";
    
    if (isAdmin) {
      // Verify admin status with database to ensure consistency
      const user = await this.userRepo.findOneBy({ id: userId });
      isAdmin = user?.role === UserRole.ADMIN;
    }

    // If admin, return all projects with GitLab visibility info
    if (isAdmin) {
      const allProjects = await this.projectRepo.find();
      let visibilityByRepoId = new Map<string, string>();
      try {
        const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);
        const gitlabProjects = await gitlabService.listUserProjects(gitlabAccessToken);
        visibilityByRepoId = new Map(
          gitlabProjects.map((repo) => [String(repo.id), String(repo.visibility ?? '').toLowerCase()]),
        );
      } catch {
        // Keep project listing resilient if GitLab visibility cannot be fetched.
      }

      return allProjects.map((project) => ({
        ...project,
        memberRole: "admin" as const,
        gitlabVisibility: project.gitlabProjectId
          ? visibilityByRepoId.get(String(project.gitlabProjectId)) ?? null
          : null,
      }));
    }

    // For non-admin users, show all projects where they are members
    const userMemberships = await this.projectMemberRepo.find({
      where: { userId },
      relations: ['project'],
    });

    let visibilityByRepoId = new Map<string, string>();
    try {
      const gitlabAccessToken = await this.getGitlabAccessTokenForUser(userId);
      const gitlabProjects = await gitlabService.listUserProjects(gitlabAccessToken);
      visibilityByRepoId = new Map(
        gitlabProjects.map((repo) => [String(repo.id), String(repo.visibility ?? '').toLowerCase()]),
      );
    } catch {
      // Keep project listing resilient if GitLab visibility cannot be fetched.
    }

    return userMemberships.map((membership) => ({
      ...membership.project,
      memberRole: membership.role,
      gitlabVisibility: membership.project.gitlabProjectId
        ? visibilityByRepoId.get(String(membership.project.gitlabProjectId)) ?? null
        : null,
    }));
  }

  async getAdminProjects() {
    const projects = await this.projectRepo.find({
      relations: ['members', 'creator'],
      order: { updatedAt: 'DESC' },
    });

    return projects.map((project) => {
      const members = project.members || [];
      const ownerCount = members.filter((member) => member.role === ProjectRole.OWNER).length;

      return {
        id: project.id,
        name: project.name,
        description: project.description ?? null,
        status: project.status,
        created_by: project.created_by,
        createdAt: project.createdAt,
        updatedAt: project.updatedAt,
        gitlabProjectId: project.gitlabProjectId ?? null,
        gitlabProjectUrl: project.gitlabProjectUrl ?? null,
        memberCount: members.length,
        ownerCount,
        creator: project.creator
          ? {
              id: project.creator.id,
              email: project.creator.email,
              full_name: project.creator.full_name,
            }
          : null,
      };
    });
  }

  async getFavoriteProjects(userId: number) {
    const favorites = await this.projectFavoriteRepo.find({
      where: { user_id: userId },
      relations: ['project'],
      order: { created_at: 'DESC' },
    });

    return favorites.map((favorite) => favorite.project);
  }

  async addFavoriteProject(userId: number, projectId: number) {
    await this.ensureProjectMembership(projectId, userId);

    const existing = await this.projectFavoriteRepo.findOne({
      where: {
        user_id: userId,
        project_id: projectId,
      },
    });

    if (!existing) {
      const favorite = this.projectFavoriteRepo.create({
        user_id: userId,
        project_id: projectId,
      });
      await this.projectFavoriteRepo.save(favorite);
    }

    return this.getFavoriteProjects(userId);
  }

  async removeFavoriteProject(userId: number, projectId: number) {
    await this.projectFavoriteRepo.delete({
      user_id: userId,
      project_id: projectId,
    });

    return this.getFavoriteProjects(userId);
  }

  async getProjectById(id: number, userId?: number) {
    const project = await this.projectRepo.findOneBy({ id });
    if (!project) return null;

    // If userId provided, check permissions
    if (userId) {
      // Check if user is admin
      const user = await this.userRepo.findOneBy({ id: userId });
      const isAdmin = user?.role === UserRole.ADMIN;

      // If not admin, check if they are a member
      if (!isAdmin) {
        const membership = await this.projectMemberRepo.findOne({
          where: { projectId: project.id, userId },
        });
        if (!membership) {
          throw new Error("You don't have permission to view this project");
        }
      }
    }

    return project;
  }

  async updateProject(id: number, data: UpdateProjectDto) {
    const project = await this.projectRepo.findOneBy({ id });
    if (!project) throw new Error("Project not found");

    Object.assign(project, data);
    return this.projectRepo.save(project);
  }

  async deleteProject(id: number) {
    const project = await this.projectRepo.findOneBy({ id });
    if (!project) throw new Error("Project not found");

    // 0. Xóa JoinRequest/Invitation (phụ thuộc Project)
    await this.invitationRepo.delete({ project_id: id });

    // 0.1 Xóa TeamMember theo team của project, rồi xóa Team
    const projectTeams = await this.teamRepo.find({
      where: { project_id: id },
      select: ["id"],
    });
    const teamIds = projectTeams.map((team) => team.id);
    if (teamIds.length > 0) {
      await this.teamMemberRepo.delete({ team_id: In(teamIds) });
      await this.teamRepo.delete({ project_id: id });
    }

    // 0.2 Xóa Meeting (meeting_participants sẽ cascade theo meeting_id nếu có FK on delete cascade)
    await this.meetingRepo.delete({ project_id: id });

    // 0.3 Xóa ProjectFavorite (an toàn cho cả schema chưa có cascade)
    await this.projectFavoriteRepo.delete({ project_id: id });

    // Xóa theo thứ tự để thoả mãn FK constraints
    // 1. Lấy tất cả sprint của project để xử lý task tham chiếu qua sprint_id
    const projectSprints = await this.sprintRepo.find({
      where: { project_id: id },
      select: ["id"],
    });
    const sprintIds = projectSprints.map((sprint) => sprint.id);

    // 2. Gom toàn bộ task liên quan project (theo project_id và theo sprint_id)
    const projectTasks = await this.taskRepo.find({
      where: { project_id: id },
      select: ["id"],
    });

    let sprintLinkedTasks: Array<{ id: number }> = [];
    if (sprintIds.length > 0) {
      sprintLinkedTasks = await this.taskRepo.find({
        where: { sprint_id: In(sprintIds) },
        select: ["id"],
      });
    }

    const taskIds = Array.from(new Set([...projectTasks, ...sprintLinkedTasks].map((task) => task.id)));

    if (taskIds.length > 0) {
      // 3. Xóa TaskComment (phụ thuộc Task)
      await this.taskCommentRepo.delete({ task_id: In(taskIds) });

      // 4. Xóa TaskHistory (phụ thuộc Task)
      await this.taskHistoryRepo.delete({ task_id: In(taskIds) });

      // 5. Xóa Task theo id để bao phủ cả task lệch project_id nhưng vẫn tham chiếu sprint của project
      await this.taskRepo.delete({ id: In(taskIds) });
    }

    // 5.1 Defensive cleanup: nếu còn task nào giữ sprint_id của project thì gỡ liên kết trước khi xóa sprint
    // Trường hợp này có thể xảy ra khi dữ liệu cũ bị lệch project_id/sprint_id.
    if (sprintIds.length > 0) {
      await this.taskRepo
        .createQueryBuilder()
        .update(Task)
        .set({ sprint_id: null })
        .where("sprint_id IN (:...sprintIds)", { sprintIds })
        .execute();
    }

    // 6. Xóa Sprint (phụ thuộc Project)
    await this.sprintRepo.delete({ project_id: id });

    // 7. Xóa QualityScore (phụ thuộc Project) nếu bảng tồn tại
    const hasQualityScoreTable = await this.hasQualityScoreTable();
    if (hasQualityScoreTable) {
      await this.qualityScoreRepo.delete({ project_id: id });
    }

    // 8. Lấy tất cả members của project
    const members = await this.projectMemberRepo.find({ where: { projectId: id } });
    const memberIds = members.map((m) => m.id);

    if (memberIds.length > 0) {
      // 9. Xóa ProjectMemberPermission (phụ thuộc ProjectMember)
      await this.projectMemberPermissionRepo.delete({ project_member_id: In(memberIds) });
    }

    // 10. Xóa ProjectMember (phụ thuộc Project)
    await this.projectMemberRepo.delete({ projectId: id });

    // 11. Xóa ProjectActivity (phụ thuộc Project)
    await this.projectActivityRepo.delete({ project_id: id });

    // 12. Xóa dữ liệu GitLab phụ thuộc GitlabConfig
    const gitlabConfigs = await this.gitlabConfigRepo.find({
      where: { project_id: id },
      select: ["id"],
    });
    const gitlabConfigIds = gitlabConfigs.map((config) => config.id);

    if (gitlabConfigIds.length > 0) {
      await this.vulnerabilityRepo.delete({ gitlab_config_id: In(gitlabConfigIds) });
      await this.gitlabIssueRepo.delete({ gitlab_config_id: In(gitlabConfigIds) });
      await this.gitlabMrRepo.delete({ gitlab_config_id: In(gitlabConfigIds) });
      await this.gitlabCommitRepo.delete({ gitlab_config_id: In(gitlabConfigIds) });
      await this.gitlabPipelineRepo.delete({ gitlab_config_id: In(gitlabConfigIds) });
    }

    // 13. Xóa GitlabConfig (phụ thuộc Project)
    await this.gitlabConfigRepo.delete({ project_id: id });

    // 14. Xóa Project record
    await this.projectRepo.remove(project);
  }

  // ------------------- MEMBERS -------------------

  async addMember(projectId: number, data: AddProjectMemberDto) {
    // ensure project exists
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) throw new Error("Project not found");

    // ensure user exists
    const user = await this.userRepo.findOneBy({ id: data.user_id });
    if (!user) throw new Error("User not found");

    // check already member
    const existing = await this.projectMemberRepo.findOne({
      where: { projectId: projectId, userId: data.user_id },
    });
    if (existing) {
      throw new Error("User is already a member of this project");
    }

    const member = this.projectMemberRepo.create({
      projectId: projectId,
      userId: data.user_id,
      role: data.role,
    });

    const savedMember = await this.projectMemberRepo.save(member);
    await this.assignDefaultPermissions(savedMember);
    return savedMember;
  }

  async updateMemberRole(projectId: number, userId: number, data: UpdateProjectMemberRoleDto) {
    const member = await this.findProjectMemberOrThrow(projectId, userId);

    member.role = data.role;
    const updated = await this.projectMemberRepo.save(member);
    await this.assignDefaultPermissions(updated);
    return updated;
  }

  async removeMember(projectId: number, userId: number) {
    const member = await this.findProjectMemberOrThrow(projectId, userId);
    if (member.role === ProjectRole.OWNER) {
      throw new Error("Project owner cannot be removed");
    }

    await this.removeMemberEntity(member);
    return member;
  }

  async leaveProject(projectId: number, userId: number, nextOwnerUserId?: number) {
    const member = await this.findProjectMemberOrThrow(projectId, userId);

    if (member.role === ProjectRole.OWNER) {
      const parsedNextOwnerUserId = Number(nextOwnerUserId);
      if (Number.isFinite(parsedNextOwnerUserId) && parsedNextOwnerUserId > 0) {
        if (parsedNextOwnerUserId === userId) {
          throw new Error("Next owner must be another project member");
        }

        const nextOwnerMember = await this.findProjectMemberOrThrow(projectId, parsedNextOwnerUserId);
        if (nextOwnerMember.role !== ProjectRole.OWNER) {
          nextOwnerMember.role = ProjectRole.OWNER;
          const savedNextOwner = await this.projectMemberRepo.save(nextOwnerMember);
          await this.assignDefaultPermissions(savedNextOwner);
        }
      } else {
        const ownerCount = await this.projectMemberRepo.count({
          where: { projectId, role: ProjectRole.OWNER },
        });

        if (ownerCount <= 1) {
          throw new Error("Project owner cannot leave project without transferring ownership");
        }
      }
    }

    await this.removeMemberEntity(member);
    return member;
  }

  async getMembers(projectId: number) {
    return this.projectMemberRepo.find({ 
      where: { projectId: projectId },
      relations: ['user']
    });
  }

  // ------------------- PERMISSIONS -------------------

  async grantPermission(projectId: number, data: AddProjectMemberPermissionDto) {
    const member = await this.findProjectMemberOrThrow(projectId, data.user_id);

    const existing = await this.projectMemberPermissionRepo.findOne({
      where: { project_member_id: member.id, permission: data.permission },
    });
    if (existing) {
      throw new Error("Permission already exists");
    }

    const perm = this.projectMemberPermissionRepo.create({
      project_member_id: member.id,
      permission: data.permission,
    });

    return this.projectMemberPermissionRepo.save(perm);
  }

  async revokePermission(projectId: number, data: RemoveProjectMemberPermissionDto) {
    const member = await this.findProjectMemberOrThrow(projectId, data.user_id);

    const perm = await this.projectMemberPermissionRepo.findOne({
      where: { project_member_id: member.id, permission: data.permission },
    });
    if (!perm) {
      throw new Error("Permission not found");
    }

    await this.projectMemberPermissionRepo.remove(perm);
    return perm;
  }

  async listPermissions(projectId: number) {
    const members = await this.projectMemberRepo.find({ where: { projectId: projectId } });
    const result: any[] = [];
    for (const m of members) {
      const perms = await this.projectMemberPermissionRepo.find({
        where: { project_member_id: m.id },
      });
      result.push({
        project_member_id: m.id,
        user_id: m.userId,
        role: m.role,
        permissions: perms.map((p) => p.permission),
      });
    }
    return result;
  }


  async getMyPermissions(projectId: number, userId: number) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });
    if (!member) {
      throw new Error("You are not a member of this project");
    }

    const perms = await this.projectMemberPermissionRepo.find({
      where: { project_member_id: member.id },
    });
    return perms.map((p) => p.permission);
  }

  async searchProjects(userId: number, query: string, limit: number = 10) {
    const sanitizedQuery = String(query || '').trim();
    if (sanitizedQuery.length < 2) {
      return [];
    }

    // Get projects user is member of
    const userMemberships = await this.projectMemberRepo.find({
      where: { userId },
      relations: ['project'],
    });

    const userProjectIds = userMemberships.map((m) => m.project.id);

    if (userProjectIds.length === 0) {
      return [];
    }

    // Search within those projects
    const projects = await this.projectRepo.find({
      where: [
        {
          id: In(userProjectIds),
          name: ILike(`%${sanitizedQuery}%`),
        },
        {
          id: In(userProjectIds),
          description: ILike(`%${sanitizedQuery}%`),
        },
      ],
      take: limit,
    });

    return projects.map((project) => ({
      id: project.id,
      name: project.name,
      description: project.description,
      type: 'project' as const,
    }));
  }

  private async findProjectMemberOrThrow(projectId: number, userId: number): Promise<ProjectMember> {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });
    if (!member) {
      throw new Error("Project member not found");
    }
    return member;
  }

  private async removeUserFromAllProjectTeams(projectId: number, userId: number) {
    const projectTeams = await this.teamRepo.find({
      where: { project_id: projectId },
      select: ['id'],
    });

    const teamIds = projectTeams.map((team) => team.id);
    if (teamIds.length === 0) {
      return;
    }

    await this.teamMemberRepo
      .createQueryBuilder()
      .update(TeamMember)
      .set({
        status: TeamMemberStatus.REMOVED,
        left_at: new Date(),
      })
      .where('user_id = :userId', { userId })
      .andWhere('status = :activeStatus', { activeStatus: TeamMemberStatus.ACTIVE })
      .andWhere('team_id IN (:...teamIds)', { teamIds })
      .execute();
  }

  private async removeMemberEntity(member: ProjectMember) {
    await this.removeUserFromAllProjectTeams(member.projectId, member.userId);
    await this.projectMemberPermissionRepo.delete({ project_member_id: member.id });
    await this.projectFavoriteRepo.delete({
      user_id: member.userId,
      project_id: member.projectId,
    });
    await this.projectMemberRepo.remove(member);
  }

  private getDefaultPermissionsForRole(role: ProjectRole): ProjectPermission[] {
    switch (role) {
      case ProjectRole.OWNER:
        return [
          ProjectPermission.VIEW_PROJECT,  
          ProjectPermission.VIEW_MEMBERS,
          ProjectPermission.MANAGE_PERMISSIONS,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.CREATE_TASK,
          ProjectPermission.UPDATE_TASK,
          ProjectPermission.DELETE_TASK,
          ProjectPermission.CREATE_SPRINT,
          ProjectPermission.UPDATE_SPRINT,
          ProjectPermission.DELETE_SPRINT,
          ProjectPermission.REVIEW_MR,
          ProjectPermission.MERGE_MR,
          ProjectPermission.VIEW_QUALITY_SCORE,
          ProjectPermission.VIEW_SECURITY,
          ProjectPermission.DELETE_PROJECT,
        ];
      case ProjectRole.MENTOR:
        return [
          ProjectPermission.VIEW_PROJECT,
          ProjectPermission.VIEW_MEMBERS,
          ProjectPermission.CREATE_TASK,
          ProjectPermission.UPDATE_TASK,
          ProjectPermission.DELETE_TASK,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.REVIEW_MR,
          ProjectPermission.MERGE_MR,
          ProjectPermission.VIEW_QUALITY_SCORE,
          ProjectPermission.VIEW_SECURITY,
          ProjectPermission.CREATE_SPRINT,
          ProjectPermission.UPDATE_SPRINT,
          ProjectPermission.DELETE_SPRINT,
        ];
      case ProjectRole.DEVELOPER:
        return [
          ProjectPermission.VIEW_PROJECT,
          ProjectPermission.VIEW_MEMBERS,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.UPDATE_TASK,              
          ProjectPermission.VIEW_QUALITY_SCORE,
          ProjectPermission.VIEW_SECURITY,
        ];
      case ProjectRole.VIEWER:
        return [
          ProjectPermission.VIEW_PROJECT,
          ProjectPermission.VIEW_TASK,
          ProjectPermission.VIEW_QUALITY_SCORE,
        ];
      default:
        return [ProjectPermission.VIEW_PROJECT];
    }
  }

  private async assignDefaultPermissions(member: ProjectMember) {
    const desired = this.getDefaultPermissionsForRole(member.role);
    const existing = await this.projectMemberPermissionRepo.find({
      where: { project_member_id: member.id },
    });

    const existingSet = new Set(existing.map((p) => p.permission));
    const missing = desired.filter((p) => !existingSet.has(p));

    if (missing.length === 0) return;

    const toSave = missing.map((permission) =>
      this.projectMemberPermissionRepo.create({
        project_member_id: member.id,
        permission,
      }),
    );

    await this.projectMemberPermissionRepo.save(toSave);
  }

  private async ensureProjectExists(projectId: number) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error("Project not found");
    }
    return project;
  }

  private async ensureProjectMembership(projectId: number, userId: number) {
    await this.ensureProjectExists(projectId);
    const membership = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });
    if (!membership) {
      throw new Error("You are not a member of this project");
    }
  }

  private getHealthLabel(score: number | null): 'Good' | 'Needs Attention' | 'At Risk' | 'Unknown' {
    if (score === null) return 'Unknown';
    if (score >= 80) return 'Good';
    if (score >= 60) return 'Needs Attention';
    return 'At Risk';
  }

  private getHealthTone(score: number | null): 'good' | 'warn' | 'bad' {
    if (score === null) return 'warn';
    if (score >= 80) return 'good';
    if (score >= 60) return 'warn';
    return 'bad';
  }

  private buildHealthInsights(
    codeActivity: { commits_last_30_days: number; active_days_last_30_days: number },
    pipelineQuality: { total_pipelines_last_30_days: number; success_rate: number; failed_pipelines: number; average_coverage: number; slow_pipelines: number },
    mergeRequestMetrics: { open_merge_requests: number; merged_merge_requests: number; average_merge_time_hours: number; review_cycles_estimated: number; pending_review_over_24h: number; pending_review_over_48h: number },
    securityMetrics: { open_vulnerabilities: number; new_vulnerabilities_last_30_days: number; critical_or_high_open: number; fixed_vulnerabilities_this_month: number; average_open_to_fixed_days: number; overdue_vulnerabilities: number },
    deliveryMetrics: { completed_tasks_last_30_days: number; sprint_completion_rate: number; overdue_tasks: number },
    targetUserId?: number,
  ): string[] {
    const insights: string[] = [];

    if (pipelineQuality.failed_pipelines > 0) {
      insights.push(`Pipeline failed ${pipelineQuality.failed_pipelines} times, CI needs review`);
    }
    if (pipelineQuality.success_rate < 80 && pipelineQuality.total_pipelines_last_30_days > 0) {
      insights.push(`Pipeline success rate is only ${pipelineQuality.success_rate}%, CI needs improvement`);
    }
    if (mergeRequestMetrics.pending_review_over_48h > 0) {
      insights.push(`${mergeRequestMetrics.pending_review_over_48h} MR waiting for review over 48 hours`);
    }
    if (mergeRequestMetrics.pending_review_over_24h > 0 && mergeRequestMetrics.pending_review_over_48h === 0) {
      insights.push(`${mergeRequestMetrics.pending_review_over_24h} MR waiting for review over 24 hours`);
    }
    if (securityMetrics.critical_or_high_open > 0) {
      insights.push(`${securityMetrics.critical_or_high_open} critical vulnerabilities not yet fixed`);
    }
    if (deliveryMetrics.overdue_tasks > 0) {
      insights.push(`${deliveryMetrics.overdue_tasks} task quá hạn`);
    }
    if (securityMetrics.open_vulnerabilities > 0 && securityMetrics.new_vulnerabilities_last_30_days > 0) {
      insights.push(`Có ${securityMetrics.new_vulnerabilities_last_30_days} new vulnerabilities in the last 30 days`);
    }
    if (targetUserId) {
      if (codeActivity.commits_last_30_days === 0) {
        insights.push('You have no commits in the last 30 days');
      }
    }

    if (insights.length === 0) {
      insights.push(targetUserId ? 'Activity is stable, keep it up.' : 'Project is in stable condition.');
    }

    return insights;
  }

  private async getGitlabAccessTokenForUser(userId: number): Promise<string> {
    const provider = await this.userProviderRepo.findOne({
      where: {
        user_id: userId,
        provider: AuthProvider.GITLAB,
      },
    });

    if (!provider?.access_token) {
      throw new Error("GitLab account is not connected or token is missing");
    }

    return provider.access_token;
  }
}
