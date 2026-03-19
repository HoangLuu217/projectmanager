import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Unique,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './user.model';
import { Project } from './project.model';
import { ProjectRole } from './project-member.model';

export enum JoinRequestStatus {
  PENDING  = 'PENDING',
  ACCEPTED = 'ACCEPTED',
  REJECTED = 'REJECTED',
}

@Entity('join_requests')
export class JoinRequest {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → users (nullable for email-based invitations to unregistered users)
  @Column({ type: 'int', nullable: true })
  user_id: number | null;

  // FK → projects
  @Column({ type: 'int' })
  project_id: number;

  // Email address of the invited person (can be unregistered)
  @Column({ type: 'varchar', length: 255 })
  email: string;

  @Column({ type: 'varchar', length: 500, nullable: true })
  message: string | null;

  @Column({ type: 'enum', enum: ProjectRole })
  requested_role: ProjectRole;

  @Column({ type: 'enum', enum: JoinRequestStatus, default: JoinRequestStatus.PENDING })
  status: JoinRequestStatus;

  // Legacy field - kept for backwards compatibility
  @Column({ type: 'varchar', length: 255, nullable: true })
  approval_token: string | null;

  // Unique invitation token for accepting the invitation
  @Column({ name: 'token', type: 'varchar', length: 255 })
  token: string;

  // Legacy field - kept for backwards compatibility
  @Column({ type: 'timestamp', nullable: true })
  token_expired_at: Date | null;

  // Primary expiry field for invitations
  @Column({ type: 'timestamp' })
  expired_at: Date;

  // FK → users (who created the invitation - typically the project owner)
  @Column({ type: 'int' })
  created_by: number;

  // Legacy fields - kept for backwards compatibility (but not used in invitation flow)
  @Column({ type: 'int', nullable: true })
  reviewed_by: number | null;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date | null;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User | null;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'created_by' })
  inviter: User;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User | null;
}
