import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  UpdateDateColumn,
  Unique,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { User } from './user.model';
import { Project } from './project.model';

@Entity('quality_scores')
@Unique(['user_id', 'project_id', 'week_start_date'])
export class QualityScore {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → users
  @Column({ type: 'int' })
  user_id: number;

  // FK → projects
  @Column({ type: 'int' })
  project_id: number;

  @Column({ type: 'date' })
  week_start_date: string;

  @Column({ type: 'float', nullable: true, default: 0 })
  coverage_score: number;

  @Column({ type: 'float', nullable: true, default: 0 })
  build_pass_rate: number;

  @Column({ type: 'float', nullable: true, default: 0 })
  avg_mr_review_time_hours: number;

  @Column({ type: 'float', nullable: true, default: 0 })
  total_score: number;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'user_id' })
  user: User;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;
}
