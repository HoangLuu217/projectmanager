import { randomBytes } from 'crypto';
import { AppDataSource } from '../config/database';
import { mailerTransporter } from '../config/mailer';
import { CreateInvitationDto } from '../dtos/join-request.dto';
import { JoinRequest, JoinRequestStatus } from '../models/join-request.model';
import { Project } from '../models/project.model';
import { ProjectMember, ProjectRole } from '../models/project-member.model';
import { ProjectMemberPermission, ProjectPermission } from '../models/project-member-permission.model';
import { User } from '../models/user.model';
import { notificationService } from './notification.service';
import { NotificationType } from '../models/notification.model';
import { addProjectMember } from './gitlab.service';
import { GitlabConfig } from '../models/gitlab-config.model';
import { AuthProvider, UserProvider } from '../models/user-provider.model';

export class JoinRequestService {
  private joinRequestRepo = AppDataSource.getRepository(JoinRequest);
  private projectRepo = AppDataSource.getRepository(Project);
  private projectMemberRepo = AppDataSource.getRepository(ProjectMember);
  private projectMemberPermissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private userRepo = AppDataSource.getRepository(User);
  private gitlabConfigRepo = AppDataSource.getRepository(GitlabConfig);
  private userProviderRepo = AppDataSource.getRepository(UserProvider);

