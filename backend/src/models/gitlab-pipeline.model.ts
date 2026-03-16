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

  @Column({ type: 'enum', enum: PipelineStatus })
  status: PipelineStatus;

  @Column({ type: 'float', nullable: true })
  coverage: number | null;

  @Column({ type: 'int', nullable: true })
  duration_seconds: number | null;

  @CreateDateColumn({ type: 'timestamp', name: 'ran_at' })
  ran_at: Date;

  @ManyToOne(() => GitlabConfig)
  @JoinColumn({ name: 'gitlab_config_id' })
  gitlabConfig: GitlabConfig;
}
