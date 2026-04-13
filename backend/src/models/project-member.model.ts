import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm';
import { Project } from './project.model';
import { User } from './user.model';

export enum ProjectRole {
  OWNER = 'owner',
  MENTOR = 'mentor',
  DEVELOPER = 'developer',
  VIEWER = 'viewer'
}

@Entity('project_members')
export class ProjectMember {

  @PrimaryGeneratedColumn('increment')
  id!: number;

  @ManyToOne(() => Project, (project) => project.members, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project!: Project;

  @Column()
  projectId!: number;

  @ManyToOne(() => User, (user) => user.projectMemberships, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'userId' })
  user!: User;

  @Column()
  userId!: number;

  @Column({ type: 'enum', enum: ProjectRole, default: ProjectRole.DEVELOPER })
  role!: ProjectRole;

  @CreateDateColumn({ type: 'timestamptz' })
  joinedAt!: Date;
}