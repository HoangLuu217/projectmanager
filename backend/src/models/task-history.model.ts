import 'reflect-metadata';
import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Task } from './task.model';
import { User } from './user.model';

export enum TaskHistoryField {
  STATUS      = 'status',
  ASSIGNEE    = 'assignee',
  PRIORITY    = 'priority',
  TITLE       = 'title',
  DESCRIPTION = 'description',
  SPRINT      = 'sprint',
  DUE_DATE    = 'due_date',
}

@Entity('task_history')
export class TaskHistory {

  @PrimaryGeneratedColumn()
  id: number;

  // FK → tasks
  @Column({ type: 'int' })
  task_id: number;

  // FK → users (ai thay đổi)
  @Column({ type: 'int' })
  changed_by: number;

  @Column({ type: 'enum', enum: TaskHistoryField })
  field_name: TaskHistoryField;

  @Column({ type: 'text', nullable: true })
  old_value: string | null;

  @Column({ type: 'text', nullable: true })
  new_value: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'changed_at' })
  changed_at: Date;

  @ManyToOne(() => Task)
  @JoinColumn({ name: 'task_id' })
  task: Task;

  @ManyToOne(() => User)
  @JoinColumn({ name: 'changed_by' })
  changedByUser: User;
}
