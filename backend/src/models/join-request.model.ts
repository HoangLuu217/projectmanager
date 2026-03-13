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
  APPROVED = 'APPROVED',
  REJECTED = 'REJECTED',
}

@Entity('join_requests')
@Unique(['user_id', 'project_id'])
export class JoinRequest {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → users
  @Column({ type: 'int' })
  user_id: number;

  // FK → projects
  @Column({ type: 'int' })
  project_id: number;

  @Column({ type: 'varchar', length: 500, nullable: true })
  message: string | null;

  @Column({ type: 'enum', enum: ProjectRole })
  requested_role: ProjectRole;

  @Column({ type: 'enum', enum: JoinRequestStatus, default: JoinRequestStatus.PENDING })
  status: JoinRequestStatus;

  @Column({ type: 'varchar', length: 255, nullable: true })
  approval_token: string | null;

  @Column({ type: 'timestamp', nullable: true })
  token_expired_at: Date | null;

  // FK → users (người duyệt), NULL nếu chưa duyệt
  @Column({ type: 'int', nullable: true })
  reviewed_by: number | null;

  @Column({ type: 'timestamp', nullable: true })
  reviewed_at: Date | null;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'reviewed_by' })
  reviewer: User | null;
}
