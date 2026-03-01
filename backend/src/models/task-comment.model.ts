import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('task_comments')
export class TaskComment {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → tasks
  @Column({ type: 'int' })
  task_id: number;

  // FK → users
  @Column({ type: 'int' })
  user_id: number;

  @Column({ type: 'text' })
  content: string;

  @CreateDateColumn({ type: 'timestamp' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updated_at: Date;
}
