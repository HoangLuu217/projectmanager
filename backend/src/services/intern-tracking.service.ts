import { In } from 'typeorm';
import { AppDataSource } from '../config/database';
import { Team } from '../models/team.model';
import { TeamMember, TeamMemberStatus } from '../models/team-member.model';
import { Task, TaskStatus } from '../models/task.model';
import { GitlabCommit } from '../models/gitlab-commit.model';
import { GitlabPipeline, PipelineStatus } from '../models/gitlab-pipeline.model';
import { GitlabConfig } from '../models/gitlab-config.model';
import { QualityScore } from '../models/quality-score.model';
import { ProjectMember } from '../models/project-member.model';
import { ProjectActivity } from '../models/project-activity.model';
import { User } from '../models/user.model';

export class InternTrackingService {
  private teamRepo = AppDataSource.getRepository(Team);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);
  private taskRepo = AppDataSource.getRepository(Task);
  private commitRepo = AppDataSource.getRepository(GitlabCommit);
  private pipelineRepo = AppDataSource.getRepository(GitlabPipeline);
  private configRepo = AppDataSource.getRepository(GitlabConfig);
  private qualityRepo = AppDataSource.getRepository(QualityScore);
  private projectMemberRepo = AppDataSource.getRepository(ProjectMember);
  private activityRepo = AppDataSource.getRepository(ProjectActivity);
  private userRepo = AppDataSource.getRepository(User);

  private async resolveProjectIds(userId: number, projectId?: number): Promise<number[]> {
    if (projectId) {
      return [projectId];
    }

    const memberships = await this.projectMemberRepo.find({
      where: { userId },
      select: ['projectId'],
    });

    return memberships.map((item) => item.projectId);
  }

  private async computeBuildFailRate(projectIds: number[]): Promise<number> {
    if (projectIds.length === 0) {
      return 0;
    }

    const configs = await this.configRepo.find({
      where: { project_id: In(projectIds) },
      select: ['id'],
    });

    if (configs.length === 0) {
      return 0;
    }

    const configIds = configs.map((item) => item.id);
    const [totalPipelines, failedPipelines] = await Promise.all([
      this.pipelineRepo.count({ where: { gitlab_config_id: In(configIds) } }),
      this.pipelineRepo.count({
        where: {
          gitlab_config_id: In(configIds),
          status: PipelineStatus.FAILED,
        },
      }),
    ]);

    if (totalPipelines === 0) {
      return 0;
    }

    return Number(((failedPipelines / totalPipelines) * 100).toFixed(2));
  }

  async getInternReport(userId: number, projectId?: number) {
    const [user, projectIds] = await Promise.all([
      this.userRepo.findOne({ where: { id: userId } }),
      this.resolveProjectIds(userId, projectId),
    ]);

    if (!user) {
      throw new Error('User not found');
    }

    if (projectIds.length === 0) {
      return {
        user_id: userId,
        intern: {
          id: user.id,
          full_name: user.full_name,
          email: user.email,
        },
        metrics: {
          completed_tasks: 0,
          commits: 0,
          mr_reviews: 0,
          build_fail_rate: 0,
        },
        weekly_quality_scores: [],
      };
    }

    const gitlabConfigs = await this.configRepo.find({
      where: { project_id: In(projectIds) },
      select: ['id'],
    });

    const configIds = gitlabConfigs.map((item) => item.id);

    const commitsPromise =
      configIds.length > 0
        ? this.commitRepo.count({
            where: {
              gitlab_config_id: In(configIds),
              author_id: userId,
            },
          })
        : Promise.resolve(0);

    const mrReviewsPromise =
      user.gitlab_user_id && projectIds.length > 0
        ? this.activityRepo
            .createQueryBuilder('activity')
            .where('activity.project_id IN (:...projectIds)', { projectIds })
            .andWhere('activity.source = :source', { source: 'GITLAB' })
            .andWhere('activity.gitlab_author_id = :gitlabAuthorId', {
              gitlabAuthorId: String(user.gitlab_user_id),
            })
            .andWhere(
              '(LOWER(COALESCE(activity.gitlab_action_name, \'\')) LIKE :reviewKeyword OR LOWER(COALESCE(activity.gitlab_action_name, \'\')) LIKE :approveKeyword)',
              {
                reviewKeyword: '%review%',
                approveKeyword: '%approve%',
              },
            )
            .getCount()
        : Promise.resolve(0);

    const qualityScoresPromise = this.qualityRepo.find({
      where: {
        user_id: userId,
        project_id: In(projectIds),
      },
      order: { week_start_date: 'DESC' },
      take: 8,
    });

    const [completedTasks, commits, mrReviews, buildFailRate, qualityScores] = await Promise.all([
      this.taskRepo.count({
        where: {
          assigned_to: userId,
          project_id: In(projectIds),
          status: TaskStatus.DONE,
        },
      }),
      commitsPromise,
      mrReviewsPromise,
      this.computeBuildFailRate(projectIds),
      qualityScoresPromise,
    ]);

    return {
      user_id: userId,
      intern: {
        id: user.id,
        full_name: user.full_name,
        email: user.email,
      },
      metrics: {
        completed_tasks: completedTasks,
        commits,
        mr_reviews: mrReviews,
        build_fail_rate: buildFailRate,
      },
      weekly_quality_scores: qualityScores.map((score) => ({
        project_id: score.project_id,
        week_start_date: score.week_start_date,
        total_score: score.total_score,
        coverage_score: score.coverage_score,
        build_pass_rate: score.build_pass_rate,
        avg_mr_review_time_hours: score.avg_mr_review_time_hours,
      })),
    };
  }

  async getTeamInternPerformance(teamId: number) {
    const team = await this.teamRepo.findOne({ where: { id: teamId } });

    if (!team) {
      throw new Error('Team not found');
    }

    const activeMembers = await this.teamMemberRepo.find({
      where: {
        team_id: teamId,
        status: TeamMemberStatus.ACTIVE,
      },
      relations: ['user'],
      order: { joined_at: 'ASC' },
    });

    const reports = await Promise.all(
      activeMembers.map((member) => this.getInternReport(member.user_id, team.project_id)),
    );

    return {
      team_id: teamId,
      project_id: team.project_id,
      intern_count: reports.length,
      interns: reports,
    };
  }
}

export const internTrackingService = new InternTrackingService();
