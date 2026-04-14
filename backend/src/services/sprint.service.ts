import { AppDataSource } from "../config/database";
import { In } from "typeorm";
import { Sprint, SprintStatus } from "../models/sprint.model";
import { Task, TaskStatus } from "../models/task.model";
import { TaskComment } from "../models/task-comment.model";
import { GitlabIssue } from "../models/gitlab-issue.model";
import { ProjectMember } from "../models/project-member.model";
import { ProjectMemberPermission, ProjectPermission } from "../models/project-member-permission.model";
import { TeamMember, TeamMemberStatus } from "../models/team-member.model";
import { Team } from "../models/team.model";
import { User, UserRole } from "../models/user.model";
import { CreateSprintDto, UpdateSprintDto } from "../dtos/sprint.dto";

export class SprintService {

  private sprintRepo = AppDataSource.getRepository(Sprint);
  private taskRepo = AppDataSource.getRepository(Task);
  private taskCommentRepo = AppDataSource.getRepository(TaskComment);
  private gitlabIssueRepo = AppDataSource.getRepository(GitlabIssue);
  private memberRepo = AppDataSource.getRepository(ProjectMember);
  private permissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private teamMemberRepo = AppDataSource.getRepository(TeamMember);
  private userRepo = AppDataSource.getRepository(User);

  async checkProjectMember(projectId: number, userId: number) {

    // Check if user is admin - admins can access any project
    const user = await this.userRepo.findOneBy({ id: userId });
    if (user?.role === UserRole.ADMIN) {
      return null; // Admins bypass membership check
    }

    const member = await this.memberRepo.findOne({
      where: { projectId, userId }
    });

    if (!member)
      throw new Error("User is not a member of this project");

    return member;
  }

  async checkPermission(memberId: number, permission: ProjectPermission) {

    const perm = await this.permissionRepo.findOne({
      where: {
        project_member_id: memberId,
        permission
      }
    });

    if (!perm)
      throw new Error("No permission");
  }

  async checkTeamMember(teamId: number, userId: number) {
    // Check if user is admin - admins can access any team
    const user = await this.userRepo.findOneBy({ id: userId });
    if (user?.role === UserRole.ADMIN) {
      return null; // Admins bypass team membership check
    }

    const teamMember = await this.teamMemberRepo.findOne({
      where: { 
        team_id: teamId, 
        user_id: userId,
        status: TeamMemberStatus.ACTIVE
      }
    });

    if (!teamMember)
      throw new Error("User is not an active member of this team");

    return teamMember;
  }

