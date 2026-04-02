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

  @Column({ type: 'enum', enum: MergeRequestStatus, default: MergeRequestStatus.OPEN })
  status: MergeRequestStatus;

  // FK → users, NULL nếu không match được user
  @Column({ type: 'int', nullable: true })
  author_id: number | null;

  // FK → tasks, NULL nếu không liên kết task
  @Column({ type: 'int', nullable: true })
  task_id: number | null;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  // NULL nếu chưa merge
  @Column({ type: 'timestamp', nullable: true })
  merged_at: Date | null;

  @UpdateDateColumn({ type: 'timestamp' })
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
