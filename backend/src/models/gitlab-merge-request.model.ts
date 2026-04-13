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
import { PipelineStatus } from './gitlab-pipeline.model';

export enum MergeRequestStatus {
  OPEN   = 'OPEN',
  MERGED = 'MERGED',
  CLOSED = 'CLOSED',
}

@Entity('gitlab_merge_requests')
export class GitlabMergeRequest {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → gitlab_configs
  @Column({ type: 'int' })
  gitlab_config_id: number;

  @Column({ type: 'int', nullable: true })
  gitlab_mr_iid: number | null;

  @Column({ type: 'varchar', length: 500 })
  title: string;

  @Column({ type: 'varchar', length: 255, nullable: true })
  author_name: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  author_username: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  author_avatar_url: string | null;

  @Column({ type: 'int', default: 0 })
  comment_count: number;

  @Column({ type: 'enum', enum: PipelineStatus, nullable: true })
  pipeline_status: PipelineStatus | null;

  @Column({ type: 'enum', enum: MergeRequestStatus, default: MergeRequestStatus.OPEN })
  status: MergeRequestStatus;

  // FK → users, NULL nếu không match được user
  @Column({ type: 'int', nullable: true })
  author_id: number | null;

  // FK → tasks, NULL nếu không liên kết task
  @Column({ type: 'int', nullable: true })
  task_id: number | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  // NULL nếu chưa merge
  @Column({ type: 'timestamptz', nullable: true })
  merged_at: Date | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @ManyToOne(() => GitlabConfig)
  @JoinColumn({ name: 'gitlab_config_id' })
  gitlabConfig: GitlabConfig;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'author_id' })
  author: User | null;

  @ManyToOne(() => Task, { nullable: true })
  @JoinColumn({ name: 'task_id' })
  task: Task | null;
}