  async create(data: CreateSprintDto, userId: number) {

    const member = await this.checkProjectMember(data.project_id, userId);

    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.CREATE_SPRINT);
    }

    let finalTeamId = data.team_id;

    // If team_id is not provided, automatically find user's team in this project
    if (!finalTeamId) {
      const projectTeams = await AppDataSource.getRepository(Team).find({
        where: { project_id: data.project_id }
      });

      if (projectTeams.length === 0) {
        throw new Error('No teams found in this project');
      }

      // Find user's active team membership in project teams
      const userTeamMemberships = await AppDataSource.getRepository(TeamMember).find({
        where: {
          user_id: userId,
          status: TeamMemberStatus.ACTIVE,
          team_id: In(projectTeams.map(t => t.id))
        }
      });

      if (userTeamMemberships.length === 0) {
        throw new Error('You don\'t belong to any team in this project');
      }

      // Auto-select the first team user is a member of
      finalTeamId = userTeamMemberships[0].team_id;
    } else {
      // If team_id is provided, verify user is a member of that team
      await this.checkTeamMember(finalTeamId, userId);
    }

    const sprint = this.sprintRepo.create({
      ...data,
      team_id: finalTeamId,
      status: SprintStatus.PLANNING,
      start_date: data.start_date || '1111-11-11',
      end_date: data.end_date || '1111-12-11'
    });

    return await this.sprintRepo.save(sprint);
  }

  async getByProject(projectId: number, userId: number) {

    await this.checkProjectMember(projectId, userId);

    const allSprints = await this.sprintRepo.find({
      where: { project_id: projectId },
      order: { created_at: "DESC" }
    });

    // Filter sprints based on team membership
    const accessibleSprints: Sprint[] = [];
    
    for (const sprint of allSprints) {
      // If sprint has no team, user can access it (project-level sprint)
      if (!sprint.team_id) {
        accessibleSprints.push(sprint);
        continue;
      }

      // If sprint has a team, check if user is a member of that team
      try {
        await this.checkTeamMember(sprint.team_id, userId);
        accessibleSprints.push(sprint);
      } catch (err) {
        // User is not a member of this team, skip this sprint
        continue;
      }
    }

    return accessibleSprints;
  }

  async getByTeam(teamId: number, userId: number) {

    await this.checkTeamMember(teamId, userId);

    return await this.sprintRepo.find({
      where: { team_id: teamId },
      order: { created_at: "DESC" }
    });
  }

  async update(id: number, data: UpdateSprintDto, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    const member = await this.checkProjectMember(sprint.project_id, userId);

    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.UPDATE_SPRINT);
    }

    // If sprint has a team, verify user is a member of that team
    if (sprint.team_id) {
      await this.checkTeamMember(sprint.team_id, userId);
    }

    // If changing team, verify user is a member of the new team
    if (data.team_id && data.team_id !== sprint.team_id) {
      await this.checkTeamMember(data.team_id, userId);
    }

    // Handle status transitions with automatic date management
    if (data.status) {
      const today = new Date().toISOString().split('T')[0];
      
      // If transitioning to ACTIVE, set start_date to today
      if (data.status === SprintStatus.ACTIVE && sprint.status !== SprintStatus.ACTIVE) {
        data.start_date = today;
      }
      
      // If transitioning to COMPLETED, set end_date to today
      if (data.status === SprintStatus.COMPLETED && sprint.status !== SprintStatus.COMPLETED) {
        data.end_date = today;
      }
    }

    Object.assign(sprint, data);

    return await this.sprintRepo.save(sprint);
  }

  async start(id: number, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    const member = await this.checkProjectMember(sprint.project_id, userId);

    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.UPDATE_SPRINT);
    }

    // If sprint has a team, verify user is a member of that team
    if (sprint.team_id) {
      await this.checkTeamMember(sprint.team_id, userId);
    }

    sprint.status = SprintStatus.ACTIVE;
    // Set start_date to today when sprint is activated
    sprint.start_date = new Date().toISOString().split('T')[0];

    return await this.sprintRepo.save(sprint);
  }

  async complete(id: number, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    const member = await this.checkProjectMember(sprint.project_id, userId);

    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.UPDATE_SPRINT);
    }

    // If sprint has a team, verify user is a member of that team
    if (sprint.team_id) {
      await this.checkTeamMember(sprint.team_id, userId);
    }

    const doneTasks = await this.taskRepo.count({
      where: {
        sprint: { id },
        status: TaskStatus.DONE
      }
    });

    const totalTasks = await this.taskRepo.count({
      where: { sprint: { id } }
    });

    sprint.status = SprintStatus.COMPLETED;
    // Set end_date to today when sprint is completed
    sprint.end_date = new Date().toISOString().split('T')[0];

    await this.sprintRepo.save(sprint);

    return {
      message: "Sprint completed",
      totalTasks,
      doneTasks
    };
  }

  async getById(id: number, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    await this.checkProjectMember(sprint.project_id, userId);

    // If sprint has a team, verify user is a member of that team
    if (sprint.team_id) {
      await this.checkTeamMember(sprint.team_id, userId);
    }

    return sprint;
  }

  async delete(id: number, userId: number) {

    const sprint = await this.sprintRepo.findOneBy({ id });

    if (!sprint)
      throw new Error("Sprint not found");

    const member = await this.checkProjectMember(sprint.project_id, userId);

    // Skip permission check for admins (member is null for admins)
    if (member) {
      await this.checkPermission(member.id, ProjectPermission.DELETE_SPRINT);
    }

    // If sprint has a team, verify user is a member of that team
    if (sprint.team_id) {
      await this.checkTeamMember(sprint.team_id, userId);
    }

    try {
      // Get all tasks for this sprint using sprint_id
      const tasks = await this.taskRepo.find({
        where: { sprint_id: id }
      });

      console.log(`Found ${tasks.length} tasks for sprint ${id}`);
      const taskIds = tasks.map(t => t.id);

      // 1. Delete task_comment records
      if (taskIds.length > 0) {
        console.log(`Deleting task_comments for tasks`);
        const commentDeleteResult = await AppDataSource.createQueryBuilder()
          .delete()
          .from('task_comments')
          .where('task_id IN (:...taskIds)', { taskIds })
          .execute();
        console.log(`Deleted ${commentDeleteResult.affected} task_comments`);
      }

      // 2. Delete gitlab_issue references (set task_id to null)
      if (taskIds.length > 0) {
        console.log(`Clearing task_id from gitlab_issues`);
        const issueUpdateResult = await AppDataSource.createQueryBuilder()
          .update('gitlab_issues')
          .set({ task_id: null })
          .where('task_id IN (:...taskIds)', { taskIds })
          .execute();
        console.log(`Updated ${issueUpdateResult.affected} gitlab_issues`);
      }

      // 3. Delete task_history for all tasks in this sprint first
      for (const task of tasks) {
        console.log(`Deleting task_history for task ${task.id}`);
        const result = await AppDataSource.createQueryBuilder()
          .delete()
          .from('task_history')
          .where('task_id = :taskId', { taskId: task.id })
          .execute();
        console.log(`Deleted ${result.affected} task_history records for task ${task.id}`);
      }

      // 4. Delete all tasks associated with this sprint
      console.log(`Deleting tasks for sprint ${id}`);
      const taskDeleteResult = await this.taskRepo.delete({ sprint_id: id });
      console.log(`Deleted ${taskDeleteResult.affected} tasks`);

      // 5. Then delete the sprint
      console.log(`Deleting sprint ${id}`);
      await this.sprintRepo.delete(id);
      console.log(`Sprint ${id} deleted successfully`);
    } catch (err: any) {
      console.error('Error in sprint delete:', err);
      throw err;
    }
  }
}
