import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { GitlabConfig } from './gitlab-config.model';
import { User } from './user.model';
import { Task } from './task.model';

@Entity('gitlab_commits')
export class GitlabCommit {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → gitlab_configs
  @Column({ type: 'int' })
  gitlab_config_id: number;

  @Column({ type: 'varchar', length: 100, unique: true })
  commit_hash: string;

  @Column({ type: 'text' })
  message: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  short_hash: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  title: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  author_name: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  author_email: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  web_url: string | null;

  // FK → users, NULL nếu không match được user nào
  @Column({ type: 'int', nullable: true })
  author_id: number | null;

  // FK → tasks, NULL nếu không liên kết task
  @Column({ type: 'int', nullable: true })
  task_id: number | null;

  @Column({ type: 'timestamptz', nullable: true })
  committed_at: Date | null;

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
