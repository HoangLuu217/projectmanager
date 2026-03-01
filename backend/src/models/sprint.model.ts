import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  Check,
} from 'typeorm';

export enum SprintStatus {
  PLANNING  = 'PLANNING',
  ACTIVE    = 'ACTIVE',
  COMPLETED = 'COMPLETED',
}

@Entity('sprints')
@Check(`"end_date" > "start_date"`)
export class Sprint {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → projects
  @Column({ type: 'int' })
  project_id: number;

  @Column({ type: 'varchar', length: 255 })
  name: string;

  @Column({ type: 'text', nullable: true })
  goal: string | null;

  @Column({ type: 'date' })
  start_date: string;

  @Column({ type: 'date' })
  end_date: string;

  @Column({ type: 'enum', enum: SprintStatus, default: SprintStatus.PLANNING })
  status: SprintStatus;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
