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
import { GitlabConfig } from './gitlab-config.model';
import { User } from './user.model';
import { Task } from './task.model';

export enum IssueStatus {
  OPENED = 'OPENED',
  CLOSED = 'CLOSED',
  REOPENED = 'REOPENED',
}

export enum IssuePriority {
  CRITICAL = 'CRITICAL',
  HIGH = 'HIGH',
  MEDIUM = 'MEDIUM',
  LOW = 'LOW',
}

@Entity('gitlab_issues')
export class GitlabIssue {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → gitlab_configs
  @Column({ type: 'int' })
  gitlab_config_id: number;

  // GitLab Issue ID (unique per project)
  @Column({ type: 'int' })
  gitlab_issue_id: number;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'varchar', length: 50, default: 'OPENED' })
  status: string;

  @Column({ type: 'varchar', length: 50, default: 'MEDIUM' })
  priority: string;

  // FK → users (assignee), NULL if not assigned
  @Column({ type: 'int', nullable: true })
  assignee_id: number | null;

  // FK → users (author)
  @Column({ type: 'int', nullable: true })
  author_id: number | null;

  // FK → tasks, NULL if not linked
  @Column({ type: 'int', nullable: true })
  task_id: number | null;

  // Labels/Tags from GitLab
  @Column({ type: 'simple-array', nullable: true })
  labels: string[] | null;

  // URL điểm đến GitLab
  @Column({ type: 'varchar', length: 500, nullable: true })
  gitlab_web_url: string | null;

  // Due date for the issue
  @Column({ type: 'timestamptz', nullable: true })
  due_date: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  closed_at: Date | null;

  // Relations
  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'author_id' })
  author: User | null;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User | null;

  @ManyToOne(() => GitlabConfig)
  @JoinColumn({ name: 'gitlab_config_id' })
  gitlabConfig: GitlabConfig;

  @ManyToOne(() => Task, { nullable: true })
  @JoinColumn({ name: 'task_id' })
  task: Task | null;
}
