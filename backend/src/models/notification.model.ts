import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './user.model';

export enum NotificationType {
  TASK_ASSIGNED        = 'TASK_ASSIGNED',
  MR_REVIEW            = 'MR_REVIEW',
  VULNERABILITY_FOUND  = 'VULNERABILITY_FOUND',
  SPRINT_DEADLINE      = 'SPRINT_DEADLINE',
  BUILD_FAILED         = 'BUILD_FAILED',
  VULNERABILITY_OVERDUE = 'VULNERABILITY_OVERDUE',
  TASK_COMMENTED       = 'TASK_COMMENTED',
  JOIN_REQUEST         = 'JOIN_REQUEST',
  JOIN_REQUEST_APPROVED = 'JOIN_REQUEST_APPROVED',
  JOIN_REQUEST_REJECTED = 'JOIN_REQUEST_REJECTED',
  INVITATION_RECEIVED = 'INVITATION_RECEIVED',
  OTP_LOGIN            = 'OTP_LOGIN',
  GITLAB_ISSUE_ASSIGNED = 'GITLAB_ISSUE_ASSIGNED',
}

export enum NotificationRefTable {
  TASK          = 'TASK',
  VULNERABILITY = 'VULNERABILITY',
  SPRINT        = 'SPRINT',
  MERGE_REQUEST = 'MERGE_REQUEST',
  GITLAB_ISSUES = 'GITLAB_ISSUES',
}

@Entity('notifications')
export class Notification {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → users
  @Column({ type: 'int' })
  user_id: number;

  @Column({ type: 'enum', enum: NotificationType })
  type: NotificationType;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text' })
  content: string;

  @Column({ type: 'boolean', default: false })
  is_read: boolean;

  // ID của record liên quan (task_id, vulnerability_id...)
  @Column({ type: 'varchar', length: 100, nullable: true })
  ref_id: string | null;

  // Bảng liên quan
  @Column({ type: 'enum', enum: NotificationRefTable, nullable: true })
  ref_table: NotificationRefTable | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;
}
