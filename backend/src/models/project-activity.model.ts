import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from 'typeorm';
import { Project } from './project.model';
import { User } from './user.model';

@Entity('project_activity')
@Index(["project_id", "source", "gitlab_event_id"], { unique: true })
export class ProjectActivity {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'int' })
  project_id: number;

  // For INTERNAL activities: required
  // For GITLAB events: may be null (not mapped to a platform user)
  @Column({ type: "int", nullable: true })
  user_id: number | null;

  // INTERNAL | GITLAB
  @Column({ type: "varchar", length: 20, default: "INTERNAL" })
  source: "INTERNAL" | "GITLAB";

  // --- GitLab event fields (nullable) ---
  @Column({ type: "bigint", nullable: true })
  gitlab_event_id: string | null;

  @Column({ type: "text", nullable: true })
  gitlab_action_name: string | null;

  @Column({ type: "text", nullable: true })
  gitlab_target_type: string | null;

  @Column({ type: "bigint", nullable: true })
  gitlab_target_id: string | null;

  @Column({ type: "bigint", nullable: true })
  gitlab_author_id: string | null;

  @Column({ type: "timestamptz", nullable: true })
  gitlab_created_at: Date | null;

  // Store full GitLab event payload
  @Column({ type: "jsonb", nullable: true })
  gitlab_payload: any | null;

  @Column({ type: 'varchar', length: 100 })
  type: string;

  @Column({ type: 'varchar', length: 100 })
  entity_type: string;

  @Column({ type: 'varchar', length: 100 })
  entity_id: string;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @CreateDateColumn({ type: 'timestamptz', name: 'created_at' })
  created_at: Date;

  @ManyToOne(() => Project)
  @JoinColumn({ name: 'project_id' })
  project: Project;

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'user_id' })
  user: User | null;
}
