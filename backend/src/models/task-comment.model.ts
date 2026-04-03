import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";

import { Task } from "./task.model";
import { User } from "./user.model";

@Entity("task_comments")
export class TaskComment {

  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  task_id: number;

  @Column()
  user_id: number;

  @Column("text")
  content: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @ManyToOne(() => Task)
  @JoinColumn({ name: "task_id" })
  task: Task;

  @ManyToOne(() => User)
  @JoinColumn({ name: "user_id" })
  user: User;
}