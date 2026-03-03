import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
} from "typeorm";

import { Project } from "./project.model";
import { Sprint } from "./sprint.model";
import { User } from "./user.model";

/* =========================
   TASK STATUS
========================= */
export enum TaskStatus {
  BACKLOG = "BACKLOG",
  TODO = "TODO",
  IN_PROGRESS = "IN_PROGRESS",
  REVIEW = "REVIEW",
  DONE = "DONE",
}

/* =========================
   TASK PRIORITY
========================= */
export enum TaskPriority {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
  URGENT = "URGENT",
}

/* =========================
   TASK ENTITY
========================= */
@Entity("tasks")
export class Task {

  @PrimaryGeneratedColumn()
  id: number;

  /* ---------- BASIC ---------- */

  @Column()
  project_id: number;

  @Column({ nullable: true })
  sprint_id: number;

  @Column()
  title: string;

  @Column("text", { nullable: true })
  description: string;

  /* ---------- STATUS ---------- */

  @Column({
    type: "enum",
    enum: TaskStatus,
    default: TaskStatus.BACKLOG,
  })
  status: TaskStatus;

  @Column({
    type: "enum",
    enum: TaskPriority,
    default: TaskPriority.MEDIUM,
  })
  priority: TaskPriority;

  /* ---------- ASSIGN ---------- */

  @Column({ nullable: true })
  assignee_id: number;

  /* ---------- RELATIONS ---------- */

  @ManyToOne(() => Project)
  @JoinColumn({ name: "project_id" })
  project: Project;

  @ManyToOne(() => Sprint)
  @JoinColumn({ name: "sprint_id" })
  sprint: Sprint;

  @ManyToOne(() => User)
  @JoinColumn({ name: "assignee_id" })
  assignee: User;

  /* ---------- TIME ---------- */

  @CreateDateColumn()
  created_at: Date;

  @UpdateDateColumn()
  updated_at: Date;
}