import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import { AppDataSource } from '../config/database';
import { mailerTransporter } from '../config/mailer';
import { CreateInvitationDto } from '../dtos/invitation.dto';
import { Invitation, InvitationStatus } from '../models/invitation.model';
import { Project } from '../models/project.model';
import { ProjectMember, ProjectRole } from '../models/project-member.model';
import { ProjectMemberPermission, ProjectPermission } from '../models/project-member-permission.model';
import { User } from '../models/user.model';
import { UserRole } from '../models/user.model';
import { notificationService } from './notification.service';
import { NotificationType } from '../models/notification.model';
import { ProjectActivityService } from './project-activity.service';
import { emitProjectActivityChanged } from '../socket/team-realtime.socket';
import { addProjectMember } from './gitlab.service';
import { GitlabConfig } from '../models/gitlab-config.model';
import { AuthProvider, UserProvider } from '../models/user-provider.model';

export class InvitationService {
  private invitationRepo = AppDataSource.getRepository(Invitation);
  private projectRepo = AppDataSource.getRepository(Project);
  private projectMemberRepo = AppDataSource.getRepository(ProjectMember);
  private projectMemberPermissionRepo = AppDataSource.getRepository(ProjectMemberPermission);
  private userRepo = AppDataSource.getRepository(User);
  private gitlabConfigRepo = AppDataSource.getRepository(GitlabConfig);
  private userProviderRepo = AppDataSource.getRepository(UserProvider);

  private normalizeEmail(email: string): string {
    return email.normalize('NFKC').trim().toLowerCase();
  }

  private ensureMemberRoleForProjectJoin(user: User) {
    if (user.role === UserRole.ADMIN) {
      throw new Error('Admin accounts cannot join projects');
    }
  }

  private async getUserSummaryForActivity(userId: number) {
    const u = await this.userRepo.findOneBy({ id: userId });
    if (!u) {
      return { id: userId, name: null as string | null, email: null as string | null };
    }
    return {
      id: u.id,
      name: u.full_name ?? null,
      email: u.email ?? null,
    };
  }

  private emitProjectMemberActivity(projectId: number) {
    emitProjectActivityChanged({
      type: 'changed',
      team_id: 0,
      project_id: projectId,
      source: 'internal-project',
      occurred_at: new Date().toISOString(),
      data: { reason: 'project-member-change' },
    });
  }

