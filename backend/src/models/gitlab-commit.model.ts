import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
} from 'typeorm';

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

  // FK → users, NULL nếu không match được user nào
  @Column({ type: 'int', nullable: true })
  author_id: number | null;

  // FK → tasks, NULL nếu không liên kết task
  @Column({ type: 'int', nullable: true })
  task_id: number | null;

  @Column({ type: 'timestamp' })
  committed_at: Date;
}
