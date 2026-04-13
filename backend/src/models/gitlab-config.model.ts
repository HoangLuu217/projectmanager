import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Project } from './project.model';

@Entity('gitlab_configs')
export class GitlabConfig {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → projects
  @Column({ type: 'int' })
  project_id: number;

  @Column({ type: 'varchar', length: 500 })
  gitlab_repo_url: string;

  @Column({ type: 'varchar', length: 500 })
  access_token: string;

  @Column({ type: 'timestamptz', nullable: true })
  token_expires_at: Date | null;

  // ID repo bên GitLab
  @Column({ type: 'varchar', length: 100 })
  repo_id: string;

  @Column({ type: 'timestamptz', nullable: true })
  last_synced_at: Date | null;

  @Column({ type: 'int', nullable: true })
  gitlab_webhook_id: number | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  gitlab_webhook_url: string | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;
}
