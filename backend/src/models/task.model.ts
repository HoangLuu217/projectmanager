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
  NOT_STARTED = "NOT_STARTED",
  IN_PROGRESS = "IN_PROGRESS",
  IN_CODE_REVIEW = "IN_CODE_REVIEW",
  IN_TEST = "IN_TEST",
  READY_FOR_DEMO = "READY_FOR_DEMO",
  DONE = "DONE",
}

/* =========================
   TASK PRIORITY
========================= */
export enum TaskPriority {
  LOW = "LOW",
  MEDIUM = "MEDIUM",
  HIGH = "HIGH",
  CRITICAL = "CRITICAL",
}

/* =========================
   TASK ENTITY
========================= */
@Entity("tasks")
export class Task {

  @PrimaryGeneratedColumn()
  id: number;

  /* ---------- FK ---------- */

  @Column({ type: "int" })
  project_id: number;

  @Column({ type: "int", nullable: true })
  sprint_id: number | null;

  @Column({ type: "int", nullable: true })
  assigned_to: number | null;

  @Column({ type: "int" })
  created_by: number;

  /* ---------- BASIC ---------- */

  @Column({ type: "varchar", length: 500 })
  title: string;

  @Column({ type: "text", nullable: true })
  description: string | null;

  /* ---------- STATUS ---------- */

  @Column({
    type: "enum",
    enum: TaskStatus,
    default: TaskStatus.NOT_STARTED,
  })
  status: TaskStatus;

  @Column({
    type: "enum",
    enum: TaskPriority,
    default: TaskPriority.MEDIUM,
  })
  priority: TaskPriority;

  @Column({ type: "date", nullable: true })
  due_date: string | null;

  @Column({ type: "varchar", length: 500, nullable: true })
  gitlab_mr_url: string | null;

  /* ---------- RELATIONS ---------- */

  @ManyToOne(() => Project)
  @JoinColumn({ name: "project_id" })
  project: Project;

  @ManyToOne(() => Sprint)
  @JoinColumn({ name: "sprint_id" })
  sprint: Sprint;

  @ManyToOne(() => User)
  @JoinColumn({ name: "assigned_to" })
  assignee: User;

  @ManyToOne(() => User)
  @JoinColumn({ name: "created_by" })
  creator: User;

  /* ---------- TIME ---------- */

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}