  async createProjectJoinLink(projectId: number, creatorId: number, role: ProjectRole) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error('Project not found');
    }

    await this.ensureCanManage(projectId, creatorId);

    if (role === ProjectRole.OWNER) {
      throw new Error('Cannot request owner role');
    }

    const expiresAt = this.getJoinLinkExpiryDate();
    const token = this.signJoinLinkToken({
      projectId,
      role,
      exp: expiresAt.getTime(),
      nonce: randomBytes(8).toString('hex'),
    });

    return {
      token,
      link: this.buildTokenJoinLink(token),
      project_id: project.id,
      project_name: project.name,
      role,
      expires_at: expiresAt,
    };
  }

  async getJoinLinkDetailsByToken(token: string) {
    const payload = this.verifyJoinLinkToken(token);
    const project = await this.projectRepo.findOneBy({ id: payload.projectId });
    if (!project) {
      throw new Error('Project not found');
    }

    return {
      project_id: project.id,
      project_name: project.name,
      role: payload.role,
      expires_at: new Date(payload.exp),
    };
  }

  async requestJoinByTokenLink(token: string, userId: number) {
    const payload = this.verifyJoinLinkToken(token);
    return this.requestJoinByProjectLink(payload.projectId, userId, payload.role);
  }

  async createInvitation(projectId: number, inviterId: number, data: CreateInvitationDto) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error('Project not found');
    }

    await this.ensureCanManage(projectId, inviterId);

    const email = this.normalizeEmail(data.email);
    if (!this.isValidEmail(email)) {
      throw new Error('Invalid email format');
    }

    if (data.role === ProjectRole.OWNER) {
      throw new Error('Cannot invite as owner');
    }

    const existingUser = await this.userRepo
      .createQueryBuilder('user')
      .where('LOWER(TRIM(user.email)) = :email', { email })
      .getOne();

    if (existingUser) {
      this.ensureMemberRoleForProjectJoin(existingUser);
    }

    if (existingUser) {
      const existingMember = await this.projectMemberRepo.findOne({
        where: { projectId, userId: existingUser.id },
      });
      if (existingMember) {
        throw new Error('User is already a member of this project');
      }
    }

    const duplicatePending = await this.invitationRepo
      .createQueryBuilder('invitation')
      .where('invitation.project_id = :projectId', { projectId })
      .andWhere('invitation.status IN (:...statuses)', { statuses: [InvitationStatus.PENDING, InvitationStatus.REQUESTED] })
      .andWhere('LOWER(TRIM(invitation.email)) = :email', { email })
      .getOne();

    if (duplicatePending) {
      throw new Error('Invitation already pending for this email');
    }

    const invitationToken = this.generateToken();
    const expiredAt = this.getTokenExpiryDate();
    const inviterLabel = await this.getUserDisplayLabel(inviterId);

    const invitation = this.invitationRepo.create({
      project_id: projectId,
      user_id: existingUser?.id ?? null,
      email,
      requested_role: data.role,
      status: InvitationStatus.PENDING,
      token: invitationToken,
      expired_at: expiredAt,
      created_by: inviterId,
    });

    const saved = await this.invitationRepo.save(invitation);

    await this.sendInvitationEmail({
      project,
      invitedEmail: email,
      role: data.role,
      invitationToken,
      inviterLabel,
      expiredAt,
    });

    if (existingUser) {
      await notificationService.createNotification({
        userId: existingUser.id,
        type: NotificationType.INVITATION_RECEIVED,
        title: `Invitation: ${project.name}`,
        content: `${inviterLabel} invited you to this project as ${data.role}. Use Accept below to join, or open the project first.`,
        refId: `invite:${invitationToken}:${projectId}`,
        refTable: null,
      });
    }

    return {
      ...saved,
      invite_link: this.buildInviteLink(saved.token),
    };
  }

  async getProjectInvitations(projectId: number, requesterId: number) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error('Project not found');
    }

    await this.ensureCanManage(projectId, requesterId);

    const invitations = await this.invitationRepo.find({
      where: { project_id: projectId },
      order: { created_at: 'DESC' },
    });

    return invitations.map((invitation) => ({
      id: invitation.id,
      email: invitation.email,
      role: invitation.requested_role,
      status: invitation.status,
      created_by: invitation.created_by,
      created_at: invitation.created_at,
      expired_at: invitation.expired_at,
      token: invitation.token,
      invite_link: this.buildInviteLink(invitation.token),
    }));
  }

  async getInvitationByToken(token: string) {
    const invitation = await this.invitationRepo.findOne({
      where: { token },
    });

    if (!invitation) {
      throw new Error('Invalid invitation token');
    }

    const project = await this.projectRepo.findOneBy({ id: invitation.project_id });
    if (!project) {
      throw new Error('Project not found');
    }

    const status = this.getEffectiveStatus(invitation);

    return {
      id: invitation.id,
      project_id: invitation.project_id,
      project_name: project.name,
      email: invitation.email,
      role: invitation.requested_role,
      status,
      expired_at: invitation.expired_at,
    };
  }

  async acceptInvitationByToken(token: string, userId: number) {
    const invitation = await this.findInvitationByToken(token);

    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) {
      throw new Error('User not found');
    }

    this.ensureMemberRoleForProjectJoin(user);

    const normalizedUserEmail = this.normalizeEmail(user.email);
    const normalizedInvitationEmail = this.normalizeEmail(invitation.email);

    // Keep invitation row canonical so later checks are consistent.
    if (invitation.email !== normalizedInvitationEmail) {
      invitation.email = normalizedInvitationEmail;
    }

    if (normalizedUserEmail !== normalizedInvitationEmail) {
      throw new Error('Invitation email does not match user email');
    }

    await this.ensureUniqueGitlabAccount(user);

    const existingMember = await this.projectMemberRepo.findOne({
      where: { projectId: invitation.project_id, userId },
    });
    if (existingMember) {
      throw new Error('User is already a member of this project');
    }

    invitation.user_id = userId;
    invitation.status = InvitationStatus.ACCEPTED;
    invitation.reviewed_by = userId;
    invitation.reviewed_at = new Date();
    const saved = await this.invitationRepo.save(invitation);

    const projectMember = this.projectMemberRepo.create({
      projectId: invitation.project_id,
      userId,
      role: invitation.requested_role,
    });
    const savedMember = await this.projectMemberRepo.save(projectMember);
    await this.assignDefaultPermissions(savedMember);

    await this.tryAddGitlabMember(invitation.project_id, userId, invitation.requested_role);

    const targetUser = await this.getUserSummaryForActivity(userId);
    await ProjectActivityService.log({
      projectId: invitation.project_id,
      userId,
      type: 'ADD_MEMBER',
      entityType: 'PROJECT_MEMBER',
      entityId: savedMember.id,
      description: JSON.stringify({
        target_user: targetUser,
        role: invitation.requested_role,
        via: 'invitation_token',
      }),
    });
    this.emitProjectMemberActivity(invitation.project_id);

    const project = await this.projectRepo.findOneBy({ id: invitation.project_id });
    const projectName = project?.name ?? 'Project';

    await notificationService.deleteInvitationReceivedByInviteToken(userId, token);

    await notificationService.sendAndSaveByUserId({
      userId,
      type: NotificationType.JOIN_REQUEST_APPROVED,
      title: `Joined: ${projectName}`,
      content: `You are now a member of "${projectName}" as ${invitation.requested_role}.`,
      refId: String(invitation.project_id),
      refTable: null,
    });

    return { invitation: saved, member: savedMember };
  }

  async approveInvitation(invitationId: number, approverId: number) {
    const invitation = await this.invitationRepo.findOne({ where: { id: invitationId } });
    if (!invitation) {
      throw new Error('Invitation not found');
    }

    await this.ensureOwnerApprovalPermission(invitation.project_id, approverId);

    if (invitation.status !== InvitationStatus.REQUESTED) {
      throw new Error('Only requested invitations can be approved');
    }

    if (!invitation.user_id) {
      throw new Error('Invitation has no requester account');
    }

    const user = await this.userRepo.findOneBy({ id: invitation.user_id });
    if (!user) {
      throw new Error('User not found');
    }

    this.ensureMemberRoleForProjectJoin(user);

    await this.ensureUniqueGitlabAccount(user);

    const existingMember = await this.projectMemberRepo.findOne({
      where: { projectId: invitation.project_id, userId: invitation.user_id },
    });
    if (existingMember) {
      throw new Error('User is already a member of this project');
    }

    invitation.status = InvitationStatus.ACCEPTED;
    invitation.reviewed_by = approverId;
    invitation.reviewed_at = new Date();
    const saved = await this.invitationRepo.save(invitation);

    const projectMember = this.projectMemberRepo.create({
      projectId: invitation.project_id,
      userId: invitation.user_id,
      role: invitation.requested_role,
    });
    const savedMember = await this.projectMemberRepo.save(projectMember);
    await this.assignDefaultPermissions(savedMember);

    await this.tryAddGitlabMember(invitation.project_id, invitation.user_id, invitation.requested_role);

    const addedUser = await this.getUserSummaryForActivity(invitation.user_id);
    await ProjectActivityService.log({
      projectId: invitation.project_id,
      userId: approverId,
      type: 'ADD_MEMBER',
      entityType: 'PROJECT_MEMBER',
      entityId: savedMember.id,
      description: JSON.stringify({
        target_user: addedUser,
        role: invitation.requested_role,
        via: 'join_request_approved',
      }),
    });
    this.emitProjectMemberActivity(invitation.project_id);

    const project = await this.projectRepo.findOneBy({ id: invitation.project_id });
    const projectName = project?.name ?? 'Project';
    await notificationService.sendAndSaveByUserId({
      userId: invitation.user_id,
      type: NotificationType.JOIN_REQUEST_APPROVED,
      title: `Join approved: ${projectName}`,
      content: `Your request to join "${projectName}" as ${invitation.requested_role} was approved.`,
      refId: String(invitation.project_id),
      refTable: null,
    });

    return { invitation: saved, member: savedMember };
  }

  async rejectInvitation(invitationId: number, reviewerId: number) {
    const invitation = await this.invitationRepo.findOne({ where: { id: invitationId } });
    if (!invitation) {
      throw new Error('Invitation not found');
    }

    await this.ensureOwnerApprovalPermission(invitation.project_id, reviewerId);

    if (invitation.status !== InvitationStatus.REQUESTED) {
      throw new Error('Only requested invitations can be rejected');
    }

    invitation.status = InvitationStatus.EXPIRED;
    invitation.reviewed_by = reviewerId;
    invitation.reviewed_at = new Date();
    invitation.expired_at = new Date();
    const saved = await this.invitationRepo.save(invitation);

    if (invitation.user_id) {
      const project = await this.projectRepo.findOneBy({ id: invitation.project_id });
      await notificationService.sendAndSaveByUserId({
        userId: invitation.user_id,
        type: NotificationType.JOIN_REQUEST_REJECTED,
        title: 'Join request rejected',
        content: `Your request to join project "${project?.name}" as ${invitation.requested_role} was rejected.`,
        refId: String(invitation.project_id),
        refTable: null,
      });
    }

    return { invitation: saved };
  }

  async requestJoinByProjectLink(projectId: number, userId: number, role: ProjectRole) {
    const project = await this.projectRepo.findOneBy({ id: projectId });
    if (!project) {
      throw new Error('Project not found');
    }

    if (role === ProjectRole.OWNER) {
      throw new Error('Cannot request owner role');
    }

    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) {
      throw new Error('User not found');
    }

    this.ensureMemberRoleForProjectJoin(user);

    const existingMember = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });
    if (existingMember) {
      throw new Error('User is already a member of this project');
    }

    const email = this.normalizeEmail(user.email);
    const existingRequested = await this.invitationRepo
      .createQueryBuilder('invitation')
      .where('invitation.project_id = :projectId', { projectId })
      .andWhere('invitation.user_id = :userId', { userId })
      .andWhere('invitation.status IN (:...statuses)', { statuses: [InvitationStatus.PENDING, InvitationStatus.REQUESTED] })
      .getOne();

    if (existingRequested) {
      throw new Error('Join request already pending for this user');
    }

    const invitation = this.invitationRepo.create({
      project_id: projectId,
      user_id: userId,
      email,
      requested_role: role,
      status: InvitationStatus.REQUESTED,
      token: this.generateToken(),
      expired_at: this.getTokenExpiryDate(),
      created_by: userId,
      reviewed_by: null,
      reviewed_at: null,
    });

    const saved = await this.invitationRepo.save(invitation);
    const owners = await this.projectMemberRepo.find({
      where: { projectId, role: ProjectRole.OWNER },
    });

    await Promise.all(
      owners.map((owner) =>
        notificationService.createNotification({
          userId: owner.userId,
          type: NotificationType.JOIN_REQUEST,
          title: `Join request: ${project.name}`,
          content: `${user.full_name?.trim() || user.email} asked to join as ${role}. Approve or reject below.`,
          refId: `inv:${saved.id}`,
          refTable: null,
        })
      )
    );

    return saved;
  }

  async cancelInvitation(invitationId: number, requesterId: number) {
    const invitation = await this.invitationRepo.findOne({ where: { id: invitationId } });
    if (!invitation) {
      throw new Error('Invitation not found');
    }

    await this.ensureCanManage(invitation.project_id, requesterId);

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new Error('Only pending invitations can be cancelled');
    }

    invitation.status = InvitationStatus.EXPIRED;
    invitation.expired_at = new Date();
    return this.invitationRepo.save(invitation);
  }

  async resendInvitation(invitationId: number, requesterId: number) {
    const invitation = await this.invitationRepo.findOne({ where: { id: invitationId } });
    if (!invitation) {
      throw new Error('Invitation not found');
    }

    await this.ensureCanManage(invitation.project_id, requesterId);

    if (invitation.status !== InvitationStatus.PENDING) {
      throw new Error('Only pending invitations can be resent');
    }

    this.ensureResendCooldown(invitation);

    const project = await this.projectRepo.findOneBy({ id: invitation.project_id });
    if (!project) {
      throw new Error('Project not found');
    }

    invitation.token = this.generateToken();
    invitation.expired_at = this.getTokenExpiryDate();
    const saved = await this.invitationRepo.save(invitation);
    const inviterLabel = await this.getUserDisplayLabel(requesterId);
    const expiredAt = saved.expired_at ?? this.getTokenExpiryDate();

    await this.sendInvitationEmail({
      project,
      invitedEmail: invitation.email,
      role: invitation.requested_role,
      invitationToken: saved.token,
      inviterLabel,
      expiredAt,
    });

    return saved;
  }

  private async findInvitationByToken(token: string) {
    const invitation = await this.invitationRepo.findOne({ where: { token } });

    if (!invitation) {
      throw new Error('Invalid invitation token');
    }

    const status = this.getEffectiveStatus(invitation);
    if (status !== InvitationStatus.PENDING) {
      throw new Error(status === InvitationStatus.EXPIRED ? 'Invitation token expired' : 'Invitation is not pending');
    }

    return invitation;
  }

  private getEffectiveStatus(invitation: Invitation): InvitationStatus {
    if (invitation.status === InvitationStatus.ACCEPTED) {
      return InvitationStatus.ACCEPTED;
    }

    if (invitation.status === InvitationStatus.REQUESTED) {
      return InvitationStatus.REQUESTED;
    }

    const rawStatus = String(invitation.status || '').toUpperCase();
    if (rawStatus === InvitationStatus.EXPIRED || rawStatus === 'REJECTED') {
      return InvitationStatus.EXPIRED;
    }

    if (invitation.expired_at && invitation.expired_at.getTime() < Date.now()) {
      return InvitationStatus.EXPIRED;
    }

    return InvitationStatus.PENDING;
  }

  private async ensureCanManage(projectId: number, userId: number) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });

    if (!member) {
      throw new Error('Forbidden');
    }

    if (member.role === ProjectRole.OWNER) {
      return;
    }

    const hasPermission = await this.projectMemberPermissionRepo.findOne({
      where: { project_member_id: member.id, permission: ProjectPermission.MANAGE_MEMBER },
    });

    if (!hasPermission) {
      throw new Error('Forbidden');
    }
  }

  private async ensureOwnerApprovalPermission(projectId: number, userId: number) {
    const member = await this.projectMemberRepo.findOne({
      where: { projectId, userId },
    });

    if (!member || member.role !== ProjectRole.OWNER) {
      throw new Error('Forbidden');
    }
  }

  private async ensureUniqueGitlabAccount(user: User) {
    if (user.gitlab_user_id) {
      const duplicatedGitlabId = await this.userRepo
        .createQueryBuilder('u')
        .where('u.gitlab_user_id = :gitlabUserId', { gitlabUserId: user.gitlab_user_id })
        .andWhere('u.id != :userId', { userId: user.id })
        .getOne();

      if (duplicatedGitlabId) {
        throw new Error('GitLab account is already linked to another user');
      }
    }

    const provider = await this.userProviderRepo.findOne({
      where: { user_id: user.id, provider: AuthProvider.GITLAB },
    });

    if (provider?.provider_id) {
      const duplicatedProvider = await this.userProviderRepo.findOne({
        where: { provider: AuthProvider.GITLAB, provider_id: provider.provider_id },
      });

      if (duplicatedProvider && duplicatedProvider.user_id !== user.id) {
        throw new Error('GitLab account is already linked to another user');
      }
    }
  }

  private async sendInvitationEmail(input: {
    project: Project;
    invitedEmail: string;
    role: ProjectRole;
    invitationToken: string;
    inviterLabel: string;
    expiredAt: Date;
  }) {
    if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) {
      return;
    }

    const frontendUrl = process.env.FRONTEND_URL || 'https://projectmanager.hoangluu.id.vn';
    const cleanFrontendUrl = frontendUrl.replace(/\/$/, '');
    const acceptLink = `${cleanFrontendUrl}/invite/${input.invitationToken}`;

    const appName = process.env.APP_NAME || 'Project Management Platform';
    const subject = `[${appName}] Invitation to join ${input.project.name}`;
    const expiresAtText = new Intl.DateTimeFormat('vi-VN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(input.expiredAt);

    const text = [
      `${input.inviterLabel} invited you to join project ${input.project.name}.`,
      `Project: ${input.project.name}`,
      `Invited email: ${input.invitedEmail}`,
      `Role: ${input.role}`,
      `Invitation expires at: ${expiresAtText}`,
      '',
      `If you did not expect this invitation, you can ignore this email.`,
    ].join('\n');

    const html = `
      <div style="font-family: 'Segoe UI', Arial, sans-serif; background:#f3f6fb; padding:28px;">
        <div style="max-width:680px; margin:0 auto; background:#ffffff; border:1px solid #dbe3ef; border-radius:16px; overflow:hidden; box-shadow:0 10px 30px rgba(15,23,42,0.08);">
          <div style="padding:18px 24px; background:linear-gradient(120deg,#0b3a63,#0f766e); color:#ffffff;">
            <div style="font-size:12px; letter-spacing:0.08em; text-transform:uppercase; opacity:0.9;">${appName}</div>
            <h2 style="margin:8px 0 0 0; font-size:24px; line-height:1.25;">Project Invitation</h2>
          </div>

          <div style="padding:24px; color:#0f172a;">
            <p style="margin:0 0 14px 0; font-size:15px; line-height:1.6;">
              <strong>${input.inviterLabel}</strong> invited you to collaborate on <strong>${input.project.name}</strong>.
            </p>

            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border:1px solid #dbe3ef; border-radius:12px; background:#f8fbff; margin:0 0 18px 0;">
              <tr>
                <td style="padding:14px 16px; font-size:14px; border-bottom:1px solid #e5edf8;"><strong>Project</strong></td>
                <td style="padding:14px 16px; font-size:14px; border-bottom:1px solid #e5edf8;">${input.project.name}</td>
              </tr>
              <tr>
                <td style="padding:14px 16px; font-size:14px; border-bottom:1px solid #e5edf8;"><strong>Role</strong></td>
                <td style="padding:14px 16px; font-size:14px; border-bottom:1px solid #e5edf8; text-transform:capitalize;">${input.role}</td>
              </tr>
              <tr>
                <td style="padding:14px 16px; font-size:14px; border-bottom:1px solid #e5edf8;"><strong>Email</strong></td>
                <td style="padding:14px 16px; font-size:14px; border-bottom:1px solid #e5edf8;">${input.invitedEmail}</td>
              </tr>
              <tr>
                <td style="padding:14px 16px; font-size:14px;"><strong>Expires</strong></td>
                <td style="padding:14px 16px; font-size:14px;">${expiresAtText}</td>
              </tr>
            </table>

            <div style="text-align:center; margin:0 0 16px 0;">
              <a href="${acceptLink}" style="display:inline-block; padding:12px 28px; border-radius:10px; background:#0f766e; color:#ffffff; text-decoration:none; font-weight:700; font-size:14px;">Accept Invite</a>
            </div>
          </div>

          <div style="padding:14px 24px; border-top:1px solid #e2e8f0; background:#f8fafc; color:#64748b; font-size:12px; line-height:1.5;">
            Sign in with the same email that received this invitation. If you did not expect this message, you can ignore it.
          </div>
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

  private async getUserDisplayLabel(userId: number): Promise<string> {
    const user = await this.userRepo.findOneBy({ id: userId });
    if (!user) {
      return `User #${userId}`;
    }

    return user.full_name?.trim() || user.email;
  }

  private buildInviteLink(token: string): string {
    const frontendUrl = process.env.FRONTEND_URL || 'https://projectmanager.hoangluu.id.vn';
    return `${frontendUrl.replace(/\/$/, '')}/invite/${token}`;
  }

  private buildTokenJoinLink(token: string): string {
    const frontendUrl = process.env.FRONTEND_URL || 'https://projectmanager.hoangluu.id.vn';
    return `${frontendUrl.replace(/\/$/, '')}/join/${token}`;
  }

  private getJoinLinkSecret(): string {
    return (
      process.env.INVITE_LINK_SECRET ||
      process.env.ACCESS_TOKEN_SECRET ||
      process.env.JWT_SECRET ||
      'dev-invite-link-secret'
    );
  }

  private signJoinLinkToken(payload: { projectId: number; role: ProjectRole; exp: number; nonce: string }): string {
    const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signature = createHmac('sha256', this.getJoinLinkSecret()).update(body).digest('base64url');
    return `${body}.${signature}`;
  }

  private verifyJoinLinkToken(token: string): { projectId: number; role: ProjectRole; exp: number; nonce: string } {
    const [body, signature] = token.split('.');
    if (!body || !signature) {
      throw new Error('Invalid join link token');
    }

    const expected = createHmac('sha256', this.getJoinLinkSecret()).update(body).digest('base64url');
    const left = Buffer.from(signature);
    const right = Buffer.from(expected);

    if (left.length !== right.length || !timingSafeEqual(left, right)) {
      throw new Error('Invalid join link token');
    }

    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8')) as {
      projectId?: number;
      role?: ProjectRole;
      exp?: number;
      nonce?: string;
    };

    const allowedRoles = [ProjectRole.VIEWER, ProjectRole.DEVELOPER, ProjectRole.MENTOR];
    if (!parsed?.projectId || !parsed?.exp || !parsed?.role || !allowedRoles.includes(parsed.role) || !parsed.nonce) {
      throw new Error('Invalid join link token');
    }

    if (Date.now() > parsed.exp) {
      throw new Error('Join link expired');
    }

    return {
      projectId: parsed.projectId,
      role: parsed.role,
      exp: parsed.exp,
      nonce: parsed.nonce,
    };
  }

  private generateToken(): string {
    return randomBytes(32).toString('hex');
  }

  private ensureResendCooldown(invitation: Invitation): void {
    const cooldownMinutes = Math.max(Number(process.env.INVITE_RESEND_COOLDOWN_MINUTES || 10), 1);
    const cooldownMs = cooldownMinutes * 60 * 1000;
    const lastSentAt = invitation.updated_at ?? invitation.created_at;
    const elapsedMs = Date.now() - lastSentAt.getTime();

    if (elapsedMs < cooldownMs) {
      const remainingMs = cooldownMs - elapsedMs;
      const remainingMinutes = Math.ceil(remainingMs / (60 * 1000));
      throw new Error(`Resend cooldown active. Try again in ${remainingMinutes} minute(s)`);
    }
  }

  private getTokenExpiryDate(): Date {
    const hours = Number(process.env.INVITE_TOKEN_TTL_HOURS || 7 * 24);
    const ttlMs = Math.max(hours, 1) * 60 * 60 * 1000;
    return new Date(Date.now() + ttlMs);
  }

  private getJoinLinkExpiryDate(): Date {
    const days = Number(process.env.JOIN_LINK_TTL_DAYS || 7);
    const ttlMs = Math.max(days, 1) * 24 * 60 * 60 * 1000;
    return new Date(Date.now() + ttlMs);
  }

  private isValidEmail(email: string): boolean {
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return emailRegex.test(email);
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

    if (missing.length === 0) {
      return;
    }

    const toSave = missing.map((permission) =>
      this.projectMemberPermissionRepo.create({
        project_member_id: member.id,
        permission,
      }),
    );

    await this.projectMemberPermissionRepo.save(toSave);
  }
}

export const invitationService = new InvitationService();