  /**
   * Create an invitation for a user/email to join a project
   */
  async createInvitation(projectId: number, inviterId: number, data: CreateInvitationDto) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error('Project not found');
    }

    await this.ensureCanManage(projectId, inviterId);

    const email = data.email.trim().toLowerCase();
    if (!this.isValidEmail(email)) {
      throw new Error('Invalid email format');
    }

    if (data.role === ProjectRole.OWNER) {
      throw new Error('Cannot invite as OWNER');
    }

    // Check if email is already a member
    const existingUser = await this.userRepo.findOne({ where: { email } });
    if (existingUser) {
      const existingMember = await this.projectMemberRepo.findOne({
        where: { projectId, userId: existingUser.id },
      });
      if (existingMember) {
        throw new Error('User is already a member of this project');
      }
    }

    // Prevent duplicate pending invitation
    const existingInvitation = await this.joinRequestRepo.findOne({
      where: { 
        project_id: projectId, 
        email, 
        status: JoinRequestStatus.PENDING 
      },
    });
    if (existingInvitation) {
      throw new Error('Invitation already pending for this email');
    }

    const invitationToken = this.generateToken();
    const expiredAt = this.getTokenExpiryDate();

    const invitation = this.joinRequestRepo.create({
      project_id: projectId,
      user_id: existingUser?.id ?? null,
      email,
      requested_role: data.role,
      status: JoinRequestStatus.PENDING,
      token: invitationToken,
      expired_at: expiredAt,
      created_by: inviterId,
    });

    const saved = await this.joinRequestRepo.save(invitation);

    // Send invitation email
    await this.sendInvitationEmail({
      project,
      invitedEmail: email,
      role: data.role,
      invitationToken,
    });

    return saved;
  }

  /**
   * Accept an invitation via token
   */
  async acceptInvitationByToken(token: string, userId: number) {
    const invitation = await this.findInvitationByToken(token);

    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) {
      throw new Error('User not found');
    }

    if (user.email !== invitation.email) {
      throw new Error('Invitation email does not match user email');
    }

    const existingMember = await this.projectMemberRepo.findOne({
      where: { projectId: invitation.project_id, userId },
    });
    if (existingMember) {
      throw new Error('User is already a member of this project');
    }

    // Update invitation status
    invitation.user_id = userId;
    invitation.status = JoinRequestStatus.ACCEPTED;
    const saved = await this.joinRequestRepo.save(invitation);

    // Add to project members
    const projectMember = this.projectMemberRepo.create({
      projectId: invitation.project_id,
      userId,
      role: invitation.requested_role,
    });
    await this.projectMemberRepo.save(projectMember);

    // Try to add to GitLab
    await this.tryAddGitlabMember(invitation.project_id, userId, invitation.requested_role);

    // Send notification
    const project = await this.projectRepo.findOneBy({ id: invitation.project_id });
    await notificationService.createNotification({
      userId,
      type: NotificationType.JOIN_REQUEST_APPROVED,
      title: 'Invitation accepted',
      content: `You have successfully joined project "${project?.name}".`,
      refId: String(invitation.project_id),
      refTable: null,
    });

    return { invitation: saved, member: projectMember };
  }

  /**
   * Get all invitations for a project
   */
  async getProjectInvitations(projectId: number, requesterId: number) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error('Project not found');
    }

    await this.ensureCanManage(projectId, requesterId);

    const invitations = await this.joinRequestRepo.find({
      where: { project_id: projectId },
      order: { created_at: 'DESC' },
    });

    return invitations.map(inv => ({
      id: inv.id,
      email: inv.email,
      role: inv.requested_role,
      status: inv.status,
      created_by: inv.created_by,
      created_at: inv.created_at,
      expired_at: inv.expired_at,
    }));
  }

  /**
   * Cancel/revoke an invitation
   */
  async cancelInvitation(invitationId: number, requesterId: number) {
    const invitation = await this.joinRequestRepo.findOne({ where: { id: invitationId } });
    if (!invitation) {
      throw new Error('Invitation not found');
    }

    await this.ensureCanManage(invitation.project_id, requesterId);

    if (invitation.status !== JoinRequestStatus.PENDING) {
      throw new Error('Only pending invitations can be cancelled');
    }

    invitation.status = JoinRequestStatus.REJECTED;
    return await this.joinRequestRepo.save(invitation);
  }

  /**
   * Resend invitation email
   */
  async resendInvitation(invitationId: number, requesterId: number) {
    const invitation = await this.joinRequestRepo.findOne({ where: { id: invitationId } });
    if (!invitation) {
      throw new Error('Invitation not found');
    }

    await this.ensureCanManage(invitation.project_id, requesterId);

    if (invitation.status !== JoinRequestStatus.PENDING) {
      throw new Error('Only pending invitations can be resent');
    }

    if (!invitation.token) {
      throw new Error('Invalid invitation token');
    }

    const project = await this.projectRepo.findOneBy({ id: invitation.project_id });
    if (!project) {
      throw new Error('Project not found');
    }

    await this.sendInvitationEmail({
      project,
      invitedEmail: invitation.email!,
      role: invitation.requested_role,
      invitationToken: invitation.token!,
    });

    return invitation;
  }

  // ============ Private Methods ============

  private async findInvitationByToken(token: string) {
    const invitation = await this.joinRequestRepo.findOne({ 
      where: { token } 
    });

    if (!invitation) {
      throw new Error('Invalid invitation token');
    }

    if (invitation.status !== JoinRequestStatus.PENDING) {
      throw new Error('Invitation is not pending');
    }

    if (invitation.expired_at && invitation.expired_at.getTime() < Date.now()) {
      throw new Error('Invitation token expired');
    }

    return invitation;
  }

  private async ensureCanManage(projectId: number, userId: number) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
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

  private async sendInvitationEmail(input: {
    project: Project;
    invitedEmail: string;
    role: ProjectRole;
    invitationToken: string;
  }) {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      return;
    }

    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    const cleanFrontendUrl = frontendUrl.replace(/\/$/, '');
    const acceptLink = `${cleanFrontendUrl}/invite/${input.invitationToken}`;

    const subject = `You're invited to join "${input.project.name}"`;
    const text = [
      `You have been invited to join project "${input.project.name}"`,
      `Role: ${input.role}`,
      '',
      `Accept invitation: ${acceptLink}`,
    ].join('\n');

    const html = `
      <div style="font-family: system-ui, -apple-system, 'Segoe UI', sans-serif; padding: 24px; background: #f5f5f7;">
        <div style="max-width: 640px; margin: 0 auto; background: #ffffff; border-radius: 12px; padding: 30px 24px;">
          <h2 style="margin: 0 0 16px 0; font-size: 24px;">You're invited!</h2>
          <p style="margin: 0 0 12px 0; font-size: 16px;">You have been invited to join project <strong>"${input.project.name}"</strong></p>
          <p style="margin: 0 0 12px 0; font-size: 14px;"><strong>Role:</strong> ${input.role}</p>
          <div style="margin: 24px 0; text-align: center;">
            <a href="${acceptLink}" style="display: inline-block; padding: 12px 32px; background-color: #0066cc; color: white; text-decoration: none; border-radius: 6px; font-weight: 500;">Accept Invitation</a>
          </div>
          <p style="margin: 16px 0 0 0; font-size: 12px; color: #666;">Or copy this link: ${acceptLink}</p>
        </div>
      </div>
    `;

    const from = process.env.MAIL_FROM || process.env.SMTP_USER || 'no-reply@example.com';

    await mailerTransporter.sendMail({
      from,
      to: input.invitedEmail,
      subject,
      text,
      html,
    });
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
        return;
      }

      const gitlabUserId = await this.resolveGitlabUserId(user);
      if (!gitlabUserId) {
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

  private generateToken(): string {
    return randomBytes(32).toString('hex');
  }

  private getTokenExpiryDate(): Date {
    const hours = Number(process.env.INVITE_TOKEN_TTL_HOURS || 7 * 24);
    const ttlMs = Math.max(hours, 1) * 60 * 60 * 1000;
    return new Date(Date.now() + ttlMs);
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
  }
}

export const joinRequestService = new JoinRequestService();
