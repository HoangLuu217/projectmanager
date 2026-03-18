import { randomBytes } from 'crypto';
import { AppDataSource } from '../config/database';
import { mailerTransporter } from '../config/mailer';
import { CreateJoinRequestDto } from '../dtos/join-request.dto';
import { JoinRequest, JoinRequestStatus } from '../models/join-request.model';
import { Project, ProjectVisibility } from '../models/project.model';
import { ProjectMember, ProjectRole } from '../models/project-member.model';
import { ProjectMemberPermission, ProjectPermission } from '../models/project-member-permission.model';
import { User } from '../models/user.model';
import { notificationService } from './notification.service';
import { NotificationType } from '../models/notification.model';
import { ProjectService } from './project.service';
import { addProjectMember } from './gitlab.service';
import { GitlabConfig } from '../models/gitlab-config.model';
import { AuthProvider, UserProvider } from '../models/user-provider.model';

const projectService = new ProjectService();

export class JoinRequestService {
  private joinRequestRepo = AppDataSource.getRepository(JoinRequest);
  private projectRepo = AppDataSource.getRepository(Project);
  private projectMemberRepo = AppDataSource.getRepository(ProjectMember);
  private projectMemberPermissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private userRepo = AppDataSource.getRepository(User);
  private gitlabConfigRepo = AppDataSource.getRepository(GitlabConfig);
  private userProviderRepo = AppDataSource.getRepository(UserProvider);

