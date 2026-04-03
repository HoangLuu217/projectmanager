import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { GitlabConfig } from './gitlab-config.model';

export enum PipelineStatus {
  SUCCESS = 'SUCCESS',
  FAILED  = 'FAILED',
  RUNNING = 'RUNNING',
}

@Entity('gitlab_pipelines')
export class GitlabPipeline {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → gitlab_configs
  @Column({ type: 'int' })
  gitlab_config_id: number;

  @Column({ type: 'varchar', length: 32, nullable: true })
  gitlab_pipeline_id: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  ref: string | null;

  @Column({ type: 'varchar', length: 100, nullable: true })
  sha: string | null;

  @Column({ type: 'varchar', length: 1000, nullable: true })
  web_url: string | null;

  @Column({ type: 'enum', enum: PipelineStatus })
  status: PipelineStatus;

  @Column({ type: 'float', nullable: true })
  coverage: number | null;

  @Column({ type: 'int', nullable: true })
  duration_seconds: number | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'ran_at' })
  ran_at: Date;

  @ManyToOne(() => GitlabConfig)
  @JoinColumn({ name: 'gitlab_config_id' })
  gitlabConfig: GitlabConfig;
}
