import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  OneToMany,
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

  @Column({ nullable: true })
  reply_to?: number;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @ManyToOne(() => Task)
  @JoinColumn({ name: "task_id" })
  task: Task;

  @ManyToOne(() => User)
  @JoinColumn({ name: "user_id" })
  user: User;

  @ManyToOne(() => TaskComment, { nullable: true })
  @JoinColumn({ name: "reply_to" })
  parentComment?: TaskComment;

  @OneToMany(() => TaskComment, comment => comment.parentComment)
  replies?: TaskComment[];
}