  async createJoinRequest(projectId: number, userId: number, data: CreateJoinRequestDto) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error('Project not found');
    }

    // Check if project visibility allows join requests
    if (project.visibility === ProjectVisibility.PRIVATE) {
      throw new Error('Cannot send join request to private projects');
    }

    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) {
      throw new Error('User not found');
    }

    if (data.requested_role === ProjectRole.OWNER) {
      throw new Error('Requested role is not allowed');
    }

    const existingMember = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });
    if (existingMember) {
      throw new Error('User is already a member of this project');
    }

    const existingRequest = await this.joinRequestRepo.findOne({
      where: { project_id: projectId, user_id: userId },
    });

    if (existingRequest && existingRequest.status === JoinRequestStatus.PENDING) {
      throw new Error('Join request already pending');
    }

    const approvalToken = this.generateToken();
    const tokenExpiredAt = this.getTokenExpiryDate();

    const joinRequest = existingRequest ?? this.joinRequestRepo.create({
      project_id: projectId,
      user_id: userId,
    });

    joinRequest.message = data.message ?? null;
    joinRequest.requested_role = data.requested_role;
    joinRequest.status = JoinRequestStatus.PENDING;
    joinRequest.approval_token = approvalToken;
    joinRequest.token_expired_at = tokenExpiredAt;
    joinRequest.reviewed_by = null;
    joinRequest.reviewed_at = null;

    const saved = await this.joinRequestRepo.save(joinRequest);

    const ownerMember = await this.projectMemberRepo.findOne({
      where: { projectId, role: ProjectRole.OWNER },
    });

    if (!ownerMember) {
      throw new Error('Project owner not found');
    }

    const owner = await this.userRepo.findOneBy({ id: ownerMember.userId });
    if (!owner) {
      throw new Error('Project owner not found');
    }

    await this.sendOwnerEmail({
      owner,
      requester: user,
      project,
      requestedRole: data.requested_role,
      approvalToken,
    });

    await notificationService.createNotification({
      userId: owner.id,
      type: NotificationType.JOIN_REQUEST,
      title: 'New join request',
      content: `${user.full_name} requested to join ${project.name} as ${data.requested_role}.`,
      refId: `${projectId}:${approvalToken}`,
      refTable: null,
    });

    return saved;
  }

  async approveByToken(token: string, reviewerId: number) {
    const joinRequest = await this.findByToken(token);
    await this.ensureReviewerCanManage(joinRequest.project_id, reviewerId);

    if (joinRequest.status !== JoinRequestStatus.PENDING) {
      throw new Error('Join request already processed');
    }

    joinRequest.status = JoinRequestStatus.APPROVED;
    joinRequest.reviewed_by = reviewerId;
    joinRequest.reviewed_at = new Date();
    joinRequest.approval_token = null;
    joinRequest.token_expired_at = null;

    const saved = await this.joinRequestRepo.save(joinRequest);

    let member = await this.projectMemberRepo.findOne({
      where: { projectId: joinRequest.project_id, userId: joinRequest.user_id },
    });

    if (!member) {
      member = await projectService.addMember(joinRequest.project_id, {
        user_id: joinRequest.user_id,
        role: joinRequest.requested_role,
      });
    }

    await this.tryAddGitlabMember(joinRequest.project_id, joinRequest.user_id, joinRequest.requested_role);

    return { joinRequest: saved, member };
  }

  async rejectByToken(token: string, reviewerId: number) {
    const joinRequest = await this.findByToken(token);
    await this.ensureReviewerCanManage(joinRequest.project_id, reviewerId);

    if (joinRequest.status !== JoinRequestStatus.PENDING) {
      throw new Error('Join request already processed');
    }

    joinRequest.status = JoinRequestStatus.REJECTED;
    joinRequest.reviewed_by = reviewerId;
    joinRequest.reviewed_at = new Date();
    joinRequest.approval_token = null;
    joinRequest.token_expired_at = null;

    const saved = await this.joinRequestRepo.save(joinRequest);
    return saved;
  }

  async approveById(requestId: number, reviewerId: number) {
    const joinRequest = await this.joinRequestRepo.findOne({
      where: { id: requestId },
    });

    if (!joinRequest) {
      throw new Error('Join request not found');
    }

    await this.ensureReviewerCanManage(joinRequest.project_id, reviewerId);

    if (joinRequest.status !== JoinRequestStatus.PENDING) {
      throw new Error('Join request already processed');
    }

    joinRequest.status = JoinRequestStatus.APPROVED;
    joinRequest.reviewed_by = reviewerId;
    joinRequest.reviewed_at = new Date();
    joinRequest.approval_token = null;
    joinRequest.token_expired_at = null;

    const saved = await this.joinRequestRepo.save(joinRequest);

    const existingMember = await this.projectMemberRepo.findOne({
      where: { projectId: joinRequest.project_id, userId: joinRequest.user_id },
    });

    if (!existingMember) {
      const newMember = this.projectMemberRepo.create({
        projectId: joinRequest.project_id,
        userId: joinRequest.user_id,
        role: joinRequest.requested_role,
      });

      await this.projectMemberRepo.save(newMember);
      await this.tryAddGitlabMember(joinRequest.project_id, joinRequest.user_id, joinRequest.requested_role);
      await notificationService.createNotification({
        userId: joinRequest.user_id,
        type: NotificationType.JOIN_REQUEST_APPROVED,
        title: 'Join request approved',
        content: 'Your join request has been approved',
        refId: String(joinRequest.project_id),
        refTable: null,
      });
    }

    return saved;
  }

  async rejectById(requestId: number, reviewerId: number) {
    const joinRequest = await this.joinRequestRepo.findOne({
      where: { id: requestId },
    });

    if (!joinRequest) {
      throw new Error('Join request not found');
    }

    await this.ensureReviewerCanManage(joinRequest.project_id, reviewerId);

    if (joinRequest.status !== JoinRequestStatus.PENDING) {
      throw new Error('Join request already processed');
    }

    joinRequest.status = JoinRequestStatus.REJECTED;
    joinRequest.reviewed_by = reviewerId;
    joinRequest.reviewed_at = new Date();
    joinRequest.approval_token = null;
    joinRequest.token_expired_at = null;

    const saved = await this.joinRequestRepo.save(joinRequest);
    return saved;
  }

  private async findByToken(token: string) {
    const joinRequest = await this.joinRequestRepo.findOne({
      where: { approval_token: token },
    });

    if (!joinRequest) {
      throw new Error('Invalid approval token');
    }

    if (joinRequest.token_expired_at && joinRequest.token_expired_at.getTime() < Date.now()) {
      throw new Error('Approval token expired');
    }

    return joinRequest;
  }

  private async ensureReviewerCanManage(projectId: number, reviewerId: number) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId: reviewerId },
    });

    if (!member) {
      throw new Error('Forbidden');
    }

    if (member.role === ProjectRole.OWNER || member.role === ProjectRole.MENTOR) {
      return;
    }

    const hasPermission = await this.projectMemberPermissionRepo.findOne({
      where: { project_member_id: member.id, permission: ProjectPermission.MANAGE_MEMBER },
    });

    if (!hasPermission) {
      throw new Error('Forbidden');
    }
  }

  private async tryAddGitlabMember(projectId: number, userId: number, role: ProjectRole) {
    try {
      const project = await this.projectRepo.findOneBy({ id: projectId });
      const user = await this.userRepo.findOneBy({ id: userId });

      if (!project || !user) {
        return;
      }

      const gitlabProjectId = project.gitlabProjectId ?? (await this.getGitlabProjectIdFromConfig(projectId));
      if (!gitlabProjectId) {
        console.warn('[gitlab] Missing GitLab project id for project', projectId);
        return;
      }

      const gitlabUserId = await this.resolveGitlabUserId(user);
      if (!gitlabUserId) {
        console.warn('[gitlab] Missing GitLab user id for user', userId);
        return;
      }

      await addProjectMember(String(gitlabProjectId), gitlabUserId, role);
    } catch (error) {
      console.error('[gitlab] Add member failed', error);
    }
  }

  private async resolveGitlabUserId(user: User): Promise<number | null> {
    if (user.gitlab_user_id) {
      return user.gitlab_user_id;
    }

    const provider = await this.userProviderRepo.findOne({
      where: { user_id: user.id, provider: AuthProvider.GITLAB },
    });

    if (!provider?.provider_id) {
      return null;
    }

    const parsed = Number(provider.provider_id);
    return Number.isFinite(parsed) ? parsed : null;
  }

  private async getGitlabProjectIdFromConfig(projectId: number): Promise<string | null> {
    const config = await this.gitlabConfigRepo.findOne({
      where: { project_id: projectId },
    });

    return config?.repo_id ?? null;
  }

  async getProjectJoinRequests(projectId: number, requesterId: number) {
    // Verify project exists before checking membership-based permissions
    const project = await this.projectRepo.findOneBy({ id: projectId });

    if (!project) {
      throw new Error('Project not found');
    }

    await this.ensureReviewerCanManage(projectId, requesterId);

    // Get all join requests with user details
    const requests = await this.joinRequestRepo.find({
      where: { project_id: projectId },
      relations: ['user', 'reviewer'],
      order: { created_at: 'DESC' },
    });

    return requests.map(req => ({
      id: req.id,
      projectId: req.project_id,
      userId: req.user_id,
      requestedRole: req.requested_role,
      message: req.message,
      status: req.status,
      createdAt: req.created_at,
      reviewedAt: req.reviewed_at,
      reviewedBy: req.reviewed_by,
      user: req.user ? {
        id: req.user.id,
        email: req.user.email,
        fullName: req.user.full_name,
        avatarUrl: req.user.avatar_url,
      } : null,
      reviewer: req.reviewer ? {
        id: req.reviewer.id,
        email: req.reviewer.email,
        fullName: req.reviewer.full_name,
      } : null,
    }));
  }

  private generateToken(): string {
    return randomBytes(32).toString('hex');
  }

  private getTokenExpiryDate(): Date {
    const hours = Number(process.env.JOIN_REQUEST_TOKEN_TTL_HOURS || 48);
    const ttlMs = Math.max(hours, 1) * 60 * 60 * 1000;
    return new Date(Date.now() + ttlMs);
  }

  private async sendOwnerEmail(input: {
    owner: User;
    requester: User;
    project: Project;
    requestedRole: ProjectRole;
    approvalToken: string;
  }) {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      return;
    }

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const cleanFrontendUrl = frontendUrl.replace(/\/$/, '');
    const reviewLink = `${cleanFrontendUrl}/projects/${input.project.id}/join-requests?token=${input.approvalToken}`;

    const subject = 'New Join Request for Project';
    const text = [
      'A user has requested to join your project.',
      '',
      `User: ${input.requester.full_name}`,
      `Email: ${input.requester.email}`,
      `Project: ${input.project.name}`,
      `Requested Role: ${input.requestedRole}`,
      '',
      'Click the link below to review this request:',
      '',
      `View Request: ${reviewLink}`,
    ].join('\n');

    const html = `
      <div style="font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; padding: 24px; background: #f5f5f7;">
        <div style="max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 20px 24px;">
          <h2 style="margin: 0 0 12px 0;">New Join Request for Project</h2>
          <p style="margin: 0 0 12px 0;">A user has requested to join your project.</p>
          <p style="margin: 0 0 6px 0;"><strong>User:</strong> ${input.requester.full_name}</p>
          <p style="margin: 0 0 6px 0;"><strong>Email:</strong> ${input.requester.email}</p>
          <p style="margin: 0 0 6px 0;"><strong>Project:</strong> ${input.project.name}</p>
          <p style="margin: 0 0 16px 0;"><strong>Requested Role:</strong> ${input.requestedRole}</p>
          <p style="margin: 0 0 16px 0;">Click the button below to review this request:</p>
          <div style="text-align: center; margin: 24px 0;">
            <a href="${reviewLink}" style="display: inline-block; background: #007aff; color: #ffffff; padding: 12px 24px; border-radius: 8px; text-decoration: none; font-weight: 600;">View Join Request</a>
          </div>
        </div>
      </div>
    `;

    const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@example.com';

    await mailerTransporter.sendMail({
      from,
      to: input.owner.email,
      subject,
      text,
      html,
    });
  }
}

export const joinRequestService = new JoinRequestService();
