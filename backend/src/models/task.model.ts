import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export enum TaskStatus {
  NOT_STARTED    = 'NOT_STARTED',
  IN_PROGRESS    = 'IN_PROGRESS',
  IN_CODE_REVIEW = 'IN_CODE_REVIEW',
  IN_TEST        = 'IN_TEST',
  DONE           = 'DONE',
}

export enum TaskPriority {
  LOW      = 'LOW',
  MEDIUM   = 'MEDIUM',
  HIGH     = 'HIGH',
  CRITICAL = 'CRITICAL',
}

@Entity('tasks')
export class Task {

  @PrimaryGeneratedColumn()
  id: number;

  // NULL = Backlog (chưa vào sprint nào)
  @Column({ type: 'int', nullable: true })
  sprint_id: number | null;

  // FK → projects
  @Column({ type: 'int' })
  project_id: number;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'enum', enum: TaskStatus, default: TaskStatus.NOT_STARTED })
  status: TaskStatus;

  @Column({ type: 'enum', enum: TaskPriority, default: TaskPriority.MEDIUM })
  priority: TaskPriority;

  // FK → users, NULL nếu chưa gán cho ai
  @Column({ type: 'int', nullable: true })
  assigned_to: number | null;

  // FK → users
  @Column({ type: 'int' })
  created_by: number;

  @Column({ type: 'date', nullable: true })
  due_date: string | null;

  @Column({ type: 'varchar', length: 500, nullable: true })
  gitlab_mr_url: string | null;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
